# Unified Hadith Database (`unified_hadith.sqlite`)

## Overview
The `unified_hadith.sqlite` database is the ultimate, highly-normalized, multi-source compilation of Hadiths. It combines pristine Arabic and English text from standard JSON repositories with deep, rich metadata (teachings, related hadiths, explanations) from a pre-existing Bangla SQLite database, along with publisher-specific authentic translations (such as the Islamic Foundation).

By strictly using the serial number (`hadith_no` / `hadith_id`) and the Book ID as the immutable anchor, this database flawlessly links multiple languages and metadata sources without data duplication or loss of relational integrity.

---

## Performance Optimizations
This database is heavily optimized for lightning-fast reads in desktop/mobile apps (like Tauri).
- **FTS5 Search Index:** A contentless virtual table `hadiths_search` is built for instant, sub-millisecond search across English and both Bangla translations, without duplicating the raw text and blowing up the file size.
- **B-Tree Indices:** All foreign keys and standard join columns are fully indexed.
- **Compacted & Analyzed:** The database has been `VACUUM`ed to defragment space and `ANALYZE`d to build query execution statistics for SQLite's query planner.

---

## Core Principles
1. **Immutable Anchors:** The composite primary key `(book_id, hadith_id)` guarantees perfect alignment across all 3 original data sources.
2. **Preservation of Normalization:** All advanced tables (`teachings`, `related_hadiths`, `subjects`, `topics`) are preserved exactly as they were in the rich metadata source.
3. **Language Isolation:** Bangla translations from different publishers (Standard vs. Islamic Foundation) are kept in completely isolated tables (`bangla_source2` and `bangla_source1_if`).

---

## Schema Documentation

### 1. `books`
The central registry of books. Contains the 9 major collections + additional collections available in the Bangla sources.
- `id` (INTEGER PRIMARY KEY)
- `title` (TEXT): The standard title.
- `slug` (TEXT): URL-friendly identifier (e.g., `bukhari`).
- `name_en` (TEXT), `name_ar` (TEXT): Standardized English/Arabic names.
- `intro_en` (TEXT), `intro_ar` (TEXT): English and Arabic introductions to the book.

### 2. `hadiths` (The Immutable Core)
This table acts as the unified anchor for every hadith and holds the universally standard Arabic (with full Tashkeel diacritics) and English texts.
- `book_id` (INTEGER)
- `hadith_id` (INTEGER): The serial number of the hadith.
- `arabic_text` (TEXT): Pristine Arabic with full diacritics.
- `english_text` (TEXT): Standard English translation.
- `english_narrator` (TEXT): Narrator in English.
- *Primary Key:* `(book_id, hadith_id)`

---

## Translation & Metadata Tables

### 3. `bangla_source2` (Standard Bangla Metadata)
This table holds the incredibly rich, standard Bangla translations, including extensive explanations and notes present for over 67% of the hadiths.
- `book_id` (INTEGER)
- `hadith_id` (INTEGER)
- `translation` (TEXT)
- `narrator` (TEXT)
- `explanation` (TEXT): Detailed commentary and explanation.
- `note` (TEXT): Additional context.
- `grade_title` (TEXT): Authentication grade (e.g., Sahih).
- `grade_color` (TEXT): UI styling for the grade.
- *Foreign Key:* `(book_id, hadith_id)` references `hadiths`

### 4. `bangla_source1_if` (Islamic Foundation Translations)
This table holds the specific, highly authentic Islamic Foundation translations. Note that while this source provides excellent chapter structures and authentic text, it generally lacks extended explanations or lessons.
- `book_id` (INTEGER)
- `hadith_id` (INTEGER)
- `chapter_bn` (TEXT): The flat string chapter name from the IF publication.
- `chapter_ar` (TEXT), `chapter_en` (TEXT)
- `bangla_text` (TEXT)
- `narrator_bn` (TEXT)
- `status_bn` (TEXT): Authentication grade.
- `note` (TEXT)
- *Foreign Key:* `(book_id, hadith_id)` references `hadiths`

---

## Advanced Relational Tables
These tables were preserved verbatim to maintain the rich inter-connectivity of the hadiths.

- **`teachings`:** Contains over 134,000 distinct teachings extracted from specific hadiths. Mapped via `(book_id, hadith_id)`.
- **`related_hadiths`:** Contains over 96,000 relational mappings showing which hadiths corroborate or relate to each other.
- **`subjects` & `topics` & `subject_hadiths`:** A 3-tier hierarchical tagging system grouping hadiths into specific Islamic topics (e.g., Prayer, Zakat).
- **`chapters` & `sections`:** Formal, relational chapter hierarchies.

---

## Usage Guide for Developers (Tauri / Frontend)

### Searching (FTS5)
To perform lightning-fast searches on any word in English or Bangla, query the `hadiths_search` virtual table. Because it is contentless, you extract the `book_id` and `hadith_id`, then join to the core tables.

**Example Query (Search for 'prayer' in English OR 'সালাত' in Bangla):**
```sql
SELECT 
    h.book_id,
    h.hadith_id,
    h.arabic_text,
    h.english_text,
    b_if.bangla_text
FROM hadiths_search s
JOIN hadiths h ON s.rowid = h.rowid
LEFT JOIN bangla_source1_if b_if ON h.book_id = b_if.book_id AND h.hadith_id = b_if.hadith_id
WHERE hadiths_search MATCH 'prayer OR সালাত'
ORDER BY rank;
```
*(You can also use `book_id:1` inside the `MATCH` string to filter by specific books!).*

### Fetching a Specific Hadith
When querying for a Hadith to display to the user, `LEFT JOIN` the specific translation table the user has selected in their app settings.

**Example Query (Fetching Bukhari 1 with Islamic Foundation Translation):**
```sql
SELECT 
    h.arabic_text, 
    h.english_text, 
    b_if.bangla_text,
    b_if.chapter_bn,
    b_if.status_bn
FROM hadiths h
LEFT JOIN bangla_source1_if b_if 
    ON h.book_id = b_if.book_id AND h.hadith_id = b_if.hadith_id
WHERE h.book_id = 1 AND h.hadith_id = 1;
```

**Example Query (Fetching Topics for a Subject):**
```sql
SELECT t.title, t.hadith_count 
FROM topics t
WHERE t.subject_id = 5;
```
