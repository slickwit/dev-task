use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    sync::{
        atomic::{AtomicBool, AtomicU32},
        Arc, Mutex,
    },
    thread::JoinHandle,
};
use whisper_rs::WhisperContext;

pub const DEFAULT_VOICE_MODEL_KEY: &str = "base.en";

#[derive(Clone, Copy, Debug)]
pub struct WhisperModelSpec {
    pub key: &'static str,
    pub label: &'static str,
    pub file_name: &'static str,
    pub url: &'static str,
    pub size_bytes: u64,
    pub sha256: &'static str,
    pub multilingual: bool,
}

pub const WHISPER_MODELS: &[WhisperModelSpec] = &[
    WhisperModelSpec {
        key: "tiny.en",
        label: "Tiny (English)",
        file_name: "ggml-tiny.en-q5_1.bin",
        url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en-q5_1.bin",
        size_bytes: 32_166_155,
        sha256: "c77c5766f1cef09b6b7d47f21b546cbddd4157886b3b5d6d4f709e91e66c7c2b",
        multilingual: false,
    },
    WhisperModelSpec {
        key: "base.en",
        label: "Base (English)",
        file_name: "ggml-base.en-q5_1.bin",
        url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en-q5_1.bin",
        size_bytes: 59_721_011,
        sha256: "4baf70dd0d7c4247ba2b81fafd9c01005ac77c2f9ef064e00dcf195d0e2fdd2f",
        multilingual: false,
    },
    WhisperModelSpec {
        key: "small.en",
        label: "Small (English)",
        file_name: "ggml-small.en-q5_1.bin",
        url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.en-q5_1.bin",
        size_bytes: 190_098_681,
        sha256: "bfdff4894dcb76bbf647d56263ea2a96645423f1669176f4844a1bf8e478ad30",
        multilingual: false,
    },
    WhisperModelSpec {
        key: "base",
        label: "Base (Multilingual)",
        file_name: "ggml-base-q5_1.bin",
        url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin",
        size_bytes: 59_707_625,
        sha256: "422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898",
        multilingual: true,
    },
];

pub fn normalize_model_key(key: &str) -> &'static str {
    match key.trim() {
        "tiny.en" => "tiny.en",
        "base.en" => "base.en",
        "small.en" => "small.en",
        "base" | "tiny" => "base",
        _ => DEFAULT_VOICE_MODEL_KEY,
    }
}

pub fn find_model_spec(key: &str) -> Option<&'static WhisperModelSpec> {
    let normalized = normalize_model_key(key);
    WHISPER_MODELS.iter().find(|spec| spec.key == normalized)
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceModelStatus {
    pub key: String,
    pub label: String,
    pub file_name: String,
    pub size_bytes: u64,
    pub downloaded: bool,
    pub downloading: bool,
    pub active: bool,
    pub multilingual: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceModelProgressEvent {
    pub model_key: String,
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub percent: u8,
    pub stage: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceSessionStartOptions {
    pub engine: String,
    pub model: String,
    pub language: String,
    pub device_name: Option<String>,
    pub gain: f32,
    pub meeting: bool,
    pub live_streaming: Option<bool>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceSessionStatus {
    pub active: bool,
    pub mic_active: bool,
    pub loopback_active: bool,
    pub message: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoicePartialEvent {
    pub text: String,
    pub segment_id: u64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceCommitEvent {
    pub text: String,
    pub segment_id: u64,
    pub created_at_ms: u64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceLevelEvent {
    pub level: f32,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceErrorEvent {
    pub message: String,
    pub fatal: bool,
}

pub struct LoadedWhisperModel {
    pub key: String,
    pub ctx: Arc<WhisperContext>,
}

#[derive(Default)]
pub struct WhisperModelState {
    pub loaded: Mutex<Option<LoadedWhisperModel>>,
    pub active_downloads: Mutex<HashSet<String>>,
    pub cancel_downloads: Mutex<HashMap<String, Arc<AtomicBool>>>,
}

pub struct ActiveVoiceSession {
    pub stop_flag: Arc<AtomicBool>,
    pub cancel_flag: Arc<AtomicBool>,
    pub gain_bits: Arc<AtomicU32>,
    pub capture_join: Option<JoinHandle<()>>,
    pub infer_join: Option<JoinHandle<()>>,
}

pub struct ActiveMicTest {
    pub stop_flag: Arc<AtomicBool>,
    pub gain_bits: Arc<AtomicU32>,
    pub join_handle: Option<JoinHandle<()>>,
}

#[derive(Default)]
pub struct VoiceSessionState {
    pub session: Mutex<Option<ActiveVoiceSession>>,
    pub mic_test: Mutex<Option<ActiveMicTest>>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn model_registry_specs_are_valid_and_unique() {
        let mut keys = HashSet::new();
        let mut files = HashSet::new();
        for spec in WHISPER_MODELS {
            assert!(keys.insert(spec.key), "Duplicate model key: {}", spec.key);
            assert!(
                files.insert(spec.file_name),
                "Duplicate model filename: {}",
                spec.file_name
            );
            assert!(spec.url.starts_with("https://huggingface.co/ggerganov/whisper.cpp/"));
            assert!(spec.url.ends_with(spec.file_name));
            assert_eq!(spec.sha256.len(), 64);
            assert!(spec.size_bytes > 10_000_000);
        }
        assert_eq!(normalize_model_key("tiny"), "base");
        assert_eq!(normalize_model_key("unknown"), DEFAULT_VOICE_MODEL_KEY);
    }
}
