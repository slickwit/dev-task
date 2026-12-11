use sha2::{Digest, Sha256};
use std::{
    fs::{self, File},
    io::Write,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Once,
    },
    time::Instant,
};
use tauri::{AppHandle, Emitter, Manager};
use whisper_rs::{WhisperContext, WhisperContextParameters};

use crate::models::voice_state::{
    find_model_spec, normalize_model_key, LoadedWhisperModel, VoiceModelProgressEvent,
    VoiceModelStatus, WhisperModelSpec, WhisperModelState, WHISPER_MODELS,
};

static INSTALL_WHISPER_LOGS: Once = Once::new();

pub const EVENT_MODEL_PROGRESS: &str = "voice://model-progress";

pub fn models_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_local_data_dir()
        .or_else(|_| app.path().app_data_dir())
        .map_err(|e| format!("Failed to resolve app data directory: {e}"))?;
    let dir = base.join("models");
    if !dir.exists() {
        fs::create_dir_all(&dir)
            .map_err(|e| format!("Failed to create voice models directory: {e}"))?;
    }
    Ok(dir)
}

pub fn model_file_path(dir: &Path, spec: &WhisperModelSpec) -> PathBuf {
    dir.join(spec.file_name)
}

pub fn is_model_file_ready(path: &Path, spec: &WhisperModelSpec) -> bool {
    fs::metadata(path)
        .map(|meta| meta.is_file() && meta.len() == spec.size_bytes)
        .unwrap_or(false)
}

pub fn get_model_statuses(
    app: &AppHandle,
    state: &WhisperModelState,
) -> Result<Vec<VoiceModelStatus>, String> {
    let dir = models_dir(app)?;
    let active_key = state
        .loaded
        .lock()
        .ok()
        .and_then(|guard| guard.as_ref().map(|m| m.key.clone()));
    let downloading_keys = state
        .active_downloads
        .lock()
        .map(|set| set.clone())
        .unwrap_or_default();

    Ok(WHISPER_MODELS
        .iter()
        .map(|spec| {
            let path = model_file_path(&dir, spec);
            VoiceModelStatus {
                key: spec.key.to_string(),
                label: spec.label.to_string(),
                file_name: spec.file_name.to_string(),
                size_bytes: spec.size_bytes,
                downloaded: is_model_file_ready(&path, spec),
                downloading: downloading_keys.contains(spec.key),
                active: active_key.as_deref() == Some(spec.key),
                multilingual: spec.multilingual,
            }
        })
        .collect())
}

struct DownloadGuard<'a> {
    state: &'a WhisperModelState,
    key: String,
}

impl<'a> Drop for DownloadGuard<'a> {
    fn drop(&mut self) {
        if let Ok(mut active) = self.state.active_downloads.lock() {
            active.remove(&self.key);
        }
        if let Ok(mut cancels) = self.state.cancel_downloads.lock() {
            cancels.remove(&self.key);
        }
    }
}

pub async fn download_model(
    app: &AppHandle,
    state: &WhisperModelState,
    model_key: &str,
) -> Result<(), String> {
    let normalized = normalize_model_key(model_key);
    let spec = find_model_spec(normalized)
        .ok_or_else(|| format!("Unknown speech model: {model_key}"))?;

    let dir = models_dir(app)?;
    let dest_path = model_file_path(&dir, spec);
    if is_model_file_ready(&dest_path, spec) {
        let _ = app.emit(
            EVENT_MODEL_PROGRESS,
            VoiceModelProgressEvent {
                model_key: spec.key.to_string(),
                downloaded_bytes: spec.size_bytes,
                total_bytes: spec.size_bytes,
                percent: 100,
                stage: "ready".to_string(),
            },
        );
        return Ok(());
    }

    let cancel_flag = Arc::new(AtomicBool::new(false));
    {
        let mut active = state
            .active_downloads
            .lock()
            .map_err(|_| "Failed to lock model download state.".to_string())?;
        if active.contains(spec.key) {
            return Err(format!("{} is already downloading.", spec.label));
        }
        active.insert(spec.key.to_string());
    }
    if let Ok(mut cancels) = state.cancel_downloads.lock() {
        cancels.insert(spec.key.to_string(), Arc::clone(&cancel_flag));
    }
    let _guard = DownloadGuard {
        state,
        key: spec.key.to_string(),
    };

    let part_path = dir.join(format!("{}.part", spec.file_name));
    if part_path.exists() {
        let _ = fs::remove_file(&part_path);
    }

    let client = reqwest::Client::builder()
        .user_agent("DevTask/3.5.0")
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {e}"))?;

    let mut response = client
        .get(spec.url)
        .send()
        .await
        .map_err(|e| format!("Failed to reach Hugging Face model hub: {e}"))?;

    if !response.status().is_success() {
        return Err(format!(
            "Failed to download {}: HTTP {}",
            spec.label,
            response.status()
        ));
    }

    let total_bytes = response.content_length().unwrap_or(spec.size_bytes).max(1);
    let mut file = File::create(&part_path)
        .map_err(|e| format!("Failed to create model temp file: {e}"))?;
    let mut hasher = Sha256::new();
    let mut downloaded_bytes: u64 = 0;
    let mut last_emit = Instant::now();
    let mut last_percent: i16 = -1;

    let _ = app.emit(
        EVENT_MODEL_PROGRESS,
        VoiceModelProgressEvent {
            model_key: spec.key.to_string(),
            downloaded_bytes: 0,
            total_bytes,
            percent: 0,
            stage: "downloading".to_string(),
        },
    );

    loop {
        if cancel_flag.load(Ordering::Relaxed) {
            drop(file);
            let _ = fs::remove_file(&part_path);
            return Err("Model download cancelled.".to_string());
        }

        let maybe_chunk = response
            .chunk()
            .await
            .map_err(|e| format!("Error while downloading {}: {e}", spec.label))?;

        let Some(chunk) = maybe_chunk else {
            break;
        };

        if let Err(e) = file.write_all(&chunk) {
            drop(file);
            let _ = fs::remove_file(&part_path);
            return Err(format!("Failed writing model file to disk: {e}"));
        }
        hasher.update(&chunk);
        downloaded_bytes += chunk.len() as u64;

        let percent = ((downloaded_bytes as f64 / total_bytes as f64) * 100.0)
            .round()
            .clamp(0.0, 99.0) as u8;
        if percent as i16 != last_percent || last_emit.elapsed().as_millis() >= 150 {
            last_percent = percent as i16;
            last_emit = Instant::now();
            let _ = app.emit(
                EVENT_MODEL_PROGRESS,
                VoiceModelProgressEvent {
                    model_key: spec.key.to_string(),
                    downloaded_bytes,
                    total_bytes,
                    percent,
                    stage: "downloading".to_string(),
                },
            );
        }
    }

    file.flush()
        .map_err(|e| format!("Failed to flush downloaded model file: {e}"))?;
    drop(file);

    let _ = app.emit(
        EVENT_MODEL_PROGRESS,
        VoiceModelProgressEvent {
            model_key: spec.key.to_string(),
            downloaded_bytes,
            total_bytes,
            percent: 100,
            stage: "verifying".to_string(),
        },
    );

    let digest = format!("{:x}", hasher.finalize());
    if digest != spec.sha256 {
        let _ = fs::remove_file(&part_path);
        return Err(format!(
            "Model checksum mismatch for {}. Please try downloading again.",
            spec.label
        ));
    }

    if dest_path.exists() {
        let _ = fs::remove_file(&dest_path);
    }
    fs::rename(&part_path, &dest_path)
        .map_err(|e| format!("Failed to finalize model file: {e}"))?;

    let _ = app.emit(
        EVENT_MODEL_PROGRESS,
        VoiceModelProgressEvent {
            model_key: spec.key.to_string(),
            downloaded_bytes: spec.size_bytes,
            total_bytes: spec.size_bytes,
            percent: 100,
            stage: "ready".to_string(),
        },
    );

    Ok(())
}

