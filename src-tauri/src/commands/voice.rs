use crate::{
    models::voice_state::{
        VoiceModelStatus, VoiceSessionStartOptions, VoiceSessionState, VoiceSessionStatus,
        WhisperModelState,
    },
    services::{
        audio_capture::list_input_device_names,
        voice_service::{
            cancel_voice_session, set_voice_gain, start_mic_test, start_voice_session,
            stop_mic_test, stop_voice_session,
        },
        whisper_model_service::{
            cancel_model_download, delete_model, download_model, get_model_statuses,
        },
    },
};

#[tauri::command]
pub fn voice_list_input_devices() -> Vec<String> {
    list_input_device_names()
}

#[tauri::command]
pub async fn voice_start_session(
    app: tauri::AppHandle,
    session_state: tauri::State<'_, VoiceSessionState>,
    model_state: tauri::State<'_, WhisperModelState>,
    options: VoiceSessionStartOptions,
) -> Result<VoiceSessionStatus, String> {
    start_voice_session(&app, &session_state, &model_state, options).await
}

#[tauri::command]
pub async fn voice_stop_session(
    app: tauri::AppHandle,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        use tauri::Manager;
        let state = app.state::<VoiceSessionState>();
        stop_voice_session(&state);
    })
    .await
    .map_err(|e| format!("Failed stopping voice session: {e}"))
}

#[tauri::command]
pub async fn voice_cancel_session(
    app: tauri::AppHandle,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        use tauri::Manager;
        let state = app.state::<VoiceSessionState>();
        cancel_voice_session(&state);
    })
    .await
    .map_err(|e| format!("Failed cancelling voice session: {e}"))
}

#[tauri::command]
pub fn voice_set_gain(state: tauri::State<'_, VoiceSessionState>, gain: f32) {
    set_voice_gain(&state, gain);
}

#[tauri::command]
pub async fn voice_mic_test_start(
    app: tauri::AppHandle,
    device_name: Option<String>,
    gain: Option<f32>,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        use tauri::Manager;
        let state = app.state::<VoiceSessionState>();
        start_mic_test(&app, &state, device_name, gain.unwrap_or(1.0))
    })
    .await
    .map_err(|e| format!("Failed starting microphone test: {e}"))?
}

#[tauri::command]
pub async fn voice_mic_test_stop(app: tauri::AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        use tauri::Manager;
        let state = app.state::<VoiceSessionState>();
        stop_mic_test(&state);
    })
    .await
    .map_err(|e| format!("Failed stopping microphone test: {e}"))
}

#[tauri::command]
pub fn voice_model_status(
    app: tauri::AppHandle,
    model_state: tauri::State<'_, WhisperModelState>,
) -> Result<Vec<VoiceModelStatus>, String> {
    get_model_statuses(&app, &model_state)
}

#[tauri::command]
pub async fn voice_download_model(
    app: tauri::AppHandle,
    model_state: tauri::State<'_, WhisperModelState>,
    model_key: String,
) -> Result<(), String> {
    download_model(&app, &model_state, &model_key).await
}

#[tauri::command]
pub fn voice_cancel_model_download(
    model_state: tauri::State<'_, WhisperModelState>,
    model_key: String,
) {
    cancel_model_download(&model_state, &model_key);
}

#[tauri::command]
pub fn voice_delete_model(
    app: tauri::AppHandle,
    model_state: tauri::State<'_, WhisperModelState>,
    model_key: String,
) -> Result<(), String> {
    delete_model(&app, &model_state, &model_key)
}
