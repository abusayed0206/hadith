use crate::error::AppError;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::Manager;

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub enum Language {
    En,
    #[default]
    Bn,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub enum Theme {
    Light,
    #[default]
    Dark,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(default)]
pub struct AppSettings {
    pub ui_language: Language,
    pub content_languages: Vec<String>,
    pub theme: Theme,
    /// Percent
    pub text_size: u8,
    /// IDs of the hadiths that the reader keeps, the newest first
    pub saved: Vec<String>,
    /// ID of the hadith that was read last
    pub last: Option<String>,
    /// The version whose update reminder the reader closed
    pub reminder_closed: Option<String>,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            ui_language: Language::Bn,
            content_languages: vec!["Ar".to_string(), "Bn".to_string()],
            theme: Theme::Dark,
            text_size: 100,
            saved: Vec::new(),
            last: None,
            reminder_closed: None,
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
    // Written beside it first, so that a crash never costs the reader their kept hadiths
    let unfinished = path.with_extension("tmp");
    std::fs::write(&unfinished, content)?;
    std::fs::rename(unfinished, path)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_of_older_versions_still_load() {
        let old = r#"{"ui_language":"En","content_languages":["Ar"],"theme":"Light"}"#;
        let settings: AppSettings = serde_json::from_str(old).unwrap();
        assert!(matches!(settings.theme, Theme::Light));
        assert_eq!((settings.text_size, settings.saved.len()), (100, 0));
    }
}
