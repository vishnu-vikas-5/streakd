//! Saves a copy of everything wherever the person chooses.
use crate::Shared;
use std::io::Write;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_fs::{FsExt, OpenOptions};

/// The backup as text, for undoing a restore.
#[tauri::command]
pub fn read_backup(engine: State<Shared>) -> Result<String, String> {
    let engine = engine.0.lock().map_err(|_| "Streakd hit a problem. Restart the app.")?;
    engine.backup(chrono::Local::now().naive_local())
}

/// Returns false when the person changed their mind.
#[tauri::command]
pub async fn save_backup(app: AppHandle, engine: State<'_, Shared>) -> Result<bool, String> {
    let now = chrono::Local::now().naive_local();
    let text = engine.0.lock().map_err(|_| "Streakd hit a problem. Restart the app.")?.backup(now)?;
    let picked = app
        .dialog()
        .file()
        .add_filter("Streakd backup", &["json"])
        .set_file_name(format!("Streakd backup {}.json", now.format("%Y-%m-%d")))
        .blocking_save_file();
    let Some(path) = picked else { return Ok(false) };
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    let write = || -> std::io::Result<()> {
        let mut file = app.fs().open(path, options).map_err(std::io::Error::other)?;
        file.write_all(text.as_bytes())?;
        file.sync_all()
    };
    write().map_err(|e| format!("Could not save the backup: {e}"))?;
    Ok(true)
}
