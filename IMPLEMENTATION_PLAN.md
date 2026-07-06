# Hadith App — Implementation Plan (Tauri v2 / Windows)

**Audience:** Junior developer implementing this app for the first time.
**Stack:** Rust (Tauri v2 backend) + Vite + Vanilla TypeScript + TailwindCSS (frontend).
**Database:** `unified_hadith.sqlite` (see `db.md` — read that file in full before writing any query).

This plan is organized so you can build and test in vertical slices instead of trying to build the whole app at once. Follow the phases in order. Do not skip Phase 0.

---

## Table of Contents

1. [Phase 0 — Project Setup & Guardrails](#phase-0)
2. [Architecture Overview](#architecture-overview)
3. [Phase 1 — Rust Backend Foundation](#phase-1)
4. [Phase 2 — Core Tauri Commands](#phase-2)
5. [Phase 3 — Frontend Foundation](#phase-3)
6. [Phase 4 — Homepage (Search + Catalog)](#phase-4)
7. [Phase 5 — Hadith Reading View](#phase-5)
8. [Phase 6 — Settings (Language, Theme, Bangla Source)](#phase-6)
9. [Phase 7 — Performance Pass](#phase-7)
10. [Phase 8 — Windows Packaging & Size Optimization](#phase-8)
11. [Testing Checklist](#testing-checklist)
12. [Common Pitfalls](#common-pitfalls)

---

<a id="phase-0"></a>
## Phase 0 — Project Setup & Guardrails

### 0.1 Install toolchain

```powershell
# Rust
winget install Rustlang.Rustup
rustup default stable-msvc

# Node (use LTS)
winget install OpenJS.NodeJS.LTS

# Tauri CLI
cargo install tauri-cli --version "^2.0.0"

# Tauri v2 system dependencies for Windows are mostly bundled (WebView2),
# but confirm WebView2 Runtime is present (it ships with Windows 11 by default):
winget install Microsoft.EdgeWebView2Runtime
```

### 0.2 Scaffold the project

```powershell
npm create tauri-app@latest hadith-app -- --template vanilla-ts
cd hadith-app
npm install
```

Confirm `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json` are v2 format (the scaffolder does this automatically — do **not** hand-copy a v1 project as a starting point).

### 0.3 Non-negotiable rules for this project

These come directly from `AGENTS.md` and must be treated as hard constraints:

- **Rust does the work. TypeScript does the rendering.** No business logic, no SQL, no filtering/sorting in TypeScript. If you catch yourself writing a `.filter()` or `.sort()` on hadith data in TS, that logic belongs in Rust instead.
- **Every DB query must match the actual schema in `db.md`.** Do not invent columns. If something you need isn't documented in `db.md`, stop and ask before guessing a column name.
- **Consult Context7 before locking in an architectural decision** (state management shape, IPC command boundaries, caching strategy, crate selection). This is not optional — it's in `AGENTS.md` as "the Context7 Rule." Use it proactively, not just when stuck.
- **Tauri v2 APIs only.** If a tutorial, blog post, or your own memory suggests `tauri::command` patterns, `invoke()` signatures, or plugin APIs, cross-check them against the current official v2 docs before use — a lot of v1 material still ranks highly in search and will not compile against v2.
- **If anything is ambiguous — a UI behavior, a data shape, a missing column — stop and ask the user.** Do not silently guess and ship.

### 0.4 Where the database file lives

Decide this now, because it affects every query path later:

- **Development:** place `unified_hadith.sqlite` at `src-tauri/db/unified_hadith.sqlite` and gitignore it (it's a data asset, not source — likely large; don't bloat the repo/history).
- **Production (bundled resource):** register it as a Tauri resource in `tauri.conf.json` under `bundle.resources`, and resolve its real path at runtime via the `path` API (`app.path().resolve(...)`) — **never** hardcode a path string. Windows installs put resources in a versioned, per-user-writable-or-not location depending on install scope, so a hardcoded path will break on another machine.

```jsonc
// src-tauri/tauri.conf.json (excerpt)
{
  "bundle": {
    "resources": ["db/unified_hadith.sqlite"]
  }
}
```

```rust
// Resolving it correctly at runtime (conceptual — confirm exact API against
// current Tauri v2 docs / Context7 before implementing)
let db_path = app_handle
    .path()
    .resolve("db/unified_hadith.sqlite", tauri::path::BaseDirectory::Resource)?;
```

---

<a id="architecture-overview"></a>
## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                      Frontend (Vite + TS)                    │
│  - Pure rendering: DOM updates, Tailwind classes             │
│  - Debounced input handlers                                  │
│  - Calls invoke() and awaits typed results                   │
│  - Zero business logic, zero SQL                              │
└───────────────────────────┬───────────────────────────────────┘
                             │ Tauri IPC (invoke / commands)
┌───────────────────────────▼───────────────────────────────────┐
│                      Rust Backend (src-tauri)                 │
│  ┌─────────────┐  ┌──────────────┐  ┌───────────────────────┐ │
│  │ commands/   │  │ db/          │  │ state/                │ │
│  │  search.rs  │  │  pool.rs     │  │  app_state.rs         │ │
│  │  hadith.rs  │  │  queries.rs  │  │  settings.rs          │ │
│  │  catalog.rs │  │  models.rs   │  └───────────────────────┘ │
│  │  settings.rs│  └──────────────┘                            │
│  └─────────────┘                                              │
│                                                                 │
│  SQLite connection pool (r2d2 + rusqlite) → unified_hadith.sqlite │
└─────────────────────────────────────────────────────────────┘
```

**Key architectural decision:** the SQLite connection is opened **once** at app startup, pooled, and held in managed Tauri state — not reopened per query. This is the single biggest speed lever available given the DB is already indexed/optimized; don't waste that by paying connection-open overhead on every keystroke of a search box.

---

<a id="phase-1"></a>
## Phase 1 — Rust Backend Foundation

### 1.1 Crate selection

Add to `src-tauri/Cargo.toml`. **Verify current versions via Context7 or crates.io before pinning** — do not trust versions from memory.

```toml
[dependencies]
tauri = { version = "2", features = [] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
rusqlite = { version = "0.31", features = ["bundled", "functions"] }
r2d2 = "0.8"
r2d2_sqlite = "0.24"
tokio = { version = "1", features = ["rt-multi-thread", "sync"] }
thiserror = "1"
```

Notes on why each is here:
- `rusqlite` with `"bundled"` — compiles SQLite in, so you're not dependent on a system SQLite version being present/compatible on the user's Windows machine. Since `db.md` mentions FTS5, **confirm the bundled SQLite is compiled with FTS5 support** (it is, by default, in recent `libsqlite3-sys`, but verify against current docs — this is exactly the kind of "slight hesitation" moment the Context7 Rule exists for).
- `r2d2` + `r2d2_sqlite` — connection pooling. Even for a read-mostly local file DB, pooling avoids re-establishing connections and lets you tune `PRAGMA`s once.
- `thiserror` — for clean, typed error types that serialize nicely across IPC instead of stringly-typed panics.

### 1.2 Set read-optimized PRAGMAs on connection open

Since `db.md` states the DB is already `VACUUM`ed and `ANALYZE`d, your job in Rust is to not undo that work with bad connection settings. On every pooled connection init:

```rust
conn.pragma_update(None, "journal_mode", "WAL")?;
conn.pragma_update(None, "synchronous", "NORMAL")?;
conn.pragma_update(None, "temp_store", "MEMORY")?;
conn.pragma_update(None, "mmap_size", 268_435_456i64)?; // 256MB, tune later
conn.pragma_update(None, "cache_size", -64_000i64)?; // ~64MB page cache, negative = KB
```

> **WAL mode caveat on a read-only/bundled resource:** if the DB file ships in a location the app can't write alongside (some Windows install scopes), WAL mode will fail because it needs to create `-wal`/`-shm` files next to the DB. Two options — decide with Context7 / current docs, don't guess:
> 1. Copy the bundled DB to a writable app-data directory on first launch, and query from there.
> 2. Open in a mode that doesn't require WAL if the DB is truly read-only for this app (this app never writes to it, per the schema — it's a reference corpus).
> Given this app **never mutates** `unified_hadith.sqlite`, option 2 (or `PRAGMA query_only = ON` on a normal rollback-journal connection) is likely simpler and avoids the writable-directory problem entirely. Confirm this tradeoff against current Tauri v2 filesystem/resource guidance before committing.

### 1.3 Connection pool as managed state

```rust
// src-tauri/src/db/pool.rs
pub type DbPool = r2d2::Pool<r2d2_sqlite::SqliteConnectionManager>;

pub fn init_pool(db_path: &std::path::Path) -> Result<DbPool, AppError> {
    let manager = r2d2_sqlite::SqliteConnectionManager::file(db_path)
        .with_init(|conn| {
            conn.pragma_update(None, "synchronous", "NORMAL")?;
            conn.pragma_update(None, "temp_store", "MEMORY")?;
            conn.pragma_update(None, "query_only", "ON")?; // see 1.2 note
            Ok(())
        });
    r2d2::Pool::builder()
        .max_size(4) // local file DB, read-only workload — small pool is correct
        .build(manager)
        .map_err(AppError::from)
}
```

Register in `main.rs` / `lib.rs`:

```rust
.setup(|app| {
    let db_path = app.path().resolve(
        "db/unified_hadith.sqlite",
        tauri::path::BaseDirectory::Resource
    )?;
    let pool = db::pool::init_pool(&db_path)?;
    app.manage(pool);
    Ok(())
})
```

### 1.4 Typed models matching `db.md` exactly

Create `src-tauri/src/db/models.rs`. Every field must map 1:1 to `db.md` — **do not add fields that aren't documented there**, and if the app needs a field that isn't in `db.md`, that's a stop-and-ask moment, not a "probably fine" moment.

```rust
#[derive(serde::Serialize)]
pub struct HadithCore {
    pub book_id: i64,
    pub hadith_id: i64,
    pub arabic_text: String,
    pub english_text: Option<String>,
    pub english_narrator: Option<String>,
}

#[derive(serde::Serialize)]
pub struct BanglaStandard {
    pub translation: Option<String>,
    pub narrator: Option<String>,
    pub explanation: Option<String>,
    pub note: Option<String>,
    pub grade_title: Option<String>,
    pub grade_color: Option<String>,
}

#[derive(serde::Serialize)]
pub struct BanglaIslamicFoundation {
    pub chapter_bn: Option<String>,
    pub chapter_ar: Option<String>,
    pub chapter_en: Option<String>,
    pub bangla_text: Option<String>,
    pub narrator_bn: Option<String>,
    pub status_bn: Option<String>,
    pub note: Option<String>,
}

#[derive(serde::Serialize)]
pub struct HadithDetail {
    pub core: HadithCore,
    pub bangla_standard: Option<BanglaStandard>,
    pub bangla_if: Option<BanglaIslamicFoundation>,
}
```

---

<a id="phase-2"></a>
## Phase 2 — Core Tauri Commands

Define these as the initial IPC surface. Keep each command narrow and single-purpose — this makes both testing and later Context7-assisted refactors easier.

### 2.1 `search_hadiths` — the FTS5-backed global search

```rust
#[tauri::command]
pub fn search_hadiths(
    pool: tauri::State<DbPool>,
    query: String,
    book_id: Option<i64>,
    bangla_source: BanglaSource, // enum: Standard | IslamicFoundation
    limit: i64,
    offset: i64,
) -> Result<Vec<SearchResult>, AppError> {
    let conn = pool.get()?;

    // Sanitize the raw user query into safe FTS5 MATCH syntax.
    // Do NOT string-concatenate the raw query into the MATCH clause —
    // FTS5 query syntax has special characters (", *, AND/OR/NOT, NEAR)
    // that a raw user string can break or abuse.
    let match_expr = build_fts_match_expr(&query, book_id);

    // Bind match_expr as a parameter — never format!() it into the SQL string.
    let sql = match bangla_source {
        BanglaSource::IslamicFoundation => include_str!("../sql/search_if.sql"),
        BanglaSource::Standard => include_str!("../sql/search_standard.sql"),
    };

    let mut stmt = conn.prepare_cached(sql)?;
    let rows = stmt.query_map(
        rusqlite::params![match_expr, limit, offset],
        |row| SearchResult::try_from(row),
    )?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}
```

Key practices baked in here:
- **`prepare_cached`, not `prepare`** — reuses the prepared statement plan across calls instead of re-parsing SQL every keystroke. This matters a lot once you add debounced live search.
- **SQL lives in `.sql` files** (via `include_str!`), not inline strings — easier to review, diff, and keep in sync with `db.md`.
- **Parameterized queries only.** The match expression is *built* safely in Rust, then bound as a parameter — the user's raw text never gets string-concatenated into SQL.
- **Pagination via `limit`/`offset` from the start** — do not fetch all matches and paginate in TS.

### 2.2 `build_fts_match_expr` — safe query construction

This deserves its own function and its own attention, because `db.md` shows `book_id:1` as an in-string filter syntax for the FTS table, which means naive concatenation is an injection vector into the FTS engine's own query language (not classic SQL injection, but the same class of bug). Escape or reject FTS5 special characters from user input rather than passing them through, and construct any `book_id:` filter yourself from the *typed* `book_id: Option<i64>` parameter — never from user-typed text.

```rust
fn build_fts_match_expr(user_query: &str, book_id: Option<i64>) -> String {
    // 1. Strip/escape FTS5 special chars from user_query (", *, -, :, parentheses)
    //    or wrap terms in quotes and escape internal quotes, per current FTS5 docs.
    // 2. If book_id is Some, prefix/append a `book_id:N` term built from the
    //    integer directly — never from a substring of user_query.
    // 3. Return the composed, safe match expression.
    todo!("Implement per current SQLite FTS5 query syntax docs — verify via Context7")
}
```

### 2.3 `get_hadith_detail`

```rust
#[tauri::command]
pub fn get_hadith_detail(
    pool: tauri::State<DbPool>,
    book_id: i64,
    hadith_id: i64,
    bangla_source: BanglaSource,
) -> Result<HadithDetail, AppError> {
    // Single query per db.md's "Fetching a Specific Hadith" example,
    // LEFT JOIN-ing only the translation table matching `bangla_source`.
    // Return a typed 404-style AppError variant if book_id/hadith_id
    // combination doesn't exist, so the frontend can show "not found"
    // instead of a blank screen.
}
```

### 2.4 `list_books` (catalog)

```rust
#[tauri::command]
pub fn list_books(pool: tauri::State<DbPool>) -> Result<Vec<BookSummary>, AppError> {
    // SELECT id, title, slug, name_en, name_ar FROM books ORDER BY id;
    // This result barely ever changes at runtime — see caching note in Phase 7.
}
```

### 2.5 `get_book_hadiths` (paginated browse within a book)

```rust
#[tauri::command]
pub fn get_book_hadiths(
    pool: tauri::State<DbPool>,
    book_id: i64,
    bangla_source: BanglaSource,
    limit: i64,
    offset: i64,
) -> Result<Vec<HadithSummary>, AppError> {
    // Paginated fetch for the catalog/browse view. Always paginate —
    // some books will have thousands of hadiths.
}
```

### 2.6 `get_topics_for_subject` / `list_subjects`

Mirror the `db.md` "Fetching Topics for a Subject" example — straightforward indexed lookups, but still go through `prepare_cached` + typed params.

### 2.7 Settings commands

```rust
#[tauri::command]
pub fn get_settings(state: tauri::State<AppState>) -> AppSettings { ... }

#[tauri::command]
pub fn set_settings(
    state: tauri::State<AppState>,
    settings: AppSettings,
) -> Result<(), AppError> {
    // Persist to disk (see 6.x) and update in-memory state.
}
```

### 2.8 Error handling that survives IPC

```rust
#[derive(Debug, thiserror::Error, serde::Serialize)]
pub enum AppError {
    #[error("database error: {0}")]
    Db(String),
    #[error("hadith not found: book {book_id}, id {hadith_id}")]
    NotFound { book_id: i64, hadith_id: i64 },
    #[error("settings error: {0}")]
    Settings(String),
}
```

`thiserror` + `serde::Serialize` together mean the frontend gets a structured, typed error object over IPC instead of an opaque string — the TS side can pattern-match on it and show the right UI state.

---

<a id="phase-3"></a>
## Phase 3 — Frontend Foundation

### 3.1 Project structure

```
src/
  main.ts
  router.ts              # tiny hash-based router, no framework
  state/
    store.ts              # single source of truth, plain TS, pub/sub
  api/
    hadith.ts              # typed wrappers around invoke()
    settings.ts
  pages/
    home.ts
    book.ts
    hadith-detail.ts
    settings.ts
  components/
    search-bar.ts
    hadith-card.ts
    language-switcher.ts
    theme-switcher.ts
    source-switcher.ts
  styles/
    main.css               # Tailwind directives + custom layer
```

### 3.2 Typed `invoke()` wrappers — never call `invoke()` raw from a component

```typescript
// src/api/hadith.ts
import { invoke } from "@tauri-apps/api/core";

export interface HadithSummary {
  book_id: number;
  hadith_id: number;
  arabic_text: string;
  english_text: string | null;
  // ...mirror the Rust struct exactly
}

export type BanglaSource = "Standard" | "IslamicFoundation";

export async function searchHadiths(params: {
  query: string;
  bookId?: number;
  banglaSource: BanglaSource;
  limit: number;
  offset: number;
}): Promise<HadithSummary[]> {
  return invoke("search_hadiths", {
    query: params.query,
    bookId: params.bookId ?? null,
    banglaSource: params.banglaSource,
    limit: params.limit,
    offset: params.offset,
  });
}
```

Every Rust command gets exactly one TS wrapper like this. This is where you keep the Rust/TS field names in sync (Tauri auto-converts `snake_case` Rust args to `camelCase` JS by default in v2 — confirm this against current docs and pick one convention, don't mix).

### 3.3 State store (no framework, still centralized)

A minimal pub/sub store is enough here — you explicitly should **not** pull in React (per `AGENTS.md`), but "vanilla TS" doesn't mean "scattered global variables." One small store, one source of truth:

```typescript
// src/state/store.ts
type Listener<T> = (state: T) => void;

export function createStore<T>(initial: T) {
  let state = initial;
  const listeners = new Set<Listener<T>>();

  return {
    get: () => state,
    set: (patch: Partial<T>) => {
      state = { ...state, ...patch };
      listeners.forEach((l) => l(state));
    },
    subscribe: (fn: Listener<T>) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

export interface AppState {
  language: "en" | "bn";
  theme: "light" | "dark";
  banglaSource: "Standard" | "IslamicFoundation";
}

export const appStore = createStore<AppState>({
  language: "en",
  theme: "light",
  banglaSource: "IslamicFoundation",
});
```

Global UI controls (language switcher, theme switcher, bangla-source switcher) all read/write this store and persist through the `settings` commands from Phase 2.7 — they should be mounted once, in a persistent header/shell, not re-created per page.

### 3.4 Tailwind setup

```powershell
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
```

`tailwind.config.js` — set `content` correctly or you'll get a bloated/broken CSS build:

```javascript
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class", // needed for the theme switcher
  theme: { extend: {} },
  plugins: [],
};
```

Dark mode via the `class` strategy pairs directly with the theme switcher: toggling adds/removes `dark` on `<html>`, driven by the store.

### 3.5 RTL/font handling for Arabic + Bangla

This is easy to get wrong and expensive to fix later, so decide it now:
- Arabic text needs `dir="rtl"` scoped to the element/container showing it (not the whole page, since English/Bangla UI chrome stays LTR) and a font that actually renders Tashkeel diacritics correctly (test with real diacritic-heavy text from the DB, not lorem ipsum).
- Bangla needs a font with full Bangla glyph coverage — verify rendering early with real `bangla_source2`/`bangla_source1_if` text, not placeholder strings, since Bangla conjuncts are a common font-rendering failure point.
- Bundle fonts locally (no CDN dependency) so the offline desktop app doesn't have a network dependency for basic text rendering.

---

<a id="phase-4"></a>
## Phase 4 — Homepage (Search + Catalog)

### 4.1 Layout

- Persistent header: app name, global language switcher, theme switcher.
- Global search bar (prominent, top of page).
- Below search: default catalog view (grid/list of the 9 major books + additional collections from `books` table).
- Book filter affordance: letting search scope to "this book only" ties directly into the `book_id` param already wired in Phase 2.1 — expose it as a dropdown/chip next to the search bar, don't build a second search path for it.

### 4.2 Search UX — debounce, don't spam the backend

```typescript
// src/components/search-bar.ts
import { searchHadiths } from "../api/hadith";

const DEBOUNCE_MS = 200; // fast enough to feel live, slow enough not to flood IPC
let debounceHandle: number | undefined;
let currentRequestId = 0;

function onInput(value: string) {
  clearTimeout(debounceHandle);
  debounceHandle = window.setTimeout(async () => {
    const requestId = ++currentRequestId;
    const results = await searchHadiths({ query: value, banglaSource: currentSource(), limit: 20, offset: 0 });
    // Guard against out-of-order responses: if a newer keystroke has
    // already fired a request, discard this stale response.
    if (requestId !== currentRequestId) return;
    renderResults(results);
  }, DEBOUNCE_MS);
}
```

The **stale-response guard** (`requestId`) matters more than it looks: without it, a fast typist can see search result flicker where an older, slower response for "pra" overwrites the correct results for "prayer" if it happens to resolve later. This is a real, common bug class in debounced search UIs — don't skip it.

### 4.3 "Search by book name, number, or..." — additional improvements to suggest to the user

The prompt asks for "search by book names, number, or any other improvements" — here are concrete, low-risk additions worth proposing (confirm with the user before building, since these are scope additions, not in the original spec):

1. **Direct hadith-number jump:** if the query parses as a bare integer (optionally with a book prefix like "bukhari 52"), skip FTS entirely and go straight to `get_hadith_detail` — this is a single indexed primary-key lookup and will feel instantaneous compared to a full-text search.
2. **Narrator search:** `english_narrator` / `narrator` / `narrator_bn` are already columns in the schema — decide whether these should be included in the FTS5 index or searched separately, and surface it as a distinct search mode or a unified one (this is a real design decision, worth a Context7 check and/or asking the user which UX they want).
3. **Recent searches / recently viewed hadith** — small, local, no schema changes needed; store in the Rust-side settings/state so it survives restarts (see Phase 6), not in browser storage.
4. **Topic/subject browse as a second entry point** alongside the book catalog, using the existing `subjects`/`topics`/`subject_hadiths` tables — this is already fully supported by the schema in `db.md` and adds real navigational value for very little backend work.

### 4.4 Default catalog

```rust
// list_books() result renders as a grid.
// Each card shows: name_en / name_ar depending on language setting,
// and (if you want) a hadith count — check whether db.md's schema
// exposes a count column or whether you need a COUNT(*) query;
// if it's the latter, cache it (see Phase 7) rather than recomputing
// on every homepage load.
```

Clicking a book card routes to the book/browse page (Phase 5), paginated via `get_book_hadiths`.

---

<a id="phase-5"></a>
## Phase 5 — Hadith Reading View

### 5.1 Layout per hadith

- Arabic text block (RTL, diacritics-capable font) — always shown, per `db.md`'s description of `hadiths` as the pristine anchor text.
- English text block.
- Bangla block — content depends on **which bangla source is currently selected in Settings**:
  - `Standard` (`bangla_source2`): show `translation`, `narrator`, and — if present — `explanation` and `note`, plus the `grade_title` (styled using `grade_color` from the DB, since `db.md` explicitly calls this out as "UI styling for the grade").
  - `IslamicFoundation` (`bangla_source1_if`): show `bangla_text`, `narrator_bn`, `status_bn`, `chapter_bn`; note per `db.md` this source **generally lacks explanations** — the UI should not show an empty "Explanation" section header with nothing under it. Conditionally render the section only when the field is present and non-empty.
- Related hadiths (from `related_hadiths`) as a "See also" list — lazy-load this, don't fetch it as part of the initial hadith payload, since not every reader will click through.
- Teachings (from `teachings`) if present for this hadith — same lazy-load logic.

### 5.2 Empty/missing-field handling

Given the schema has many `Option<String>` fields (translation may be missing for a given hadith, explanation is only present for ~67% per `db.md`), the frontend must handle `null` gracefully everywhere — no "undefined" or empty-bracket artifacts in the UI. Build one small `hadith-card.ts` rendering helper that all views (search results, book browse, detail page) share, so this null-handling logic exists in exactly one place.

### 5.3 Switching bangla source mid-view

When the user changes the bangla source in Settings while a hadith is open, the currently open hadith should re-fetch with the new source (or, cheaper: fetch both sources in the detail payload once and just toggle which block is visible client-side — this is a real tradeoff between payload size and switch latency; make this call together with the user, it directly affects perceived speed of the "switch source" feature which was explicitly named in the requirements).

---

<a id="phase-6"></a>
## Phase 6 — Settings (Language, Theme, Bangla Source)

### 6.1 What's global vs. what's page-local

Per the request, **language switcher, theme switcher, and bangla-source switcher are all global** — they must be reachable from every page (persistent header/nav), and changing them anywhere immediately affects the whole app, not just the current page. Do not implement these as page-specific controls that reset on navigation.

### 6.2 Persistence — where settings live

Do **not** use browser `localStorage`/`sessionStorage` patterns here (that's a web-app habit; this is a native Tauri app, and per `AGENTS.md` the Rust backend should own state). Persist settings via Rust to a small JSON/TOML file in the app's config directory:

```rust
// src-tauri/src/state/settings.rs
use tauri::Manager;

pub fn settings_path(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    let dir = app.path().app_config_dir()?;
    std::fs::create_dir_all(&dir)?;
    Ok(dir.join("settings.json"))
}

#[derive(serde::Serialize, serde::Deserialize, Clone)]
pub struct AppSettings {
    pub language: Language,      // enum: En | Bn
    pub theme: Theme,            // enum: Light | Dark
    pub bangla_source: BanglaSource, // enum: Standard | IslamicFoundation
}
```

Load once at startup into managed state (`app.manage(Mutex::new(settings))`), write-through on every change so a crash never loses the last-set preference.

### 6.3 Language switcher — what it actually switches

Be precise about scope here, since "language switcher" is ambiguous across three different things and the plan should not conflate them:
1. **UI chrome language** (button labels, page titles, nav) — needs a small i18n string table in TS, not DB-driven.
2. **Content language shown by default** (which text block — Arabic/English/Bangla — leads on the hadith card) — this is a *display preference*, driven by the same settings store, and should not require a different DB query, since `get_hadith_detail`/`search_hadiths` already return all applicable text; the switcher just changes which block the frontend foregrounds.
3. **Bangla source** — this is a **separate, third control**, not a variant of the language switcher. Per the request ("Settings change bangla source one to another when bangla is showing"), keep this as its own explicit Settings toggle, only meaningfully visible/relevant when Bangla is the active content language — but still change-able globally at any time so it's ready when the user does switch to Bangla.

### 6.4 Theme switcher

Straightforward `class`-strategy Tailwind dark mode (Phase 3.4) driven by the same persisted settings. Apply the class on app boot *before* first paint (read settings synchronously/eagerly at startup, not after an async round-trip) to avoid a flash of the wrong theme.

---

<a id="phase-7"></a>
## Phase 7 — Performance Pass

Do this phase only after Phases 1–6 are functionally complete — don't premature-optimize past what the schema already gives you for free (it's pre-indexed, pre-`ANALYZE`d, and has FTS5 built in per `db.md`).

### 7.1 What the DB already guarantees — don't undo it

- Don't add `ORDER BY` on unindexed expressions in hot-path queries — check `db.md`'s stated indices before adding a sort order that isn't backed by a B-tree.
- Don't `SELECT *` — select only the columns each view actually renders. This matters more than it sounds for the Bangla explanation/note fields, which can be long text; don't pull them into a search-results list view that only needs a snippet.

### 7.2 Statement caching

Confirm every hot-path query (search, hadith detail, book browse) goes through `prepare_cached`, as set up in Phase 2. Verify with a quick manual check — this is the difference between "instant" and "instant after the first keystroke."

### 7.3 What to cache in Rust memory (not re-query every time)

- `list_books()` result — the `books` table changes essentially never at runtime. Cache it in managed state after first load, invalidate never (or only on explicit app restart).
- `list_subjects()` / topic hierarchy — same reasoning, same treatment.
- Consider an LRU cache (e.g. via a small `HashMap` + simple eviction, or a crate — check current best-practice via Context7 before pulling in a dependency for this) for recently viewed `HadithDetail` results, since re-visiting a hadith (e.g., via "related hadiths" links) is a common navigation pattern.

### 7.4 IPC payload discipline

- Paginate everything that can return more than ~30–50 rows. Never return "all hadiths in a book" in one call.
- Don't serialize fields the current view won't render (ties back to 7.1's `SELECT` discipline — keep the Rust struct and the SQL column list matched to what's actually needed per command, even if that means slightly different structs for "summary" vs "detail" views of the same underlying row).

### 7.5 Frontend rendering performance

- Virtualize long lists (book browse with hundreds/thousands of hadiths) — don't mount every row's DOM nodes at once. A small manual virtualization (render only visible + buffer rows, recycle on scroll) is enough; you don't need a framework for this.
- Debounce search input (Phase 4.2) — already covers the most likely source of IPC spam.
- Batch DOM writes: build the results fragment off-DOM and attach once, rather than appending row-by-row, to avoid layout thrash on large result sets.

### 7.6 Measure before declaring done

Add a lightweight timing check around `invoke()` calls during development (log round-trip ms to console) so you have real numbers, not a guess, when deciding whether Phase 7 work actually moved the needle. Remove or gate this logging behind a debug flag before shipping.

---

<a id="phase-8"></a>
## Phase 8 — Windows Packaging & Size Optimization

Per `AGENTS.md`: "Actively apply the official Tauri optimization guides to minimize the final application size." Concretely:

### 8.1 Cargo release profile

```toml
# src-tauri/Cargo.toml
[profile.release]
panic = "abort"
codegen-units = 1
lto = true
opt-level = "s"   # or "z" for even smaller — benchmark both on this app specifically
strip = true
```

`opt-level = "s"`/`"z"` trades a little runtime speed for binary size — given this app's actual hot path is SQLite queries (I/O-bound), not CPU-bound Rust computation, this tradeoff is very likely worth it here, but confirm with a real benchmark rather than assuming.

### 8.2 Webview payload

- Vite production build: confirm tree-shaking is actually eliminating unused Tailwind classes (the `content` glob from Phase 3.4 is what makes this work — double check it's not accidentally scanning `node_modules` or missing a directory, which either bloats or breaks the CSS).
- Don't bundle icon/font sets you're not using — audit whatever icon library you pick against actual usage.

### 8.3 Bundle identifier & Windows-specific config

Confirm `tauri.conf.json`'s `identifier`, Windows bundle settings (installer type — MSI vs NSIS), and code-signing setup against current v2 docs — this is exactly the kind of thing that changed shape between v1 and v2 and where stale tutorials will mislead you.

### 8.4 Windows crate usage

`AGENTS.md` mentions using "the windows crate" for backend processing. Scope this precisely: use it only where you need an actual Win32 API not already exposed by Tauri's own plugin ecosystem (e.g., certain native file-dialog behaviors, deeper OS integration). Do **not** reach for raw `windows` crate calls for things Tauri already provides cross-platform (path resolution, dialogs, notifications) — that would violate the "keep frontend thin, use the framework properly" spirit of the stack choice, just inverted into over-using a lower-level dependency instead. If you're not sure whether a given need justifies dropping to the `windows` crate directly vs. an existing Tauri plugin, that's a Context7 moment.

---

<a id="testing-checklist"></a>
## Testing Checklist (before calling any phase "done")

- [ ] Search returns correct results for English-only, Bangla-only, and mixed queries.
- [ ] Search with a `book_id` filter actually restricts results (test against a query you know exists in one book but not another).
- [ ] FTS5 special characters typed by a user (`"`, `*`, `:`, parentheses) do not crash the query or return wrong results — test these explicitly, don't assume the escaping works.
- [ ] Direct hadith-number lookup (if implemented per 4.3.1) returns instantly and matches the FTS-path result for the same hadith.
- [ ] Switching bangla source (Standard ↔ Islamic Foundation) while a hadith detail view is open updates the visible Bangla content correctly, with no flash of stale data.
- [ ] A hadith with **no** `explanation`/`note` (the ~33% case per `db.md`) renders cleanly with no empty section headers.
- [ ] Theme switch applies instantly, persists across app restart, and there's no flash-of-wrong-theme on launch.
- [ ] Language switch updates UI chrome immediately and persists across restart.
- [ ] Catalog/book browse pagination works at the boundaries (first page, last page, a book with very few hadiths, a book with many).
- [ ] App launches and queries succeed from a clean install location (not just your dev machine's existing file paths) — this specifically catches hardcoded-path bugs from Phase 0.4.
- [ ] Release build (Phase 8 profile) still passes all of the above — a size/opt-level change should never be assumed safe without a full re-test pass.

---

<a id="common-pitfalls"></a>
## Common Pitfalls (things that will bite you specifically on this project)

1. **Treating `db.md`'s example SQL as copy-paste-ready for every case.** The examples are illustrative starting points — e.g. the search example only shows the Islamic Foundation join; you'll need an equivalent for the Standard source, and you'll need to actually build the `MATCH` string safely rather than inlining `'prayer OR সালাত'` literally as shown.
2. **Re-opening the SQLite connection per query.** This alone can be the difference between a search that feels instant and one that feels laggy, independent of anything else in this plan.
3. **Mixing v1 and v2 Tauri patterns.** Command registration, the `invoke` API shape, plugin APIs, and the `path` API all changed between v1 and v2. When in doubt, check current docs — don't pattern-match off memory or an old tutorial.
4. **Doing filtering/sorting/pagination in TypeScript "just this once."** It compounds. Keep the Rust/TS boundary exactly where `AGENTS.md` draws it, every time, even for small stuff.
5. **Assuming every hadith has every field populated.** `db.md` is explicit that explanations exist for "over 67%" of hadiths in the Standard Bangla source and that the Islamic Foundation source "generally lacks" them — build the null-safe rendering path from the start (Phase 5.2), not as a patch after a real user hits the missing-field case.
6. **Hardcoding the DB file path.** Breaks the moment the app is installed anywhere other than your dev machine. Always resolve via Tauri's path/resource API (Phase 0.4).
7. **Skipping the Context7 check because a decision "feels obvious."** The rule in `AGENTS.md` specifically calls out "slight hesitation" as the trigger — if you're pattern-matching from a blog post or from memory rather than confirming against current docs, that's the moment to check, not after you've already written the code.
