//! The window opens with everything its first page shows, so that page needs no questions to Rust.
use crate::commands::{catalog, hadith, prepare::open_ready};
use crate::db::models::{Book, Hadith};
use crate::db::pool::DbPool;
use crate::error::AppError;
use crate::state::settings::AppSettings;
use serde::Serialize;
use tauri::{AppHandle, Manager, WebviewWindowBuilder};

#[derive(Serialize)]
struct Boot<'a> {
    settings: &'a AppSettings,
    /// Empty before the database is unpacked for the first time
    books: Vec<Book>,
    today: Option<Hadith>,
    /// Installed from a store, which also updates it. The Google Play build sets HADITH_STORE
    store: bool,
}

fn content(app: &AppHandle) -> Result<(Vec<Book>, Option<Hadith>), AppError> {
    open_ready(app)?;
    let Some(pool) = app.try_state::<DbPool>() else {
        return Ok((Vec::new(), None));
    };
    let conn = pool.get()?;
    Ok((
        catalog::books(&conn)?,
        hadith::of_day(&conn, hadith::day())?,
    ))
}

pub fn open_window(app: &AppHandle, settings: &AppSettings) -> Result<(), AppError> {
    // On a fault the page prepares the database itself and shows what is wrong
    let (books, today) = content(app).unwrap_or_else(|error| {
        eprintln!("{error}");
        (Vec::new(), None)
    });
    let boot = serde_json::to_string(&Boot {
        settings,
        books,
        today,
        store: option_env!("HADITH_STORE").is_some()
            || cfg!(windows)
                && std::env::current_exe()
                    .is_ok_and(|path| path.components().any(|c| c.as_os_str() == "WindowsApps")),
    })?;
    // "create": false in tauri.conf.json leaves this window to us
    let config = app.config().app.windows[0].clone();
    WebviewWindowBuilder::from_config(app, &config)?
        .initialization_script(format!("window.__BOOT__ = {boot};"))
        .build()?;
    Ok(())
}
