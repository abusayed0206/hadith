use crate::db::pool::{init_pool, DbPool};
use crate::db_setup::ensure_db_ready;
use crate::error::AppError;
use std::sync::{Mutex, PoisonError};
use tauri::{ipc::Channel, AppHandle, Manager};

/// The page calls this before any other database command. `progress` gets 0 to 100.
#[tauri::command]
pub async fn prepare_database(app: AppHandle, progress: Channel<u8>) -> Result<(), AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        // A reloaded page asks again while the first call may still be busy.
        static BUSY: Mutex<()> = Mutex::new(());
        let _busy = BUSY.lock().unwrap_or_else(PoisonError::into_inner);
        if app.try_state::<DbPool>().is_none() {
            let path = ensure_db_ready(&app, |percent| {
                let _ = progress.send(percent);
            })?;
            app.manage(init_pool(&path)?);
        }
        Ok(())
    })
    .await?
}
