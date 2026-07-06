use rusqlite::Connection;

fn main() {
    let conn = Connection::open("db/unified_hadith.sqlite").unwrap();
    let mut stmt = conn.prepare("SELECT count(*) FROM hadiths_search WHERE hadiths_search MATCH 'book_id:1'").unwrap();
    let count: i64 = stmt.query_row([], |row| row.get(0)).unwrap_or(-1);
    println!("Count MATCH 'book_id:1': {}", count);
    
    let mut stmt2 = conn.prepare("SELECT count(*) FROM hadiths_search WHERE book_id = 1").unwrap();
    let count2: i64 = stmt2.query_row([], |row| row.get(0)).unwrap_or(-1);
    println!("Count WHERE book_id=1: {}", count2);
}
