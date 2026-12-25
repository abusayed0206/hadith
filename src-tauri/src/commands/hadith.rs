use crate::db::keys::query_key;
use crate::db::models::{load_all, load_one, Hadith};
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

/// Well-known, short hadiths of Sahih al-Bukhari that need no context, one for each day of a month.
const TODAY: [u16; 31] = [
    12, 13, 15, 35, 37, 38, 55, 69, 2443, 2446, 2591, 5028, 5649, 5986, 6005, 6012, 6013, 6020,
    6021, 6092, 6125, 6170, 6231, 6236, 6307, 6405, 6410, 6462, 6490, 7376, 7404,
];

/// The hadith of a day, counted from 1970.
pub fn of_day(conn: &Connection, day: u64) -> Result<Option<Hadith>, AppError> {
    let number = TODAY[(day % TODAY.len() as u64) as usize];
    let by_id = "SELECT rowid FROM hadiths WHERE id = ?1";
    load_one(conn, by_id, [format!("bukhari-{number}")])
}

/// The day in Bangladesh, where most readers are
pub fn day() -> u64 {
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH);
    now.map_or(0, |t| (t.as_secs() + 6 * 3600) / 86400)
}

#[tauri::command]
pub fn get_today(pool: State<DbPool>) -> Result<Option<Hadith>, AppError> {
    of_day(&*pool.get()?, day())
}

/// Hadiths by ID, in the given order. IDs that are gone after a data update are left out.
#[tauri::command]
pub fn get_hadiths(
    pool: State<DbPool>,
    ids: Vec<String>,
    limit: u32,
    offset: u32,
) -> Result<Vec<Hadith>, AppError> {
    load_all(
        &*pool.get()?,
        "SELECT h.rowid FROM json_each(?1) i JOIN hadiths h ON h.id = i.value
         ORDER BY i.key LIMIT ?2 OFFSET ?3",
        (serde_json::to_string(&ids)?, limit.min(100), offset),
    )
}

/// "bukhari 52" or "বুখারী ৫২": the ID of that hadith. None: these are words to search for.
#[tauri::command]
pub fn find_reference(pool: State<DbPool>, query: String) -> Result<Option<String>, AppError> {
    reference(&*pool.get()?, &query)
}

fn reference(conn: &Connection, query: &str) -> Result<Option<String>, AppError> {
    // People write the long and the short vowel, and য and জ, for the same name
    let key = |text: &str| -> String {
        query_key(text)
            .chars()
            .map(|c| match c {
                'ী' => 'ি',
                'ূ' => 'ু',
                'ঈ' => 'ই',
                'ঊ' => 'উ',
                'য' => 'জ',
                other => other,
            })
            .filter(|c| c.is_alphanumeric() || ('\u{980}'..='\u{9ff}').contains(c))
            .collect()
    };
    let Some((name, number)) = query.trim().rsplit_once(char::is_whitespace) else {
        return Ok(None);
    };
    let name = key(name);
    if name.chars().count() < 3 || !number.chars().any(|c| c.is_numeric()) {
        return Ok(None);
    }
    let mut stmt = conn.prepare_cached("SELECT id, name_bn, name_en, name_ar FROM books")?;
    let books = stmt.query_map([], |row| {
        let id: String = row.get(0)?;
        let names: [String; 3] = [row.get(1)?, row.get(2)?, row.get(3)?];
        Ok((id, names))
    })?;
    let mut matching = Vec::new();
    for book in books {
        let (id, names) = book?;
        if id.contains(&name) || names.iter().any(|n| key(n).contains(&name)) {
            matching.push(id);
        }
    }
    match matching.as_slice() {
        [book] => Ok(find(conn, book.clone(), number.into()).ok().map(|h| h.id)),
        _ => Ok(None),
    }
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
    fn every_day_has_a_hadith_in_all_languages() {
        let conn = pool().get().unwrap();
        for day in 0..TODAY.len() as u64 {
            let hadith = of_day(&conn, day).unwrap().unwrap();
            assert!(hadith.bangla.is_some() && hadith.arabic.is_some() && hadith.english.is_some());
        }
    }

    #[test]
    fn a_reference_is_not_a_search() {
        let conn = pool().get().unwrap();
        let id = |query: &str| reference(&conn, query).unwrap();
        for query in [
            "bukhari 52",
            "বুখারী ৫২",
            "বুখারি ৫২",
            "Sahih al-Bukhari 52",
            "البخاري 52",
        ] {
            assert_eq!(id(query).as_deref(), Some("bukhari-52"), "{query}");
        }
        assert_eq!(id("তিরমিজি ১").as_deref(), Some("tirmidhi-1"));
        assert_eq!(id("nasai 10").as_deref(), Some("nasai-10"));
        for words in [
            "রোযা",
            "sahih 5",
            "bukhari 99999",
            "bukhari",
            "fasting 10",
            "",
        ] {
            assert_eq!(id(words), None, "{words}");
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
