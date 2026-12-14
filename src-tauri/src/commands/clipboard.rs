use std::sync::atomic::Ordering;
use tauri::{Emitter, Manager};

use crate::{
    models::app_state::{ClipboardEntry, ClipboardHistoryState},
    services::clipboard_service::record_clipboard_text,
};

#[tauri::command]
pub fn get_clipboard_history(
    state: tauri::State<'_, ClipboardHistoryState>,
) -> (Vec<ClipboardEntry>, bool) {
    let entries = state
        .entries
        .lock()
        .map(|g| g.iter().cloned().collect())
        .unwrap_or_default();
    let paused = state.paused.load(Ordering::Relaxed);
    (entries, paused)
}

#[tauri::command]
pub fn clear_clipboard_history(
    app: tauri::AppHandle,
    state: tauri::State<'_, ClipboardHistoryState>,
) {
    if let Ok(mut entries) = state.entries.lock() {
        entries.clear();
    }
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.emit("clipboard-history-updated", Vec::<ClipboardEntry>::new());
    }
}

#[tauri::command]
pub fn remove_clipboard_item(
    app: tauri::AppHandle,
    state: tauri::State<'_, ClipboardHistoryState>,
    id: String,
) {
    if let Ok(mut entries) = state.entries.lock() {
        entries.retain(|e| e.id != id);
        if let Some(window) = app.get_webview_window("main") {
            let snapshot: Vec<ClipboardEntry> = entries.iter().cloned().collect();
            let _ = window.emit("clipboard-history-updated", snapshot);
        }
    }
}

#[tauri::command]
pub fn set_clipboard_paused(state: tauri::State<'_, ClipboardHistoryState>, paused: bool) {
    state.paused.store(paused, Ordering::Relaxed);
}

#[tauri::command]
pub fn set_clipboard_skip_secrets(state: tauri::State<'_, ClipboardHistoryState>, skip: bool) {
    state.skip_secrets.store(skip, Ordering::Relaxed);
}

#[tauri::command]
pub fn copy_clipboard_item(
    app: tauri::AppHandle,
    state: tauri::State<'_, ClipboardHistoryState>,
    text: String,
) -> Result<(), String> {
    let mut clipboard =
        arboard::Clipboard::new().map_err(|e| format!("Failed to open clipboard: {e}"))?;
    clipboard
        .set_text(text.clone())
        .map_err(|e| format!("Failed to write clipboard: {e}"))?;

    if let Ok(mut seen) = state.last_seen_text.lock() {
        *seen = text.clone();
    }
    record_clipboard_text(&app, &state, text);
    Ok(())
}
