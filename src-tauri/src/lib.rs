pub mod commands;
pub mod db;
pub mod db_setup;
pub mod error;
pub mod state;

use tauri::Manager;
use state::settings::{load_settings, AppState};



#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let db_path = db_setup::ensure_db_ready(app)?;
            let pool = db::pool::init_pool(&db_path)?;
            app.manage(pool);
            let settings = load_settings(app.handle())?;
            app.manage(AppState {
                settings: std::sync::Mutex::new(settings),
                books_cache: std::sync::Mutex::new(None),
                subjects_cache: std::sync::Mutex::new(None),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::search::search_hadiths,
            commands::hadith::get_hadith_detail,
            commands::catalog::list_books,
            commands::catalog::get_book_hadiths,
            commands::catalog::list_subjects,
            commands::catalog::get_topics_for_subject,
            commands::settings::get_settings,
            commands::settings::set_settings,
            commands::download::download_database,
            commands::catalog::get_book_chapters,
            commands::catalog::get_chapter_hadiths,
            commands::catalog::get_distinct_statuses,
            commands::catalog::get_book_hadith_ids,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
