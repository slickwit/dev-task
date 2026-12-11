// Microphone capture returning 16 kHz mono Float32Array + WAV encoder

export const TARGET_SAMPLE_RATE = 16000;

/**
 * Downsample mono Float32 PCM audio from `inputRate` to `targetRate` using linear interpolation.
 */
export function resampleTo16k(
	input: Float32Array,
	inputRate: number,
	targetRate = TARGET_SAMPLE_RATE,
): Float32Array {
	if (inputRate === targetRate || input.length === 0) {
		return input;
	}

	const ratio = inputRate / targetRate;
	const outputLength = Math.max(1, Math.round(input.length / ratio));
	const output = new Float32Array(outputLength);

	for (let i = 0; i < outputLength; i++) {
		const srcIndex = i * ratio;
		const low = Math.floor(srcIndex);
		const high = Math.min(low + 1, input.length - 1);
		const frac = srcIndex - low;
		output[i] = input[low] * (1 - frac) + input[high] * frac;
	}

	return output;
}

/**
 * Encode 16 kHz mono Float32 samples into a standard 16-bit PCM WAV Blob.
 * Accepted natively by Groq & OpenAI Whisper APIs without codec differences across OS WebViews.
 */
export function encodeWav16kMono(samples: Float32Array, sampleRate = TARGET_SAMPLE_RATE): Blob {
	const numChannels = 1;
	const bitsPerSample = 16;
	const bytesPerSample = bitsPerSample / 8;
	const dataLength = samples.length * bytesPerSample;
	const buffer = new ArrayBuffer(44 + dataLength);
	const view = new DataView(buffer);

	const writeAscii = (offset: number, str: string) => {
		for (let i = 0; i < str.length; i++) {
			view.setUint8(offset + i, str.charCodeAt(i));
		}
	};

	writeAscii(0, "RIFF");
	view.setUint32(4, 36 + dataLength, true);
	writeAscii(8, "WAVE");
	writeAscii(12, "fmt ");
	view.setUint32(16, 16, true); // PCM chunk size
	view.setUint16(20, 1, true); // PCM format
	view.setUint16(22, numChannels, true);
	view.setUint32(24, sampleRate, true);
	view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
	view.setUint16(32, numChannels * bytesPerSample, true);
	view.setUint16(34, bitsPerSample, true);
	writeAscii(36, "data");
	view.setUint32(40, dataLength, true);

	let offset = 44;
	for (let i = 0; i < samples.length; i++) {
		const clamped = Math.max(-1, Math.min(1, samples[i]));
		view.setInt16(offset, clamped < 0
			? clamped * 0x8000
			: clamped * 0x7FFF, true);
		offset += 2;
	}

	return new Blob([buffer], { type: "audio/wav" });
}

export interface RecorderCallbacks {
	onLevel?: (level: number) => void;
	deviceId?: string;
	gain?: number;
}

export interface SegmentStats {
	durationSec: number;
	hasSpeech: boolean;
	silenceDurationSec: number;
}

const SPEECH_RMS_THRESHOLD = 0.014;

export class MicrophoneRecorder {
	private stream: MediaStream | null = null;
	private audioContext: AudioContext | null = null;
	private source: MediaStreamAudioSourceNode | null = null;
	private gainNode: GainNode | null = null;
	private processor: ScriptProcessorNode | null = null;
	private silentGain: GainNode | null = null;
	private chunks: Float32Array[] = [];
	private totalSegmentSamples = 0;
	private hasSpeechInSegment = false;
	private lastSpeechAt = 0;
	private inputSampleRate = 48000;
	private recording = false;

