export type TVoiceStatus = "idle" | "recording" | "loading" | "transcribing";
export type TVoiceMode = "mic" | "meeting";
export type TVoiceEngine = "local" | "groq" | "openai";
export type TVoiceLocalModel = "tiny.en" | "base.en" | "tiny";
export type TVoiceApiProvider = "groq" | "openai";

export interface VoiceInitModalState {
	open: boolean;
	modelLabel: string;
	percent: number | null;
	statusText: string;
}

export interface IVoiceState {
	status: TVoiceStatus;
	mode: TVoiceMode;
	loopbackActive: boolean;
	elapsedSeconds: number;
	audioLevel: number;
	progressLabel: string | null;
	initModal: VoiceInitModalState;
}

export interface IVoiceActions {
	setRecording: (mode?: TVoiceMode, loopbackActive?: boolean) => void;
	setElapsedSeconds: (seconds: number) => void;
	setAudioLevel: (level: number) => void;
	setProgressLabel: (progressLabel: string | null) => void;
	setProcessing: (status: "loading" | "transcribing", progressLabel?: string | null) => void;
	setInitModal: (patch: Partial<VoiceInitModalState>) => void;
	closeInitModal: () => void;
	reset: () => void;
}

export interface TranscribeOptions {
	engine: TVoiceEngine;
	localModel: TVoiceLocalModel;
	apiKey: string;
	language: string;
	onProgress?: (status: string, percent?: number) => void;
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

export type WorkerRequest
	= | { type: "preload"; id: number; modelId: string }
		| { type: "transcribe"; id: number; audio: Float32Array; modelId: string; language?: string };

export type WorkerOutMessage
	= | { type: "progress"; id: number; status: string; progress?: number; file?: string }
		| { type: "ready"; id: number }
		| { type: "result"; id: number; text: string }
		| { type: "error"; id: number; error: string };

export type AsrPipeline = (
	audio: Float32Array,
	options?: Record<string, unknown>,
) => Promise<{ text: string } | Array<{ text: string }>>;

export interface MeetingAudioStatus {
	active: boolean;
	micActive: boolean;
	loopbackActive: boolean;
	message: string;
}

export interface VoiceInitDialogProps {
	open: boolean;
	modelLabel: string;
	percent: number | null;
	statusText: string;
	onCancel: () => void;
}

export interface VoiceMicButtonProps {
	className?: string;
}
