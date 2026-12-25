use crate::db::models::{load_one, Hadith};
use crate::db::pool::DbPool;
use crate::error::AppError;
use rusqlite::Connection;
use tauri::State;

#[tauri::command]
pub fn get_hadith(
    pool: State<DbPool>,
    book_id: String,
    number: String,
) -> Result<Hadith, AppError> {
    find(&*pool.get()?, book_id, number)
}

/// The IDs of the hadiths before and after this one in the same book
#[tauri::command]
pub fn get_around(
    pool: State<DbPool>,
    id: String,
) -> Result<(Option<String>, Option<String>), AppError> {
    around(&*pool.get()?, &id)
}

/// A book has no gaps in its rowids (tested below), so the neighbours are one row away.
fn around(conn: &Connection, id: &str) -> Result<(Option<String>, Option<String>), AppError> {
    Ok(conn
        .prepare_cached(
            "SELECT a.id, z.id FROM hadiths h
             LEFT JOIN hadiths a ON a.rowid = h.rowid - 1 AND a.book_id = h.book_id
             LEFT JOIN hadiths z ON z.rowid = h.rowid + 1 AND z.book_id = h.book_id
             WHERE h.id = ?1",
        )?
        .query_row([id], |row| Ok((row.get(0)?, row.get(1)?)))?)
}

/// By its own number, or else by the number that people cite. Bangla digits work too.
fn find(conn: &Connection, book_id: String, number: String) -> Result<Hadith, AppError> {
    let digits: String = number
        .trim()
        .chars()
        .map(|c| match c {
            '০'..='৯' => char::from(b'0' + (c as u32 - '০' as u32) as u8),
            other => other,
        })
        .collect();
    let found = if digits.chars().all(|c| c.is_ascii_digit() || c == '.') {
        load_one(
            conn,
            "SELECT rowid FROM hadiths
             WHERE book_id = ?1 AND (number = ?2 OR cited_as = ?2 OR cited_as LIKE ?2 || '.%')
             ORDER BY number = ?2 DESC, rowid LIMIT 1",
            (&book_id, &digits),
        )?
    } else {
        None
    };
    found.ok_or(AppError::NotFound { book_id, number })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db_setup::tests::pool;

    #[test]
    fn finds_by_number() {
        let conn = pool().get().unwrap();
        let find = |book: &str, number: &str| find(&conn, book.into(), number.into());
        let first = find("bukhari", "১").unwrap();
        assert_eq!(first.link, "https://hadith.sayed.app/bukhari/1#bukhari-1");
        let second = first.islamic_foundation.unwrap();
        assert!(second.text.is_some() && first.bangla != second.text);
        assert_eq!(find("bukhari", " 402.2 ").unwrap().id, "bukhari-402.2");
        assert_eq!(find("muslim", "1000").unwrap().cited_as.unwrap(), "445.02");
        for wrong in ["", "99999", "1%", "' OR 1=1"] {
            assert!(find("bukhari", wrong).is_err(), "{wrong}");
        }
    }

    #[test]
    fn neighbours_stay_in_the_book() {
        let conn = pool().get().unwrap();
        let gaps = "SELECT count(*) FROM (SELECT max(rowid) - min(rowid) + 1 - count(*) AS gap
                    FROM hadiths GROUP BY book_id) WHERE gap <> 0";
        assert_eq!(conn.query_row(gaps, [], |row| row.get::<_, i64>(0)), Ok(0));
        assert_eq!(
            around(&conn, "bukhari-1").unwrap(),
            (None, Some("bukhari-2".into()))
        );
        let (before, after) = around(&conn, "bukhari-402.2").unwrap();
        assert_eq!(before.unwrap(), "bukhari-402");
        assert_eq!(after.unwrap(), "bukhari-403");
        let last = "SELECT id FROM hadiths WHERE book_id = 'bukhari' ORDER BY rowid DESC LIMIT 1";
        let last: String = conn.query_row(last, [], |row| row.get(0)).unwrap();
        assert!(around(&conn, &last).unwrap().1.is_none());
    }

    #[test]
    fn a_missing_text_comes_with_a_note() {
        let conn = pool().get().unwrap();
        let rowid = "SELECT rowid FROM hadiths WHERE bangla IS NULL AND rowid IN
                     (SELECT hadith FROM islamic_foundation) LIMIT 1";
        let hadith = load_one(&conn, rowid, []).unwrap().unwrap();
        assert!(hadith.islamic_foundation.unwrap().text.is_some());
        assert!(hadith
            .notes
            .to_string()
            .contains("ইসলামিক ফাউন্ডেশনের অনুবাদ দেখানো হচ্ছে"));
    }
}
