use cpal::traits::DeviceTrait;
use cpal::{Host, Stream, StreamConfig};
use reqwest::blocking::multipart;
use ringbuf::traits::Consumer;
use ringbuf::HeapCons;
use serde::Deserialize;
use std::{
    collections::VecDeque,
    sync::{
        atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering},
        mpsc, Arc,
    },
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter};
use whisper_rs::{FullParams, SamplingStrategy, WhisperContext, WhisperState};

use crate::{
    commands::settings::read_voice_api_key,
    models::voice_state::{
        find_model_spec, normalize_model_key, ActiveMicTest, ActiveVoiceSession, VoiceCommitEvent,
        VoiceErrorEvent, VoiceLevelEvent, VoicePartialEvent, VoiceSessionStartOptions,
        VoiceSessionState, VoiceSessionStatus, WhisperModelState,
    },
    services::{
        audio_capture::{
            build_ringbuf_input_stream, create_audio_ring_buffer, encode_wav_16k_mono,
            find_input_device, TARGET_SAMPLE_RATE,
        },
        meeting_audio_service::open_loopback_stream,
        whisper_model_service::ensure_loaded_context,
    },
};

pub const EVENT_VOICE_PARTIAL: &str = "voice://partial";
pub const EVENT_VOICE_COMMIT: &str = "voice://commit";
pub const EVENT_VOICE_LEVEL: &str = "voice://level";
pub const EVENT_VOICE_ERROR: &str = "voice://error";

const SPEECH_RMS_THRESHOLD: f32 = 0.012;
const PRE_ROLL_MAX_SAMPLES: usize = (TARGET_SAMPLE_RATE as usize) * 25 / 100; // 250ms
const MIN_PHRASE_SAMPLES: usize = (TARGET_SAMPLE_RATE as usize) * 40 / 100; // 400ms
const MIN_VOICED_SAMPLES: usize = (TARGET_SAMPLE_RATE as usize) * 10 / 100; // 100ms voiced energy
const SILENCE_COMMIT_SAMPLES: usize = (TARGET_SAMPLE_RATE as usize) * 70 / 100; // 700ms pause
const TAIL_KEEP_SAMPLES: usize = (TARGET_SAMPLE_RATE as usize) * 15 / 100; // 150ms tail after speech
const MAX_PHRASE_SAMPLES: usize = (TARGET_SAMPLE_RATE as usize) * 15; // 15s cap
const LIVE_DRAFT_INTERVAL_MS: u128 = 800;

#[derive(Clone, Debug, PartialEq)]
pub struct PhraseCommit {
    pub segment_id: u64,
    pub samples: Vec<f32>,
}

pub struct PhraseTracker {
    pre_roll: VecDeque<f32>,
    phrase: Vec<f32>,
    in_speech: bool,
    voiced_samples: usize,
    trailing_silence_samples: usize,
    segment_id: u64,
}

impl Default for PhraseTracker {
    fn default() -> Self {
        Self::new()
    }
}

impl PhraseTracker {
    pub fn new() -> Self {
        Self {
            pre_roll: VecDeque::with_capacity(PRE_ROLL_MAX_SAMPLES),
            phrase: Vec::with_capacity(TARGET_SAMPLE_RATE as usize * 8),
            in_speech: false,
            voiced_samples: 0,
            trailing_silence_samples: 0,
            segment_id: 1,
        }
    }

    pub fn current_segment_id(&self) -> u64 {
        self.segment_id
    }

    pub fn is_in_speech(&self) -> bool {
        self.in_speech
    }

    pub fn snapshot_phrase(&self) -> Option<(u64, Vec<f32>)> {
        if !self.in_speech || self.phrase.len() < MIN_PHRASE_SAMPLES {
            return None;
        }
        Some((self.segment_id, self.phrase.clone()))
    }

