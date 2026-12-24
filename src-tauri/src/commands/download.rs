use crate::db_setup::database_path;
use crate::error::AppError;
use tauri_plugin_dialog::DialogExt;

/// Copies the database to a place the reader chooses. False: they closed the dialog.
#[tauri::command]
pub async fn download_database(app: tauri::AppHandle) -> Result<bool, AppError> {
    let chosen = app
        .dialog()
        .file()
        .set_title("Save Hadith Database")
        .add_filter("SQLite Database", &["sqlite", "db"])
        .set_file_name("hadith.sqlite")
        .blocking_save_file();
    match chosen.as_ref().and_then(|path| path.as_path()) {
        Some(path) => {
            std::fs::copy(database_path(&app)?, path)?;
            Ok(true)
        }
        None => Ok(false),
    }
}
