use crate::db::models::{load_all, Book, Chapter, Hadith};
use crate::db::pool::DbPool;
use crate::error::AppError;
use rusqlite::Connection;
use tauri::State;

#[tauri::command]
pub fn list_books(pool: State<DbPool>) -> Result<Vec<Book>, AppError> {
    books(&*pool.get()?)
}

pub fn books(conn: &Connection) -> Result<Vec<Book>, AppError> {
    let mut stmt = conn.prepare_cached(
        "SELECT id, name_bn, name_en, name_ar, (SELECT count(*) FROM hadiths WHERE book_id = books.id)
         FROM books ORDER BY position",
    )?;
    let books = stmt.query_map([], |row| {
        Ok(Book {
            id: row.get(0)?,
            name_bn: row.get(1)?,
            name_en: row.get(2)?,
            name_ar: row.get(3)?,
            hadith_count: row.get(4)?,
        })
    })?;
    Ok(books.collect::<Result<_, _>>()?)
}

#[tauri::command]
pub fn get_book_chapters(pool: State<DbPool>, book_id: String) -> Result<Vec<Chapter>, AppError> {
    chapters(&*pool.get()?, &book_id)
}

fn chapters(conn: &Connection, book_id: &str) -> Result<Vec<Chapter>, AppError> {
    let mut stmt = conn.prepare_cached(
        "SELECT g.chapter, c.name_bn, c.name_en, a.number, z.number, g.total
         FROM (SELECT chapter, min(rowid) AS first, max(rowid) AS last, count(*) AS total
               FROM hadiths WHERE book_id = ?1 GROUP BY chapter) g
         JOIN hadiths a ON a.rowid = g.first
         JOIN hadiths z ON z.rowid = g.last
         LEFT JOIN chapters c ON c.book_id = ?1 AND c.number = g.chapter
         ORDER BY g.first",
    )?;
    let chapters = stmt.query_map([book_id], |row| {
        Ok(Chapter {
            number: row.get(0)?,
            name_bn: row.get(1)?,
            name_en: row.get(2)?,
            first: row.get(3)?,
            last: row.get(4)?,
            hadith_count: row.get(5)?,
        })
    })?;
    Ok(chapters.collect::<Result<_, _>>()?)
}

#[tauri::command]
pub fn get_chapter_hadiths(
    pool: State<DbPool>,
    book_id: String,
    chapter: Option<i64>,
    limit: u32,
    offset: u32,
) -> Result<Vec<Hadith>, AppError> {
    chapter_hadiths(&*pool.get()?, &book_id, chapter, limit, offset)
}

fn chapter_hadiths(
    conn: &Connection,
    book_id: &str,
    chapter: Option<i64>,
    limit: u32,
    offset: u32,
) -> Result<Vec<Hadith>, AppError> {
    load_all(
        conn,
        "SELECT rowid FROM hadiths WHERE book_id = ? AND chapter IS ? ORDER BY rowid LIMIT ? OFFSET ?",
        (book_id, chapter, limit.min(100), offset),
    )
}

/// Suggestions for the grade filter
#[tauri::command]
pub fn list_grades(pool: State<DbPool>) -> Result<Vec<String>, AppError> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare_cached(
        "SELECT grade FROM islamic_foundation WHERE grade <> '' GROUP BY grade ORDER BY count(*) DESC LIMIT 20",
    )?;
    let grades = stmt.query_map([], |row| row.get(0))?;
    Ok(grades.collect::<Result<_, _>>()?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db_setup::tests::pool;

    #[test]
    fn every_book_opens() {
        let conn = pool().get().unwrap();
        for (book, total) in [("bukhari", 7583), ("muslim", 7398), ("daraqutni", 1543)] {
            let chapters = chapters(&conn, book).unwrap();
            assert_eq!(chapters.iter().map(|c| c.hadith_count).sum::<i64>(), total);
            let first = chapter_hadiths(&conn, book, chapters[0].number, 20, 0).unwrap();
            assert_eq!(first[0].number, chapters[0].first);
        }
        // Without chapters, and only in Bangla
        let page = chapter_hadiths(&conn, "daraqutni", None, 20, 40).unwrap();
        assert_eq!(page.len(), 20);
        assert!(page[0].arabic.is_none() && page[0].bangla.is_some());
        assert!(page[0].link.contains("/daraqutni/part-2#daraqutni-"));
    }
}
