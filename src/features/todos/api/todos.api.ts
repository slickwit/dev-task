import { invoke, isTauri } from "@tauri-apps/api/core";

export async function openTodoWindow(): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await invoke("todo_create_window");
}
