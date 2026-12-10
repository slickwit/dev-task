import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

export function getAppWindow() {
	if (!isTauri()) {
		return null;
	}
	return getCurrentWindow();
}

export const isMacOS = typeof navigator !== "undefined" && /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);

export function isMacPlatform(): boolean {
	return isMacOS;
}

export function formatShortcut(keys: string): string {
	if (isMacOS) {
		return keys
			.replace(/Mod\+/g, "⌘")
			.replace(/Meta\+/g, "⌘")
			.replace(/Shift\+/g, "⇧")
			.replace(/Alt\+/g, "⌥");
	}
	return keys
		.replace(/Mod\+/g, "Ctrl+")
		.replace(/Meta\+/g, "Win+");
}
