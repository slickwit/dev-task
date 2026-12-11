import type { EditorEvents, JSONContent } from "@tiptap/core";

import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { LazyStore } from "@tauri-apps/plugin-store";
import { z } from "zod";
import { create } from "zustand";

import { useSettingStore } from "@/features/settings/store/setting.store";
import { debounceAsync } from "@/shared/lib/debounce";

// ----------------------------------------------------------------------

const tauriTodoStore = new LazyStore(".todos.dat", { autoSave: 600 });

export const todoItemSchema = z.object({
	todo: z.string(),
	completed: z.boolean(),
});

export const todoSchema = z.array(todoItemSchema);

export type TTodoItem = z.infer<typeof todoItemSchema>;

const legacyTodoItemSchema = z.object({
	content: z.string(),
	completed: z.boolean(),
});

interface ITodoState {
	todos: TTodoItem[];
	externalRevision: number;
	syncConflict: TTodoItem[] | null;
	localChanges: boolean;
	_hasHydrated: boolean;
}

interface ITodoAction {
	editorUpdate: (editorUpdate: EditorEvents["update"]) => void;
	quickAdd: (todo: string, completed: boolean) => Promise<void>;
	addMultiple: (todos: TTodoItem[]) => Promise<void>;
	mergeTodos: (incoming: TTodoItem[]) => Promise<number>;
	clearCompleted: () => Promise<number>;
	flushPendingSave: () => Promise<void>;
	loadConflictingTodos: () => void;
	keepLocalTodos: () => Promise<void>;
}

const defaultState: ITodoState = {
	todos: [],
	externalRevision: 0,
	syncConflict: null,
	localChanges: false,
	_hasHydrated: false,
};

let lastSyncedTodos: TTodoItem[] = [];

function areTodosEqual(a: TTodoItem[], b: TTodoItem[]): boolean {
	if (a.length !== b.length) {
		return false;
	}
	for (let i = 0; i < a.length; i++) {
		if (a[i].todo !== b[i].todo || a[i].completed !== b[i].completed) {
			return false;
		}
	}
	return true;
}

function extendsTodosWithoutReplacing(existing: TTodoItem[], incoming: TTodoItem[]): boolean {
	if (incoming.length < existing.length) {
		return false;
	}
	return existing.every((item, index) => (
		item.todo === incoming[index].todo && item.completed === incoming[index].completed
	));
}

export function extractTextFromNode(node?: JSONContent): string {
	if (!node) {
		return "";
	}
	if (typeof node.text === "string") {
		return node.text;
	}
	if (Array.isArray(node.content)) {
		return node.content.map(child => extractTextFromNode(child)).join("");
	}
	return "";
}

export function normalizeStoredTodos(raw: unknown): { todos: TTodoItem[]; migrated: boolean } | null {
	if (!Array.isArray(raw)) {
		return null;
	}

	const todos: TTodoItem[] = [];
	let migrated = false;

	for (const entry of raw) {
		const parsed = todoItemSchema.safeParse(entry);
		if (parsed.success) {
			todos.push(parsed.data);
			continue;
		}
		const legacyParsed = legacyTodoItemSchema.safeParse(entry);
		if (legacyParsed.success) {
			migrated = true;
			todos.push({
				todo: legacyParsed.data.content,
				completed: legacyParsed.data.completed,
			});
		}
	}

	return { todos, migrated };
}

export function buildTodoDocument(todos: TTodoItem[]): JSONContent {
	const items: JSONContent[] = todos.length > 0
		? todos.map(item => ({
				type: "taskItem",
				attrs: { checked: item.completed },
				content: item.todo
					? [
							{ type: "text", text: item.todo },
						]
					: [],
			}))
		: [
				{
					type: "taskItem",
					attrs: { checked: false },
					content: [],
				},
			];

	return {
		type: "doc",
		content: [
			{
				type: "taskList",
				content: items,
			},
		],
	};
}

async function saveTodosStorage(todos: TTodoItem[]) {
	if (!isTauri()) {
		if (areTodosEqual(useTodoStore.getState().todos, todos)) {
			useTodoStore.setState({ localChanges: false });
		}
		return;
	}
	await tauriTodoStore.set("todos", todos);
	await tauriTodoStore.save();
	lastSyncedTodos = todos.map(item => ({ ...item }));
	if (areTodosEqual(useTodoStore.getState().todos, todos)) {
		useTodoStore.setState({ localChanges: false });
	}
}

const debounceSaveTodos = debounceAsync(saveTodosStorage, 250);

