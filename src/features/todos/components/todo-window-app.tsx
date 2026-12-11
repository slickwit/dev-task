import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import Text from "@tiptap/extension-text";
import { EditorContent, useEditor } from "@tiptap/react";
import { Pin, PinOff, RotateCw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import TodoSyncConflictDialog from "@/features/todos/components/todo-sync-conflict-dialog";
import { buildTodoDocument, useTodoStore } from "@/features/todos/store/todo.store";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";

import "./todo-tiptap.css";

// ----------------------------------------------------------------------

const CustomDocument = Document.extend({
	content: "taskList",
});

const CustomTaskItem = TaskItem.extend({
	content: "inline*",
});

export default function App() {
	const editorUpdate = useTodoStore(state => state.editorUpdate);
	const todos = useTodoStore(state => state.todos);
	const externalRevision = useTodoStore(state => state.externalRevision);
	const clearCompleted = useTodoStore(state => state.clearCompleted);
	const [alwaysOnTop, setAlwaysOnTop] = useState(true);

	const nonEmptyTodos = todos.filter(item => item.todo.trim().length > 0);
	const totalCount = nonEmptyTodos.length;
	const completedCount = nonEmptyTodos.filter(item => item.completed).length;
	const anyCompleted = todos.some(item => item.completed);
	const progressPercent = totalCount > 0
		? Math.round((completedCount / totalCount) * 100)
		: 0;
	const allDone = totalCount > 0 && completedCount === totalCount;

	const editor = useEditor({
		extensions: [
			CustomDocument,
			Paragraph,
			Text,
			TaskList,
			CustomTaskItem,
		],
		content: buildTodoDocument(todos),
		editorProps: {
			attributes: {
				class: "px-3.5 py-2.5 focus:outline-none absolute! inset-0 h-full w-full text-sm overflow-y-auto",
			},
		},
		enableContentCheck: false,
		shouldRerenderOnTransaction: false,
		immediatelyRender: true,
		autofocus: "end",
		onUpdate: editorUpdate,
	});

	useEffect(() => {
		if (!editor || externalRevision === 0) {
			return;
		}
		const latestTodos = useTodoStore.getState().todos;
		editor.commands.setContent(buildTodoDocument(latestTodos), { emitUpdate: false });
	}, [editor, externalRevision]);

	useEffect(() => {
		if (!isTauri()) {
			return;
		}
		void getCurrentWindow()
			.isAlwaysOnTop()
			.then(setAlwaysOnTop)
			.catch((error) => {
				console.error("Failed to read always-on-top state:", error);
			});
	}, []);

	async function handleToggleAlwaysOnTop() {
		const next = !alwaysOnTop;
		setAlwaysOnTop(next);
		if (!isTauri()) {
			return;
		}
		try {
			await getCurrentWindow().setAlwaysOnTop(next);
		}
		catch (error) {
			console.error("Failed to toggle always-on-top:", error);
			setAlwaysOnTop(!next);
		}
	}

	return (
		<div className="flex h-svh flex-col overflow-hidden bg-background">
			<header className="flex flex-shrink-0 items-center justify-between gap-2 px-3 py-1.5">
				<div className="flex min-w-0 items-center gap-2">
					<h1 className="truncate text-sm font-semibold tracking-tight">Todo List</h1>
					{totalCount > 0 && (
						<span
							className={cn(
								"inline-flex flex-shrink-0 items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium tabular-nums transition-colors",
								allDone
									? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
									: "bg-muted text-muted-foreground",
							)}
						>
							{completedCount}/{totalCount}
						</span>
					)}
				</div>

				<div className="flex flex-shrink-0 items-center gap-0.5">
					<Button
						type="button"
						onClick={() => void clearCompleted()}
						disabled={!anyCompleted}
						className="size-6 [&_svg]:size-3.5"
						variant="ghost"
						size="icon"
						title={completedCount > 0
							? `Clear ${completedCount} completed`
							: "Clear completed"}
						aria-label="Clear completed todos"
					>
						<Trash2 />
					</Button>
					<Button
						type="button"
						onClick={() => void handleToggleAlwaysOnTop()}
						className={cn(
							"size-6 [&_svg]:size-3.5",
							alwaysOnTop && "bg-primary/15 text-primary hover:bg-primary/20 hover:text-primary",
						)}
						variant="ghost"
						size="icon"
						title={alwaysOnTop ? "Pinned on top (click to unpin)" : "Pin window on top"}
						aria-label={alwaysOnTop ? "Unpin window from top" : "Pin window on top"}
						aria-pressed={alwaysOnTop}
					>
						{alwaysOnTop
							? <Pin />
							: <PinOff />}
					</Button>
					<Button
						type="button"
						onClick={() => {
							location?.reload();
						}}
						className="size-6 [&_svg]:size-3.5"
						variant="ghost"
						size="icon"
						title="Refresh"
						aria-label="Refresh todo list"
					>
						<RotateCw />
					</Button>
				</div>
			</header>

			<div
				className="h-0.5 w-full flex-shrink-0 bg-border"
				role="progressbar"
				aria-valuenow={progressPercent}
				aria-valuemin={0}
				aria-valuemax={100}
				aria-label="Todo completion progress"
			>
				<div
					className={cn(
						"h-full transition-[width,background-color] duration-200 ease-out",
						allDone ? "bg-emerald-500" : "bg-primary",
					)}
					style={{ width: `${progressPercent}%` }}
				/>
			</div>

			<EditorContent editor={editor} className="relative min-h-0 flex-1" spellCheck={false} />
			<TodoSyncConflictDialog />
		</div>
	);
}