    pub fn push_chunk(&mut self, chunk: &[f32]) -> Option<PhraseCommit> {
        if chunk.is_empty() {
            return None;
        }

        let rms = compute_rms(chunk);
        let is_voiced = rms >= SPEECH_RMS_THRESHOLD;

        if !self.in_speech {
            if is_voiced {
                self.in_speech = true;
                self.phrase.clear();
                self.phrase.extend(self.pre_roll.iter().copied());
                self.pre_roll.clear();
                self.phrase.extend_from_slice(chunk);
                self.voiced_samples = chunk.len();
                self.trailing_silence_samples = 0;
            } else {
                for &s in chunk {
                    if self.pre_roll.len() >= PRE_ROLL_MAX_SAMPLES {
                        self.pre_roll.pop_front();
                    }
                    self.pre_roll.push_back(s);
                }
            }
            return None;
        }

        self.phrase.extend_from_slice(chunk);
        if is_voiced {
            self.voiced_samples += chunk.len();
            self.trailing_silence_samples = 0;
        } else {
            self.trailing_silence_samples += chunk.len();
        }

        if self.phrase.len() >= MAX_PHRASE_SAMPLES {
            return self.commit_current(false);
        }

        if self.trailing_silence_samples >= SILENCE_COMMIT_SAMPLES {
            return self.commit_current(true);
        }

        None
    }

    pub fn flush_final(&mut self) -> Option<PhraseCommit> {
        if !self.in_speech {
            return None;
        }
        if self.voiced_samples >= MIN_VOICED_SAMPLES && self.phrase.len() >= MIN_PHRASE_SAMPLES {
            self.commit_current(true)
        } else {
            self.reset_phrase(false);
            None
        }
    }

    fn commit_current(&mut self, trim_silence: bool) -> Option<PhraseCommit> {
        let valid =
            self.voiced_samples >= MIN_VOICED_SAMPLES && self.phrase.len() >= MIN_PHRASE_SAMPLES;
        if !valid {
            self.reset_phrase(false);
            return None;
        }

        let mut samples = std::mem::take(&mut self.phrase);
        if trim_silence && self.trailing_silence_samples > TAIL_KEEP_SAMPLES {
            let trim_amount = self.trailing_silence_samples - TAIL_KEEP_SAMPLES;
            if samples.len() > trim_amount + MIN_PHRASE_SAMPLES {
                samples.truncate(samples.len() - trim_amount);
            }
        }

        let id = self.segment_id;
        self.reset_phrase(true);
        Some(PhraseCommit {
            segment_id: id,
            samples,
        })
    }

    fn reset_phrase(&mut self, advance_id: bool) {
        self.phrase.clear();
        self.pre_roll.clear();
        self.in_speech = false;
        self.voiced_samples = 0;
        self.trailing_silence_samples = 0;
        if advance_id {
            self.segment_id += 1;
        }
    }
}

pub fn compute_rms(samples: &[f32]) -> f32 {
    if samples.is_empty() {
        return 0.0;
    }
    let sum_sq: f64 = samples.iter().map(|&s| (s as f64) * (s as f64)).sum();
    (sum_sq / samples.len() as f64).sqrt() as f32
}

pub fn normalize_audio_level(samples: &[f32]) -> f32 {
    (compute_rms(samples) * 5.5).clamp(0.0, 1.0)
}

pub fn compute_audio_ctx(sample_count: usize) -> i32 {
    let sec = sample_count as f32 / TARGET_SAMPLE_RATE as f32;
    let needed = (sec * 50.0).ceil() as i32 + 64;
    let aligned = ((needed + 63) / 64) * 64;
    aligned.clamp(256, 1500)
}

pub fn recommended_whisper_threads() -> i32 {
    let cores = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(4);
    cores.saturating_sub(1).clamp(1, 8) as i32
}

pub fn mix_streams(mic: &[f32], loopback: &[f32]) -> Vec<f32> {
    if loopback.is_empty() {
        return mic.to_vec();
    }
    if mic.is_empty() {
        return loopback.to_vec();
    }
    let min_len = mic.len().min(loopback.len());
    let max_len = mic.len().max(loopback.len());
    let mut mixed = Vec::with_capacity(max_len);
    for i in 0..min_len {
        mixed.push((mic[i] + loopback[i]).clamp(-1.0, 1.0));
    }
    if mic.len() > min_len {
        mixed.extend_from_slice(&mic[min_len..]);
    } else if loopback.len() > min_len {
        mixed.extend_from_slice(&loopback[min_len..]);
    }
    mixed
}

