use crate::db::keys::bangla_key;
use crate::error::AppError;
use rusqlite::{functions::FunctionFlags, OpenFlags};
use std::path::{Path, PathBuf};

pub type DbPool = r2d2::Pool<r2d2_sqlite::SqliteConnectionManager>;

/// The same database with the search index beside it. Managed once the index is ready.
pub struct SearchPool(pub DbPool);

/// With `search`, its table can be used as `found.search`.
pub fn init_pool(db_path: &Path, search: Option<PathBuf>) -> Result<DbPool, AppError> {
    let manager = r2d2_sqlite::SqliteConnectionManager::file(db_path)
        .with_flags(OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX)
        .with_init(move |conn| {
            if let Some(search) = &search {
                conn.execute("ATTACH ?1 AS found", [search.to_string_lossy()])?;
            }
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
        .min_idle(Some(1)) // the others open when they are needed, not before the first page
        .build(manager)
        .map_err(AppError::from)
}
