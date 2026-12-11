use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{SampleFormat, Stream, StreamConfig};
use serde::Serialize;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};

const TARGET_SAMPLE_RATE: u32 = 16_000;
const MAX_BUFFERED_SAMPLES: usize = TARGET_SAMPLE_RATE as usize * 60 * 5; // 5 min safety cap

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MeetingAudioStatus {
    pub active: bool,
    pub mic_active: bool,
    pub loopback_active: bool,
    pub message: String,
}

struct ActiveCapture {
    // Keep streams alive on main/worker thread; cpal::Stream is !Send on some platforms,
    // so we manage them on a dedicated capture thread.
    stop_flag: Arc<AtomicBool>,
    buffer: Arc<Mutex<Vec<f32>>>,
    join_handle: Option<std::thread::JoinHandle<()>>,
}

pub struct MeetingAudioState {
    capture: Mutex<Option<ActiveCapture>>,
}

impl Default for MeetingAudioState {
    fn default() -> Self {
        Self {
            capture: Mutex::new(None),
        }
    }
}

fn mix_to_mono_and_resample(
    data: &[f32],
    channels: usize,
    input_rate: u32,
) -> Vec<f32> {
    if data.is_empty() || channels == 0 || input_rate == 0 {
        return Vec::new();
    }

    let frame_count = data.len() / channels;
    let mut mono = Vec::with_capacity(frame_count);
    for frame in data.chunks_exact(channels) {
        let sum: f32 = frame.iter().copied().sum();
        mono.push(sum / channels as f32);
    }

    if input_rate == TARGET_SAMPLE_RATE || mono.is_empty() {
        return mono;
    }

    let ratio = input_rate as f64 / TARGET_SAMPLE_RATE as f64;
    let out_len = ((mono.len() as f64) / ratio).round().max(1.0) as usize;
    let mut out = Vec::with_capacity(out_len);
    for i in 0..out_len {
        let src_idx = (i as f64) * ratio;
        let low = (src_idx.floor() as usize).min(mono.len() - 1);
        let high = (low + 1).min(mono.len() - 1);
        let frac = (src_idx - low as f64) as f32;
        out.push(mono[low] * (1.0 - frac) + mono[high] * frac);
    }
    out
}

fn push_samples(buffer: &Arc<Mutex<Vec<f32>>>, samples: &[f32]) {
    if samples.is_empty() {
        return;
    }
    if let Ok(mut buf) = buffer.lock() {
        buf.extend_from_slice(samples);
        if buf.len() > MAX_BUFFERED_SAMPLES {
            let excess = buf.len() - MAX_BUFFERED_SAMPLES;
            buf.drain(0..excess);
        }
    }
}

fn build_f32_input_stream(
    device: &cpal::Device,
    config: &StreamConfig,
    sample_format: SampleFormat,
    buffer: Arc<Mutex<Vec<f32>>>,
    gain: f32,
) -> Result<Stream, String> {
    let channels = config.channels as usize;
    let rate = config.sample_rate.0;

    let stream = match sample_format {
        SampleFormat::F32 => device
            .build_input_stream(
                config,
                move |data: &[f32], _| {
                    let mut resampled = mix_to_mono_and_resample(data, channels, rate);
                    if (gain - 1.0).abs() > f32::EPSILON {
                        for s in &mut resampled {
                            *s = (*s * gain).clamp(-1.0, 1.0);
                        }
                    }
                    push_samples(&buffer, &resampled);
                },
                |err| eprintln!("Meeting audio stream error: {err}"),
                None,
            )
            .map_err(|e| e.to_string())?,
        SampleFormat::I16 => device
            .build_input_stream(
                config,
                move |data: &[i16], _| {
                    let floats: Vec<f32> = data.iter().map(|&s| s as f32 / i16::MAX as f32).collect();
                    let mut resampled = mix_to_mono_and_resample(&floats, channels, rate);
                    if (gain - 1.0).abs() > f32::EPSILON {
                        for s in &mut resampled {
                            *s = (*s * gain).clamp(-1.0, 1.0);
                        }
                    }
                    push_samples(&buffer, &resampled);
                },
                |err| eprintln!("Meeting audio stream error: {err}"),
                None,
            )
            .map_err(|e| e.to_string())?,
        SampleFormat::U16 => device
            .build_input_stream(
                config,
                move |data: &[u16], _| {
                    let floats: Vec<f32> = data
                        .iter()
                        .map(|&s| (s as f32 - 32768.0) / 32768.0)
                        .collect();
                    let mut resampled = mix_to_mono_and_resample(&floats, channels, rate);
                    if (gain - 1.0).abs() > f32::EPSILON {
                        for s in &mut resampled {
                            *s = (*s * gain).clamp(-1.0, 1.0);
                        }
                    }
                    push_samples(&buffer, &resampled);
                },
                |err| eprintln!("Meeting audio stream error: {err}"),
                None,
            )
            .map_err(|e| e.to_string())?,
        other => {
            return Err(format!("Unsupported audio sample format: {other:?}"));
        }
    };

    stream.play().map_err(|e| e.to_string())?;
    Ok(stream)
}