pub fn clean_whisper_transcript(raw: &str) -> String {
    let mut text = raw.to_string();
    for marker in [
        "[BLANK_AUDIO]",
        "[blank_audio]",
        "(blank audio)",
        "[Silence]",
        "[silence]",
        "(silence)",
        "[Music]",
        "[music]",
        "[ Pause ]",
        "[pause]",
    ] {
        text = text.replace(marker, " ");
    }

    let collapsed: String = text.split_whitespace().collect::<Vec<_>>().join(" ");
    let trimmed = collapsed.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    if trimmed.chars().all(|c| !c.is_alphanumeric()) {
        return String::new();
    }
    trimmed.to_string()
}

fn now_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

enum InferJob {
    Draft {
        segment_id: u64,
        samples: Vec<f32>,
    },
    Commit {
        segment_id: u64,
        samples: Vec<f32>,
        created_at_ms: u64,
    },
    Shutdown,
}

fn run_local_whisper_pass(
    state: &mut WhisperState,
    samples: &[f32],
    language: &str,
    multilingual: bool,
    is_draft: bool,
    threads: i32,
    cancel_flag: &Arc<AtomicBool>,
) -> Result<String, String> {
    let mut params = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
    params.set_n_threads(threads);
    params.set_audio_ctx(compute_audio_ctx(samples.len()));
    params.set_single_segment(is_draft);
    params.set_no_context(true);
    params.set_no_timestamps(true);
    params.set_print_special(false);
    params.set_print_progress(false);
    params.set_print_realtime(false);
    params.set_print_timestamps(false);
    params.set_suppress_blank(true);
    params.set_suppress_nst(true);

    if multilingual {
        let trimmed_lang = language.trim();
        if trimmed_lang.is_empty() || trimmed_lang == "auto" {
            params.set_detect_language(true);
        } else {
            params.set_language(Some(trimmed_lang));
        }
    }

    if let Err(err) = state.full(params, samples) {
        if cancel_flag.load(Ordering::Relaxed) {
            return Ok(String::new());
        }
        return Err(format!("Whisper inference failed: {err}"));
    }

    let mut raw = String::new();
    let n_segments = state.full_n_segments();
    for i in 0..n_segments {
        if let Some(seg) = state.get_segment(i) {
            if seg.no_speech_probability() > 0.78 {
                continue;
            }
            if let Ok(seg_str) = seg.to_str_lossy() {
                raw.push_str(&seg_str);
            }
        }
    }

    Ok(clean_whisper_transcript(&raw))
}

#[derive(Deserialize)]
struct CloudTranscriptionResponse {
    text: Option<String>,
}

#[derive(Deserialize)]
struct CloudErrorEnvelope {
    error: Option<CloudErrorDetail>,
}

#[derive(Deserialize)]
struct CloudErrorDetail {
    message: Option<String>,
}

fn transcribe_via_cloud(
    client: &reqwest::blocking::Client,
    provider: &str,
    api_key: &str,
    language: &str,
    samples: &[f32],
) -> Result<String, String> {
    let trimmed_key = api_key.trim();
    if trimmed_key.is_empty() {
        return Err(match provider {
            "groq" => "Groq API key is missing. Add it in Settings -> Voice.".to_string(),
            _ => "OpenAI API key is missing. Add it in Settings -> Voice.".to_string(),
        });
    }

    let wav_bytes = encode_wav_16k_mono(samples, TARGET_SAMPLE_RATE);
    let file_part = multipart::Part::bytes(wav_bytes)
        .file_name("recording.wav")
        .mime_str("audio/wav")
        .map_err(|e| format!("Failed building multipart audio: {e}"))?;

    let model_name = if provider == "groq" {
        "whisper-large-v3-turbo"
    } else {
        "whisper-1"
    };

    let mut form = multipart::Form::new()
        .part("file", file_part)
        .text("model", model_name)
        .text("response_format", "json");

    let trimmed_lang = language.trim();
    if !trimmed_lang.is_empty() && trimmed_lang != "auto" {
        form = form.text("language", trimmed_lang.to_string());
    }

    let endpoint = if provider == "groq" {
        "https://api.groq.com/openai/v1/audio/transcriptions"
    } else {
        "https://api.openai.com/v1/audio/transcriptions"
    };

    let response = client
        .post(endpoint)
        .bearer_auth(trimmed_key)
        .multipart(form)
        .send()
        .map_err(|e| format!("Cloud transcription network error: {e}"))?;

    if !response.status().is_success() {
        let status = response.status();
        let body = response.text().unwrap_or_default();
        let detail = serde_json::from_str::<CloudErrorEnvelope>(&body)
            .ok()
            .and_then(|env| env.error)
            .and_then(|err| err.message)
            .unwrap_or_else(|| status.to_string());
        let label = if provider == "groq" { "Groq" } else { "OpenAI" };
        return Err(format!("{label} transcription failed: {detail}"));
    }

    let payload = response
        .json::<CloudTranscriptionResponse>()
        .map_err(|e| format!("Invalid transcription response JSON: {e}"))?;
    Ok(clean_whisper_transcript(payload.text.as_deref().unwrap_or("")))
}

