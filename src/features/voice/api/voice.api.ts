import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

// ----------------------------------------------------------------------

export interface MeetingAudioStatus {
	active: boolean;
	micActive: boolean;
	loopbackActive: boolean;
	message: string;
}

export async function onVoiceToggleShortcut(handler: () => void): Promise<() => void> {
	if (!isTauri()) {
		return () => {};
	}
	return listen("voice-toggle-recording", () => {
		handler();
	});
}

export async function startMeetingAudio(options?: {
	includeMic?: boolean;
	includeSystem?: boolean;
	micName?: string;
	micGain?: number;
}): Promise<MeetingAudioStatus> {
	if (!isTauri()) {
		throw new Error("Meeting system audio capture requires the DevTask~ desktop app.");
	}
	return invoke<MeetingAudioStatus>("start_meeting_audio", {
		includeMic: options?.includeMic ?? true,
		includeSystem: options?.includeSystem ?? true,
		micName: options?.micName || null,
		micGain: options?.micGain ?? 1.0,
	});
}

export async function listAudioInputDevices(): Promise<string[]> {
	if (!isTauri()) {
		return [];
	}
	return invoke<string[]>("list_audio_input_devices");
}

export async function drainMeetingAudio16k(): Promise<Float32Array> {
	if (!isTauri()) {
		return new Float32Array(0);
	}
	const samples = await invoke<number[]>("drain_meeting_audio_16k");
	return new Float32Array(samples);
}

export async function stopMeetingAudio(): Promise<Float32Array> {
	if (!isTauri()) {
		return new Float32Array(0);
	}
	const samples = await invoke<number[]>("stop_meeting_audio");
	return new Float32Array(samples);
}
