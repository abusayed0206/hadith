use tauri::State;
use crate::db::pool::DbPool;
use crate::db::models::{BookSummary, SearchResult, ChapterIndex};
use crate::error::AppError;
use crate::state::settings::AppState;

/// List all books — only Islamic Foundation–backed books remain after DB redesign.
#[tauri::command]
pub fn list_books(pool: State<DbPool>, state: State<AppState>) -> Result<Vec<BookSummary>, AppError> {
    if let Some(books) = state.books_cache.lock().unwrap().as_ref() {
        return Ok(books.clone());
    }

    let conn = pool.get()?;
    let sql = "SELECT \
        b.id, b.title, b.slug, b.name_en, b.name_ar, \
        1 as has_bangla_if, \
        CASE WHEN EXISTS (SELECT 1 FROM hadiths h WHERE h.book_id = b.id AND h.english_text IS NOT NULL LIMIT 1) THEN 1 ELSE 0 END as has_english \
        FROM books b ORDER BY b.id";
    let mut stmt = conn.prepare_cached(sql)?;
    let rows = stmt.query_map([], |row| {
        Ok(BookSummary {
            id:            row.get(0)?,
            title:         row.get::<_, Option<String>>(1)?.unwrap_or_default(),
            slug:          row.get::<_, Option<String>>(2)?.unwrap_or_default(),
            name_en:       row.get::<_, Option<String>>(3)?.unwrap_or_default(),
            name_ar:       row.get::<_, Option<String>>(4)?.unwrap_or_default(),
            has_bangla_if: true, // all books in DB now have IF data
            has_english:   row.get::<_, i64>(6).map(|v| v != 0).unwrap_or(false),
        })
    })?;

    let books = rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)?;
    *state.books_cache.lock().unwrap() = Some(books.clone());
    Ok(books)
}

/// Get hadiths for a book — always uses bangla_source1_if (only source remaining).
#[tauri::command]
pub fn get_book_hadiths(
    pool: State<DbPool>,
    book_id: i64,
    _bangla_source: serde_json::Value, // accepted for IPC compat, always IF now
    limit: i64,
    offset: i64,
) -> Result<Vec<SearchResult>, AppError> {
    let conn = pool.get()?;
    let sql = "SELECT h.book_id, h.hadith_id, h.arabic_text, h.english_text, b.bangla_text, \
               b.chapter_bn, b.chapter_ar, b.chapter_en, b.status_bn, b.narrator_bn, b.note \
               FROM hadiths h \
               LEFT JOIN bangla_source1_if b ON h.book_id = b.book_id AND h.hadith_id = b.hadith_id \
               WHERE h.book_id = ? ORDER BY h.hadith_id LIMIT ? OFFSET ?";

    let mut stmt = conn.prepare_cached(sql)?;
    let rows = stmt.query_map(rusqlite::params![book_id, limit, offset], |row| {
        Ok(SearchResult {
            book_id:      row.get(0)?,
            hadith_id:    row.get(1)?,
            arabic_text:  row.get(2)?,
            english_text: row.get(3)?,
            bangla_text:  row.get(4)?,
            chapter_bn:   row.get(5)?,
            chapter_ar:   row.get(6)?,
            chapter_en:   row.get(7)?,
            status_bn:    row.get(8)?,
            narrator_bn:  row.get(9)?,
            note:         row.get(10)?,
        })
    })?;

    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}

#[derive(serde::Serialize, Clone)]
pub struct Subject {
    pub id: i64,
    pub title: String,
}

#[derive(serde::Serialize, Clone)]
pub struct Topic {
    pub title: String,
    pub hadith_count: i64,
}

#[tauri::command]
pub fn list_subjects(pool: State<DbPool>, state: State<AppState>) -> Result<Vec<Subject>, AppError> {
    if let Some(subjects) = state.subjects_cache.lock().unwrap().as_ref() {
        return Ok(subjects.clone());
    }

    let conn = pool.get()?;
    let sql = "SELECT id, title FROM subjects ORDER BY id";
    let mut stmt = conn.prepare_cached(sql)?;
    let rows = stmt.query_map([], |row| {
        Ok(Subject {
            id:    row.get(0)?,
            title: row.get::<_, Option<String>>(1)?.unwrap_or_default(),
        })
    })?;

    let subjects = rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)?;
    *state.subjects_cache.lock().unwrap() = Some(subjects.clone());
    Ok(subjects)
}

