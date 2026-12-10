import { describe, expect, it } from "vitest";

import { encodeWav16kMono, resampleTo16k, TARGET_SAMPLE_RATE } from "@/features/voice/lib/audio-recorder";
import {
	escapeHtmlForParagraph,
	formatTranscriptForNote,
	transcribeAudio,
} from "@/features/voice/lib/voice-transcription";

describe("audio-recorder helpers", () => {
	it("downsamples 48 kHz mono audio cleanly to 16 kHz", () => {
		const input = new Float32Array(480);
		for (let i = 0; i < input.length; i++) {
			input[i] = Math.sin((2 * Math.PI * i) / 48);
		}
		const output = resampleTo16k(input, 48000, TARGET_SAMPLE_RATE);
		expect(output.length).toBe(160);
	});

	it("returns input unchanged when sample rate already matches 16 kHz", () => {
		const input = new Float32Array([0.1, -0.2, 0.3]);
		expect(resampleTo16k(input, TARGET_SAMPLE_RATE, TARGET_SAMPLE_RATE)).toBe(input);
	});

	it("encodes valid 16-bit PCM WAV header and payload", async () => {
		const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
		const blob = encodeWav16kMono(samples, TARGET_SAMPLE_RATE);
		expect(blob.type).toBe("audio/wav");
		expect(blob.size).toBe(44 + samples.length * 2);

		const buffer = await blob.arrayBuffer();
		const view = new DataView(buffer);
		const riff = String.fromCharCode(
			view.getUint8(0),
			view.getUint8(1),
			view.getUint8(2),
			view.getUint8(3),
		);
		const wave = String.fromCharCode(
			view.getUint8(8),
			view.getUint8(9),
			view.getUint8(10),
			view.getUint8(11),
		);
		expect(riff).toBe("RIFF");
		expect(wave).toBe("WAVE");
		expect(view.getUint32(24, true)).toBe(16000);
		expect(view.getUint16(34, true)).toBe(16);
	});
});

describe("voice-transcription helpers", () => {
	it("cleans blank audio markers and extra whitespace", () => {
		expect(formatTranscriptForNote("  [BLANK_AUDIO]  Hello   world  (blank audio) ")).toBe("Hello world");
		expect(formatTranscriptForNote("  [BLANK_AUDIO]  ")).toBe("");
	});

	it("prefixes meeting timestamp when requested", () => {
		const fixedDate = new Date(2026, 5, 1, 9, 5, 0);
		expect(
			formatTranscriptForNote("Ship v2 today", { includeTimestamp: true, now: fixedDate }),
		).toBe("[09:05] Ship v2 today");
	});

	it("escapes HTML entities safely for paragraph insertion", () => {
		expect(escapeHtmlForParagraph("a < b && c > d")).toBe("a &lt; b &amp;&amp; c &gt; d");
	});

	it("returns empty string for ultra-short clicks without invoking engine", async () => {
		const tiny = new Float32Array(100);
		const text = await transcribeAudio(tiny, {
			engine: "groq",
			localModel: "tiny.en",
			apiKey: "",
			language: "en",
		});
		expect(text).toBe("");
	});

	it("throws a helpful error when cloud API key is missing", async () => {
		const oneSecond = new Float32Array(TARGET_SAMPLE_RATE);
		await expect(
			transcribeAudio(oneSecond, {
				engine: "groq",
				localModel: "tiny.en",
				apiKey: "   ",
				language: "en",
			}),
		).rejects.toThrow("Groq API key is missing");
	});
});