type CaptureStreamsResult = (
    Vec<Stream>,
    Option<HeapCons<f32>>,
    Option<HeapCons<f32>>,
    bool,
    bool,
);

fn spawn_capture_streams(
    host: &Host,
    include_mic: bool,
    include_loopback: bool,
    device_name: Option<&str>,
    gain_bits: Arc<AtomicU32>,
) -> Result<CaptureStreamsResult, String> {
    let mut streams: Vec<Stream> = Vec::new();
    let mut mic_cons: Option<HeapCons<f32>> = None;
    let mut loop_cons: Option<HeapCons<f32>> = None;
    let mut mic_active = false;
    let mut loopback_active = false;

    if include_mic {
        if let Some(mic_dev) = find_input_device(host, device_name) {
            if let Ok(cfg) = mic_dev.default_input_config() {
                let fmt = cfg.sample_format();
                let stream_cfg: StreamConfig = cfg.into();
                let (prod, cons) = create_audio_ring_buffer();
                if let Ok(stream) = build_ringbuf_input_stream(
                    &mic_dev,
                    &stream_cfg,
                    fmt,
                    prod,
                    Some(gain_bits),
                    "Microphone audio",
                ) {
                    streams.push(stream);
                    mic_cons = Some(cons);
                    mic_active = true;
                }
            }
        }
    }

    if include_loopback {
        let (prod, cons) = create_audio_ring_buffer();
        if let Ok(stream) = open_loopback_stream(host, prod) {
            streams.push(stream);
            loop_cons = Some(cons);
            loopback_active = true;
        }
    }

    if streams.is_empty() {
        return Err("Could not open an audio input device. Check OS microphone permissions.".to_string());
    }

    Ok((streams, mic_cons, loop_cons, mic_active, loopback_active))
}

