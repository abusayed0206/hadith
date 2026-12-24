use crate::db::keys::bangla_key;
use crate::error::AppError;
use rusqlite::{functions::FunctionFlags, OpenFlags};
use std::path::Path;

pub type DbPool = r2d2::Pool<r2d2_sqlite::SqliteConnectionManager>;

pub fn init_pool(db_path: &Path) -> Result<DbPool, AppError> {
    let manager = r2d2_sqlite::SqliteConnectionManager::file(db_path)
        .with_flags(OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX)
        .with_init(|conn| {
            conn.pragma_update(None, "temp_store", "MEMORY")?;
            // A 32-bit phone does not have the address space for this.
            #[cfg(target_pointer_width = "64")]
            conn.pragma_update(None, "mmap_size", 268_435_456i64)?;
            conn.pragma_update(None, "cache_size", -16_000i64)?;
            conn.create_scalar_function(
                "bangla_key",
                1,
                FunctionFlags::SQLITE_UTF8 | FunctionFlags::SQLITE_DETERMINISTIC,
                |ctx| {
                    Ok(ctx
                        .get::<Option<String>>(0)?
                        .map(|text| bangla_key(&text).to_lowercase()))
                },
            )
        });
    r2d2::Pool::builder()
        .max_size(4)
        .build(manager)
        .map_err(AppError::from)
}
