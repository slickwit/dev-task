export type TVoiceStatus = "idle" | "recording" | "loading" | "transcribing";
export type TVoiceMode = "mic" | "meeting";
export type TVoiceEngine = "local" | "groq" | "openai";
export type TVoiceLocalModel = "tiny.en" | "base.en" | "small.en" | "base";
export type TVoiceApiProvider = "groq" | "openai";

export interface VoiceInitModalState {
	open: boolean;
	modelKey?: TVoiceLocalModel;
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

export interface VoiceModelStatus {
	key: TVoiceLocalModel;
	label: string;
	fileName: string;
	sizeBytes: number;
	downloaded: boolean;
	downloading: boolean;
	active: boolean;
	multilingual: boolean;
}

export interface VoiceModelProgressEvent {
	modelKey: string;
	downloadedBytes: number;
	totalBytes: number;
	percent: number;
	stage: "downloading" | "verifying" | "loading" | "ready" | string;
}

export interface VoiceSessionStartOptions {
	engine: TVoiceEngine;
	model: TVoiceLocalModel;
	language: string;
	deviceName?: string | null;
	gain: number;
	meeting: boolean;
	liveStreaming: boolean;
}

export interface VoiceSessionStatus {
	active: boolean;
	micActive: boolean;
	loopbackActive: boolean;
	message: string;
}

export interface VoicePartialEvent {
	text: string;
	segmentId: number;
}

export interface VoiceCommitEvent {
	text: string;
	segmentId: number;
	createdAtMs: number;
}

export interface VoiceLevelEvent {
	level: number;
}

export interface VoiceErrorEvent {
	message: string;
	fatal: boolean;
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

export interface UseVoiceDictationResult {
	toggleVoiceDictation: (requestedMode?: TVoiceMode) => Promise<void>;
	cancelVoiceDictation: () => Promise<void>;
	cancelInitModal: () => void;
}