	async start(callbacks?: RecorderCallbacks): Promise<void> {
		if (this.recording) {
			return;
		}
		if (!navigator.mediaDevices?.getUserMedia) {
			throw new Error("Microphone access is not available in this environment.");
		}

		const baseAudio: MediaTrackConstraints = {
			channelCount: 1,
			echoCancellation: true,
			noiseSuppression: true,
			autoGainControl: true,
		};

		let stream: MediaStream;
		const preferredId = callbacks?.deviceId && callbacks.deviceId !== "default"
			? callbacks.deviceId
			: undefined;

		try {
			stream = await navigator.mediaDevices.getUserMedia({
				audio: preferredId
					? {
							...baseAudio,
							deviceId: { exact: preferredId },
						}
					: baseAudio,
			});
		}
		catch {
			// Fall back to default OS microphone if the saved device was unplugged
			stream = await navigator.mediaDevices.getUserMedia({ audio: baseAudio });
		}

		const Ctx = window.AudioContext
			|| (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
		if (!Ctx) {
			stream.getTracks().forEach(track => track.stop());
			throw new Error("Web Audio API is not supported.");
		}

		const audioContext = new Ctx();
		if (audioContext.state === "suspended") {
			await audioContext.resume();
		}

		const source = audioContext.createMediaStreamSource(stream);
		const gainNode = audioContext.createGain();
		const targetGain = typeof callbacks?.gain === "number"
			? Math.max(0.1, Math.min(3.0, callbacks.gain))
			: 1.0;
		gainNode.gain.value = targetGain;

		// ScriptProcessorNode works reliably across WebView2 and WKWebView without extra worker files
		const processor = audioContext.createScriptProcessor(4096, 1, 1);
		const silentGain = audioContext.createGain();
		silentGain.gain.value = 0;

		this.chunks = [];
		this.totalSegmentSamples = 0;
		this.hasSpeechInSegment = false;
		this.lastSpeechAt = 0;
		this.inputSampleRate = audioContext.sampleRate;

		processor.onaudioprocess = (event) => {
			if (!this.recording) {
				return;
			}
			const channelData = event.inputBuffer.getChannelData(0);
			const copy = new Float32Array(channelData.length);
			copy.set(channelData);
			this.chunks.push(copy);
			this.totalSegmentSamples += copy.length;

			let sumSquares = 0;
			for (let i = 0; i < copy.length; i++) {
				sumSquares += copy[i] * copy[i];
			}
			const rms = Math.sqrt(sumSquares / copy.length);
			if (rms >= SPEECH_RMS_THRESHOLD) {
				this.hasSpeechInSegment = true;
				this.lastSpeechAt = Date.now();
			}

			if (callbacks?.onLevel) {
				// Boost gently so normal speaking voice maps nicely to 0..1
				callbacks.onLevel(Math.min(1, rms * 5.5));
			}
		};

		source.connect(gainNode);
		gainNode.connect(processor);
		processor.connect(silentGain);
		silentGain.connect(audioContext.destination);

		this.stream = stream;
		this.audioContext = audioContext;
		this.source = source;
		this.gainNode = gainNode;
		this.processor = processor;
		this.silentGain = silentGain;
		this.recording = true;
	}

	setGain(gain: number): void {
		if (this.gainNode) {
			this.gainNode.gain.value = Math.max(0.1, Math.min(3.0, gain));
		}
	}

	getSegmentStats(): SegmentStats {
		const durationSec = this.inputSampleRate > 0
			? this.totalSegmentSamples / this.inputSampleRate
			: 0;
		const silenceDurationSec = this.lastSpeechAt > 0
			? Math.max(0, (Date.now() - this.lastSpeechAt) / 1000)
			: 0;
		return {
			durationSec,
			hasSpeech: this.hasSpeechInSegment,
			silenceDurationSec,
		};
	}

	/** Snapshot the current speech segment at 16 kHz without clearing the rolling buffer. */
	getSegmentAudio16k(): Float32Array {
		if (this.totalSegmentSamples === 0) {
			return new Float32Array(0);
		}
		const merged = new Float32Array(this.totalSegmentSamples);
		let offset = 0;
		for (const chunk of this.chunks) {
			merged.set(chunk, offset);
			offset += chunk.length;
		}
		return resampleTo16k(merged, this.inputSampleRate, TARGET_SAMPLE_RATE);
	}

	/** Return the current speech segment at 16 kHz and reset the buffer for the next phrase. */
	commitSegment(): Float32Array {
		const audio = this.getSegmentAudio16k();
		this.chunks = [];
		this.totalSegmentSamples = 0;
		this.hasSpeechInSegment = false;
		this.lastSpeechAt = 0;
		return audio;
	}

	async stop(): Promise<Float32Array> {
		if (!this.recording) {
			return new Float32Array(0);
		}
		this.recording = false;

		const audio = this.getSegmentAudio16k();
		await this.cleanup();
		return audio;
	}

	async cancel(): Promise<void> {
		this.recording = false;
		await this.cleanup();
	}

	private async cleanup(): Promise<void> {
		this.chunks = [];
		this.totalSegmentSamples = 0;
		this.hasSpeechInSegment = false;
		this.lastSpeechAt = 0;
		try {
			this.processor?.disconnect();
			this.gainNode?.disconnect();
			this.source?.disconnect();
			this.silentGain?.disconnect();
		}
		catch {
			// Ignore disconnect errors during teardown
		}
		if (this.processor) {
			this.processor.onaudioprocess = null;
		}
		this.stream?.getTracks().forEach(track => track.stop());
		if (this.audioContext && this.audioContext.state !== "closed") {
			await this.audioContext.close().catch(() => {});
		}
		this.stream = null;
		this.audioContext = null;
		this.source = null;
		this.gainNode = null;
		this.processor = null;
		this.silentGain = null;
	}
}
