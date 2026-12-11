import { describe, expect, it } from "vitest";

import {
	escapeHtmlForParagraph,
	formatBytes,
	formatTranscriptForNote,
	LOCAL_WHISPER_MODELS,
	matchLegacyDeviceName,
	normalizeVoiceLocalModel,
} from "@/features/voice/lib/voice-transcription";

describe("voice-transcription helpers", () => {
	it("exposes all quantized GGML model specs with base.en as default", () => {
		expect(LOCAL_WHISPER_MODELS["base.en"].fileName).toBe("ggml-base.en-q5_1.bin");
		expect(LOCAL_WHISPER_MODELS["tiny.en"].fileName).toBe("ggml-tiny.en-q5_1.bin");
		expect(LOCAL_WHISPER_MODELS["small.en"].fileName).toBe("ggml-small.en-q5_1.bin");
		expect(LOCAL_WHISPER_MODELS.base.fileName).toBe("ggml-base-q5_1.bin");
		expect(formatBytes(59_721_011)).toBe("57.0 MB");
	});

	it("migrates legacy ONNX model keys cleanly", () => {
		expect(normalizeVoiceLocalModel("tiny")).toBe("base");
		expect(normalizeVoiceLocalModel("base.en")).toBe("base.en");
		expect(normalizeVoiceLocalModel("small.en")).toBe("small.en");
		expect(normalizeVoiceLocalModel("unexpected")).toBe("base.en");
	});

	it("matches legacy browser microphone labels against native cpal device names", () => {
		const nativeDevices = ["Microphone (Realtek Audio)", "Headset (WH-1000XM5)"];
		expect(matchLegacyDeviceName("Default - Microphone (Realtek Audio)", nativeDevices)).toBe(
			"Microphone (Realtek Audio)",
		);
		expect(matchLegacyDeviceName("Unplugged Mic", nativeDevices)).toBe("");
	});

	it("strips Whisper blank-audio artifacts and collapses whitespace", () => {
		expect(formatTranscriptForNote("  [BLANK_AUDIO]  ")).toBe("");
		expect(formatTranscriptForNote("Hello   world (blank audio)  ")).toBe("Hello world");
	});

	it("prepends [HH:MM] timestamp when includeTimestamp is enabled", () => {
		const fixed = new Date(2026, 0, 15, 9, 5, 0);
		expect(formatTranscriptForNote("Ship fix today", { includeTimestamp: true, now: fixed })).toBe(
			"[09:05] Ship fix today",
		);
	});

	it("escapes HTML special characters before wrapping paragraphs", () => {
		expect(escapeHtmlForParagraph("a < b & c > d")).toBe("a &lt; b &amp; c &gt; d");
	});
});
