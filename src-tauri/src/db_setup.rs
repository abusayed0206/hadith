use std::fs::{self, File};
use std::io::{BufReader, Read, Write};
use std::path::{Path, PathBuf};

use flate2::read::GzDecoder;
use rusqlite::Connection;
use tauri::{path::BaseDirectory, AppHandle, Manager};
use tauri_plugin_fs::{FsExt, OpenOptions};

use crate::db::keys::{arabic_key, bangla_key};
use crate::error::AppError;

/// The name changes with the data, so an update never keeps old texts.
/// Raise the last number when the search index below changes.
const FILE: &str = concat!("hadith-", env!("DB_VERSION"), "-2.sqlite");
/// Apart from the texts, because it takes far longer to make and reading can start without it.
const SEARCH_FILE: &str = concat!("hadith-", env!("DB_VERSION"), "-2.sqlite.search");
const OLD_ID: &str = "abusayed.dev.HadithBangla";

/// The same as SEARCH in data/build.py.
const SEARCH: &str = "CREATE VIRTUAL TABLE search USING fts5(bangla, english, arabic, content='',
  tokenize=\"unicode61 remove_diacritics 0 categories 'L* N* Co Mn Mc'\")";

pub fn database_path(app: &AppHandle) -> Result<PathBuf, AppError> {
    Ok(app.path().app_data_dir()?.join(FILE))
}

/// The search index. None until `ensure_search_ready` has finished once.
pub fn search_path(app: &AppHandle) -> Result<Option<PathBuf>, AppError> {
    let path = app.path().app_data_dir()?.join(SEARCH_FILE);
    Ok(path.exists().then_some(path))
}

/// Makes the search index if it is missing. `progress` gets 0 to 100.
pub fn ensure_search_ready(app: &AppHandle, progress: impl Fn(u8)) -> Result<PathBuf, AppError> {
    let target = app.path().app_data_dir()?.join(SEARCH_FILE);
    if !target.exists() {
        let unfinished = target.with_file_name("search.tmp");
        index(&database_path(app)?, &unfinished, progress)?;
        fs::rename(&unfinished, &target)?;
    }
    Ok(target)
}

/// Unpacks the bundled database after an install or a data update. `progress` gets 0 to 100.
pub fn ensure_db_ready(app: &AppHandle, progress: impl Fn(u8)) -> Result<PathBuf, AppError> {
    let target = database_path(app)?;
    let dir = app.path().app_data_dir()?;
    fs::create_dir_all(&dir)?;
    remove_old(&dir); // first, because a phone may not have room for both
    if !target.exists() {
        let resource = app.path().resolve("hadith.dat", BaseDirectory::Resource)?;
        let mut options = OpenOptions::new();
        options.read(true);
        // The plugin can also read files that Android keeps inside the APK.
        let packed = app.fs().open(resource, options)?;
        let unfinished = dir.join("hadith.tmp");
        create(packed, &unfinished, progress)?;
        fs::rename(&unfinished, &target)?;
        // On Android the plugin leaves its copy of the packed file here.
        #[cfg(target_os = "android")]
        let _ = fs::remove_dir_all(app.path().app_cache_dir()?.join("_assets"));
    }
    Ok(target)
}

fn remove_old(dir: &Path) {
    for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        let ours = name.starts_with("unified_hadith.sqlite") || name.starts_with("hadith-");
        if ours && !name.starts_with(FILE) {
            let _ = fs::remove_file(entry.path());
        }
    }
}

/// The installer of 0.1.0 used the Store ID. Keeps its settings and removes its database.
pub fn move_from_old_id(app: &AppHandle) -> Result<(), AppError> {
    let dir = app.path().app_config_dir()?;
    let old = dir.with_file_name(OLD_ID);
    if cfg!(windows) && old != dir && old.exists() {
        fs::create_dir_all(&dir)?;
        if !dir.join("settings.json").exists() {
            let _ = fs::copy(old.join("settings.json"), dir.join("settings.json"));
        }
        let _ = fs::remove_file(old.join("unified_hadith.sqlite"));
    }
    Ok(())
}

