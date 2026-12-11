use cpal::traits::{DeviceTrait, HostTrait};
use cpal::{Host, Stream, StreamConfig};
use ringbuf::HeapProd;

use crate::services::audio_capture::build_ringbuf_input_stream;

/// On Windows WASAPI, building an input stream on an output device captures system loopback audio.
pub fn open_loopback_stream(host: &Host, prod: HeapProd<f32>) -> Result<Stream, String> {
    let out_dev = host
        .default_output_device()
        .ok_or_else(|| "No default output audio device available for loopback.".to_string())?;
    let cfg = out_dev
        .default_output_config()
        .map_err(|e| format!("Failed to read output device config: {e}"))?;
    let fmt = cfg.sample_format();
    let stream_cfg: StreamConfig = cfg.into();

    build_ringbuf_input_stream(
        &out_dev,
        &stream_cfg,
        fmt,
        prod,
        None,
        "Meeting loopback audio",
    )
}
