use std::sync::atomic::Ordering;

use crypto::{decrypt_note, encrypt_note};
use handler::{
    close_splashscreen, hide_main_window, open_todo_window, quit_app, quit_application,
    set_close_to_tray, settings_create_window, todo_create_window, toggle_main_window,
    update_global_shortcuts, AppTrayState, GlobalShortcutsState,
};
use tauri::{
    menu::{MenuBuilder, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, WindowEvent,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

pub mod crypto;
pub mod handler;

fn global_toggle_shortcut() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space)
}

fn global_voice_shortcut() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyM)
}

fn emit_voice_toggle(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.emit("voice-toggle-recording", ());
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppTrayState::default())
        .manage(GlobalShortcutsState::default())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        let (is_toggle, is_voice) = app
                            .try_state::<GlobalShortcutsState>()
                            .map(|s| {
                                s.0.lock()
                                    .map(|guard| {
                                        (
                                            guard.toggle_shortcut.as_ref() == Some(shortcut),
                                            guard.voice_shortcut.as_ref() == Some(shortcut),
                                        )
                                    })
                                    .unwrap_or((false, false))
                            })
                            .unwrap_or((false, false));

                        if is_toggle {
                            toggle_main_window(app);
                        } else if is_voice {
                            emit_voice_toggle(app);
                        }
                    }
                })
                .build(),
        )
        .setup(|app| {
            let toggle_item = MenuItem::with_id(
                app,
                "toggle_main",
                "Show / Hide DevTask~ (Ctrl+Shift+Space)",
                true,
                None::<&str>,
            )?;
            let voice_item = MenuItem::with_id(
                app,
                "toggle_voice",
                "Toggle Voice Dictation (Ctrl+Shift+M)",
                true,
                None::<&str>,
            )?;
            let todo_item =
                MenuItem::with_id(app, "open_todo", "Open Todo List", true, None::<&str>)?;
            let separator = PredefinedMenuItem::separator(app)?;
            let quit_item =
                MenuItem::with_id(app, "quit", "Quit DevTask~", true, None::<&str>)?;

            let tray_menu = MenuBuilder::new(app)
                .items(&[&toggle_item, &voice_item, &todo_item, &separator, &quit_item])
                .build()?;

            let mut tray_builder = TrayIconBuilder::with_id("main-tray")
                .menu(&tray_menu)
                .tooltip("DevTask~ (Ctrl+Shift+Space)")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "toggle_main" => toggle_main_window(app),
                    "toggle_voice" => emit_voice_toggle(app),
                    "open_todo" => {
                        if let Err(err) = open_todo_window(app) {
                            eprintln!("Failed to open todo window from tray: {err}");
                        }
                    }
                    "quit" => quit_application(app),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }

            tray_builder.build(app)?;

            let default_toggle = global_toggle_shortcut();
            let default_voice = global_voice_shortcut();
            let mut registered_toggle = None;
            let mut registered_voice = None;

            if let Err(err) = app.global_shortcut().register(default_toggle) {
                eprintln!("Warning: could not register global shortcut Ctrl+Shift+Space: {err}");
            } else {
                registered_toggle = Some(default_toggle);
            }
            if let Err(err) = app.global_shortcut().register(default_voice) {
                eprintln!("Warning: could not register global shortcut Ctrl+Shift+M: {err}");
            } else {
                registered_voice = Some(default_voice);
            }

            if let Some(gs_state) = app.try_state::<GlobalShortcutsState>() {
                if let Ok(mut guard) = gs_state.0.lock() {
                    guard.toggle_shortcut = registered_toggle;
                    guard.voice_shortcut = registered_voice;
                }
            }

            // Safety fallback: ensure main window always appears even if frontend fails to signal ready
            let fallback_handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_secs(5));
                if fallback_handle.get_webview_window("splashscreen").is_some() {
                    close_splashscreen(fallback_handle);
                }
            });

            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::CloseRequested { api, .. } if window.label() == "main" => {
                let state = window.state::<AppTrayState>();
                if !state.is_quitting.load(Ordering::Relaxed)
                    && state.close_to_tray.load(Ordering::Relaxed)
                {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
            WindowEvent::Destroyed if window.label() == "main" => {
                if let Some(todo_window) = window.app_handle().get_webview_window("todo") {
                    let _ = todo_window.close();
                }
                if let Some(settings_window) = window.app_handle().get_webview_window("settings") {
                    let _ = settings_window.close();
                }
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            todo_create_window,
            settings_create_window,
            update_global_shortcuts,
            set_close_to_tray,
            hide_main_window,
            quit_app,
            close_splashscreen,
            encrypt_note,
            decrypt_note
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
