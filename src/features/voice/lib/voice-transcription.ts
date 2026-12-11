import type { TVoiceLocalModel } from "@/features/voice/types/voice.types";

// ----------------------------------------------------------------------

export const LOCAL_WHISPER_MODELS: Record<
	TVoiceLocalModel,
	{
		fileName: string;
		label: string;
		sizeHint: string;
		sizeBytes: number;
		multilingual: boolean;
	}
> = {
	"tiny.en": {
		fileName: "ggml-tiny.en-q5_1.bin",
		label: "Tiny (English)",
		sizeHint: "~31 MB · fastest",
		sizeBytes: 32_166_155,
		multilingual: false,
	},
	"base.en": {
		fileName: "ggml-base.en-q5_1.bin",
		label: "Base (English)",
		sizeHint: "~57 MB · balanced default",
		sizeBytes: 59_721_011,
		multilingual: false,
	},
	"small.en": {
		fileName: "ggml-small.en-q5_1.bin",
		label: "Small (English)",
		sizeHint: "~181 MB · best accuracy",
		sizeBytes: 190_098_681,
		multilingual: false,
	},
	"base": {
		fileName: "ggml-base-q5_1.bin",
		label: "Base (Multilingual)",
		sizeHint: "~57 MB · 90+ languages",
		sizeBytes: 59_707_625,
		multilingual: true,
	},
};

export function normalizeVoiceLocalModel(value: unknown): TVoiceLocalModel {
	if (typeof value !== "string") {
		return "base.en";
	}
	const trimmed = value.trim();
	if (trimmed === "tiny.en" || trimmed === "base.en" || trimmed === "small.en" || trimmed === "base") {
		return trimmed;
	}
	// Migrate old browser ONNX multilingual key ("tiny") to native GGML "base"
	if (trimmed === "tiny") {
		return "base";
	}
	return "base.en";
}

export function matchLegacyDeviceName(
	savedLabel: string,
	availableNames: string[],
): string {
	const needle = savedLabel.trim().toLowerCase();
	if (!needle || availableNames.length === 0) {
		return "";
	}

	// Browser WebView sometimes prefixes "Default - " or "Communications - "
	const cleanedNeedle = needle
		.replace(/^default\s*-\s*/i, "")
		.replace(/^communications\s*-\s*/i, "")
		.trim();

	const exact = availableNames.find(name => name.trim().toLowerCase() === cleanedNeedle);
	if (exact) {
		return exact;
	}

	const partial = availableNames.find((name) => {
		const candidate = name.trim().toLowerCase();
		return candidate.includes(cleanedNeedle) || cleanedNeedle.includes(candidate);
	});
	return partial ?? "";
}

export function formatBytes(bytes: number): string {
	if (!Number.isFinite(bytes) || bytes <= 0) {
		return "0 MB";
	}
	const mb = bytes / (1024 * 1024);
	return mb >= 100
		? `${Math.round(mb)} MB`
		: `${mb.toFixed(1)} MB`;
}

/**
 * Clean up Whisper output (remove hallucinated blank-audio markers, trim whitespace,
 * and optionally prefix with a `[HH:MM]` meeting timestamp).
 */
export function formatTranscriptForNote(
	rawText: string,
	options?: { includeTimestamp?: boolean; now?: Date },
): string {
	const cleaned = rawText
		.replace(/\[BLANK_AUDIO\]/gi, "")
		.replace(/\(blank audio\)/gi, "")
		.replace(/\s+/g, " ")
		.trim();

	if (!cleaned) {
		return "";
	}

	if (options?.includeTimestamp) {
		const date = options.now ?? new Date();
		const hh = String(date.getHours()).padStart(2, "0");
		const mm = String(date.getMinutes()).padStart(2, "0");
		return `[${hh}:${mm}] ${cleaned}`;
	}

	return cleaned;
}

export function escapeHtmlForParagraph(text: string): string {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;");
}