pub fn cancel_model_download(state: &WhisperModelState, model_key: &str) {
    let normalized = normalize_model_key(model_key);
    if let Ok(cancels) = state.cancel_downloads.lock() {
        if let Some(flag) = cancels.get(normalized) {
            flag.store(true, Ordering::Relaxed);
        }
    }
}

pub fn delete_model(
    app: &AppHandle,
    state: &WhisperModelState,
    model_key: &str,
) -> Result<(), String> {
    let normalized = normalize_model_key(model_key);
    let spec = find_model_spec(normalized)
        .ok_or_else(|| format!("Unknown speech model: {model_key}"))?;

    cancel_model_download(state, normalized);

    if let Ok(mut loaded) = state.loaded.lock() {
        if loaded.as_ref().map(|m| m.key.as_str()) == Some(spec.key) {
            *loaded = None;
        }
    }

    let dir = models_dir(app)?;
    let dest_path = model_file_path(&dir, spec);
    if dest_path.exists() {
        fs::remove_file(&dest_path)
            .map_err(|e| format!("Failed to delete {}: {e}", spec.label))?;
    }
    let part_path = dir.join(format!("{}.part", spec.file_name));
    if part_path.exists() {
        let _ = fs::remove_file(&part_path);
    }

    Ok(())
}

pub async fn ensure_loaded_context(
    app: &AppHandle,
    state: &WhisperModelState,
    model_key: &str,
) -> Result<Arc<WhisperContext>, String> {
    let normalized = normalize_model_key(model_key);
    let spec = find_model_spec(normalized)
        .ok_or_else(|| format!("Unknown speech model: {model_key}"))?;

    if let Ok(guard) = state.loaded.lock() {
        if let Some(ref loaded) = *guard {
            if loaded.key == spec.key {
                return Ok(Arc::clone(&loaded.ctx));
            }
        }
    }

    let dir = models_dir(app)?;
    let path = model_file_path(&dir, spec);
    if !is_model_file_ready(&path, spec) {
        return Err(format!("{} is not downloaded yet.", spec.label));
    }

    let _ = app.emit(
        EVENT_MODEL_PROGRESS,
        VoiceModelProgressEvent {
            model_key: spec.key.to_string(),
            downloaded_bytes: spec.size_bytes,
            total_bytes: spec.size_bytes,
            percent: 100,
            stage: "loading".to_string(),
        },
    );

    let path_for_load = path.clone();
    let ctx = tauri::async_runtime::spawn_blocking(move || -> Result<WhisperContext, String> {
        INSTALL_WHISPER_LOGS.call_once(|| {
            whisper_rs::install_logging_hooks();
        });
        let params = WhisperContextParameters::default();
        WhisperContext::new_with_params(&path_for_load, params)
            .map_err(|e| format!("Failed to initialize native speech model: {e}"))
    })
    .await
    .map_err(|e| format!("Speech model init task failed: {e}"))??;

    let arc_ctx = Arc::new(ctx);
    if let Ok(mut guard) = state.loaded.lock() {
        *guard = Some(LoadedWhisperModel {
            key: spec.key.to_string(),
            ctx: Arc::clone(&arc_ctx),
        });
    }

    Ok(arc_ctx)
}
