import { invoke, isTauri } from "@tauri-apps/api/core";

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
