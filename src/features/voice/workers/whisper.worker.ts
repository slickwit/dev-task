/// <reference lib="webworker" />

import { env, pipeline } from "@huggingface/transformers";

// Allow fetching quantized Whisper weights from Hugging Face Hub and caching in browser Cache API
env.allowLocalModels = false;
env.useBrowserCache = true;

type WorkerRequest
	= | {
		type: "preload";
		id: number;
		modelId: string;
	}
	| {
		type: "transcribe";
		id: number;
		audio: Float32Array;
		modelId: string;
		language?: string;
	};

type WorkerOutMessage
	= | { type: "progress"; id: number; status: string; progress?: number; file?: string }
		| { type: "ready"; id: number }
		| { type: "result"; id: number; text: string }
		| { type: "error"; id: number; error: string };

type AsrPipeline = (
	audio: Float32Array,
	options?: Record<string, unknown>,
) => Promise<{ text: string } | Array<{ text: string }>>;

let cachedModelId: string | null = null;
let transcriberPromise: Promise<AsrPipeline> | null = null;

function post(msg: WorkerOutMessage) {
	globalThis.postMessage(msg);
}

async function getTranscriber(modelId: string, requestId: number): Promise<AsrPipeline> {
	if (transcriberPromise && cachedModelId === modelId) {
		return transcriberPromise;
	}

	cachedModelId = modelId;
	transcriberPromise = (async () => {
		const pipe = await pipeline("automatic-speech-recognition", modelId, {
			dtype: "q8",
			device: "wasm",
			progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
				post({
					type: "progress",
					id: requestId,
					status: info.status ?? "loading",
					progress: typeof info.progress === "number"
						? Math.round(info.progress)
						: undefined,
					file: info.file,
				});
			},
		});
		return pipe as unknown as AsrPipeline;
	})();

	try {
		return await transcriberPromise;
	}
	catch (err) {
		cachedModelId = null;
		transcriberPromise = null;
		throw err;
	}
}

globalThis.addEventListener("message", async (event: MessageEvent<WorkerRequest>) => {
	const msg = event.data;
	if (!msg) {
		return;
	}

	if (msg.type === "preload") {
		try {
			await getTranscriber(msg.modelId, msg.id);
			post({ type: "ready", id: msg.id });
		}
		catch (err) {
			const message = err instanceof Error
				? err.message
				: "Failed to initialize speech model.";
			post({ type: "error", id: msg.id, error: message });
		}
		return;
	}

	if (msg.type !== "transcribe") {
		return;
	}

	try {
		const transcriber = await getTranscriber(msg.modelId, msg.id);
		post({ type: "progress", id: msg.id, status: "transcribing" });

		const isEnglishOnly = msg.modelId.endsWith(".en");
		const options: Record<string, unknown> = {
			chunk_length_s: 30,
			stride_length_s: 5,
			return_timestamps: false,
		};
		if (!isEnglishOnly && msg.language && msg.language !== "auto") {
			options.language = msg.language;
			options.task = "transcribe";
		}

		const output = await transcriber(msg.audio, options);
		const text = Array.isArray(output)
			? output.map(item => item.text).join(" ").trim()
			: (output?.text ?? "").trim();

		post({ type: "result", id: msg.id, text });
	}
	catch (err) {
		const message = err instanceof Error
			? err.message
			: "Local transcription failed.";
		post({ type: "error", id: msg.id, error: message });
	}
});
