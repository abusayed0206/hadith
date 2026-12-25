use crate::db::keys::query_key;
use crate::db::models::{load_all, Hadith};
use crate::db::pool::SearchPool;
use crate::error::AppError;
use rusqlite::{types::Value, Connection};
use tauri::State;

#[derive(serde::Deserialize, Default)]
#[serde(default)]
pub struct SearchParams {
    pub query: String,
    pub book_id: String,
    pub narrator: String,
    pub grade: String,
    pub chapter: String,
    pub limit: u32,
    pub offset: u32,
}

/// Every word must be there; its ending may differ. None: nothing to search for.
fn match_expression(query: &str) -> Option<String> {
    // SQLite ends a search text at a null character
    let words: Vec<_> = query_key(&query.replace(char::is_control, " "))
        .split_whitespace()
        .filter(|word| word.chars().any(char::is_alphanumeric))
        .map(|word| format!("\"{}\"*", word.replace('"', "\"\"")))
        .collect();
    (!words.is_empty()).then(|| words.join(" "))
}

#[tauri::command]
pub fn search_hadiths(
    pool: State<SearchPool>,
    params: SearchParams,
) -> Result<Vec<Hadith>, AppError> {
    search(&*pool.0.get()?, params)
}

fn search(conn: &Connection, params: SearchParams) -> Result<Vec<Hadith>, AppError> {
    let mut sql = String::from(
        "SELECT h.rowid FROM hadiths h
         LEFT JOIN islamic_foundation f ON f.hadith = h.rowid
         LEFT JOIN chapters c ON c.book_id = h.book_id AND c.number = h.chapter",
    );
    let mut conditions = Vec::new();
    let mut values = Vec::new();
    let mut order = "h.rowid";
    if let Some(words) = match_expression(&params.query) {
        sql.push_str(" JOIN found.search s ON s.rowid = h.rowid");
        conditions.push("search MATCH ?");
        values.push(Value::Text(words));
        order = "s.rank";
    }
    if !params.book_id.is_empty() {
        conditions.push("h.book_id = ?");
        values.push(Value::Text(params.book_id));
    }
    for (filter, condition) in [
        (&params.narrator, "instr(bangla_key(f.narrator), ?) > 0"),
        (
            &params.grade,
            "instr(bangla_key(coalesce(h.bangla_grade, '') || ' ' || coalesce(f.grade, '')), ?) > 0",
        ),
        (
            &params.chapter,
            "instr(bangla_key(coalesce(c.name_bn, '') || ' ' || coalesce(c.name_en, '')), ?) > 0",
        ),
    ] {
        if !filter.trim().is_empty() {
            conditions.push(condition);
            values.push(Value::Text(query_key(filter)));
        }
    }
    if conditions.is_empty() {
        return Ok(Vec::new());
    }
    sql.push_str(&format!(
        " WHERE {} ORDER BY {order} LIMIT ? OFFSET ?",
        conditions.join(" AND ")
    ));
    values.push(Value::Integer(params.limit.min(100).into()));
    values.push(Value::Integer(params.offset.into()));
    load_all(conn, &sql, rusqlite::params_from_iter(values))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db_setup::tests::pool;

    fn found(params: SearchParams) -> Vec<Hadith> {
        search(
            &pool().get().unwrap(),
            SearchParams {
                limit: 50,
                ..params
            },
        )
        .unwrap()
    }
    fn words(query: &str) -> Vec<Hadith> {
        found(SearchParams {
            query: query.into(),
            ..Default::default()
        })
    }

    #[test]
    fn searches_three_languages() {
        for query in ["রোযা", "যাকাত", "Fasting", "الصَّلَاة", "رمضان"]
        {
            assert_eq!(words(query).len(), 50, "{query}");
        }
        assert!(words("intentions reward emigrated")
            .iter()
            .any(|h| h.id == "bukhari-1"));
    }

    #[test]
    fn any_input_is_safe() {
        for query in [
            "",
            "  ",
            "\"",
            "\0fasting",
            "!!",
            "* OR",
            "a\"b",
            "NEAR(",
            "bangla:x",
            "'; DROP TABLE hadiths",
        ] {
            words(query);
        }
        assert!(words("!!").is_empty());
    }

    #[test]
    fn filters_narrow_the_result() {
        let muslim = found(SearchParams {
            query: "fasting".into(),
            book_id: "muslim".into(),
            ..Default::default()
        });
        assert!(!muslim.is_empty() && muslim.iter().all(|h| h.book_id == "muslim"));
        let narrator = found(SearchParams {
            narrator: "হুরায়রা".into(),
            ..Default::default()
        });
        assert_eq!(narrator.len(), 50);
        let chapter = found(SearchParams {
            chapter: "Belief".into(),
            ..Default::default()
        });
        assert!(chapter
            .iter()
            .all(|h| h.chapter_en.as_ref().unwrap().contains("Belief")));
    }
}