pub async fn start_voice_session(
    app: &AppHandle,
    session_state: &VoiceSessionState,
    model_state: &WhisperModelState,
    options: VoiceSessionStartOptions,
) -> Result<VoiceSessionStatus, String> {
    stop_mic_test(session_state);
    cancel_voice_session(session_state);

    let engine = options.engine.trim().to_string();
    let model_key = normalize_model_key(&options.model).to_string();
    let multilingual = find_model_spec(&model_key)
        .map(|s| s.multilingual)
        .unwrap_or(false);

    let (whisper_ctx, cloud_api_key): (Option<Arc<WhisperContext>>, Option<String>) =
        if engine == "local" {
            let ctx = ensure_loaded_context(app, model_state, &model_key).await?;
            (Some(ctx), None)
        } else if engine == "groq" || engine == "openai" {
            let provider = engine.clone();
            let key = tauri::async_runtime::spawn_blocking(move || read_voice_api_key(&provider))
                .await
                .map_err(|e| format!("Credential lookup failed: {e}"))??
                .unwrap_or_default();
            if key.trim().is_empty() {
                return Err(match engine.as_str() {
                    "groq" => "Groq API key is missing. Add it in Settings -> Voice.".to_string(),
                    _ => "OpenAI API key is missing. Add it in Settings -> Voice.".to_string(),
                });
            }
            (None, Some(key))
        } else {
            return Err(format!("Unsupported voice engine: {}", options.engine));
        };

    let stop_flag = Arc::new(AtomicBool::new(false));
    let cancel_flag = Arc::new(AtomicBool::new(false));
    let gain_bits = Arc::new(AtomicU32::new(options.gain.clamp(0.1, 3.0).to_bits()));
    let draft_in_flight = Arc::new(AtomicBool::new(false));
    let active_segment_id = Arc::new(AtomicU64::new(1));

    let (job_tx, job_rx) = mpsc::channel::<InferJob>();
    let (init_tx, init_rx) = mpsc::channel::<Result<VoiceSessionStatus, String>>();

    let app_infer = app.clone();
    let infer_cancel = Arc::clone(&cancel_flag);
    let infer_stop = Arc::clone(&stop_flag);
    let infer_draft_busy = Arc::clone(&draft_in_flight);
    let infer_seg_id = Arc::clone(&active_segment_id);
    let infer_engine = engine.clone();
    let infer_lang = options.language.clone();

    let infer_join = std::thread::Builder::new()
        .name("devtask-voice-infer".to_string())
        .spawn(move || {
            let threads = recommended_whisper_threads();
            let mut whisper_state = whisper_ctx
                .as_ref()
                .and_then(|ctx| ctx.create_state().ok());
            if infer_engine == "local" && whisper_state.is_none() {
                let _ = app_infer.emit(
                    EVENT_VOICE_ERROR,
                    VoiceErrorEvent {
                        message: "Failed to allocate Whisper inference state.".to_string(),
                        fatal: true,
                    },
                );
                return;
            }

            let http_client = if infer_engine != "local" {
                reqwest::blocking::Client::builder()
                    .timeout(Duration::from_secs(30))
                    .build()
                    .ok()
            } else {
                None
            };

            while let Ok(job) = job_rx.recv() {
                match job {
                    InferJob::Shutdown => break,
                    InferJob::Draft {
                        segment_id,
                        samples,
                    } => {
                        let should_skip = infer_cancel.load(Ordering::Relaxed)
                            || infer_stop.load(Ordering::Relaxed)
                            || infer_seg_id.load(Ordering::Relaxed) != segment_id;
                        if !should_skip && infer_engine == "local" {
                            if let Some(ref mut st) = whisper_state {
                                if let Ok(text) = run_local_whisper_pass(
                                    st,
                                    &samples,
                                    &infer_lang,
                                    multilingual,
                                    true,
                                    threads,
                                    &infer_cancel,
                                ) {
                                    if !text.is_empty()
                                        && !infer_cancel.load(Ordering::Relaxed)
                                        && !infer_stop.load(Ordering::Relaxed)
                                        && infer_seg_id.load(Ordering::Relaxed) == segment_id
                                    {
                                        let _ = app_infer.emit(
                                            EVENT_VOICE_PARTIAL,
                                            VoicePartialEvent { text, segment_id },
                                        );
                                    }
                                }
                            }
                        }
                        infer_draft_busy.store(false, Ordering::Release);
                    }
                    InferJob::Commit {
                        segment_id,
                        samples,
                        created_at_ms,
                    } => {
                        if infer_cancel.load(Ordering::Relaxed) {
                            continue;
                        }
                        let result = if infer_engine == "local" {
                            match whisper_state.as_mut() {
                                Some(st) => run_local_whisper_pass(
                                    st,
                                    &samples,
                                    &infer_lang,
                                    multilingual,
                                    false,
                                    threads,
                                    &infer_cancel,
                                ),
                                None => Err("Whisper state unavailable.".to_string()),
                            }
                        } else if let Some(ref client) = http_client {
                            transcribe_via_cloud(
                                client,
                                &infer_engine,
                                cloud_api_key.as_deref().unwrap_or(""),
                                &infer_lang,
                                &samples,
                            )
                        } else {
                            Err("HTTP client failed to initialize.".to_string())
                        };

                        match result {
                            Ok(text) => {
                                if !text.is_empty() && !infer_cancel.load(Ordering::Relaxed) {
                                    let _ = app_infer.emit(
                                        EVENT_VOICE_COMMIT,
                                        VoiceCommitEvent {
                                            text,
                                            segment_id,
                                            created_at_ms,
                                        },
                                    );
                                }
                            }
                            Err(message) => {
                                if !infer_cancel.load(Ordering::Relaxed) {
                                    let _ = app_infer.emit(
                                        EVENT_VOICE_ERROR,
                                        VoiceErrorEvent {
                                            message,
                                            fatal: infer_engine != "local",
                                        },
                                    );
                                }
                            }
                        }
                    }
                }
            }
        })
        .map_err(|e| format!("Failed spawning inference thread: {e}"))?;

    let app_cap = app.clone();
    let cap_stop = Arc::clone(&stop_flag);
    let cap_cancel = Arc::clone(&cancel_flag);
    let cap_gain = Arc::clone(&gain_bits);
    let cap_draft_busy = Arc::clone(&draft_in_flight);
    let cap_seg_id = Arc::clone(&active_segment_id);
    let live_drafts_enabled = engine == "local" && options.live_streaming.unwrap_or(true);
    let is_meeting = options.meeting;
    let preferred_device = options.device_name.clone();

    let capture_join = std::thread::Builder::new()
        .name("devtask-voice-capture".to_string())
        .spawn(move || {
            let host = cpal::default_host();
            let opened = spawn_capture_streams(
                &host,
                true,
                is_meeting,
                preferred_device.as_deref(),
                cap_gain,
            );

            let (streams, mut mic_cons, mut loop_cons, mic_active, loopback_active) = match opened {
                Ok(v) => v,
                Err(err) => {
                    let _ = init_tx.send(Err(err));
                    let _ = job_tx.send(InferJob::Shutdown);
                    return;
                }
            };

            let message = if is_meeting {
                match (mic_active, loopback_active) {
                    (true, true) => "Recording Mic + System Audio".to_string(),
                    (false, true) => "Recording System Audio only".to_string(),
                    (true, false) => {
                        "Recording Mic (system loopback unavailable on this OS/device)".to_string()
                    }
                    (false, false) => "No audio input active".to_string(),
                }
            } else {
                "Recording microphone".to_string()
            };

            let _ = init_tx.send(Ok(VoiceSessionStatus {
                active: true,
                mic_active,
                loopback_active,
                message,
            }));

            let mut tracker = PhraseTracker::new();
            let mut mic_buf = Vec::with_capacity(4096);
            let mut loop_buf = Vec::with_capacity(4096);
            let mut last_draft_at = Instant::now();
            let mut last_draft_len: usize = 0;

            while !cap_stop.load(Ordering::Relaxed) && !cap_cancel.load(Ordering::Relaxed) {
                std::thread::sleep(Duration::from_millis(45));

                mic_buf.clear();
                loop_buf.clear();
                if let Some(ref mut cons) = mic_cons {
                    mic_buf.extend(cons.pop_iter());
                }
                if let Some(ref mut cons) = loop_cons {
                    loop_buf.extend(cons.pop_iter());
                }

                let chunk = mix_streams(&mic_buf, &loop_buf);
                let level = if chunk.is_empty() {
                    0.0
                } else {
                    normalize_audio_level(&chunk)
                };
                let _ = app_cap.emit(EVENT_VOICE_LEVEL, VoiceLevelEvent { level });

                if !chunk.is_empty() {
                    if let Some(committed) = tracker.push_chunk(&chunk) {
                        cap_seg_id.store(tracker.current_segment_id(), Ordering::Release);
                        last_draft_len = 0;
                        let _ = job_tx.send(InferJob::Commit {
                            segment_id: committed.segment_id,
                            samples: committed.samples,
                            created_at_ms: now_epoch_ms(),
                        });
                    }
                }

                if live_drafts_enabled
                    && !cap_stop.load(Ordering::Relaxed)
                    && !cap_cancel.load(Ordering::Relaxed)
                    && tracker.is_in_speech()
                    && last_draft_at.elapsed().as_millis() >= LIVE_DRAFT_INTERVAL_MS
                    && !cap_draft_busy.load(Ordering::Acquire)
                {
                    if let Some((seg_id, snapshot)) = tracker.snapshot_phrase() {
                        if snapshot.len() != last_draft_len {
                            last_draft_len = snapshot.len();
                            last_draft_at = Instant::now();
                            cap_draft_busy.store(true, Ordering::Release);
                            let _ = job_tx.send(InferJob::Draft {
                                segment_id: seg_id,
                                samples: snapshot,
                            });
                        }
                    }
                }
            }

            // Drain final buffered tail before closing streams
            drop(streams);
            if !cap_cancel.load(Ordering::Relaxed) {
                mic_buf.clear();
                loop_buf.clear();
                if let Some(ref mut cons) = mic_cons {
                    mic_buf.extend(cons.pop_iter());
                }
                if let Some(ref mut cons) = loop_cons {
                    loop_buf.extend(cons.pop_iter());
                }
                let tail = mix_streams(&mic_buf, &loop_buf);
                if !tail.is_empty() {
                    if let Some(committed) = tracker.push_chunk(&tail) {
                        cap_seg_id.store(tracker.current_segment_id(), Ordering::Release);
                        let _ = job_tx.send(InferJob::Commit {
                            segment_id: committed.segment_id,
                            samples: committed.samples,
                            created_at_ms: now_epoch_ms(),
                        });
                    }
                }
                if let Some(final_commit) = tracker.flush_final() {
                    cap_seg_id.store(tracker.current_segment_id(), Ordering::Release);
                    let _ = job_tx.send(InferJob::Commit {
                        segment_id: final_commit.segment_id,
                        samples: final_commit.samples,
                        created_at_ms: now_epoch_ms(),
                    });
                }
            }

            let _ = app_cap.emit(EVENT_VOICE_LEVEL, VoiceLevelEvent { level: 0.0 });
            let _ = job_tx.send(InferJob::Shutdown);
        })
        .map_err(|e| format!("Failed spawning capture thread: {e}"))?;

    let status = init_rx
        .recv_timeout(Duration::from_secs(4))
        .map_err(|_| "Timed out initializing audio capture.".to_string())??;

    if let Ok(mut guard) = session_state.session.lock() {
        *guard = Some(ActiveVoiceSession {
            stop_flag,
            cancel_flag,
            gain_bits,
            capture_join: Some(capture_join),
            infer_join: Some(infer_join),
        });
    }

    Ok(status)
}

