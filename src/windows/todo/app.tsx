import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import Text from "@tiptap/extension-text";
import { EditorContent, useEditor } from "@tiptap/react";
import { RotateCw } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { buildTodoDocument, useTodoStore } from "@/store/todo.store";

import "./tiptap.css";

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
				class: "px-4 py-2 focus:outline-none absolute! inset-0 h-full w-full text-sm overflow-y-auto",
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
		editor.commands.setContent(buildTodoDocument(todos), { emitUpdate: false });
	}, [editor, externalRevision]);

	return (
		<div className="flex h-svh flex-col overflow-hidden">
			<div className="relative flex-shrink-0 border-b pb-1">
				<h1 className="mt-1 text-center text-lg font-bold">Todo List</h1>
				<Button
					type="button"
					onClick={() => {
						location?.reload();
					}}
					className="absolute top-1 right-1 size-6 [&_svg]:size-3.5"
					variant="ghost"
					size="icon"
					title="Refresh"
					aria-label="Refresh todo list"
				>
					<RotateCw />
				</Button>
			</div>
			<EditorContent editor={editor} className="relative min-h-0 flex-1" spellCheck={false} />
		</div>
	);
}
