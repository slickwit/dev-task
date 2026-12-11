import { create } from "zustand";

import type { IVoiceActions, IVoiceState, VoiceInitModalState } from "@/features/voice/types/voice.types";

// ----------------------------------------------------------------------

const initialInitModal: VoiceInitModalState = {
	open: false,
	modelKey: undefined,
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
