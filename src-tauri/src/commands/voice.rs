use crate::services::meeting_audio_service::{
    drain_capture_samples, list_input_device_names, start_capture, stop_capture,
    MeetingAudioState, MeetingAudioStatus,
};

#[tauri::command]
pub fn start_meeting_audio(
    state: tauri::State<'_, MeetingAudioState>,
    include_mic: bool,
    include_system: bool,
    mic_name: Option<String>,
    mic_gain: Option<f32>,
) -> Result<MeetingAudioStatus, String> {
    start_capture(
        &state,
        include_mic,
        include_system,
        mic_name,
        mic_gain.unwrap_or(1.0),
    )
}

#[tauri::command]
pub fn drain_meeting_audio_16k(state: tauri::State<'_, MeetingAudioState>) -> Vec<f32> {
    drain_capture_samples(&state)
}

#[tauri::command]
pub fn stop_meeting_audio(state: tauri::State<'_, MeetingAudioState>) -> Vec<f32> {
    stop_capture(&state)
}

#[tauri::command]
pub fn list_audio_input_devices() -> Vec<String> {
    list_input_device_names()
}
