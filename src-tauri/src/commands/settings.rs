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
            Shortcut::from_str(voice_dictation.trim()).map_err(|e| {
                format!("Invalid Voice Dictation shortcut \"{voice_dictation}\": {e}")
            })?,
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
