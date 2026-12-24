use crate::error::AppError;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::Manager;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub enum Language {
    En,
    Bn,
}

impl Default for Language {
    fn default() -> Self {
        Language::Bn
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub enum Theme {
    Light,
    Dark,
}

impl Default for Theme {
    fn default() -> Self {
        Theme::Dark
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(default)]
pub struct AppSettings {
    pub ui_language: Language,
    pub content_languages: Vec<String>,
    pub theme: Theme,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            ui_language: Language::Bn,
            content_languages: vec!["Ar".to_string(), "Bn".to_string()],
            theme: Theme::Dark,
        }
    }
}

pub fn settings_path(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    let dir = app.path().app_config_dir()?;
    std::fs::create_dir_all(&dir)?;
    Ok(dir.join("settings.json"))
}

pub struct AppState {
    pub settings: Mutex<AppSettings>,
}

pub fn load_settings(app: &tauri::AppHandle) -> Result<AppSettings, AppError> {
    let path = settings_path(app)?;
    if !path.exists() {
        return Ok(AppSettings::default());
    }
    // A stale/malformed settings file must never panic the app at startup.
    // Degrade to defaults and let `set_settings` overwrite it on next change.
    let content = std::fs::read_to_string(&path).unwrap_or_default();
    Ok(serde_json::from_str(&content).unwrap_or_default())
}

pub fn save_settings(app: &tauri::AppHandle, settings: &AppSettings) -> Result<(), AppError> {
    let path = settings_path(app)?;
    let content = serde_json::to_string_pretty(settings)?;
    std::fs::write(path, content)?;
    Ok(())
}
