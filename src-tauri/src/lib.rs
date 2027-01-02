use std::sync::Mutex;
use streakd_core::{tokens, Command, Engine, Token, View};
use tauri::{Manager, State};

#[cfg(desktop)]
mod alerts;
mod backup;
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

/// The icon next to the Windows clock.
#[cfg(windows)]
fn add_tray(app: &tauri::AppHandle) -> tauri::Result<()> {
    use tauri::{
        menu::{Menu, MenuItem},
        tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    };
    let open = MenuItem::with_id(app, "open", "Open Streakd", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let mut tray = TrayIconBuilder::new()
        .tooltip("Streakd")
        .menu(&Menu::with_items(app, &[&open, &quit])?)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "quit" => app.exit(0),
            _ => show(app),
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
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
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            dispatch,
            highlight,
            backup::read_backup,
            backup::save_backup,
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
                alerts::start(app.handle().clone());
            }
            #[cfg(windows)]
            add_tray(app.handle())?;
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
    // On Windows it quits, unless an alert is still to come. Then it waits by the clock.
    #[cfg(windows)]
    {
        builder = builder.on_window_event(|window, event| {
            let tauri::WindowEvent::CloseRequested { api, .. } = event else { return };
            let waiting = window.state::<Shared>().0.lock().is_ok_and(|engine| engine.expects_alerts());
            if waiting && window.hide().is_ok() {
                api.prevent_close();
                static ONCE: std::sync::Once = std::sync::Once::new();
                ONCE.call_once(|| {
                    alerts::tell(
                        window.app_handle(),
                        "Streakd is still running",
                        "So your alerts reach you. Find it next to the clock; right-click to quit.",
                    );
                });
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
