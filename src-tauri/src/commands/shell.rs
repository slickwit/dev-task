use tauri::Manager;

use crate::services::window_service::quit_application;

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
