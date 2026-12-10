use std::str::FromStr;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use tauri::Manager;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

pub struct GlobalShortcutsInner {
    pub toggle_shortcut: Option<Shortcut>,
    pub voice_shortcut: Option<Shortcut>,
}

pub struct GlobalShortcutsState(pub Mutex<GlobalShortcutsInner>);

impl Default for GlobalShortcutsState {
    fn default() -> Self {
        Self(Mutex::new(GlobalShortcutsInner {
            toggle_shortcut: None,
            voice_shortcut: None,
        }))
    }
}

pub struct AppTrayState {
    pub close_to_tray: AtomicBool,
    pub is_quitting: AtomicBool,
}

impl Default for AppTrayState {
    fn default() -> Self {
        Self {
            close_to_tray: AtomicBool::new(true),
            is_quitting: AtomicBool::new(false),
        }
    }
}

pub fn toggle_main_window(app: &tauri::AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };

    let is_visible = window.is_visible().unwrap_or(false);
    let is_minimized = window.is_minimized().unwrap_or(false);
    let is_focused = window.is_focused().unwrap_or(false);

    if is_visible && !is_minimized && is_focused {
        let _ = window.hide();
    } else {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn open_todo_window(app: &tauri::AppHandle) -> Result<(), String> {
    if let Some(webview) = app.get_webview_window("todo") {
        let _ = webview.unminimize();
        let _ = webview.show();
        webview.set_focus().map_err(|e| e.to_string())?;
        return Ok(());
    }

    let webview = if let Some(window_config) = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == "todo")
        .cloned()
    {
        tauri::WebviewWindowBuilder::from_config(app, &window_config)
            .map_err(|e| e.to_string())?
            .build()
            .map_err(|e| e.to_string())?
    } else {
        tauri::WebviewWindowBuilder::new(
            app,
            "todo",
            tauri::WebviewUrl::App("todo/index.html".into()),
        )
        .title("Todo - DevTask~")
        .inner_size(300.0, 240.0)
        .always_on_top(true)
        .build()
        .map_err(|e| e.to_string())?
    };

    webview.set_focus().map_err(|e| e.to_string())?;
    Ok(())
}

pub fn open_settings_window(app: &tauri::AppHandle) -> Result<(), String> {
    if let Some(webview) = app.get_webview_window("settings") {
        let _ = webview.unminimize();
        let _ = webview.show();
        webview.set_focus().map_err(|e| e.to_string())?;
        return Ok(());
    }

    let webview = if let Some(window_config) = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == "settings")
        .cloned()
    {
        tauri::WebviewWindowBuilder::from_config(app, &window_config)
            .map_err(|e| e.to_string())?
            .build()
            .map_err(|e| e.to_string())?
    } else {
        tauri::WebviewWindowBuilder::new(
            app,
            "settings",
            tauri::WebviewUrl::App("settings/index.html".into()),
        )
        .title("Settings - DevTask~")
        .inner_size(780.0, 560.0)
        .min_inner_size(620.0, 440.0)
        .decorations(false)
        .center()
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?
    };

    // Newly created settings window stays hidden until React finishes hydrating & painting its theme
    // (SettingsApp calls show() + setFocus() once ready, eliminating the white flash).
    let _ = webview;
    Ok(())
}

pub fn quit_application(app: &tauri::AppHandle) {
    if let Some(state) = app.try_state::<AppTrayState>() {
        state.is_quitting.store(true, Ordering::Relaxed);
    }
    if let Some(todo_window) = app.get_webview_window("todo") {
        let _ = todo_window.destroy();
    }
    if let Some(settings_window) = app.get_webview_window("settings") {
        let _ = settings_window.destroy();
    }
    app.exit(0);
}

#[tauri::command]
pub async fn todo_create_window(app: tauri::AppHandle) -> Result<(), String> {
    open_todo_window(&app)
}

#[tauri::command]
pub async fn settings_create_window(app: tauri::AppHandle) -> Result<(), String> {
    open_settings_window(&app)
}

#[tauri::command]
pub fn update_global_shortcuts(
    app: tauri::AppHandle,
    state: tauri::State<'_, GlobalShortcutsState>,
    toggle_app: String,
    voice_dictation: String,
) -> Result<(), String> {
    let next_toggle = if toggle_app.trim().is_empty() {
        None
    } else {
        Some(
            Shortcut::from_str(toggle_app.trim())
                .map_err(|e| format!("Invalid Show/Hide shortcut \"{toggle_app}\": {e}"))?,
        )
    };

    let next_voice = if voice_dictation.trim().is_empty() {
        None
    } else {
        Some(
            Shortcut::from_str(voice_dictation.trim())
                .map_err(|e| format!("Invalid Voice Dictation shortcut \"{voice_dictation}\": {e}"))?,
        )
    };

    if let (Some(t), Some(v)) = (next_toggle, next_voice) {
        if t == v {
            return Err("Global shortcuts cannot use the same key combination.".to_string());
        }
    }

    let mut guard = state
        .0
        .lock()
        .map_err(|_| "Failed to lock global shortcut state.".to_string())?;

    let prev_toggle = guard.toggle_shortcut;
    let prev_voice = guard.voice_shortcut;

    let gs = app.global_shortcut();
    if let Some(old) = prev_toggle {
        let _ = gs.unregister(old);
    }
    if let Some(old) = prev_voice {
        let _ = gs.unregister(old);
    }

    if let Some(s) = next_toggle {
        if let Err(err) = gs.register(s) {
            // Roll back previous bindings if OS rejects the new shortcut
            if let Some(old) = prev_toggle {
                let _ = gs.register(old);
            }
            if let Some(old) = prev_voice {
                let _ = gs.register(old);
            }
            return Err(format!(
                "Could not register \"{toggle_app}\" globally (it may already be in use by another app): {err}"
            ));
        }
    }

    if let Some(s) = next_voice {
        if let Err(err) = gs.register(s) {
            if let Some(t) = next_toggle {
                let _ = gs.unregister(t);
            }
            if let Some(old) = prev_toggle {
                let _ = gs.register(old);
            }
            if let Some(old) = prev_voice {
                let _ = gs.register(old);
            }
            return Err(format!(
                "Could not register \"{voice_dictation}\" globally (it may already be in use by another app): {err}"
            ));
        }
    }

    guard.toggle_shortcut = next_toggle;
    guard.voice_shortcut = next_voice;
    Ok(())
}

#[tauri::command]
pub fn set_close_to_tray(state: tauri::State<'_, AppTrayState>, enabled: bool) {
    state.close_to_tray.store(enabled, Ordering::Relaxed);
}

#[tauri::command]
pub fn hide_main_window(app: tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

#[tauri::command]
pub fn quit_app(app: tauri::AppHandle) {
    quit_application(&app);
}

#[tauri::command]
pub fn close_splashscreen(app: tauri::AppHandle) {
    if let Some(main_window) = app.get_webview_window("main") {
        let _ = main_window.unminimize();
        let _ = main_window.show();
        let _ = main_window.set_focus();
    }
    if let Some(splash_window) = app.get_webview_window("splashscreen") {
        let _ = splash_window.destroy();
    }
}