export const useTodoStore = create<ITodoState & ITodoAction>()((set, get) => ({
	...defaultState,

	editorUpdate: ({ editor }) => {
		const jsonContent = editor.getJSON().content;
		const taskList = jsonContent?.[0];
		const newTodos: TTodoItem[] = Array.isArray(taskList?.content)
			? taskList.content.map(item => ({
					todo: extractTextFromNode(item),
					completed: "attrs" in item
						? Boolean(item.attrs?.checked)
						: false,
				}))
			: [];

		set({ todos: newTodos, localChanges: true });
		debounceSaveTodos(newTodos);
	},

	quickAdd: async (todo, completed) => {
		const newTodos = [
			...get().todos,
			{ completed, todo },
		];
		set({ todos: newTodos, localChanges: true });
		debounceSaveTodos.cancel();
		await saveTodosStorage(newTodos);
	},

	addMultiple: async (todos) => {
		const newTodos = [
			...get().todos,
			...todos,
		];
		set({ todos: newTodos, localChanges: true });
		debounceSaveTodos.cancel();
		await saveTodosStorage(newTodos);
	},

	mergeTodos: async (incoming) => {
		const existing = get().todos;
		const existingKeys = new Set(existing.map(t => `${t.completed ? 1 : 0}:${t.todo.trim()}`));
		const toAdd = incoming.filter((item) => {
			const trimmed = item.todo.trim();
			if (!trimmed) {
				return false;
			}
			const key = `${item.completed ? 1 : 0}:${trimmed}`;
			if (existingKeys.has(key)) {
				return false;
			}
			existingKeys.add(key);
			return true;
		});

		if (toAdd.length === 0) {
			return 0;
		}

		const nextTodos = [
			...existing,
			...toAdd,
		];
		set({ todos: nextTodos, localChanges: true });
		debounceSaveTodos.cancel();
		await saveTodosStorage(nextTodos);
		return toAdd.length;
	},

	clearCompleted: async () => {
		const { todos, externalRevision } = get();
		const remaining = todos.filter(item => !item.completed);
		const removedCount = todos.length - remaining.length;
		if (removedCount === 0) {
			return 0;
		}
		set({
			todos: remaining,
			localChanges: true,
			externalRevision: externalRevision + 1,
		});
		debounceSaveTodos.cancel();
		await saveTodosStorage(remaining);
		return removedCount;
	},

	flushPendingSave: async () => {
		await debounceSaveTodos.flush();
	},

	loadConflictingTodos: () => {
		const { syncConflict, externalRevision } = get();
		if (!syncConflict) {
			return;
		}
		debounceSaveTodos.cancel();
		lastSyncedTodos = syncConflict.map(item => ({ ...item }));
		set({
			todos: syncConflict,
			syncConflict: null,
			localChanges: false,
			externalRevision: externalRevision + 1,
		});
	},

	keepLocalTodos: async () => {
		const { todos, syncConflict } = get();
		const localTodos = todos.map(item => ({ ...item }));
		debounceSaveTodos.cancel();
		await saveTodosStorage(localTodos);
		const current = get();
		if (areTodosEqual(current.todos, localTodos) && areTodosEqual(current.syncConflict ?? [], syncConflict ?? [])) {
			set({ syncConflict: null, localChanges: false });
		}
	},
}));

async function hydrateTodoStore() {
	try {
		if (!isTauri()) {
			useTodoStore.setState({
				todos: [
					{ todo: "First Item", completed: false },
				],
				localChanges: false,
				syncConflict: null,
			});
			return;
		}

		const unparsedTodos = await tauriTodoStore.get("todos");
		if (unparsedTodos !== undefined) {
			const normalized = normalizeStoredTodos(unparsedTodos);
			if (normalized) {
				lastSyncedTodos = normalized.todos.map(item => ({ ...item }));
				useTodoStore.setState({ todos: normalized.todos });
				if (normalized.migrated) {
					await saveTodosStorage(normalized.todos);
				}
			}
		}
		else {
			const defaultVal: TTodoItem[] = [
				{
					todo: "First Item",
					completed: false,
				},
			];
			useTodoStore.setState({ todos: defaultVal });
			lastSyncedTodos = defaultVal.map(item => ({ ...item }));
			await saveTodosStorage(defaultVal);
		}

		// Live-sync changes coming from another window (e.g. QuickAddTodo in main window)
		void tauriTodoStore.onKeyChange<unknown>("todos", (value) => {
			const normalized = normalizeStoredTodos(value);
			if (!normalized) {
				return;
			}
			const current = useTodoStore.getState();
			if (areTodosEqual(current.todos, normalized.todos) || areTodosEqual(lastSyncedTodos, normalized.todos)) {
				return;
			}
			if (current.localChanges || current.syncConflict || !extendsTodosWithoutReplacing(lastSyncedTodos, normalized.todos)) {
				useTodoStore.setState({ syncConflict: normalized.todos });
			}
			else {
				lastSyncedTodos = normalized.todos.map(item => ({ ...item }));
				useTodoStore.setState({
					todos: normalized.todos,
					localChanges: false,
					externalRevision: current.externalRevision + 1,
				});
			}
		});
	}
	catch (error) {
		console.error("Failed to hydrate todo store:", error);
	}
	finally {
		useTodoStore.setState({ _hasHydrated: true });
	}
}

void hydrateTodoStore();

if (typeof window !== "undefined") {
	window.addEventListener("beforeunload", () => {
		void debounceSaveTodos.flush();
	});

	if (isTauri()) {
		const win = getCurrentWindow();
		void win.onCloseRequested(async (event) => {
			if (win.label === "main" && useSettingStore.getState().closeToTray) {
				event.preventDefault();
			}
			try {
				await debounceSaveTodos.flush();
			}
			catch (error) {
				console.error("Failed to flush todo store on close:", error);
			}
		});
	}
}
