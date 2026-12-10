use crate::services::meeting_audio_service::{
    drain_capture_samples, start_capture, stop_capture, MeetingAudioState, MeetingAudioStatus,
};

#[tauri::command]
pub fn start_meeting_audio(
    state: tauri::State<'_, MeetingAudioState>,
    include_mic: bool,
    include_system: bool,
) -> Result<MeetingAudioStatus, String> {
    start_capture(&state, include_mic, include_system)
}

#[tauri::command]
pub fn drain_meeting_audio_16k(state: tauri::State<'_, MeetingAudioState>) -> Vec<f32> {
    drain_capture_samples(&state)
}

#[tauri::command]
pub fn stop_meeting_audio(state: tauri::State<'_, MeetingAudioState>) -> Vec<f32> {
    stop_capture(&state)
}
