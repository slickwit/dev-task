use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{Device, Host, SampleFormat, Stream, StreamConfig};
use ringbuf::traits::{Producer, Split};
use ringbuf::{HeapCons, HeapProd, HeapRb};
use std::sync::{
    atomic::{AtomicU32, Ordering},
    Arc,
};

pub const TARGET_SAMPLE_RATE: u32 = 16_000;
pub const RINGBUF_CAPACITY_SAMPLES: usize = TARGET_SAMPLE_RATE as usize * 30;

pub fn create_audio_ring_buffer() -> (HeapProd<f32>, HeapCons<f32>) {
    let rb = HeapRb::<f32>::new(RINGBUF_CAPACITY_SAMPLES);
    rb.split()
}

pub fn mix_to_mono_and_resample(data: &[f32], channels: usize, input_rate: u32) -> Vec<f32> {
    let mut mono_scratch = Vec::new();
    let mut out = Vec::new();
    mix_to_mono_and_resample_into(data, channels, input_rate, &mut mono_scratch, &mut out);
    out
}

pub fn mix_to_mono_and_resample_into(
    data: &[f32],
    channels: usize,
    input_rate: u32,
    mono: &mut Vec<f32>,
    out: &mut Vec<f32>,
) {
    mono.clear();
    out.clear();
    if data.is_empty() || channels == 0 || input_rate == 0 {
        return;
    }

    if channels == 1 {
        mono.extend_from_slice(data);
    } else {
        let frame_count = data.len() / channels;
        mono.reserve(frame_count);
        let inv_channels = 1.0 / channels as f32;
        for frame in data.chunks_exact(channels) {
            let sum: f32 = frame.iter().copied().sum();
            mono.push(sum * inv_channels);
        }
    }

    if input_rate == TARGET_SAMPLE_RATE || mono.is_empty() {
        out.extend_from_slice(mono);
        return;
    }

    let ratio = input_rate as f64 / TARGET_SAMPLE_RATE as f64;
    let out_len = ((mono.len() as f64) / ratio).round().max(1.0) as usize;
    out.reserve(out_len);
    for i in 0..out_len {
        let src_idx = (i as f64) * ratio;
        let low = (src_idx.floor() as usize).min(mono.len() - 1);
        let high = (low + 1).min(mono.len() - 1);
        let frac = (src_idx - low as f64) as f32;
        out.push(mono[low] * (1.0 - frac) + mono[high] * frac);
    }
}

pub fn encode_wav_16k_mono(samples: &[f32], sample_rate: u32) -> Vec<u8> {
    let data_len = (samples.len() * 2) as u32;
    let mut buf = Vec::with_capacity(44 + data_len as usize);

    buf.extend_from_slice(b"RIFF");
    buf.extend_from_slice(&(36 + data_len).to_le_bytes());
    buf.extend_from_slice(b"WAVE");
    buf.extend_from_slice(b"fmt ");
    buf.extend_from_slice(&16u32.to_le_bytes()); // PCM chunk size
    buf.extend_from_slice(&1u16.to_le_bytes()); // PCM format
    buf.extend_from_slice(&1u16.to_le_bytes()); // mono
    buf.extend_from_slice(&sample_rate.to_le_bytes());
    buf.extend_from_slice(&(sample_rate * 2).to_le_bytes()); // byte rate
    buf.extend_from_slice(&2u16.to_le_bytes()); // block align
    buf.extend_from_slice(&16u16.to_le_bytes()); // bits per sample
    buf.extend_from_slice(b"data");
    buf.extend_from_slice(&data_len.to_le_bytes());

    for &sample in samples {
        let clamped = sample.clamp(-1.0, 1.0);
        let pcm = if clamped < 0.0 {
            (clamped * 32768.0).round() as i16
        } else {
            (clamped * 32767.0).round() as i16
        };
        buf.extend_from_slice(&pcm.to_le_bytes());
    }

    buf
}

pub fn list_input_device_names() -> Vec<String> {
    let host = cpal::default_host();
    let Ok(devices) = host.input_devices() else {
        return Vec::new();
    };
    devices.filter_map(|d| d.name().ok()).collect()
}

pub fn find_input_device(host: &Host, preferred_name: Option<&str>) -> Option<Device> {
    let target = preferred_name
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "default");

    if let Some(target_name) = target {
        if let Ok(devs) = host.input_devices() {
            let candidates: Vec<(String, Device)> = devs
                .filter_map(|d| d.name().ok().map(|n| (n, d)))
                .collect();

            // Exact match first, then substring fallback
            if let Some((_, dev)) = candidates.into_iter().find(|(name, _)| name == target_name) {
                return Some(dev);
            }

            if let Ok(mut devs_retry) = host.input_devices() {
                if let Some(dev) = devs_retry.find(|d| {
                    d.name()
                        .map(|n| n.contains(target_name) || target_name.contains(&n))
                        .unwrap_or(false)
                }) {
                    return Some(dev);
                }
            }
        }
    }

    host.default_input_device()
}

