use std::sync::Mutex;
use streakd_core::{tokens, Command, Engine, Token, View};
use tauri::{Manager, State};

mod update;
#[cfg(target_os = "macos")]
mod widget;

struct Shared(Mutex<Engine>);

#[tauri::command]
fn dispatch(engine: State<Shared>, command: Command) -> Result<View, String> {
    let view = engine
        .0
        .lock()
        .map_err(|_| "Streakd hit a problem. Restart the app.".to_string())?
        .dispatch(command, chrono::Local::now().naive_local())?;
    #[cfg(target_os = "macos")]
    widget::reload();
    Ok(view)
}

#[tauri::command]
fn highlight(text: String) -> Vec<Token> {
    tokens(&text, chrono::Local::now().date_naive())
}

#[cfg(desktop)]
fn show(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Cmd/Ctrl+Shift+Space brings Streakd up, ready to type. Another app may
/// already own the shortcut, so failing to claim it is not an error.
#[cfg(desktop)]
fn add_shortcut(app: &tauri::AppHandle) {
    use tauri::Emitter;
    use tauri_plugin_global_shortcut::{Builder, GlobalShortcutExt, ShortcutState};
    let plugin = Builder::new()
        .with_handler(|app, _, event| {
            if event.state == ShortcutState::Pressed {
                show(app);
                let _ = app.emit("quick-add", ());
            }
        })
        .build();
    if app.plugin(plugin).is_ok() {
        let _ = app.global_shortcut().register("CmdOrCtrl+Shift+Space");
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| show(app)));
    }
    builder = builder
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            dispatch,
            highlight,
            update::check_update,
            update::install_update,
            update::open_download
        ])
        .setup(|app| {
            let path = app.path().app_data_dir()?.join("streakd.json");
            app.manage(Shared(Mutex::new(Engine::open(path)?)));
            #[cfg(desktop)]
            {
                app.manage(update::Pending::default());
                app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
                add_shortcut(app.handle());
            }
            Ok(())
        });
    // On a Mac, closing the window keeps the app in the Dock.
    #[cfg(target_os = "macos")]
    {
        builder = builder.on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let _ = window.hide();
                api.prevent_close();
            }
        });
    }
    builder.build(tauri::generate_context!()).expect("start Streakd").run(|_app, _event| {
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Reopen { .. } = _event {
            show(_app);
        }
    });
}
