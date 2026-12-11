import { encodeWav16kMono, TARGET_SAMPLE_RATE } from "@/features/voice/lib/audio-recorder";

// ----------------------------------------------------------------------

export type TVoiceEngine = "local" | "groq" | "openai";
export type TVoiceLocalModel = "tiny.en" | "base.en" | "tiny";

export const LOCAL_WHISPER_MODELS: Record<TVoiceLocalModel, { id: string; label: string; sizeHint: string }> = {
	"tiny.en": {
		id: "onnx-community/whisper-tiny.en",
		label: "Tiny (English)",
		sizeHint: "~40 MB · fastest",
	},
	"base.en": {
		id: "onnx-community/whisper-base.en",
		label: "Base (English)",
		sizeHint: "~75 MB · better accuracy",
	},
	"tiny": {
		id: "onnx-community/whisper-tiny",
		label: "Tiny (Multilingual)",
		sizeHint: "~45 MB · 90+ languages",
	},
};

export interface TranscribeOptions {
	engine: TVoiceEngine;
	localModel: TVoiceLocalModel;
	apiKey: string;
	language: string;
	onProgress?: (status: string, percent?: number) => void;
}

let sharedWorker: Worker | null = null;
let nextRequestId = 1;
const loadedModelIds = new Set<string>();

function getWhisperWorker(): Worker {
	if (!sharedWorker) {
		sharedWorker = new Worker(
			new URL("../workers/whisper.worker.ts", import.meta.url),
			{ type: "module" },
		);
	}
	return sharedWorker;
}

export function isLocalModelReady(modelKey: TVoiceLocalModel): boolean {
	const modelId = LOCAL_WHISPER_MODELS[modelKey]?.id ?? LOCAL_WHISPER_MODELS["base.en"].id;
	return loadedModelIds.has(modelId);
}

export function preloadLocalModel(
	modelKey: TVoiceLocalModel,
	onProgress?: (info: { status: string; percent?: number; file?: string }) => void,
): Promise<void> {
	const modelId = LOCAL_WHISPER_MODELS[modelKey]?.id ?? LOCAL_WHISPER_MODELS["base.en"].id;
	if (loadedModelIds.has(modelId)) {
		return Promise.resolve();
	}

	return new Promise((resolve, reject) => {
		const worker = getWhisperWorker();
		const id = nextRequestId++;

		const handleMessage = (event: MessageEvent<{
			type: "progress" | "ready" | "error";
			id: number;
			status?: string;
			progress?: number;
			file?: string;
			error?: string;
		}>) => {
			const data = event.data;
			if (!data || data.id !== id) {
				return;
			}
			if (data.type === "progress") {
				onProgress?.({
					status: data.status ?? "loading",
					percent: data.progress,
					file: data.file,
				});
				return;
			}
			cleanup();
			if (data.type === "ready") {
				loadedModelIds.add(modelId);
				resolve();
			}
			else {
				reject(new Error(data.error || "Failed to initialize speech model."));
			}
		};

		const handleError = (event: ErrorEvent) => {
			cleanup();
			reject(new Error(event.message || "Whisper worker crashed."));
		};

		function cleanup() {
			worker.removeEventListener("message", handleMessage);
			worker.removeEventListener("error", handleError);
		}

		worker.addEventListener("message", handleMessage);
		worker.addEventListener("error", handleError);
		worker.postMessage({ type: "preload", id, modelId });
	});
}

function transcribeLocally(
	audio: Float32Array,
	modelKey: TVoiceLocalModel,
	language: string,
	onProgress?: (status: string, percent?: number) => void,
): Promise<string> {
	const modelId = LOCAL_WHISPER_MODELS[modelKey]?.id ?? LOCAL_WHISPER_MODELS["tiny.en"].id;

	return new Promise((resolve, reject) => {
		const worker = getWhisperWorker();
		const id = nextRequestId++;

		const handleMessage = (event: MessageEvent<{
			type: "progress" | "result" | "error";
			id: number;
			status?: string;
			progress?: number;
			text?: string;
			error?: string;
		}>) => {
			const data = event.data;
			if (!data || data.id !== id) {
				return;
			}
			if (data.type === "progress") {
				onProgress?.(data.status ?? "loading", data.progress);
				return;
			}
			cleanup();
			if (data.type === "result") {
				loadedModelIds.add(modelId);
				resolve(data.text ?? "");
			}
			else {
				reject(new Error(data.error || "Local Whisper transcription failed."));
			}
		};

		const handleError = (event: ErrorEvent) => {
			cleanup();
			reject(new Error(event.message || "Whisper worker crashed."));
		};

		function cleanup() {
			worker.removeEventListener("message", handleMessage);
			worker.removeEventListener("error", handleError);
		}

		worker.addEventListener("message", handleMessage);
		worker.addEventListener("error", handleError);

		// Transfer buffer copy so we don't mutate caller's buffer if reused
		const transferAudio = new Float32Array(audio);
		worker.postMessage(
			{
				type: "transcribe",
				id,
				audio: transferAudio,
				modelId,
				language,
			},
			[transferAudio.buffer],
		);
	});
}

async function transcribeViaCloudApi(
	audio: Float32Array,
	provider: "groq" | "openai",
	apiKey: string,
	language: string,
	onProgress?: (status: string, percent?: number) => void,
): Promise<string> {
	const trimmedKey = apiKey.trim();
	if (!trimmedKey) {
		throw new Error(
			provider === "groq"
				? "Groq API key is missing. Add it in Settings → Voice."
				: "OpenAI API key is missing. Add it in Settings → Voice.",
		);
	}

	onProgress?.("transcribing");

	const wavBlob = encodeWav16kMono(audio, TARGET_SAMPLE_RATE);
	const formData = new FormData();
	formData.append("file", wavBlob, "recording.wav");
	formData.append("model", provider === "groq"
		? "whisper-large-v3-turbo"
		: "whisper-1");
	formData.append("response_format", "json");
	if (language && language !== "auto") {
		formData.append("language", language);
	}

	const endpoint = provider === "groq"
		? "https://api.groq.com/openai/v1/audio/transcriptions"
		: "https://api.openai.com/v1/audio/transcriptions";

	const response = await fetch(endpoint, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${trimmedKey}`,
		},
		body: formData,
	});

	if (!response.ok) {
		let detail = `${response.status} ${response.statusText}`;
		try {
			const json = await response.json() as { error?: { message?: string } };
			if (json?.error?.message) {
				detail = json.error.message;
			}
		}
		catch {
			// Fall back to HTTP status text
		}
		throw new Error(`${provider === "groq"
			? "Groq"
			: "OpenAI"} transcription failed: ${detail}`);
	}

	const data = await response.json() as { text?: string };
	return (data.text ?? "").trim();
}

export async function transcribeAudio(
	audio: Float32Array,
	options: TranscribeOptions,
): Promise<string> {
	// Guard against near-empty clicks (< 0.25s of audio at 16 kHz)
	if (audio.length < TARGET_SAMPLE_RATE * 0.25) {
		return "";
	}

	if (options.engine === "groq" || options.engine === "openai") {
		return transcribeViaCloudApi(
			audio,
			options.engine,
			options.apiKey,
			options.language,
			options.onProgress,
		);
	}

	return transcribeLocally(
		audio,
		options.localModel,
		options.language,
		options.onProgress,
	);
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
