use std::path::Path;
use crate::error::AppError;

pub type DbPool = r2d2::Pool<r2d2_sqlite::SqliteConnectionManager>;

pub fn init_pool(db_path: &Path) -> Result<DbPool, AppError> {
    let manager = r2d2_sqlite::SqliteConnectionManager::file(db_path)
        .with_init(|conn| {
            conn.pragma_update(None, "synchronous", "NORMAL")?;
            conn.pragma_update(None, "temp_store", "MEMORY")?;
            conn.pragma_update(None, "mmap_size", 268_435_456i64)?; // 256MB
            conn.pragma_update(None, "cache_size", -64_000i64)?; // ~64MB
            conn.pragma_update(None, "query_only", "ON")?;
            Ok(())
        });
    r2d2::Pool::builder()
        .max_size(4)
        .build(manager)
        .map_err(AppError::from)
}
