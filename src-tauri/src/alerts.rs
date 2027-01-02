//! Keeps time while Streakd runs, also when its window is hidden: shows the
//! alerts set with `$at(...)` and adds loops at midnight. Phones pause hidden
//! apps, so on Android the interface books the alerts with the system instead.
use crate::Shared;
use std::{thread, time::Duration};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;

const EVERY: Duration = Duration::from_secs(10);

pub fn start(app: AppHandle) {
    thread::spawn(move || loop {
        thread::sleep(EVERY);
        let now = chrono::Local::now().naive_local();
        let Ok((alerts, changed)) = app.state::<Shared>().0.lock().map(|mut engine| engine.tick(now)) else { return };
        for alert in alerts {
            let body = if alert.late { "You planned this for earlier today." } else { "It's time." };
            tell(&app, &alert.title, body);
        }
        if changed {
            #[cfg(target_os = "macos")]
            crate::widget::reload();
            let _ = app.emit("changed", ());
        }
    });
}

pub fn tell(app: &AppHandle, title: &str, body: &str) {
    if let Err(e) = app.notification().builder().title(title).body(body).sound("default").show() {
        eprintln!("could not show a notification: {e}");
    }
}
