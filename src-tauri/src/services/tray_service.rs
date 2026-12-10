use tauri::{
    menu::{MenuBuilder, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut};

use crate::{
    models::app_state::GlobalShortcutsState,
    services::window_service::{open_todo_window, quit_application, toggle_main_window},
};

pub fn default_toggle_shortcut() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space)
}

pub fn default_voice_shortcut() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyM)
}

pub fn default_clipboard_shortcut() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyV)
}

pub fn emit_voice_toggle(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.emit("voice-toggle-recording", ());
    }
}

pub fn emit_clipboard_open(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        let _ = window.emit("clipboard-open-ring", ());
    }
}

pub fn setup_tray_and_default_shortcuts(app: &mut tauri::App) -> tauri::Result<()> {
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
    let todo_item = MenuItem::with_id(app, "open_todo", "Open Todo List", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit DevTask~", true, None::<&str>)?;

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

    let default_toggle = default_toggle_shortcut();
    let default_voice = default_voice_shortcut();
    let default_clipboard = default_clipboard_shortcut();
    let mut registered_toggle = None;
    let mut registered_voice = None;
    let mut registered_clipboard = None;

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
    if let Err(err) = app.global_shortcut().register(default_clipboard) {
        eprintln!("Warning: could not register global shortcut Ctrl+Shift+V: {err}");
    } else {
        registered_clipboard = Some(default_clipboard);
    }

    if let Some(gs_state) = app.try_state::<GlobalShortcutsState>() {
        if let Ok(mut guard) = gs_state.0.lock() {
            guard.toggle_shortcut = registered_toggle;
            guard.voice_shortcut = registered_voice;
            guard.clipboard_shortcut = registered_clipboard;
        }
    }

    Ok(())
}
