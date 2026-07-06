use tauri::State;
use crate::db::pool::DbPool;
use crate::db::models::{HadithDetail, HadithCore, BanglaIslamicFoundation};
use crate::error::AppError;

/// Fetch a single hadith with its Islamic Foundation Bangla data.
/// `bangla_source` parameter is kept for IPC compatibility but only
/// IslamicFoundation is valid after the DB redesign.
#[tauri::command]
pub fn get_hadith_detail(
    pool: State<DbPool>,
    book_id: i64,
    hadith_id: i64,
    _bangla_source: serde_json::Value, // accept but ignore — always IF now
) -> Result<HadithDetail, AppError> {
    let conn = pool.get()?;

    let sql = include_str!("../sql/hadith_detail_if.sql");
    let mut stmt = conn.prepare_cached(sql)?;
    let mut rows = stmt.query(rusqlite::params![book_id, hadith_id])?;

    if let Some(row) = rows.next()? {
        let core = HadithCore {
            book_id:          row.get(0)?,
            hadith_id:        row.get(1)?,
            arabic_text:      row.get(2)?,
            english_text:     row.get(3)?,
            english_narrator: row.get(4)?,
        };

        let bangla_text: Option<String> = row.get(8)?;
        let chapter_bn:  Option<String> = row.get(5)?;

        let bangla_if = if bangla_text.is_some() || chapter_bn.is_some() {
            Some(BanglaIslamicFoundation {
                chapter_bn,
                chapter_ar: row.get(6)?,
                chapter_en: row.get(7)?,
                bangla_text,
                narrator_bn: row.get(9)?,
                status_bn:   row.get(10)?,
                note:        row.get(11)?,
            })
        } else {
            None
        };

        Ok(HadithDetail { core, bangla_if })
    } else {
        Err(AppError::NotFound { book_id, hadith_id })
    }
}