fn push_converted_chunk(
    floats: &[f32],
    channels: usize,
    rate: u32,
    gain_bits: &Option<Arc<AtomicU32>>,
    mono: &mut Vec<f32>,
    out: &mut Vec<f32>,
    prod: &mut HeapProd<f32>,
) {
    mix_to_mono_and_resample_into(floats, channels, rate, mono, out);
    if let Some(ref bits) = gain_bits {
        let gain = f32::from_bits(bits.load(Ordering::Relaxed)).clamp(0.1, 3.0);
        if (gain - 1.0).abs() > f32::EPSILON {
            for s in out.iter_mut() {
                *s = (*s * gain).clamp(-1.0, 1.0);
            }
        }
    }
    let _ = prod.push_slice(out);
}

pub fn build_ringbuf_input_stream(
    device: &Device,
    config: &StreamConfig,
    sample_format: SampleFormat,
    mut prod: HeapProd<f32>,
    gain_bits: Option<Arc<AtomicU32>>,
    label: &'static str,
) -> Result<Stream, String> {
    let channels = config.channels as usize;
    let rate = config.sample_rate.0;

    let mut mono_scratch = Vec::with_capacity(4096);
    let mut out_scratch = Vec::with_capacity(4096);
    let mut float_scratch = Vec::with_capacity(8192);

    let stream = match sample_format {
        SampleFormat::F32 => device
            .build_input_stream(
                config,
                move |data: &[f32], _| {
                    push_converted_chunk(
                        data,
                        channels,
                        rate,
                        &gain_bits,
                        &mut mono_scratch,
                        &mut out_scratch,
                        &mut prod,
                    );
                },
                move |err| eprintln!("{label} stream error: {err}"),
                None,
            )
            .map_err(|e| e.to_string())?,
        SampleFormat::I16 => device
            .build_input_stream(
                config,
                move |data: &[i16], _| {
                    float_scratch.clear();
                    float_scratch.extend(data.iter().map(|&s| s as f32 / 32768.0));
                    push_converted_chunk(
                        &float_scratch,
                        channels,
                        rate,
                        &gain_bits,
                        &mut mono_scratch,
                        &mut out_scratch,
                        &mut prod,
                    );
                },
                move |err| eprintln!("{label} stream error: {err}"),
                None,
            )
            .map_err(|e| e.to_string())?,
        SampleFormat::U16 => device
            .build_input_stream(
                config,
                move |data: &[u16], _| {
                    float_scratch.clear();
                    float_scratch.extend(data.iter().map(|&s| (s as f32 - 32768.0) / 32768.0));
                    push_converted_chunk(
                        &float_scratch,
                        channels,
                        rate,
                        &gain_bits,
                        &mut mono_scratch,
                        &mut out_scratch,
                        &mut prod,
                    );
                },
                move |err| eprintln!("{label} stream error: {err}"),
                None,
            )
            .map_err(|e| e.to_string())?,
        other => return Err(format!("Unsupported audio sample format: {other:?}")),
    };

    stream.play().map_err(|e| e.to_string())?;
    Ok(stream)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn downsamples_stereo_48khz_to_mono_16khz() {
        // 30ms at 48 kHz = 1440 stereo frames => 2880 interleaved samples -> 480 mono 16k samples
        let mut stereo = Vec::with_capacity(1440 * 2);
        for i in 0..1440 {
            let v = (i as f32 / 1440.0) * 0.5;
            stereo.push(v);
            stereo.push(v);
        }
        let mono_16k = mix_to_mono_and_resample(&stereo, 2, 48_000);
        assert_eq!(mono_16k.len(), 480);
        assert!(mono_16k.last().copied().unwrap_or(0.0) > 0.45);
    }

    #[test]
    fn encodes_valid_pcm_wav_header() {
        let samples = vec![0.0_f32, 0.5, -0.5, 1.0, -1.0];
        let wav = encode_wav_16k_mono(&samples, TARGET_SAMPLE_RATE);
        assert_eq!(&wav[0..4], b"RIFF");
        assert_eq!(&wav[8..12], b"WAVE");
        assert_eq!(&wav[36..40], b"data");
        assert_eq!(wav.len(), 44 + samples.len() * 2);
    }
}
