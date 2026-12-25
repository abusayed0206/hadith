use crate::db::pool::{init_pool, DbPool, SearchPool};
use crate::db_setup::{database_path, ensure_db_ready, ensure_search_ready, search_path};
use crate::error::AppError;
use std::sync::{Mutex, PoisonError};
use tauri::{ipc::Channel, AppHandle, Manager};

// A reloaded page asks again while the first call may still be busy.
static BUSY: Mutex<()> = Mutex::new(());

/// Opens what earlier starts have made, so that the first page needs no waiting.
pub fn open_ready(app: &AppHandle) -> Result<(), AppError> {
    let path = database_path(app)?;
    if path.exists() {
        app.manage(init_pool(&path, None)?);
        if let Some(search) = search_path(app)? {
            app.manage(SearchPool(init_pool(&path, Some(search))?));
        }
    }
    Ok(())
}

/// The page calls this before any other database command. `progress` gets 0 to 100.
#[tauri::command]
pub async fn prepare_database(app: AppHandle, progress: Channel<u8>) -> Result<(), AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        let _busy = BUSY.lock().unwrap_or_else(PoisonError::into_inner);
        if app.try_state::<DbPool>().is_none() {
            let path = ensure_db_ready(&app, |percent| {
                let _ = progress.send(percent);
            })?;
            app.manage(init_pool(&path, None)?);
        }
        Ok(())
    })
    .await?
}

/// Must finish before `search_hadiths`. Reading works meanwhile.
#[tauri::command]
pub async fn prepare_search(app: AppHandle, progress: Channel<u8>) -> Result<(), AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        let _busy = BUSY.lock().unwrap_or_else(PoisonError::into_inner);
        if app.try_state::<SearchPool>().is_none() {
            let search = ensure_search_ready(&app, |percent| {
                let _ = progress.send(percent);
            })?;
            app.manage(SearchPool(init_pool(&database_path(&app)?, Some(search))?));
        }
        Ok(())
    })
    .await?
}
