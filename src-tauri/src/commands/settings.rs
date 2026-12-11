use keyring::{Entry, Error as KeyringError};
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

fn voice_api_key_entry(provider: &str) -> Result<Entry, String> {
    let username = match provider {
        "groq" => "voice-groq-api-key",
        "openai" => "voice-openai-api-key",
        _ => return Err("Unsupported voice API key provider.".to_string()),
    };
    Entry::new("com.dev-task.app", username)
        .map_err(|error| format!("Could not access the system credential store: {error}"))
}

pub(crate) fn read_voice_api_key(provider: &str) -> Result<Option<String>, String> {
    match voice_api_key_entry(provider)?.get_password() {
        Ok(secret) => Ok(Some(secret)),
        Err(KeyringError::NoEntry) => Ok(None),
        Err(error) => Err(format!(
            "Could not read the system credential store: {error}"
        )),
    }
}

fn voice_api_key_hint(provider: &str, api_key: &str) -> String {
    let prefix = if api_key.starts_with("gsk_") {
        "gsk_"
    } else if api_key.starts_with("sk-") {
        "sk-"
    } else if provider == "groq" {
        "gsk_"
    } else {
        "sk-"
    };
    let last_four: String = api_key
        .chars()
        .rev()
        .take(4)
        .collect::<String>()
        .chars()
        .rev()
        .collect();
    format!("{prefix}...{last_four}")
}

fn read_voice_api_key_hint(provider: &str) -> Result<Option<String>, String> {
    read_voice_api_key(provider)
        .map(|api_key| api_key.map(|api_key| voice_api_key_hint(provider, &api_key)))
}

fn write_voice_api_key(provider: &str, api_key: &str) -> Result<bool, String> {
    let entry = voice_api_key_entry(provider)?;
    if api_key.is_empty() {
        match entry.delete_credential() {
            Ok(()) | Err(KeyringError::NoEntry) => Ok(false),
            Err(error) => Err(format!("Could not remove the system credential: {error}")),
        }
    } else {
        entry
            .set_password(api_key)
            .map(|()| true)
            .map_err(|error| format!("Could not save to the system credential store: {error}"))
    }
}

#[tauri::command]
pub async fn get_voice_api_key(provider: String) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || read_voice_api_key(&provider))
        .await
        .map_err(|error| format!("Credential lookup task failed: {error}"))?
}

#[tauri::command]
pub async fn has_voice_api_key(provider: String) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        read_voice_api_key(&provider).map(|key| key.is_some())
    })
    .await
    .map_err(|error| format!("Credential status task failed: {error}"))?
}

#[tauri::command]
pub async fn get_voice_api_key_hint(provider: String) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || read_voice_api_key_hint(&provider))
        .await
        .map_err(|error| format!("Credential hint task failed: {error}"))?
}

#[tauri::command]
pub async fn set_voice_api_key(provider: String, api_key: String) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || write_voice_api_key(&provider, &api_key))
        .await
        .map_err(|error| format!("Credential save task failed: {error}"))?
}

#[cfg(test)]
mod voice_api_key_tests {
    use super::voice_api_key_hint;

    #[test]
    fn masks_groq_keys_to_prefix_and_last_four_characters() {
        assert_eq!(voice_api_key_hint("groq", "gsk_secret1234"), "gsk_...1234");
    }

    #[test]
    fn masks_openai_project_keys_without_exposing_middle_characters() {
        assert_eq!(
            voice_api_key_hint("openai", "sk-proj-secret5678"),
            "sk-...5678"
        );
    }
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
    for old in [prev_toggle, prev_voice, prev_clipboard]
        .into_iter()
        .flatten()
    {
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
            for old in [prev_toggle, prev_voice, prev_clipboard]
                .into_iter()
                .flatten()
            {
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