pub fn stop_voice_session(session_state: &VoiceSessionState) {
    let active = session_state
        .session
        .lock()
        .ok()
        .and_then(|mut guard| guard.take());

    let Some(mut sess) = active else {
        return;
    };

    sess.stop_flag.store(true, Ordering::Release);
    if let Some(handle) = sess.capture_join.take() {
        let _ = handle.join();
    }
    if let Some(handle) = sess.infer_join.take() {
        let _ = handle.join();
    }
}

pub fn cancel_voice_session(session_state: &VoiceSessionState) {
    let active = session_state
        .session
        .lock()
        .ok()
        .and_then(|mut guard| guard.take());

    let Some(mut sess) = active else {
        return;
    };

    sess.cancel_flag.store(true, Ordering::Release);
    sess.stop_flag.store(true, Ordering::Release);
    if let Some(handle) = sess.capture_join.take() {
        let _ = handle.join();
    }
    if let Some(handle) = sess.infer_join.take() {
        let _ = handle.join();
    }
}

pub fn set_voice_gain(session_state: &VoiceSessionState, gain: f32) {
    let bits = gain.clamp(0.1, 3.0).to_bits();
    if let Ok(guard) = session_state.session.lock() {
        if let Some(ref sess) = *guard {
            sess.gain_bits.store(bits, Ordering::Relaxed);
        }
    }
    if let Ok(guard) = session_state.mic_test.lock() {
        if let Some(ref test) = *guard {
            test.gain_bits.store(bits, Ordering::Relaxed);
        }
    }
}

