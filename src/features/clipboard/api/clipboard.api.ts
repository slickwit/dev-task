import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

// ----------------------------------------------------------------------

export type ClipboardItemKind = "json" | "jwt" | "url" | "code" | "text";

export interface ClipboardEntry {
	id: string;
	text: string;
	kind: ClipboardItemKind;
	preview: string;
	charCount: number;
	copiedAt: number;
}

export async function getClipboardHistory(): Promise<{ entries: ClipboardEntry[]; paused: boolean }> {
	if (!isTauri()) {
		return { entries: [], paused: false };
	}
	const [entries, paused] = await invoke<[ClipboardEntry[], boolean]>("get_clipboard_history");
	return { entries, paused };
}

export async function clearClipboardHistory(): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await invoke("clear_clipboard_history");
}

export async function removeClipboardItem(id: string): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await invoke("remove_clipboard_item", { id });
}

export async function setClipboardPaused(paused: boolean): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await invoke("set_clipboard_paused", { paused });
}

export async function copyClipboardItem(text: string): Promise<void> {
	if (!isTauri()) {
		await navigator.clipboard.writeText(text);
		return;
	}
	await invoke("copy_clipboard_item", { text });
}

export async function onClipboardHistoryUpdated(
	handler: (entries: ClipboardEntry[]) => void,
): Promise<() => void> {
	if (!isTauri()) {
		return () => {};
	}
	return listen<ClipboardEntry[]>("clipboard-history-updated", (event) => {
		handler(event.payload);
	});
}

export async function onClipboardOpenRing(handler: () => void): Promise<() => void> {
	if (!isTauri()) {
		return () => {};
	}
	return listen("clipboard-open-ring", () => {
		handler();
	});
}
