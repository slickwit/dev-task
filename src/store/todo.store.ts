import type { EditorEvents, JSONContent } from "@tiptap/core";

import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { LazyStore } from "@tauri-apps/plugin-store";
import { z } from "zod";
import { create } from "zustand";

import { debounceAsync } from "@/lib/debounce";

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
	_hasHydrated: boolean;
}

interface ITodoAction {
	editorUpdate: (editorUpdate: EditorEvents["update"]) => void;
	quickAdd: (todo: string, completed: boolean) => Promise<void>;
	addMultiple: (todos: TTodoItem[]) => Promise<void>;
	flushPendingSave: () => Promise<void>;
}

const defaultState: ITodoState = {
	todos: [],
	_hasHydrated: false,
};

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
				content: item.todo ? [{ type: "text", text: item.todo }] : [],
			}))
		: [{
				type: "taskItem",
				attrs: { checked: false },
				content: [],
			}];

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
		return;
	}
	await tauriTodoStore.set("todos", todos);
	await tauriTodoStore.save();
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
					completed: Boolean(item.attrs?.checked),
				}))
			: [];

		set({ todos: newTodos });
		debounceSaveTodos(newTodos);
	},

	quickAdd: async (todo, completed) => {
		const newTodos = [...get().todos, { completed, todo }];
		set({ todos: newTodos });
		debounceSaveTodos.cancel();
		await saveTodosStorage(newTodos);
	},

	addMultiple: async (todos) => {
		const newTodos = [...get().todos, ...todos];
		set({ todos: newTodos });
		debounceSaveTodos.cancel();
		await saveTodosStorage(newTodos);
	},

	flushPendingSave: async () => {
		await debounceSaveTodos.flush();
	},
}));

async function hydrateTodoStore() {
	try {
		if (!isTauri()) {
			useTodoStore.setState({
				todos: [{ todo: "First Item", completed: false }],
			});
			return;
		}

		const unparsedTodos = await tauriTodoStore.get("todos");
		if (unparsedTodos !== undefined) {
			const normalized = normalizeStoredTodos(unparsedTodos);
			if (normalized) {
				useTodoStore.setState({ todos: normalized.todos });
				if (normalized.migrated) {
					await saveTodosStorage(normalized.todos);
				}
			}
		}
		else {
			const defaultVal: TTodoItem[] = [{
				todo: "First Item",
				completed: false,
			}];
			useTodoStore.setState({ todos: defaultVal });
			await saveTodosStorage(defaultVal);
		}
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
		void getCurrentWindow().onCloseRequested(async () => {
			await debounceSaveTodos.flush();
		});
	}
}
