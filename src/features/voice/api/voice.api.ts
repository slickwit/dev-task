import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export async function onVoiceToggleShortcut(handler: () => void): Promise<() => void> {
	if (!isTauri()) {
		return () => {};
	}
	return listen("voice-toggle-recording", () => {
		handler();
	});
}
