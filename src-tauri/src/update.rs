//! Checks for a newer Streakd and installs it. Updates are signed: one that
//! does not match the key built into this app is refused.
//!
//! Android only lets its own installer replace an app, so there the interface
//! looks up the version itself and `open_download` hands over the new apk.
use serde::Serialize;
use tauri::{ipc::Channel, AppHandle};
use tauri_plugin_opener::OpenerExt;

#[derive(Clone, Serialize)]
pub struct Available {
    version: String,
    notes: String,
}

#[cfg(desktop)]
#[derive(Default)]
pub struct Pending(std::sync::Mutex<Option<tauri_plugin_updater::Update>>);

#[cfg(desktop)]
#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<Option<Available>, String> {
    use tauri::Manager;
    use tauri_plugin_updater::UpdaterExt;
    let found = app.updater().map_err(say)?.check().await.map_err(say)?;
    let available =
        found.as_ref().map(|u| Available { version: u.version.clone(), notes: u.body.clone().unwrap_or_default() });
    *app.state::<Pending>().0.lock().map_err(say)? = found;
    Ok(available)
}

/// Downloads and installs what `check_update` found, then restarts Streakd.
/// Every change is already on disk by now, so nothing can be lost.
#[cfg(desktop)]
#[tauri::command]
pub async fn install_update(app: AppHandle, progress: Channel<u8>) -> Result<(), String> {
    use tauri::Manager;
    let update = app.state::<Pending>().0.lock().map_err(say)?.clone().ok_or("There is no update to install.")?;
    let mut got = 0;
    let on_chunk = |size: usize, total: Option<u64>| {
        got += size as u64;
        if let Some(total) = total.filter(|t| *t > 0) {
            let _ = progress.send((got * 100 / total).min(100) as u8);
        }
    };
    update.download_and_install(on_chunk, || {}).await.map_err(say)?;
    app.restart()
}

#[cfg(desktop)]
fn say(e: impl std::fmt::Display) -> String {
    e.to_string()
}

#[cfg(mobile)]
#[tauri::command]
pub async fn check_update(_app: AppHandle) -> Result<Option<Available>, String> {
    Ok(None)
}

#[cfg(mobile)]
#[tauri::command]
pub async fn install_update(_app: AppHandle, _progress: Channel<u8>) -> Result<(), String> {
    Err("Updates are installed by Android.".into())
}

/// Opens the newest download: the apk on Android, the download page elsewhere.
#[tauri::command]
pub fn open_download(app: AppHandle) -> Result<(), String> {
    #[cfg(target_os = "android")]
    let url = "https://github.com/vishnu-vikas-5/streakd/releases/latest/download/Streakd-android.apk";
    #[cfg(not(target_os = "android"))]
    let url = "https://streakd-wheat.vercel.app/#install";
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}