pub fn list_input_device_names() -> Vec<String> {
    let host = cpal::default_host();
    let Ok(devices) = host.input_devices() else {
        return Vec::new();
    };
    devices.filter_map(|d| d.name().ok()).collect()
}

pub fn start_capture(
    state: &MeetingAudioState,
    include_mic: bool,
    include_system: bool,
    mic_name: Option<String>,
    mic_gain: f32,
) -> Result<MeetingAudioStatus, String> {
    stop_capture(state);

    let stop_flag = Arc::new(AtomicBool::new(false));
    let buffer = Arc::new(Mutex::new(Vec::<f32>::new()));
    let (tx, rx) = std::sync::mpsc::channel::<Result<MeetingAudioStatus, String>>();

    let thread_stop = Arc::clone(&stop_flag);
    let thread_buf = Arc::clone(&buffer);
    let clamped_gain = mic_gain.clamp(0.1, 3.0);

    let join_handle = std::thread::spawn(move || {
        let host = cpal::default_host();
        let mut streams: Vec<Stream> = Vec::new();
        let mut mic_active = false;
        let mut loopback_active = false;

        if include_mic {
            let preferred_mic = mic_name
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .and_then(|target| {
                    host.input_devices().ok().and_then(|mut devs| {
                        devs.find(|d| {
                            d.name()
                                .map(|n| n == target || n.contains(target) || target.contains(&n))
                                .unwrap_or(false)
                        })
                    })
                });

            if let Some(mic_dev) = preferred_mic.or_else(|| host.default_input_device()) {
                if let Ok(cfg) = mic_dev.default_input_config() {
                    let fmt = cfg.sample_format();
                    let stream_cfg: StreamConfig = cfg.into();
                    if let Ok(s) = build_f32_input_stream(
                        &mic_dev,
                        &stream_cfg,
                        fmt,
                        Arc::clone(&thread_buf),
                        clamped_gain,
                    ) {
                        streams.push(s);
                        mic_active = true;
                    }
                }
            }
        }

        // On Windows WASAPI, building an input stream on an output device captures system loopback audio!
        if include_system {
            if let Some(out_dev) = host.default_output_device() {
                if let Ok(cfg) = out_dev.default_output_config() {
                    let fmt = cfg.sample_format();
                    let stream_cfg: StreamConfig = cfg.into();
                    if let Ok(s) = build_f32_input_stream(
                        &out_dev,
                        &stream_cfg,
                        fmt,
                        Arc::clone(&thread_buf),
                        1.0,
                    ) {
                        streams.push(s);
                        loopback_active = true;
                    }
                }
            }
        }

        if streams.is_empty() {
            let _ = tx.send(Err(
                "Could not open microphone or system audio loopback device.".to_string(),
            ));
            return;
        }

        let message = match (mic_active, loopback_active) {
            (true, true) => "Recording Mic + System Audio".to_string(),
            (false, true) => "Recording System Audio only".to_string(),
            (true, false) => "Recording Mic (system loopback unavailable on this OS/device)".to_string(),
            (false, false) => "No audio input active".to_string(),
        };

        let _ = tx.send(Ok(MeetingAudioStatus {
            active: true,
            mic_active,
            loopback_active,
            message,
        }));

        while !thread_stop.load(Ordering::Relaxed) {
            std::thread::sleep(std::time::Duration::from_millis(80));
        }

        drop(streams);
    });

    let status = rx
        .recv_timeout(std::time::Duration::from_secs(3))
        .map_err(|_| "Timed out initializing audio capture.".to_string())??;

    if let Ok(mut guard) = state.capture.lock() {
        *guard = Some(ActiveCapture {
            stop_flag,
            buffer,
            join_handle: Some(join_handle),
        });
    }

    Ok(status)
}

pub fn drain_capture_samples(state: &MeetingAudioState) -> Vec<f32> {
    let Ok(guard) = state.capture.lock() else {
        return Vec::new();
    };
    let Some(active) = guard.as_ref() else {
        return Vec::new();
    };
    let out = if let Ok(mut buf) = active.buffer.lock() {
        std::mem::take(&mut *buf)
    } else {
        Vec::new()
    };
    out
}

pub fn stop_capture(state: &MeetingAudioState) -> Vec<f32> {
    let active = state
        .capture
        .lock()
        .ok()
        .and_then(|mut guard| guard.take());

    let Some(mut cap) = active else {
        return Vec::new();
    };

    cap.stop_flag.store(true, Ordering::Relaxed);
    if let Some(handle) = cap.join_handle.take() {
        let _ = handle.join();
    }

    cap.buffer
        .lock()
        .map(|mut buf| std::mem::take(&mut *buf))
        .unwrap_or_default()
}
