use crate::error::AppError;
use std::io::Write;
use std::path::Path;
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_fs::{FsExt, OpenOptions};
use tauri_plugin_sharekit::{ShareExt, ShareFileOptions, SharePosition};

/// Saves a picture where the reader chooses. False: they closed the dialog.
#[tauri::command]
pub async fn save_picture(
    app: tauri::AppHandle,
    name: String,
    png: Vec<u8>,
) -> Result<bool, AppError> {
    let chosen = app
        .dialog()
        .file()
        .add_filter("PNG", &["png"])
        .set_file_name(name)
        .blocking_save_file();
    let Some(path) = chosen else {
        return Ok(false);
    };
    // Android gives an address instead of a path; only the plugin can open that
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    app.fs().open(path, options)?.write_all(&png)?;
    Ok(true)
}

/// Opens the share window of the system. `x` and `y`: where macOS shows it.
#[tauri::command]
pub async fn share_picture(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    name: String,
    png: Vec<u8>,
    x: f64,
    y: f64,
) -> Result<(), AppError> {
    // Its own folder: on Android the plugin copies the file into the cache folder itself,
    // which would empty a file that is already there.
    let folder = app.path().app_cache_dir()?.join("pictures");
    let _ = std::fs::remove_dir_all(&folder); // earlier pictures
    std::fs::create_dir_all(&folder)?;
    let file = folder.join(
        Path::new(&name)
            .file_name()
            .unwrap_or("hadith.png".as_ref()),
    );
    std::fs::write(&file, png)?;
    let options = ShareFileOptions {
        mime_type: Some("image/png".into()),
        title: None,
        position: Some(SharePosition {
            x,
            y,
            preferred_edge: None,
        }),
    };
    match app
        .share()
        .share_file(window, file.to_string_lossy().into_owned(), options)
        .await
    {
        // Android reports this even after a picture was shared
        Err(e) if e.to_string().to_lowercase().contains("cancel") => Ok(()),
        result => Ok(result?),
    }
}
