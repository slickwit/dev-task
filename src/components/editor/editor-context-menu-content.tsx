import type { Editor } from "@tiptap/core";

import { useEditorState } from "@tiptap/react";

import { ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuShortcut } from "@/components/ui/context-menu";
import { formatShortcut } from "@/lib/tauri";
import { useFileStore } from "@/store/file.store";

import { useFileContext } from "../providers/file-provider";

// ----------------------------------------------------------------------

export default function EditorContextMenuContent({ editor }: { editor: Editor }) {
	const { openQuickAddTodo } = useFileContext();
	const addFile = useFileStore(state => state.addFile);
	const closeTab = useFileStore(state => state.closeTab);

	const historyState = useEditorState({
		editor,
		selector: ({ editor: current }) => ({
			canUndo: current.can().chain().focus().undo().run(),
			canRedo: current.can().chain().focus().redo().run(),
		}),
	});

	return (
		<ContextMenuContent className="w-64">
			<ContextMenuItem
				inset
				onClick={() => {
					void addFile();
				}}
			>
				New Tab
				<ContextMenuShortcut>{formatShortcut("Mod+T")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem
				inset
				onClick={() => {
					location?.reload();
				}}
			>
				Reload
				<ContextMenuShortcut>{formatShortcut("Mod+R")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem inset onClick={() => void closeTab()}>
				Close
				<ContextMenuShortcut>{formatShortcut("Mod+W")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuSeparator />
			<ContextMenuItem inset onClick={() => editor.chain().focus().toggleCodeBlock().run()}>
				Code Block
				<ContextMenuShortcut>{formatShortcut("Mod+Alt+C")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem inset onClick={openQuickAddTodo}>
				Quick Add Todo
			</ContextMenuItem>
			<ContextMenuSeparator />
			<ContextMenuItem
				inset
				disabled={!historyState.canUndo}
				onClick={() => editor.chain().focus().undo().run()}
			>
				Undo
				<ContextMenuShortcut>{formatShortcut("Mod+Z")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem
				inset
				disabled={!historyState.canRedo}
				onClick={() => editor.chain().focus().redo().run()}
			>
				Redo
				<ContextMenuShortcut>{formatShortcut("Mod+Shift+Z")}</ContextMenuShortcut>
			</ContextMenuItem>
		</ContextMenuContent>
	);
}
