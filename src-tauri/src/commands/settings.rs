use std::{str::FromStr, sync::atomic::Ordering};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

use crate::{
    models::app_state::{AppTrayState, GlobalShortcutsState},
    services::window_service::open_settings_window,
};

#[tauri::command]
pub async fn settings_create_window(app: tauri::AppHandle) -> Result<(), String> {
    open_settings_window(&app)
}

#[tauri::command]
pub fn set_close_to_tray(state: tauri::State<'_, AppTrayState>, enabled: bool) {
    state.close_to_tray.store(enabled, Ordering::Relaxed);
}

fn parse_optional_shortcut(raw: &str, label: &str) -> Result<Option<Shortcut>, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    Shortcut::from_str(trimmed)
        .map(Some)
        .map_err(|e| format!("Invalid {label} shortcut \"{trimmed}\": {e}"))
}

#[tauri::command]
pub fn update_global_shortcuts(
    app: tauri::AppHandle,
    state: tauri::State<'_, GlobalShortcutsState>,
    toggle_app: String,
    voice_dictation: String,
    clipboard_ring: Option<String>,
) -> Result<(), String> {
    let next_toggle = parse_optional_shortcut(&toggle_app, "Show/Hide")?;
    let next_voice = parse_optional_shortcut(&voice_dictation, "Voice Dictation")?;
    let next_clipboard = match clipboard_ring.as_deref() {
        Some(raw) => parse_optional_shortcut(raw, "Clipboard Ring")?,
        None => None,
    };

    // Ensure non-empty global shortcuts are distinct
    let active: Vec<Shortcut> = [next_toggle, next_voice, next_clipboard]
        .into_iter()
        .flatten()
        .collect();
    for i in 0..active.len() {
        for j in (i + 1)..active.len() {
            if active[i] == active[j] {
                return Err("Global shortcuts cannot use the same key combination.".to_string());
            }
        }
    }

    let mut guard = state
        .0
        .lock()
        .map_err(|_| "Failed to lock global shortcut state.".to_string())?;

    let prev_toggle = guard.toggle_shortcut;
    let prev_voice = guard.voice_shortcut;
    let prev_clipboard = if clipboard_ring.is_some() {
        guard.clipboard_shortcut
    } else {
        None
    };

    let gs = app.global_shortcut();
    for old in [prev_toggle, prev_voice, prev_clipboard].into_iter().flatten() {
        let _ = gs.unregister(old);
    }

    let mut newly_registered: Vec<Shortcut> = Vec::new();
    let targets = [
        (next_toggle, toggle_app.as_str()),
        (next_voice, voice_dictation.as_str()),
        (
            if clipboard_ring.is_some() {
                next_clipboard
            } else {
                None
            },
            clipboard_ring.as_deref().unwrap_or(""),
        ),
    ];

    for (maybe_shortcut, raw_label) in targets {
        let Some(shortcut) = maybe_shortcut else {
            continue;
        };
        if let Err(err) = gs.register(shortcut) {
            for s in newly_registered {
                let _ = gs.unregister(s);
            }
            for old in [prev_toggle, prev_voice, prev_clipboard].into_iter().flatten() {
                let _ = gs.register(old);
            }
            return Err(format!(
                "Could not register \"{raw_label}\" globally (it may already be in use by another app): {err}"
            ));
        }
        newly_registered.push(shortcut);
    }

    guard.toggle_shortcut = next_toggle;
    guard.voice_shortcut = next_voice;
    if clipboard_ring.is_some() {
        guard.clipboard_shortcut = next_clipboard;
    }
    Ok(())
}
