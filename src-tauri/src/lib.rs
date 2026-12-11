use std::sync::atomic::Ordering;

use commands::{
    clipboard::{
        clear_clipboard_history, copy_clipboard_item, get_clipboard_history,
        remove_clipboard_item, set_clipboard_paused,
    },
    notes::{decrypt_note, encrypt_note},
    settings::{
        get_voice_api_key, get_voice_api_key_hint, has_voice_api_key, set_close_to_tray, set_voice_api_key,
        settings_create_window, update_global_shortcuts,
    },
    shell::{close_splashscreen, hide_main_window, quit_app},
    todos::todo_create_window,
    voice::{
        drain_meeting_audio_16k, list_audio_input_devices, start_meeting_audio,
        stop_meeting_audio,
    },
};
use models::app_state::{AppTrayState, ClipboardHistoryState, GlobalShortcutsState};
use services::{
    clipboard_service::spawn_clipboard_watcher,
    meeting_audio_service::MeetingAudioState,
    tray_service::{emit_clipboard_open, emit_voice_toggle, setup_tray_and_default_shortcuts},
    window_service::toggle_main_window,
};
use tauri::{Manager, WindowEvent};
use tauri_plugin_global_shortcut::ShortcutState;

pub mod commands;
pub mod models;
pub mod services;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppTrayState::default())
        .manage(GlobalShortcutsState::default())
        .manage(ClipboardHistoryState::default())
        .manage(MeetingAudioState::default())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        let (is_toggle, is_voice, is_clipboard) = app
                            .try_state::<GlobalShortcutsState>()
                            .map(|s| {
                                s.0.lock()
                                    .map(|guard| {
                                        (
                                            guard.toggle_shortcut.as_ref() == Some(shortcut),
                                            guard.voice_shortcut.as_ref() == Some(shortcut),
                                            guard.clipboard_shortcut.as_ref() == Some(shortcut),
                                        )
                                    })
                                    .unwrap_or((false, false, false))
                            })
                            .unwrap_or((false, false, false));

                        if is_toggle {
                            toggle_main_window(app);
                        } else if is_voice {
                            emit_voice_toggle(app);
                        } else if is_clipboard {
                            emit_clipboard_open(app);
                        }
                    }
                })
                .build(),
        )
        .setup(|app| {
            setup_tray_and_default_shortcuts(app)?;
            spawn_clipboard_watcher(app.handle().clone());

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
            get_voice_api_key,
            get_voice_api_key_hint,
            has_voice_api_key,
            set_voice_api_key,
            update_global_shortcuts,
            set_close_to_tray,
            hide_main_window,
            quit_app,
            close_splashscreen,
            encrypt_note,
            decrypt_note,
            get_clipboard_history,
            clear_clipboard_history,
            remove_clipboard_item,
            set_clipboard_paused,
            copy_clipboard_item,
            start_meeting_audio,
            drain_meeting_audio_16k,
            stop_meeting_audio,
            list_audio_input_devices
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
