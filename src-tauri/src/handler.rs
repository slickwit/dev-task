use std::sync::atomic::{AtomicBool, Ordering};
use tauri::Manager;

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

pub fn quit_application(app: &tauri::AppHandle) {
    if let Some(state) = app.try_state::<AppTrayState>() {
        state.is_quitting.store(true, Ordering::Relaxed);
    }
    if let Some(todo_window) = app.get_webview_window("todo") {
        let _ = todo_window.destroy();
    }
    app.exit(0);
}

#[tauri::command]
pub async fn todo_create_window(app: tauri::AppHandle) -> Result<(), String> {
    open_todo_window(&app)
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
