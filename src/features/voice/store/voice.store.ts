import { create } from "zustand";

// ----------------------------------------------------------------------

export type TVoiceStatus = "idle" | "recording" | "loading" | "transcribing";
export type TVoiceMode = "mic" | "meeting";

interface IVoiceState {
	status: TVoiceStatus;
	mode: TVoiceMode;
	loopbackActive: boolean;
	elapsedSeconds: number;
	audioLevel: number;
	progressLabel: string | null;
}

interface IVoiceActions {
	setRecording: (mode?: TVoiceMode, loopbackActive?: boolean) => void;
	setElapsedSeconds: (seconds: number) => void;
	setAudioLevel: (level: number) => void;
	setProgressLabel: (progressLabel: string | null) => void;
	setProcessing: (status: "loading" | "transcribing", progressLabel?: string | null) => void;
	reset: () => void;
}

const initialState: IVoiceState = {
	status: "idle",
	mode: "mic",
	loopbackActive: false,
	elapsedSeconds: 0,
	audioLevel: 0,
	progressLabel: null,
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

	reset: () => set(initialState),
}));
