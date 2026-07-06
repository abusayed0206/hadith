use std::path::PathBuf;
use std::sync::Mutex;
use tauri::Manager;
use serde::{Deserialize, Serialize};
use crate::error::AppError;
use crate::db::models::BanglaSource;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub enum Language {
    En,
    Bn,
}

impl Default for Language {
    fn default() -> Self { Language::Bn }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub enum Theme {
    Light,
    Dark,
}

impl Default for Theme {
    fn default() -> Self { Theme::Dark }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(default)]
pub struct AppSettings {
    pub ui_language: Language,
    pub content_languages: Vec<String>,
    pub theme: Theme,
    pub bangla_source: BanglaSource,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            ui_language: Language::Bn,
            content_languages: vec!["Ar".to_string(), "Bn".to_string()],
            theme: Theme::Dark,
            bangla_source: BanglaSource::IslamicFoundation,
        }
    }
}

pub fn settings_path(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    let dir = app.path().app_config_dir().map_err(|_| AppError::Settings("No config dir".into()))?;
    std::fs::create_dir_all(&dir)?;
    Ok(dir.join("settings.json"))
}

use crate::db::models::BookSummary;
use crate::commands::catalog::Subject;

pub struct AppState {
    pub settings: Mutex<AppSettings>,
    pub books_cache: Mutex<Option<Vec<BookSummary>>>,
    pub subjects_cache: Mutex<Option<Vec<Subject>>>,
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
    let content = serde_json::to_string_pretty(settings).map_err(|e| AppError::Settings(e.to_string()))?;
    std::fs::write(path, content)?;
    Ok(())
}
