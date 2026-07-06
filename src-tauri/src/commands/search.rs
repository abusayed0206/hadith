use tauri::State;
use crate::db::pool::DbPool;
use crate::db::models::SearchResult;
use crate::error::AppError;

#[derive(serde::Deserialize, Clone)]
pub struct AdvancedSearchParams {
    pub query:    Option<String>,
    pub book_id:  Option<i64>,
    pub narrator: Option<String>,
    pub status:   Option<String>,
    pub chapter:  Option<String>,
    pub limit:    Option<i64>,
    pub offset:   Option<i64>,
}

fn build_fts_match_expr(user_query: &str) -> String {
    if user_query.trim().is_empty() {
        return "".to_string();
    }
    user_query
        .split_whitespace()
        .map(|term| {
            let escaped = term.replace("\"", "\"\"");
            format!("\"{}\"", escaped)
        })
        .collect::<Vec<_>>()
        .join(" ")
}

/// Full-text + metadata search — always uses bangla_source1_if (only source after redesign).
/// The `bangla_source` argument is accepted for IPC compatibility but ignored.
#[tauri::command]
pub fn search_hadiths(
    pool: State<DbPool>,
    params: AdvancedSearchParams,
    _bangla_source: serde_json::Value,
) -> Result<Vec<SearchResult>, AppError> {
    let conn = pool.get()?;
    let q = params.query.unwrap_or_default();
    let match_expr = build_fts_match_expr(&q);

    let mut sql = String::from(
        "SELECT h.book_id, h.hadith_id, h.arabic_text, h.english_text, b.bangla_text, \
         b.chapter_bn, b.chapter_ar, b.chapter_en, b.status_bn, b.narrator_bn, b.note \
         FROM hadiths h \
         LEFT JOIN bangla_source1_if b ON h.book_id = b.book_id AND h.hadith_id = b.hadith_id"
    );

    // Only join FTS table when there's a text query
    if !match_expr.is_empty() {
        sql.push_str(" JOIN hadiths_search s ON h.rowid = s.rowid");
    }

    let mut conditions: Vec<String> = Vec::new();
    let mut sql_params: Vec<rusqlite::types::Value> = Vec::new();

    if !match_expr.is_empty() {
        conditions.push("s.hadiths_search MATCH ?".to_string());
        sql_params.push(rusqlite::types::Value::Text(match_expr));
    }

    if let Some(book_id) = params.book_id {
        conditions.push("h.book_id = ?".to_string());
        sql_params.push(rusqlite::types::Value::Integer(book_id));
    }

    if let Some(narrator) = params.narrator {
        if !narrator.trim().is_empty() {
            conditions.push("b.narrator_bn LIKE ?".to_string());
            sql_params.push(rusqlite::types::Value::Text(format!("%{}%", narrator)));
        }
    }

    if let Some(status) = params.status {
        if !status.trim().is_empty() {
            conditions.push("b.status_bn LIKE ?".to_string());
            sql_params.push(rusqlite::types::Value::Text(format!("%{}%", status)));
        }
    }

    if let Some(chapter) = params.chapter {
        if !chapter.trim().is_empty() {
            conditions.push("b.chapter_bn LIKE ?".to_string());
            sql_params.push(rusqlite::types::Value::Text(format!("%{}%", chapter)));
        }
    }

    if !conditions.is_empty() {
        sql.push_str(" WHERE ");
        sql.push_str(&conditions.join(" AND "));
    }

    if conditions.iter().any(|c| c.contains("MATCH")) {
        sql.push_str(" ORDER BY s.rank");
    } else {
        sql.push_str(" ORDER BY h.book_id, h.hadith_id");
    }

    sql.push_str(" LIMIT ? OFFSET ?");
    sql_params.push(rusqlite::types::Value::Integer(params.limit.unwrap_or(20)));
    sql_params.push(rusqlite::types::Value::Integer(params.offset.unwrap_or(0)));

    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(rusqlite::params_from_iter(sql_params), |row| {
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
