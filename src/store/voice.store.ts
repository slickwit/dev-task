import { create } from "zustand";

// ----------------------------------------------------------------------

export type TVoiceStatus = "idle" | "recording" | "loading" | "transcribing";

interface IVoiceState {
	status: TVoiceStatus;
	elapsedSeconds: number;
	audioLevel: number;
	progressLabel: string | null;
}

interface IVoiceActions {
	setRecording: () => void;
	setElapsedSeconds: (seconds: number) => void;
	setAudioLevel: (level: number) => void;
	setProgressLabel: (progressLabel: string | null) => void;
	setProcessing: (status: "loading" | "transcribing", progressLabel?: string | null) => void;
	reset: () => void;
}

const initialState: IVoiceState = {
	status: "idle",
	elapsedSeconds: 0,
	audioLevel: 0,
	progressLabel: null,
};

export const useVoiceStore = create<IVoiceState & IVoiceActions>()(set => ({
	...initialState,

	setRecording: () => set({
		status: "recording",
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