pub fn start_mic_test(
    app: &AppHandle,
    session_state: &VoiceSessionState,
    device_name: Option<String>,
    gain: f32,
) -> Result<(), String> {
    stop_mic_test(session_state);

    let stop_flag = Arc::new(AtomicBool::new(false));
    let gain_bits = Arc::new(AtomicU32::new(gain.clamp(0.1, 3.0).to_bits()));
    let (init_tx, init_rx) = mpsc::channel::<Result<(), String>>();

    let app_clone = app.clone();
    let thread_stop = Arc::clone(&stop_flag);
    let thread_gain = Arc::clone(&gain_bits);

    let join_handle = std::thread::Builder::new()
        .name("devtask-mic-test".to_string())
        .spawn(move || {
            let host = cpal::default_host();
            let opened = spawn_capture_streams(
                &host,
                true,
                false,
                device_name.as_deref(),
                thread_gain,
            );
            let (streams, mut mic_cons, _, _, _) = match opened {
                Ok(v) => v,
                Err(err) => {
                    let _ = init_tx.send(Err(err));
                    return;
                }
            };
            let _ = init_tx.send(Ok(()));

            let mut buf = Vec::with_capacity(2048);
            while !thread_stop.load(Ordering::Relaxed) {
                std::thread::sleep(Duration::from_millis(45));
                buf.clear();
                if let Some(ref mut cons) = mic_cons {
                    buf.extend(cons.pop_iter());
                }
                let level = normalize_audio_level(&buf);
                let _ = app_clone.emit(EVENT_VOICE_LEVEL, VoiceLevelEvent { level });
            }

            drop(streams);
            let _ = app_clone.emit(EVENT_VOICE_LEVEL, VoiceLevelEvent { level: 0.0 });
        })
        .map_err(|e| format!("Failed spawning mic test thread: {e}"))?;

    init_rx
        .recv_timeout(Duration::from_secs(3))
        .map_err(|_| "Timed out starting microphone test.".to_string())??;

    if let Ok(mut guard) = session_state.mic_test.lock() {
        *guard = Some(ActiveMicTest {
            stop_flag,
            gain_bits,
            join_handle: Some(join_handle),
        });
    }

    Ok(())
}

