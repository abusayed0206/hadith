use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

/// Copy the bundled SQLite database to a user-chosen location.
/// Opens a save dialog, then copies the DB file there.
#[tauri::command]
pub async fn download_database(app: tauri::AppHandle) -> Result<String, String> {
    let db_path = app.path().app_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {}", e))?
        .join("unified_hadith.sqlite");

    let db_path_str = db_path.to_string_lossy().to_string();

    // Use the dialog plugin to show a save dialog
    let save_path = app
        .dialog()
        .file()
        .set_title("Save Hadith Database")
        .add_filter("SQLite Database", &["sqlite", "db"])
        .set_file_name("unified_hadith.sqlite")
        .blocking_save_file();

    match save_path {
        Some(path) => {
            let dest = path.as_path().ok_or("Invalid file path")?.to_string_lossy().to_string();
            std::fs::copy(&db_path_str, &dest)
                .map_err(|e| format!("Failed to copy database: {}", e))?;
            Ok(format!("Database saved to: {}", dest))
        }
        None => Err("Download cancelled".to_string()),
    }
}
