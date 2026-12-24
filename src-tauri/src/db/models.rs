use crate::error::AppError;
use rusqlite::{Connection, OptionalExtension, Params};
use serde::Serialize;
use serde_json::Value;

#[derive(Serialize)]
pub struct Book {
    pub id: String,
    pub name_bn: String,
    pub name_en: String,
    pub name_ar: String,
    pub hadith_count: i64,
}

#[derive(Serialize)]
pub struct Chapter {
    /// None: the book has no chapters (Sunan al-Daraqutni)
    pub number: Option<i64>,
    pub name_bn: Option<String>,
    pub name_en: Option<String>,
    pub first: String,
    pub last: String,
    pub hadith_count: i64,
}

/// The second Bangla translation. It has its own numbers and is never mixed with `Hadith::bangla`.
#[derive(Serialize)]
pub struct IslamicFoundation {
    pub number: String,
    /// None: the same text as `Hadith::bangla`
    pub text: Option<String>,
    pub heading: Option<String>,
    pub narrator: Option<String>,
    pub grade: Option<String>,
    pub note: Option<String>,
}

#[derive(Serialize)]
pub struct Hadith {
    pub id: String,
    pub book_id: String,
    pub number: String,
    pub cited_as: Option<String>,
    pub chapter: Option<i64>,
    pub chapter_bn: Option<String>,
    pub chapter_en: Option<String>,
    pub arabic: Option<String>,
    pub english: Option<String>,
    pub bangla: Option<String>,
    pub bangla_grade: Option<String>,
    pub islamic_foundation: Option<IslamicFoundation>,
    /// [{scholar, grade}]
    pub grades: Value,
    /// [{layer, bn, en, other}], to show next to the text of that layer
    pub notes: Value,
    /// IDs of related hadiths
    pub related: Value,
    /// The permanent address on the website
    pub link: String,
}

/// PER_PAGE in data/pages.py. It never changes, because the addresses are public.
const PER_PAGE: i64 = 40;

fn link(id: &str, book: &str, chapter: Option<i64>, before: i64, total: i64) -> String {
    let chapter = chapter.map_or("part".to_string(), |n| n.to_string());
    let page = if total > PER_PAGE {
        format!("-{}", before / PER_PAGE + 1)
    } else {
        String::new()
    };
    format!("https://hadith.sayed.app/{book}/{chapter}{page}#{id}")
}

fn load(conn: &Connection, rowid: i64) -> rusqlite::Result<Hadith> {
    let mut stmt = conn.prepare_cached(include_str!("../sql/hadith.sql"))?;
    stmt.query_row([rowid], |row| {
        let (id, book_id, chapter): (String, String, Option<i64>) =
            (row.get(0)?, row.get(1)?, row.get(4)?);
        let islamic_foundation = match row.get::<_, Option<String>>(11)? {
            Some(number) => Some(IslamicFoundation {
                number,
                text: row.get(12)?,
                heading: row.get(13)?,
                narrator: row.get(14)?,
                grade: row.get(15)?,
                note: row.get(16)?,
            }),
            None => None,
        };
        Ok(Hadith {
            link: link(&id, &book_id, chapter, row.get(20)?, row.get(21)?),
            id,
            book_id,
            number: row.get(2)?,
            cited_as: row.get(3)?,
            chapter,
            chapter_bn: row.get(5)?,
            chapter_en: row.get(6)?,
            arabic: row.get(7)?,
            english: row.get(8)?,
            bangla: row.get(9)?,
            bangla_grade: row.get(10)?,
            islamic_foundation,
            grades: row.get(17)?,
            notes: row.get(18)?,
            related: row.get(19)?,
        })
    })
}

/// The hadiths whose rowids `sql` selects, in that order.
pub fn load_all(
    conn: &Connection,
    sql: &str,
    params: impl Params,
) -> Result<Vec<Hadith>, AppError> {
    let mut stmt = conn.prepare_cached(sql)?;
    let rowids = stmt
        .query_map(params, |row| row.get(0))?
        .collect::<Result<Vec<i64>, _>>()?;
    Ok(rowids
        .into_iter()
        .map(|rowid| load(conn, rowid))
        .collect::<Result<_, _>>()?)
}

pub fn load_one(
    conn: &Connection,
    sql: &str,
    params: impl Params,
) -> Result<Option<Hadith>, AppError> {
    let rowid = conn
        .prepare_cached(sql)?
        .query_row(params, |row| row.get(0))
        .optional()?;
    Ok(rowid.map(|rowid| load(conn, rowid)).transpose()?)
}
