use std::sync::atomic::Ordering;
use tauri::Manager;

use crate::models::app_state::AppTrayState;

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
        .build()
        .map_err(|e| e.to_string())?
    };

    webview.set_focus().map_err(|e| e.to_string())?;
    Ok(())
}

pub fn open_vault_window(app: &tauri::AppHandle) -> Result<(), String> {
    if let Some(webview) = app.get_webview_window("vault") {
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
        .find(|w| w.label == "vault")
        .cloned()
    {
        tauri::WebviewWindowBuilder::from_config(app, &window_config)
            .map_err(|e| e.to_string())?
            .build()
            .map_err(|e| e.to_string())?
    } else {
        tauri::WebviewWindowBuilder::new(
            app,
            "vault",
            tauri::WebviewUrl::App("vault/index.html".into()),
        )
        .title("Key Vault - DevTask~")
        .inner_size(880.0, 600.0)
        .min_inner_size(640.0, 460.0)
        .decorations(false)
        .center()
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
    if let Some(settings_window) = app.get_webview_window("settings") {
        let _ = settings_window.destroy();
    }
    if let Some(vault_window) = app.get_webview_window("vault") {
        let _ = vault_window.destroy();
    }
    app.exit(0);
}