fn create(packed: impl Read, path: &Path, progress: impl Fn(u8)) -> Result<(), AppError> {
    let size: u64 = env!("DB_SIZE").parse().expect("build.rs writes a number");
    let mut input = GzDecoder::new(BufReader::new(packed));
    let mut output = File::create(path)?;
    let mut buffer = vec![0; 1 << 20];
    let mut done = 0;
    loop {
        let read = input.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        output.write_all(&buffer[..read])?;
        done += read as u64;
        progress((done * 100 / size) as u8);
    }
    // On disk before the rename, so a crash cannot leave a broken database under the final name.
    output.sync_all()?;
    Ok(())
}

fn index(texts: &Path, path: &Path, progress: impl Fn(u8)) -> Result<(), AppError> {
    let _ = fs::remove_file(path); // of an attempt that was cut off
    let mut db = Connection::open(path)?;
    // A failed attempt is thrown away as a whole, so it needs no journal.
    db.execute_batch("PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;")?;
    db.execute("ATTACH ?1 AS texts", [texts.to_string_lossy()])?;
    let tx = db.transaction()?;
    tx.execute_batch(SEARCH)?;
    // More words in memory before each write: a third faster
    tx.execute_batch("INSERT INTO search(search, rank) VALUES ('hashsize', 16777216)")?;
    {
        let total: i64 =
            tx.query_row("SELECT count(*) FROM texts.hadiths", [], |row| row.get(0))?;
        let mut texts = tx.prepare(
            "SELECT h.rowid, coalesce(h.bangla, f.text, ''), coalesce(h.english, ''), coalesce(h.arabic, '')
             FROM texts.hadiths h LEFT JOIN texts.islamic_foundation f ON f.hadith = h.rowid ORDER BY h.rowid",
        )?;
        let mut add =
            tx.prepare("INSERT INTO search(rowid, bangla, english, arabic) VALUES (?, ?, ?, ?)")?;
        let mut rows = texts.query([])?;
        let mut done = 0;
        while let Some(row) = rows.next()? {
            let (bangla, english, arabic): (String, String, String) =
                (row.get(1)?, row.get(2)?, row.get(3)?);
            add.execute((
                row.get::<_, i64>(0)?,
                bangla_key(&bangla),
                english.to_lowercase(),
                arabic_key(&arabic),
            ))?;
            done += 1;
            if done % 500 == 0 {
                progress((done * 100 / total) as u8);
            }
        }
    }
    tx.commit()?;
    db.close().map_err(|(_, error)| error)?;
    fs::OpenOptions::new().write(true).open(path)?.sync_all()?;
    Ok(())
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::db::pool::{init_pool, DbPool};
    use std::sync::OnceLock;

    /// The real database, unpacked once for all tests.
    pub fn pool() -> &'static DbPool {
        static POOL: OnceLock<DbPool> = OnceLock::new();
        POOL.get_or_init(|| {
            let path = std::env::temp_dir().join("hadith-test.sqlite");
            let packed = File::open("../data/out/hadith.sqlite.gz").unwrap();
            create(packed, &path, |_| ()).unwrap();
            let search = path.with_extension("search");
            index(&path, &search, |_| ()).unwrap();
            init_pool(&path, Some(search)).unwrap()
        })
    }

    #[test]
    fn a_damaged_file_is_an_error() {
        let path = std::env::temp_dir().join("hadith-damaged.sqlite");
        let packed = fs::read("../data/out/hadith.sqlite.gz").unwrap();
        assert!(create(&packed[..packed.len() / 100], &path, |_| ()).is_err());
    }

    #[test]
    fn only_old_databases_are_removed() {
        let dir = std::env::temp_dir().join("hadith-remove-old");
        fs::create_dir_all(&dir).unwrap();
        for name in [
            "unified_hadith.sqlite",
            "hadith-old.sqlite",
            FILE,
            SEARCH_FILE,
            "settings.json",
        ] {
            fs::write(dir.join(name), "").unwrap();
        }
        remove_old(&dir);
        let mut left: Vec<_> = fs::read_dir(&dir)
            .unwrap()
            .map(|e| e.unwrap().file_name())
            .collect();
        left.sort();
        assert_eq!(left, [FILE, SEARCH_FILE, "settings.json"]);
    }
}
