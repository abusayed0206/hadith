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
