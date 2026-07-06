import { listBooks, getDistinctStatuses, getBookName, getBookHadithIds, BookSummary } from "../api/catalog";
import { searchHadiths, SearchResult } from "../api/hadith";
import { router } from "../router";
import { appStore } from "../state/store";
import { t, formatNumber } from "../i18n";

export async function renderHome(container: HTMLElement) {
  const state = appStore.get();
  const s = t(state.ui_language);
  const isBn = state.ui_language === "Bn";

  container.innerHTML = `
    <div class="container" style="padding-top: var(--space-8); padding-bottom: var(--space-12);">
      <!-- Advanced Search -->
      <div class="glass-strong" style="border-radius: var(--radius); padding: var(--space-6); margin-bottom: var(--space-8); border: 1px solid var(--color-border);">
        <form id="adv-search-form" style="display: flex; flex-direction: column; gap: var(--space-4);">
          <input type="text" id="s-query" class="input" placeholder="${s.queryPlaceholder}" />
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: var(--space-3);">
            <select id="s-book" class="input"><option value="">${s.allBooks}</option></select>
            <input type="text" id="s-narrator" class="input" placeholder="${s.narratorPH}" />
            <input type="text" id="s-status" class="input" placeholder="${s.statusPH}" list="status-list" />
            <input type="text" id="s-chapter" class="input" placeholder="${s.chapterPH}" />
            <datalist id="status-list"></datalist>
          </div>
          <div style="display: flex; justify-content: flex-end;">
            <button type="submit" class="btn btn-gold" style="min-width: 120px;">${s.searchBtn}</button>
          </div>
        </form>
      </div>

      <!-- Jump to Hadith -->
      <div class="glass-strong" style="border-radius: var(--radius); padding: var(--space-6); margin-bottom: var(--space-8); border: 1px solid var(--color-border);">
        <div style="display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3);">
          <label for="jump-book" class="${isBn ? 'font-bengali' : ''}" style="font-weight: 600; color: var(--color-gold); white-space: nowrap;">${s.jumpToHadith}</label>
          <select id="jump-book" class="input" style="min-width: 160px; flex: 1;"><option value="">${s.allBooks}</option></select>
          <input type="text" id="jump-hadith-id" class="input" placeholder="${s.hadithNumberPH}" list="jump-hadith-list" style="min-width: 140px; flex: 1;" />
          <datalist id="jump-hadith-list"></datalist>
          <button id="jump-go-btn" type="button" class="btn btn-gold" style="min-width: 80px;">${s.goBtn}</button>
        </div>
      </div>

      <!-- Search Results (hidden by default) -->
      <div id="search-results-section" style="display: none; margin-bottom: var(--space-8);">
        <h2 class="section-heading font-bengali">${s.searchResults}</h2>
        <div id="search-results-list" style="display: flex; flex-direction: column; gap: var(--space-4);"></div>
      </div>

      <!-- Book Catalog -->
      <div>
        <h2 class="section-heading font-bengali">${s.booksHeading}</h2>
        <div id="books-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: var(--space-4);">
          <p style="color: var(--color-text-muted);">${s.loading}</p>
        </div>
      </div>
    </div>
  `;

  // ── Element refs ────────────────────────────────────────────────────────────
  const form        = container.querySelector<HTMLFormElement>("#adv-search-form")!;
  const resultsSection = container.querySelector<HTMLElement>("#search-results-section")!;
  const resultsList = container.querySelector<HTMLElement>("#search-results-list")!;
  const booksGrid   = container.querySelector<HTMLElement>("#books-grid")!;
  const bookSelect  = container.querySelector<HTMLSelectElement>("#s-book")!;
  const jumpBook    = container.querySelector<HTMLSelectElement>("#jump-book")!;
  const jumpHadithId = container.querySelector<HTMLInputElement>("#jump-hadith-id")!;
  const jumpGoBtn   = container.querySelector<HTMLButtonElement>("#jump-go-btn")!;

  // ── Jump to Hadith ──────────────────────────────────────────────────────────
  jumpBook.addEventListener("change", async () => {
    const bookId = jumpBook.value ? parseInt(jumpBook.value, 10) : 0;
    const datalist = container.querySelector<HTMLDataListElement>("#jump-hadith-list");
    if (!datalist) return;
    if (!bookId) {
      datalist.innerHTML = "";
      return;
    }
    try {
      const ids = await getBookHadithIds(bookId);
      datalist.innerHTML = ids.map(id => `<option value="${id}">`).join("");
    } catch {}
  });

  jumpGoBtn.addEventListener("click", () => {
    const bookId = jumpBook.value ? parseInt(jumpBook.value, 10) : undefined;
    const hadithId = jumpHadithId.value ? parseInt(jumpHadithId.value, 10) : undefined;

    if (bookId !== undefined && hadithId !== undefined) {
      router.navigate("/hadith", { bookId: bookId.toString(), hadithId: hadithId.toString() });
    }
  });

  // ── Search result cards ─────────────────────────────────────────────────────
  const renderResultCards = (results: SearchResult[]) => {
    if (!results.length) {
      resultsList.innerHTML = `<p style="color: var(--color-text-muted);">${s.noResults}</p>`;
      return;
    }
    resultsList.innerHTML = results.map(r => `
      <div class="glass-strong card-hover" data-book-id="${r.book_id}" data-hadith-id="${r.hadith_id}">
        ${r.arabic_text ? `<p class="font-arabic" style="font-size:1.35rem; text-align:right; line-height:2.2; margin-bottom:var(--space-3);">${r.arabic_text}</p>` : ""}
        ${r.bangla_text ? `<p class="font-bengali-body" style="color:var(--color-text); font-size:1rem; line-height:1.8; margin-bottom:var(--space-2);">${r.bangla_text.substring(0, 160)}…</p>` : ""}
        ${r.english_text && !r.bangla_text ? `<p style="color:var(--color-text-muted); font-size:1rem; line-height:1.7;">${r.english_text.substring(0, 160)}…</p>` : ""}
        <div style="margin-top:var(--space-3); font-size:0.85rem; color:var(--color-gold); font-weight:bold; text-transform:uppercase; letter-spacing:1px;">
          ${getBookName(r.book_id, state.ui_language)} · ${s.hadith} ${formatNumber(r.hadith_id, state.ui_language)}
        </div>
      </div>
    `).join("");

    resultsList.querySelectorAll<HTMLElement>("div[data-book-id]").forEach(el => {
      el.addEventListener("click", () => {
        router.navigate("/hadith", { bookId: el.dataset.bookId!, hadithId: el.dataset.hadithId! });
      });
    });
  };

  // ── Search form submit ──────────────────────────────────────────────────────
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const query    = (form.querySelector<HTMLInputElement>("#s-query")!).value.trim();
    const book_id  = bookSelect.value ? parseInt(bookSelect.value, 10) : undefined;
    const narrator = (form.querySelector<HTMLInputElement>("#s-narrator")!).value.trim() || undefined;
    const status   = (form.querySelector<HTMLInputElement>("#s-status")!).value.trim()   || undefined;
    const chapter  = (form.querySelector<HTMLInputElement>("#s-chapter")!).value.trim()  || undefined;

    resultsSection.style.display = "block";
    resultsList.innerHTML = `<p style="color:var(--color-text-muted);">${s.searching}</p>`;

    try {
      const results = await searchHadiths({ query, book_id, narrator, status, chapter });
      renderResultCards(results);
    } catch {
      resultsList.innerHTML = `<p style="color:var(--color-error);">${s.searchError}</p>`;
    }
  });

  // ── Book catalog ────────────────────────────────────────────────────────────
  try {
    const books = await listBooks();

    // Populate book select dropdowns (all books regardless of language)
    books.forEach(b => {
      const label = isBn ? (b.title || b.name_en) : (b.name_en || b.title);

      const opt = document.createElement("option");
      opt.value = b.id.toString();
      opt.textContent = label;
      bookSelect.appendChild(opt);

      const jumpOpt = document.createElement("option");
      jumpOpt.value = b.id.toString();
      jumpOpt.textContent = label;
      jumpBook.appendChild(jumpOpt);
    });

    // Populate status autocomplete suggestions
    const statuses = await getDistinctStatuses();
    const statusList = container.querySelector<HTMLDataListElement>("#status-list");
    if (statusList) {
      statusList.innerHTML = statuses.map(st => `<option value="${st}">`).join("");
    }

    // Filter books by availability for the current UI language
    const visible = filterBooksByLanguage(books, isBn);

    if (!visible.length) {
      booksGrid.innerHTML = `<p style="color:var(--color-text-muted);">${s.noHadiths}</p>`;
      return;
    }

    booksGrid.innerHTML = visible.map(b => {
      const title    = isBn ? (b.title || b.name_en) : (b.name_en || b.title);
      const subtitle = isBn
        ? buildBnSubtitle(b)
        : (b.name_ar || "");

      return `
        <div class="glass-strong card-hover" style="display:flex; flex-direction:column; gap:var(--space-2); height:100%;"
             data-book-id="${b.id}">
          <h3 class="${isBn ? 'font-bengali' : ''}"
              style="font-size:1.15rem; font-weight:700; color:var(--color-text); line-height:1.4;">
            ${title}
          </h3>
          ${subtitle ? `<p class="font-arabic" style="font-size:1rem; color:var(--color-text-muted); line-height:1.5;">${subtitle}</p>` : ""}
          ${renderAvailabilityBadges(b, isBn)}
        </div>
      `;
    }).join("");

    booksGrid.querySelectorAll<HTMLElement>("div[data-book-id]").forEach(el => {
      el.addEventListener("click", () => router.navigate("/book", { id: el.dataset.bookId! }));
    });

  } catch (err: any) {
    console.error(err);
    booksGrid.innerHTML = `<p style="color:var(--color-error);">${s.loadBooksError} (${err})</p>`;
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** When UI is Bangla: all books in the DB have IF data. When English: filter by has_english. */
function filterBooksByLanguage(books: BookSummary[], isBn: boolean): BookSummary[] {
  if (isBn) {
    return books.filter(b => b.has_bangla_if);
  }
  return books.filter(b => b.has_english);
}

function buildBnSubtitle(b: BookSummary): string {
  return b.name_ar || "";
}

function renderAvailabilityBadges(b: BookSummary, isBn: boolean): string {
  const style = `display:inline-block; font-size:0.7rem; padding:var(--space-1) var(--space-3); border-radius:var(--radius-full);
                 border:1px solid; margin-top:var(--space-1); margin-right:var(--space-1);`;

  if (isBn && b.has_bangla_if) {
    return `<div style="margin-top:var(--space-1);">
      <span style="${style} color:var(--color-gold); border-color:var(--color-border-gold);">${isBn ? "ইসলামিক ফাউন্ডেশন" : "IF"}</span>
    </div>`;
  }
  if (!isBn && b.has_english) {
    return `<div style="margin-top:var(--space-1);">
      <span style="${style} color:var(--color-gold); border-color:var(--color-border-gold);">English</span>
    </div>`;
  }
  return "";
}
