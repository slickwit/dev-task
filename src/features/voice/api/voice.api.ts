import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

import type {
	TVoiceLocalModel,
	VoiceCommitEvent,
	VoiceErrorEvent,
	VoiceLevelEvent,
	VoiceModelProgressEvent,
	VoiceModelStatus,
	VoicePartialEvent,
	VoiceSessionStartOptions,
	VoiceSessionStatus,
} from "@/features/voice/types/voice.types";

// ----------------------------------------------------------------------

export async function onVoiceToggleShortcut(handler: () => void): Promise<() => void> {
	if (!isTauri()) {
		return () => {};
	}
	return listen("voice-toggle-recording", () => {
		handler();
	});
}

export async function listInputDevices(): Promise<string[]> {
	if (!isTauri()) {
		return [];
	}
	return invoke<string[]>("voice_list_input_devices");
}

export async function startVoiceSession(options: VoiceSessionStartOptions): Promise<VoiceSessionStatus> {
	if (!isTauri()) {
		throw new Error("Native voice dictation requires the DevTask~ desktop app.");
	}
	return invoke<VoiceSessionStatus>("voice_start_session", {
		options: {
			engine: options.engine,
			model: options.model,
			language: options.language,
			deviceName: options.deviceName || null,
			gain: options.gain,
			meeting: options.meeting,
			liveStreaming: options.liveStreaming,
		},
	});
}

export async function stopVoiceSession(): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await invoke("voice_stop_session");
}

export async function cancelVoiceSession(): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await invoke("voice_cancel_session");
}

export async function setVoiceGain(gain: number): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await invoke("voice_set_gain", { gain });
}

export async function startMicTest(deviceName?: string | null, gain = 1.0): Promise<void> {
	if (!isTauri()) {
		throw new Error("Microphone test requires the DevTask~ desktop app.");
	}
	await invoke("voice_mic_test_start", {
		deviceName: deviceName || null,
		gain,
	});
}

export async function stopMicTest(): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await invoke("voice_mic_test_stop");
}

export async function getModelStatus(): Promise<VoiceModelStatus[]> {
	if (!isTauri()) {
		return [];
	}
	return invoke<VoiceModelStatus[]>("voice_model_status");
}

export async function downloadModel(modelKey: TVoiceLocalModel): Promise<void> {
	if (!isTauri()) {
		throw new Error("Offline speech models require the DevTask~ desktop app.");
	}
	await invoke("voice_download_model", { modelKey });
}

export async function cancelModelDownload(modelKey: TVoiceLocalModel): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await invoke("voice_cancel_model_download", { modelKey });
}

export async function deleteModel(modelKey: TVoiceLocalModel): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await invoke("voice_delete_model", { modelKey });
}

export async function onVoicePartial(handler: (payload: VoicePartialEvent) => void): Promise<() => void> {
	if (!isTauri()) {
		return () => {};
	}
	return listen<VoicePartialEvent>("voice://partial", event => handler(event.payload));
}

export async function onVoiceCommit(handler: (payload: VoiceCommitEvent) => void): Promise<() => void> {
	if (!isTauri()) {
		return () => {};
	}
	return listen<VoiceCommitEvent>("voice://commit", event => handler(event.payload));
}

export async function onVoiceLevel(handler: (payload: VoiceLevelEvent) => void): Promise<() => void> {
	if (!isTauri()) {
		return () => {};
	}
	return listen<VoiceLevelEvent>("voice://level", event => handler(event.payload));
}

export async function onVoiceError(handler: (payload: VoiceErrorEvent) => void): Promise<() => void> {
	if (!isTauri()) {
		return () => {};
	}
	return listen<VoiceErrorEvent>("voice://error", event => handler(event.payload));
}

export async function onModelDownloadProgress(
	handler: (payload: VoiceModelProgressEvent) => void,
): Promise<() => void> {
	if (!isTauri()) {
		return () => {};
	}
	return listen<VoiceModelProgressEvent>("voice://model-progress", event => handler(event.payload));
}
