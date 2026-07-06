use std::fs::{self, File};
use std::io;
use std::path::PathBuf;

use flate2::read::GzDecoder;
use tauri::Manager;

/// Ensures the SQLite database is extracted from the compressed gzip resource
/// to the app's data directory on first launch. Subsequent launches reuse the
/// extracted file. Returns the path to the usable SQLite database.
pub fn ensure_db_ready(app: &tauri::App) -> Result<PathBuf, Box<dyn std::error::Error>> {
    let mut target_path = app.path().app_data_dir()?;
    fs::create_dir_all(&target_path)?;
    target_path.push("unified_hadith.sqlite");

    if !target_path.exists() {
        let resource_dir = app.path().resource_dir()?;
        let asset_path = resource_dir.join("resources").join("unified_hadith.dat");

        let compressed = File::open(&asset_path)?;
        let mut decoder = GzDecoder::new(compressed);
        let mut output = File::create(&target_path)?;

        io::copy(&mut decoder, &mut output)?;

        println!("Database extracted to: {}", target_path.display());
    } else {
        println!("Database already exists at: {}", target_path.display());
    }

    Ok(target_path)
}
