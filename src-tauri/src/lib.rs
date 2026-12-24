pub mod commands;
pub mod db;
pub mod db_setup;
pub mod error;
pub mod state;

use state::settings::{load_settings, AppState};
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            db_setup::move_from_old_id(app.handle())?;
            let settings = load_settings(app.handle())?;
            app.manage(AppState {
                settings: std::sync::Mutex::new(settings),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::prepare::prepare_database,
            commands::search::search_hadiths,
            commands::hadith::get_hadith,
            commands::catalog::list_books,
            commands::catalog::get_book_chapters,
            commands::catalog::get_chapter_hadiths,
            commands::catalog::list_grades,
            commands::settings::get_settings,
            commands::settings::set_settings,
            commands::download::download_database,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
