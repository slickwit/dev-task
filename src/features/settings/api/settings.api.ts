import { invoke, isTauri } from "@tauri-apps/api/core";

import type { TVoiceApiProvider } from "@/features/voice/types/voice.types";

const previewVoiceApiKeys: Record<TVoiceApiProvider, string> = {
	groq: "",
	openai: "",
};

export async function openSettingsWindow(): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await invoke("settings_create_window");
}

export async function syncCloseToTray(enabled: boolean): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await invoke("set_close_to_tray", { enabled });
}

export async function syncGlobalShortcuts(params: {
	toggleApp: string;
	voiceDictation: string;
	clipboardRing: string;
}): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await invoke("update_global_shortcuts", params);
}

export async function setVoiceProviderApiKey(provider: TVoiceApiProvider, apiKey: string): Promise<boolean> {
	if (!isTauri()) {
		previewVoiceApiKeys[provider] = apiKey;
		return apiKey.length > 0;
	}
	return invoke<boolean>("set_voice_api_key", { provider, apiKey });
}

export async function getVoiceProviderApiKey(provider: TVoiceApiProvider): Promise<string | null> {
	if (!isTauri()) {
		return previewVoiceApiKeys[provider] || null;
	}
	return invoke<string | null>("get_voice_api_key", { provider });
}

export async function getVoiceProviderApiKeyHint(provider: TVoiceApiProvider): Promise<string | null> {
	if (isTauri()) {
		return invoke<string | null>("get_voice_api_key_hint", { provider });
	}
	const apiKey = previewVoiceApiKeys[provider];
	if (!apiKey) {
		return null;
	}
	const prefix = apiKey.startsWith("gsk_")
		? "gsk_"
		: apiKey.startsWith("sk-")
			? "sk-"
			: provider === "groq"
				? "gsk_"
				: "sk-";
	return `${prefix}...${apiKey.slice(-4)}`;
}

export async function hasVoiceProviderApiKey(provider: TVoiceApiProvider): Promise<boolean> {
	if (!isTauri()) {
		return previewVoiceApiKeys[provider].length > 0;
	}
	return invoke<boolean>("has_voice_api_key", { provider });
}
