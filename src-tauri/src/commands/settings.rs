use crate::error::AppError;
use crate::state::settings::{save_settings, AppSettings, AppState};
use tauri::State;

#[tauri::command]
pub fn get_settings(state: State<AppState>) -> AppSettings {
    state.settings.lock().unwrap().clone()
}

#[tauri::command]
pub fn set_settings(
    app: tauri::AppHandle,
    state: State<AppState>,
    settings: AppSettings,
) -> Result<(), AppError> {
    save_settings(&app, &settings)?;
    *state.settings.lock().unwrap() = settings;
    Ok(())
}
