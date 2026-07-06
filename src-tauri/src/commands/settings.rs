use tauri::State;
use crate::state::settings::{AppSettings, AppState, save_settings};
use crate::error::AppError;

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
