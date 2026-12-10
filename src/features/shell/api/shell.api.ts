import { invoke, isTauri } from "@tauri-apps/api/core";

export async function hideMainWindow(): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await invoke("hide_main_window");
}

export async function quitApplication(): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await invoke("quit_app");
}

export async function closeSplashscreen(): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await invoke("close_splashscreen");
}