#[tauri::command]
pub fn get_topics_for_subject(pool: State<DbPool>, subject_id: i64) -> Result<Vec<Topic>, AppError> {
    let conn = pool.get()?;
    let sql = "SELECT title, hadith_count FROM topics WHERE subject_id = ?";
    let mut stmt = conn.prepare_cached(sql)?;
    let rows = stmt.query_map([subject_id], |row| {
        Ok(Topic {
            title:        row.get(0)?,
            hadith_count: row.get(1)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}

/// Get chapter index for a book — distinct chapters with hadith range and count
#[tauri::command]
pub fn get_book_chapters(
    pool: State<DbPool>,
    book_id: i64,
) -> Result<Vec<ChapterIndex>, AppError> {
    let conn = pool.get()?;
    let sql = "SELECT chapter_bn, chapter_ar, chapter_en, hadith_start, hadith_end, hadith_count \
               FROM book_chapter_index \
               WHERE book_id = ? ORDER BY hadith_start";
    let mut stmt = conn.prepare_cached(sql)?;
    let rows = stmt.query_map(rusqlite::params![book_id], |row| {
        Ok(ChapterIndex {
            chapter_bn:   row.get(0)?,
            chapter_ar:   row.get(1)?,
            chapter_en:   row.get(2)?,
            hadith_start: row.get(3)?,
            hadith_end:   row.get(4)?,
            hadith_count: row.get(5)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}

/// Get all hadiths for a specific chapter in a book (full text, paginated)
#[tauri::command]
pub fn get_chapter_hadiths(
    pool: State<DbPool>,
    book_id: i64,
    chapter_bn: String,
    limit: i64,
    offset: i64,
) -> Result<Vec<SearchResult>, AppError> {
    let conn = pool.get()?;
    let sql = "SELECT h.book_id, h.hadith_id, h.arabic_text, h.english_text, b.bangla_text, \
               b.chapter_bn, b.chapter_ar, b.chapter_en, b.status_bn, b.narrator_bn, b.note \
               FROM hadiths h \
               JOIN bangla_source1_if b ON h.book_id = b.book_id AND h.hadith_id = b.hadith_id \
               WHERE h.book_id = ? AND b.chapter_bn = ? ORDER BY h.hadith_id LIMIT ? OFFSET ?";
    let mut stmt = conn.prepare_cached(sql)?;
    let rows = stmt.query_map(rusqlite::params![book_id, chapter_bn, limit, offset], |row| {
        Ok(SearchResult {
            book_id:      row.get(0)?,
            hadith_id:    row.get(1)?,
            arabic_text:  row.get(2)?,
            english_text: row.get(3)?,
            bangla_text:  row.get(4)?,
            chapter_bn:   row.get(5)?,
            chapter_ar:   row.get(6)?,
            chapter_en:   row.get(7)?,
            status_bn:    row.get(8)?,
            narrator_bn:  row.get(9)?,
            note:         row.get(10)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}

/// Get all distinct status (grade) values from IF data
#[tauri::command]
pub fn get_distinct_statuses(pool: State<DbPool>) -> Result<Vec<String>, AppError> {
    let conn = pool.get()?;
    let sql = "SELECT DISTINCT status_bn FROM bangla_source1_if \
               WHERE status_bn IS NOT NULL AND status_bn != '' ORDER BY status_bn";
    let mut stmt = conn.prepare_cached(sql)?;
    let rows = stmt.query_map([], |row| {
        Ok(row.get::<_, String>(0)?)
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}

/// Get all hadith IDs for a book (for jump-to-hadith combobox)
#[tauri::command]
pub fn get_book_hadith_ids(pool: State<DbPool>, book_id: i64) -> Result<Vec<i64>, AppError> {
    let conn = pool.get()?;
    let sql = "SELECT hadith_id FROM hadiths WHERE book_id = ? ORDER BY hadith_id";
    let mut stmt = conn.prepare_cached(sql)?;
    let rows = stmt.query_map(rusqlite::params![book_id], |row| {
        Ok(row.get::<_, i64>(0)?)
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}
