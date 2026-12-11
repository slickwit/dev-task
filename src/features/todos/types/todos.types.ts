import type { EditorEvents } from "@tiptap/core";
import type { infer as ZodInfer } from "zod";

import type { todoItemSchema } from "@/features/todos/store/todo.store";

export type TTodoItem = ZodInfer<typeof todoItemSchema>;

export interface ITodoState {
	todos: TTodoItem[];
	externalRevision: number;
	syncConflict: TTodoItem[] | null;
	_hasHydrated: boolean;
}

export interface ITodoAction {
	editorUpdate: (editorUpdate: EditorEvents["update"]) => void;
	quickAdd: (todo: string, completed: boolean) => Promise<void>;
	addMultiple: (todos: TTodoItem[]) => Promise<void>;
	mergeTodos: (incoming: TTodoItem[]) => Promise<number>;
	clearCompleted: () => Promise<number>;
	flushPendingSave: () => Promise<void>;
	loadConflictingTodos: () => void;
	keepLocalTodos: () => Promise<void>;
}

export interface QuickAddTodoProps {
	open: boolean;
	onClose: () => void;
}
