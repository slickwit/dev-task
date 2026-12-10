use std::sync::{atomic::AtomicBool, Mutex};
use tauri_plugin_global_shortcut::Shortcut;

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
