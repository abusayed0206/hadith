use serde::Serialize;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("database error: {0}")]
    Db(#[from] rusqlite::Error),
    #[error("database error: {0}")]
    Pool(#[from] r2d2::Error),
    #[error("hadith not found: {book_id} {number}")]
    NotFound { book_id: String, number: String },
    #[error("settings error: {0}")]
    Settings(#[from] serde_json::Error),
    #[error("system error: {0}")]
    Io(#[from] std::io::Error),
    #[error("system error: {0}")]
    Tauri(#[from] tauri::Error),
    #[error("share error: {0}")]
    Share(#[from] tauri_plugin_sharekit::Error),
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}