pub fn stop_mic_test(session_state: &VoiceSessionState) {
    let active = session_state
        .mic_test
        .lock()
        .ok()
        .and_then(|mut guard| guard.take());

    let Some(mut test) = active else {
        return;
    };

    test.stop_flag.store(true, Ordering::Relaxed);
    if let Some(handle) = test.join_handle.take() {
        let _ = handle.join();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn silence_chunk(samples: usize) -> Vec<f32> {
        vec![0.0_f32; samples]
    }

    fn tone_chunk(samples: usize, amplitude: f32) -> Vec<f32> {
        (0..samples)
            .map(|i| amplitude * ((i as f32 * 0.15).sin()))
            .collect()
    }

    #[test]
    fn phrase_tracker_segments_speech_after_silence_pause() {
        let mut tracker = PhraseTracker::new();
        // Leading silence
        assert!(tracker.push_chunk(&silence_chunk(4000)).is_none());
        assert!(!tracker.is_in_speech());

        // 0.6s speech -> starts tracking, does not commit yet
        for _ in 0..10 {
            assert!(tracker.push_chunk(&tone_chunk(960, 0.2)).is_none());
        }
        assert!(tracker.is_in_speech());
        assert!(tracker.snapshot_phrase().is_some());

        // 0.8s silence -> commits phrase and resets
        let mut committed = None;
        for _ in 0..14 {
            if let Some(c) = tracker.push_chunk(&silence_chunk(960)) {
                committed = Some(c);
                break;
            }
        }
        let c = committed.expect("expected phrase to commit after 700ms silence");
        assert_eq!(c.segment_id, 1);
        assert!(!tracker.is_in_speech());
        assert_eq!(tracker.current_segment_id(), 2);
    }

    #[test]
    fn phrase_tracker_ignores_short_click_noise() {
        let mut tracker = PhraseTracker::new();
        // Very brief 50ms click
        assert!(tracker.push_chunk(&tone_chunk(800, 0.25)).is_none());
        // Followed by 0.8s silence -> discarded without commit
        for _ in 0..14 {
            assert!(tracker.push_chunk(&silence_chunk(960)).is_none());
        }
        assert!(!tracker.is_in_speech());
        assert_eq!(tracker.current_segment_id(), 1);
    }

    #[test]
    fn clean_whisper_strips_hallucinations_and_blanks() {
        assert_eq!(clean_whisper_transcript("[BLANK_AUDIO]  "), "");
        assert_eq!(clean_whisper_transcript(" (blank audio) ... "), "");
        assert_eq!(
            clean_whisper_transcript("Hello   world [Silence] today "),
            "Hello world today"
        );
    }

    #[test]
    fn computes_bounded_audio_ctx() {
        assert_eq!(compute_audio_ctx(16_000), 256); // 1s
        assert_eq!(compute_audio_ctx(16_000 * 15), 832); // 15s
        assert_eq!(compute_audio_ctx(16_000 * 30), 1500); // 30s cap
    }
}
