import { create } from "zustand";

// ----------------------------------------------------------------------

export type TVoiceStatus = "idle" | "recording" | "loading" | "transcribing";
export type TVoiceMode = "mic" | "meeting";

export interface VoiceInitModalState {
	open: boolean;
	modelLabel: string;
	percent: number | null;
	statusText: string;
}

interface IVoiceState {
	status: TVoiceStatus;
	mode: TVoiceMode;
	loopbackActive: boolean;
	elapsedSeconds: number;
	audioLevel: number;
	progressLabel: string | null;
	initModal: VoiceInitModalState;
}

interface IVoiceActions {
	setRecording: (mode?: TVoiceMode, loopbackActive?: boolean) => void;
	setElapsedSeconds: (seconds: number) => void;
	setAudioLevel: (level: number) => void;
	setProgressLabel: (progressLabel: string | null) => void;
	setProcessing: (status: "loading" | "transcribing", progressLabel?: string | null) => void;
	setInitModal: (patch: Partial<VoiceInitModalState>) => void;
	closeInitModal: () => void;
	reset: () => void;
}

const initialInitModal: VoiceInitModalState = {
	open: false,
	modelLabel: "",
	percent: null,
	statusText: "Preparing speech model...",
};

const initialState: IVoiceState = {
	status: "idle",
	mode: "mic",
	loopbackActive: false,
	elapsedSeconds: 0,
	audioLevel: 0,
	progressLabel: null,
	initModal: initialInitModal,
};

export const useVoiceStore = create<IVoiceState & IVoiceActions>()(set => ({
	...initialState,

	setRecording: (mode = "mic", loopbackActive = false) => set({
		status: "recording",
		mode,
		loopbackActive,
		elapsedSeconds: 0,
		audioLevel: 0,
		progressLabel: null,
	}),

	setElapsedSeconds: elapsedSeconds => set({ elapsedSeconds }),

	setAudioLevel: audioLevel => set({ audioLevel }),

	setProgressLabel: progressLabel => set({ progressLabel }),

	setProcessing: (status, progressLabel = null) => set({
		status,
		audioLevel: 0,
		progressLabel,
	}),

	setInitModal: patch => set(state => ({
		initModal: {
			...state.initModal,
			...patch,
		},
	})),

	closeInitModal: () => set({ initModal: initialInitModal }),

	reset: () => set(initialState),
}));
