use serde::Serialize;
use std::{
    collections::VecDeque,
    sync::{atomic::AtomicBool, Mutex},
};
use tauri_plugin_global_shortcut::Shortcut;

pub struct GlobalShortcutsInner {
    pub toggle_shortcut: Option<Shortcut>,
    pub voice_shortcut: Option<Shortcut>,
    pub clipboard_shortcut: Option<Shortcut>,
}

pub struct GlobalShortcutsState(pub Mutex<GlobalShortcutsInner>);

impl Default for GlobalShortcutsState {
    fn default() -> Self {
        Self(Mutex::new(GlobalShortcutsInner {
            toggle_shortcut: None,
            voice_shortcut: None,
            clipboard_shortcut: None,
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

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardEntry {
    pub id: String,
    pub text: String,
    pub kind: String,
    pub preview: String,
    pub char_count: usize,
    pub copied_at: u64,
}

pub const MAX_CLIPBOARD_HISTORY: usize = 50;

pub struct ClipboardHistoryState {
    pub entries: Mutex<VecDeque<ClipboardEntry>>,
    pub paused: AtomicBool,
    pub skip_secrets: AtomicBool,
    pub last_seen_text: Mutex<String>,
    pub next_seq: std::sync::atomic::AtomicU64,
}

impl Default for ClipboardHistoryState {
    fn default() -> Self {
        Self {
            entries: Mutex::new(VecDeque::with_capacity(MAX_CLIPBOARD_HISTORY)),
            paused: AtomicBool::new(false),
            skip_secrets: AtomicBool::new(true),
            last_seen_text: Mutex::new(String::new()),
            next_seq: std::sync::atomic::AtomicU64::new(1),
        }
    }
}

#[derive(Default)]
pub struct VaultSessionState {
    pub unlocked_key: Mutex<Option<String>>,
    pub session_dir: Mutex<Option<std::path::PathBuf>>,
}
