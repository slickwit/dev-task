use std::{
    sync::atomic::Ordering,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{Emitter, Manager};

use crate::models::app_state::{ClipboardEntry, ClipboardHistoryState, MAX_CLIPBOARD_HISTORY};

const MAX_CAPTURED_CHARS: usize = 150_000;

pub fn looks_like_secret(text: &str) -> bool {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return false;
    }

    // PEM / SSH private key headers
    if trimmed.contains("-----BEGIN ") && trimmed.contains("PRIVATE KEY-----") {
        return true;
    }

    // Single-line tokens, API keys, and Authorization Bearer headers
    if !trimmed.contains('\n') {
        if let Some(rest) = trimmed.strip_prefix("Bearer ").or_else(|| trimmed.strip_prefix("bearer ")) {
            if rest.trim().len() >= 16 {
                return true;
            }
        }
        if !trimmed.contains(char::is_whitespace) && trimmed.len() >= 20 {
            const SECRET_PREFIXES: &[&str] = &[
                "sk-",
                "sk_live_",
                "sk_test_",
                "rk_live_",
                "gsk_",
                "ghp_",
                "gho_",
                "github_pat_",
                "glpat-",
                "xoxb-",
                "xoxp-",
                "AIza",
                "AKIA",
            ];
            if SECRET_PREFIXES.iter().any(|prefix| trimmed.starts_with(prefix)) {
                return true;
            }
        }
    }

    false
}

pub fn classify_clipboard_text(text: &str) -> &'static str {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return "text";
    }
    if (trimmed.starts_with('{') && trimmed.ends_with('}'))
        || (trimmed.starts_with('[') && trimmed.ends_with(']'))
    {
        if serde_json::from_str::<serde_json::Value>(trimmed).is_ok() {
            return "json";
        }
    }
    if trimmed.starts_with("eyJ") && trimmed.split('.').count() == 3 && !trimmed.contains(char::is_whitespace) {
        return "jwt";
    }
    if (trimmed.starts_with("http://") || trimmed.starts_with("https://"))
        && !trimmed.contains(char::is_whitespace)
    {
        return "url";
    }
    if trimmed.contains('\n')
        || trimmed.contains("=>")
        || trimmed.contains("function ")
        || trimmed.contains("const ")
        || trimmed.contains("SELECT ")
        || trimmed.contains("git ")
        || trimmed.contains("docker ")
    {
        return "code";
    }
    "text"
}

fn make_preview(text: &str) -> String {
    let single_line: String = text
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .collect::<Vec<_>>()
        .join(" ");
    let mut chars = single_line.chars();
    let truncated: String = chars.by_ref().take(160).collect();
    if chars.next().is_some() {
        format!("{truncated}…")
    } else {
        truncated
    }
}

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn record_clipboard_text(app: &tauri::AppHandle, state: &ClipboardHistoryState, text: String) {
    let char_count = text.chars().count();
    if text.trim().is_empty() || char_count > MAX_CAPTURED_CHARS {
        return;
    }
    if state.skip_secrets.load(Ordering::Relaxed) && looks_like_secret(&text) {
        return;
    }

    let seq = state.next_seq.fetch_add(1, Ordering::Relaxed);
    let entry = ClipboardEntry {
        id: format!("clip-{}-{seq}", now_millis()),
        kind: classify_clipboard_text(&text).to_string(),
        preview: make_preview(&text),
        char_count,
        copied_at: now_millis(),
        text,
    };

    if let Ok(mut entries) = state.entries.lock() {
        // Deduplicate by moving identical existing entry to the top
        if let Some(pos) = entries.iter().position(|e| e.text == entry.text) {
            entries.remove(pos);
        }
        entries.push_front(entry);
        while entries.len() > MAX_CLIPBOARD_HISTORY {
            entries.pop_back();
        }
        if let Some(window) = app.get_webview_window("main") {
            let snapshot: Vec<ClipboardEntry> = entries.iter().cloned().collect();
            let _ = window.emit("clipboard-history-updated", snapshot);
        }
    }
}

pub fn spawn_clipboard_watcher(app: tauri::AppHandle) {
    std::thread::spawn(move || {
        // Seed initial clipboard text so whatever was copied before launch isn't duplicated unexpectedly
        let mut last_polled = arboard::Clipboard::new()
            .ok()
            .and_then(|mut cb| cb.get_text().ok())
            .unwrap_or_default();

        if let Some(state) = app.try_state::<ClipboardHistoryState>() {
            if let Ok(mut seen) = state.last_seen_text.lock() {
                *seen = last_polled.clone();
            }
        }

        loop {
            std::thread::sleep(Duration::from_millis(700));

            let Some(state) = app.try_state::<ClipboardHistoryState>() else {
                continue;
            };
            if state.paused.load(Ordering::Relaxed) {
                continue;
            }

            let Ok(mut clipboard) = arboard::Clipboard::new() else {
                continue;
            };
            let Ok(current) = clipboard.get_text() else {
                continue;
            };

            if current == last_polled {
                continue;
            }
            last_polled = current.clone();

            let already_recorded = state
                .last_seen_text
                .lock()
                .map(|seen| *seen == current)
                .unwrap_or(false);
            if already_recorded {
                continue;
            }

            if let Ok(mut seen) = state.last_seen_text.lock() {
                *seen = current.clone();
            }
            record_clipboard_text(&app, &state, current);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::{classify_clipboard_text, looks_like_secret};

    #[test]
    fn detects_common_api_keys_and_private_keys_as_secrets() {
        assert!(looks_like_secret("sk-proj-abc12345678901234567890"));
        assert!(looks_like_secret("gsk_abc12345678901234567890"));
        assert!(looks_like_secret("ghp_abc12345678901234567890"));
        assert!(looks_like_secret("Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9"));
        assert!(looks_like_secret("-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----"));
    }

    #[test]
    fn allows_regular_developer_text_and_plain_jwts() {
        assert!(!looks_like_secret("const count = 42;"));
        assert!(!looks_like_secret("https://example.com/docs"));
        let jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signature123";
        assert!(!looks_like_secret(jwt));
        assert_eq!(classify_clipboard_text(jwt), "jwt");
    }
}
