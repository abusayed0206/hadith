pub mod boot;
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
        .plugin(tauri_plugin_sharekit::init())
        .setup(|app| {
            db_setup::move_from_old_id(app.handle())?;
            let settings = load_settings(app.handle())?;
            app.manage(AppState {
                settings: std::sync::Mutex::new(settings.clone()),
            });
            boot::open_window(app.handle(), &settings)?;
            #[cfg(target_os = "macos")]
            add_go_menu(app.handle())?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::prepare::prepare_database,
            commands::prepare::prepare_search,
            commands::search::search_hadiths,
            commands::hadith::get_hadith,
            commands::hadith::get_around,
            commands::hadith::get_hadiths,
            commands::hadith::get_today,
            commands::hadith::find_reference,
            commands::picture::save_picture,
            commands::picture::share_picture,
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

/// macOS expects every place of the app in the menu bar, with its usual keys.
/// The IDs are what src/main.ts does with them: a step, or an address in the app.
#[cfg(target_os = "macos")]
fn add_go_menu(app: &tauri::AppHandle) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
    use tauri::Emitter;

    let item = |id, text, keys| MenuItem::with_id(app, id, text, true, Some(keys));
    let go = Submenu::with_items(
        app,
        "Go",
        true,
        &[
            &item("back", "Back", "Cmd+[")?,
            &item("forward", "Forward", "Cmd+]")?,
            &PredefinedMenuItem::separator(app)?,
            &item("/", "Books", "Cmd+1")?,
            &item("search", "Search", "Cmd+F")?,
            &item("/settings", "Settings", "Cmd+,")?,
            &item("/about", "About the Data", "Cmd+2")?,
        ],
    )?;
    let menu = Menu::default(app)?;
    menu.insert(&go, 4)?; // after View
    app.set_menu(menu)?;
    app.on_menu_event(|app, event| {
        let _ = app.emit("menu", event.id().as_ref());
    });
    Ok(())
}
