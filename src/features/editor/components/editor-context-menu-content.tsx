import type { MarkdownStorage } from "tiptap-markdown";

import { useEditorState } from "@tiptap/react";
import {
	ArrowDownAZ,
	Binary,
	BookmarkPlus,
	Braces,
	CheckSquare,
	Clipboard,
	ClipboardCopy,
	ClipboardList,
	ClipboardType,
	Clock,
	Code,
	Code2,
	CodeSquare,
	FileCode2,
	FileDiff,
	FilePlus,
	Fingerprint,
	Globe,
	Heading1,
	Heading2,
	Heading3,
	Headphones,
	KeyRound,
	Link2,
	List,
	ListFilter,
	ListOrdered,
	ListTodo,
	Lock,
	Mic,
	MicOff,
	Minimize2,
	PanelTop,
	Pilcrow,
	Pin,
	PinOff,
	PlusSquare,
	Quote,
	Redo,
	RemoveFormatting,
	Replace,
	Save,
	Scissors,
	Search,
	SeparatorHorizontal,
	Sparkles,
	TextCursorInput,
	Trash2,
	Type,
	Undo,
	Wrench,
	X,
} from "lucide-react";

import type { EditorContextMenuContentProps } from "@/features/editor/types/editor.types";

import { useClipboardStore } from "@/features/clipboard/store/clipboard.store";
import { useDiffStore } from "@/features/diff/store/diff.store";
import {
	applySelectionTransform,
	convertTimestamp,
	decodeBase64,
	decodeJwt,
	decodeUrl,
	dedupeLines,
	encodeBase64,
	encodeUrl,
	formatJsonText,
	generateUuid,
	getCurrentIsoTimestamp,
	insertTextAtCursor,
	minifyJsonText,
	sortLines,
} from "@/features/editor/lib/dev-utils";
import { NOTE_TEMPLATES } from "@/features/editor/lib/slash-commands";
import { useEditorStore } from "@/features/editor/store/editor.store";
import { useFileContext } from "@/features/notes/providers/file-provider";
import { useFileStore } from "@/features/notes/store/file.store";
import { displayShortcut } from "@/features/settings/lib/shortcuts";
import { useSettingStore } from "@/features/settings/store/setting.store";
import { useSnippetStore } from "@/features/snippets/store/snippet.store";
import { useTodoStore } from "@/features/todos/store/todo.store";
import { useVoiceStore } from "@/features/voice/store/voice.store";
import { formatShortcut } from "@/shared/lib/tauri";
// ----------------------------------------------------------------------
import {
	ContextMenuCheckboxItem,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuSeparator,
	ContextMenuShortcut,
	ContextMenuSub,
	ContextMenuSubContent,
	ContextMenuSubTrigger,
} from "@/shared/ui/context-menu";

export default function EditorContextMenuContent({
	editor,
	targetBlock,
}: EditorContextMenuContentProps) {
	const {
		openQuickAddTodo,
		openEncryptDialog,
		openFindBar,
		editorDetailOpen,
		editorDetailToggle,
		toggleVoiceDictation,
		requestCloseTab,
		notify,
	} = useFileContext();
	const voiceStatus = useVoiceStore(state => state.status);
	const openSnippetsShortcut = useSettingStore(state => state.shortcuts.openSnippets);
	const clipboardShortcut = useSettingStore(state => state.shortcuts.globalClipboardRing);
	const addFile = useFileStore(state => state.addFile);
	const saveFile = useFileStore(state => state.saveFile);
	const togglePinFile = useFileStore(state => state.togglePinFile);
	const activeTabId = useFileStore(state => state.activeTabId);
	const files = useFileStore(state => state.files);
	const activeFile = activeTabId
		? files.find(f => f.id === activeTabId)
		: undefined;
	const isActivePinned = Boolean(activeFile?.pinned);
	const isActiveEncrypted = Boolean(activeFile?.encrypted);
	const quickAddTodo = useTodoStore(state => state.quickAdd);

	const state = useEditorState({
		editor,
		selector: ({ editor: current }) => {
			const { from, to, empty } = current.state.selection;
			const selectedText = empty
				? ""
				: current.state.doc.textBetween(from, to, "\n").trim();

			return {
				hasSelection: !empty,
				selectedText,
				canUndo: current.can().chain().focus().undo().run(),
				canRedo: current.can().chain().focus().redo().run(),
				isBold: current.isActive("bold"),
				isItalic: current.isActive("italic"),
				isStrike: current.isActive("strike"),
				isCode: current.isActive("code"),
				isParagraph: current.isActive("paragraph"),
				isH1: current.isActive("heading", { level: 1 }),
				isH2: current.isActive("heading", { level: 2 }),
				isH3: current.isActive("heading", { level: 3 }),
				isCodeBlock: current.isActive("codeBlock"),
				isBulletList: current.isActive("bulletList"),
				isOrderedList: current.isActive("orderedList"),
				isBlockquote: current.isActive("blockquote"),
			};
		},
	});

	const handleCut = async () => {
		const { from, to, empty } = editor.state.selection;
		if (empty) {
			return;
		}
		const text = editor.state.doc.textBetween(from, to, "\n");
		try {
			await navigator.clipboard.writeText(text);
			editor.chain().focus().deleteSelection().run();
		}
		catch {
			document.execCommand("cut");
		}
	};

	const handleCopy = async () => {
		const { from, to, empty } = editor.state.selection;
		if (empty) {
			return;
		}
		const text = editor.state.doc.textBetween(from, to, "\n");
		try {
			await navigator.clipboard.writeText(text);
		}
		catch {
			document.execCommand("copy");
		}
	};

	const handleCopyAsMarkdown = async () => {
		const storage = editor.storage as unknown as { markdown?: MarkdownStorage };
		const markdown = storage.markdown?.getMarkdown?.() ?? editor.getText();
		try {
			await navigator.clipboard.writeText(markdown);
		}
		catch (error) {
			console.error("Failed to copy markdown:", error);
		}
	};

	const handlePaste = async () => {
		try {
			const text = await navigator.clipboard.readText();
			if (text) {
				editor.chain().focus().insertContent(text).run();
			}
		}
		catch {
			document.execCommand("paste");
		}
	};

	const handlePastePlainText = async () => {
		try {
			const text = await navigator.clipboard.readText();
			if (text) {
				editor.chain().focus().insertContent({ type: "text", text }).run();
			}
		}
		catch (error) {
			console.error("Failed to paste plain text:", error);
		}
	};

	const handleDeleteBlock = () => {
		if (!targetBlock) {
			return;
		}
		const docSize = editor.state.doc.content.size;
		const from = Math.max(0, Math.min(targetBlock.from, docSize));
		const to = Math.max(from, Math.min(targetBlock.to, docSize));
		if (from === to) {
			return;
		}
		editor.view.dispatch(editor.state.tr.delete(from, to));
		editor.commands.focus();
	};

	const handleAddSelectionAsTodo = async () => {
		if (!state.selectedText) {
			return;
		}
		const singleLine = state.selectedText.replace(/\s+/g, " ").trim();
		if (singleLine) {
			await quickAddTodo(singleLine, false);
		}
	};

	return (
		<ContextMenuContent className="w-64">
			<ContextMenuItem
				disabled={!state.hasSelection}
				onClick={() => void handleCut()}
			>
				<Scissors className="mr-2 size-3.5" />
				Cut
				<ContextMenuShortcut>{formatShortcut("Mod+X")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem
				disabled={!state.hasSelection}
				onClick={() => void handleCopy()}
			>
				<ClipboardCopy className="mr-2 size-3.5" />
				Copy
				<ContextMenuShortcut>{formatShortcut("Mod+C")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem onClick={() => void handlePaste()}>
				<Clipboard className="mr-2 size-3.5" />
				Paste
				<ContextMenuShortcut>{formatShortcut("Mod+V")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem onClick={() => void handlePastePlainText()}>
				<ClipboardType className="mr-2 size-3.5" />
				Paste as Plain Text
			</ContextMenuItem>
			<ContextMenuItem onClick={() => editor.chain().focus().selectAll().run()}>
				<TextCursorInput className="mr-2 size-3.5" />
				Select All
				<ContextMenuShortcut>{formatShortcut("Mod+A")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem
				disabled={!targetBlock}
				className="text-destructive focus:bg-destructive/10 focus:text-destructive"
				onClick={handleDeleteBlock}
			>
				<Trash2 className="mr-2 size-3.5" />
				Delete {targetBlock?.label ?? "Block"}
			</ContextMenuItem>

			<ContextMenuSeparator />

			<ContextMenuSub>
				<ContextMenuSubTrigger>
					<Type className="mr-2 size-3.5" />
					Format
				</ContextMenuSubTrigger>
				<ContextMenuSubContent className="w-56">
					<ContextMenuCheckboxItem
						checked={state.isBold}
						onClick={() => editor.chain().focus().toggleBold().run()}
					>
						Bold
						<ContextMenuShortcut>{formatShortcut("Mod+B")}</ContextMenuShortcut>
					</ContextMenuCheckboxItem>
					<ContextMenuCheckboxItem
						checked={state.isItalic}
						onClick={() => editor.chain().focus().toggleItalic().run()}
					>
						Italic
						<ContextMenuShortcut>{formatShortcut("Mod+I")}</ContextMenuShortcut>
					</ContextMenuCheckboxItem>
					<ContextMenuCheckboxItem
						checked={state.isStrike}
						onClick={() => editor.chain().focus().toggleStrike().run()}
					>
						Strikethrough
						<ContextMenuShortcut>{formatShortcut("Mod+Shift+X")}</ContextMenuShortcut>
					</ContextMenuCheckboxItem>
					<ContextMenuCheckboxItem
						checked={state.isCode}
						onClick={() => editor.chain().focus().toggleCode().run()}
					>
						Inline Code
						<ContextMenuShortcut>{formatShortcut("Mod+E")}</ContextMenuShortcut>
					</ContextMenuCheckboxItem>
					<ContextMenuSeparator />
					<ContextMenuItem
						onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
					>
						<RemoveFormatting className="mr-2 size-3.5" />
						Clear Formatting
					</ContextMenuItem>
				</ContextMenuSubContent>
			</ContextMenuSub>

			<ContextMenuSub>
				<ContextMenuSubTrigger>
					<PlusSquare className="mr-2 size-3.5" />
					Insert / Turn Into
				</ContextMenuSubTrigger>
				<ContextMenuSubContent className="w-56">
					<ContextMenuItem onClick={() => editor.chain().focus().setParagraph().run()}>
						<Pilcrow className="mr-2 size-3.5" />
						Paragraph
					</ContextMenuItem>
					<ContextMenuItem onClick={() => editor.chain().focus().setHeading({ level: 1 }).run()}>
						<Heading1 className="mr-2 size-3.5" />
						Heading 1
					</ContextMenuItem>
					<ContextMenuItem onClick={() => editor.chain().focus().setHeading({ level: 2 }).run()}>
						<Heading2 className="mr-2 size-3.5" />
						Heading 2
					</ContextMenuItem>
					<ContextMenuItem onClick={() => editor.chain().focus().setHeading({ level: 3 }).run()}>
						<Heading3 className="mr-2 size-3.5" />
						Heading 3
					</ContextMenuItem>
					<ContextMenuSeparator />
					<ContextMenuItem onClick={() => editor.chain().focus().toggleCodeBlock({ language: useSettingStore.getState().defaultCodeLanguage }).run()}>
						<CodeSquare className="mr-2 size-3.5" />
						Code Block
						<ContextMenuShortcut>{formatShortcut("Mod+Alt+C")}</ContextMenuShortcut>
					</ContextMenuItem>
					<ContextMenuItem onClick={() => editor.chain().focus().toggleBulletList().run()}>
						<List className="mr-2 size-3.5" />
						Bullet List
					</ContextMenuItem>
					<ContextMenuItem onClick={() => editor.chain().focus().toggleOrderedList().run()}>
						<ListOrdered className="mr-2 size-3.5" />
						Ordered List
					</ContextMenuItem>
					<ContextMenuItem onClick={() => editor.chain().focus().toggleTaskList().run()}>
						<ListTodo className="mr-2 size-3.5" />
						Task Checklist
					</ContextMenuItem>
					<ContextMenuItem onClick={() => editor.chain().focus().toggleBlockquote().run()}>
						<Quote className="mr-2 size-3.5" />
						Blockquote
					</ContextMenuItem>
					<ContextMenuItem onClick={() => editor.chain().focus().setHorizontalRule().run()}>
						<SeparatorHorizontal className="mr-2 size-3.5" />
						Horizontal Rule
					</ContextMenuItem>
				</ContextMenuSubContent>
			</ContextMenuSub>

			<ContextMenuSub>
				<ContextMenuSubTrigger>
					<Sparkles className="mr-2 size-3.5" />
					Insert Template
				</ContextMenuSubTrigger>
				<ContextMenuSubContent className="w-56">
					{NOTE_TEMPLATES.map(tpl => (
						<ContextMenuItem
							key={tpl.id}
							onClick={() => editor.chain().focus().insertContent(tpl.buildHtml()).run()}
						>
							{tpl.name}
						</ContextMenuItem>
					))}
				</ContextMenuSubContent>
			</ContextMenuSub>

			<ContextMenuSub>
				<ContextMenuSubTrigger>
					<Wrench className="mr-2 size-3.5" />
					Dev Tools
				</ContextMenuSubTrigger>
				<ContextMenuSubContent className="w-56">
					<ContextMenuItem
						disabled={!state.hasSelection}
						onClick={() =>
							notify(applySelectionTransform(editor, decodeJwt, {
								asCodeBlockLanguage: "json",
								successMessage: "Decoded JWT into JSON block.",
							}))}
					>
						<KeyRound className="mr-2 size-3.5" />
						Decode JWT
					</ContextMenuItem>
					<ContextMenuItem
						disabled={!state.hasSelection}
						onClick={() =>
							notify(applySelectionTransform(editor, encodeBase64, {
								successMessage: "Encoded selection to Base64.",
							}))}
					>
						<Binary className="mr-2 size-3.5" />
						Base64 Encode
					</ContextMenuItem>
					<ContextMenuItem
						disabled={!state.hasSelection}
						onClick={() =>
							notify(applySelectionTransform(editor, decodeBase64, {
								successMessage: "Decoded Base64 selection.",
							}))}
					>
						<Binary className="mr-2 size-3.5" />
						Base64 Decode
					</ContextMenuItem>
					<ContextMenuItem
						disabled={!state.hasSelection}
						onClick={() =>
							notify(applySelectionTransform(editor, encodeUrl, {
								successMessage: "URL-encoded selection.",
							}))}
					>
						<Link2 className="mr-2 size-3.5" />
						URL Encode
					</ContextMenuItem>
					<ContextMenuItem
						disabled={!state.hasSelection}
						onClick={() =>
							notify(applySelectionTransform(editor, decodeUrl, {
								successMessage: "URL-decoded selection.",
							}))}
					>
						<Link2 className="mr-2 size-3.5" />
						URL Decode
					</ContextMenuItem>
					<ContextMenuSeparator />
					<ContextMenuItem
						disabled={!state.hasSelection}
						onClick={() =>
							notify(applySelectionTransform(editor, formatJsonText, {
								successMessage: "Formatted JSON selection.",
							}))}
					>
						<Braces className="mr-2 size-3.5" />
						Format JSON
					</ContextMenuItem>
					<ContextMenuItem
						disabled={!state.hasSelection}
						onClick={() =>
							notify(applySelectionTransform(editor, minifyJsonText, {
								successMessage: "Minified JSON selection.",
							}))}
					>
						<Minimize2 className="mr-2 size-3.5" />
						Minify JSON
					</ContextMenuItem>
					<ContextMenuItem
						disabled={!state.hasSelection}
						onClick={() =>
							notify(applySelectionTransform(editor, sortLines, {
								successMessage: "Sorted selected lines.",
							}))}
					>
						<ArrowDownAZ className="mr-2 size-3.5" />
						Sort Lines
					</ContextMenuItem>
					<ContextMenuItem
						disabled={!state.hasSelection}
						onClick={() =>
							notify(applySelectionTransform(editor, dedupeLines, {
								successMessage: "Removed duplicate lines.",
							}))}
					>
						<ListFilter className="mr-2 size-3.5" />
						Deduplicate Lines
					</ContextMenuItem>
					<ContextMenuItem
						disabled={!state.hasSelection}
						onClick={() =>
							notify(applySelectionTransform(editor, convertTimestamp, {
								successMessage: "Converted timestamp.",
							}))}
					>
						<Clock className="mr-2 size-3.5" />
						Unix ↔ ISO Timestamp
					</ContextMenuItem>
					<ContextMenuSeparator />
					<ContextMenuItem
						onClick={() =>
							notify(insertTextAtCursor(editor, generateUuid(), "Inserted UUID v4."))}
					>
						<Fingerprint className="mr-2 size-3.5" />
						Insert UUID v4
					</ContextMenuItem>
					<ContextMenuItem
						onClick={() =>
							notify(insertTextAtCursor(editor, getCurrentIsoTimestamp(), "Inserted ISO timestamp."))}
					>
						<Clock className="mr-2 size-3.5" />
						Insert ISO Timestamp
					</ContextMenuItem>
				</ContextMenuSubContent>
			</ContextMenuSub>

			<ContextMenuItem onClick={() => editor.chain().focus().toggleCodeBlock({ language: useSettingStore.getState().defaultCodeLanguage }).run()}>
				<Code className="mr-2 size-3.5" />
				Toggle Code Block
				<ContextMenuShortcut>{formatShortcut("Mod+Alt+C")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem onClick={() => useEditorStore.getState().toggleHtmlPreview()}>
				<Globe className="mr-2 size-3.5" />
				Toggle HTML Live Preview
				<ContextMenuShortcut>{formatShortcut("Mod+Alt+P")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem onClick={() => void handleCopyAsMarkdown()}>
				<FileCode2 className="mr-2 size-3.5" />
				Copy Document as Markdown
			</ContextMenuItem>
			<ContextMenuItem onClick={() => useSnippetStore.getState().openSnippetsDialog()}>
				<Code2 className="mr-2 size-3.5" />
				Snippets Vault
				<ContextMenuShortcut>{displayShortcut(openSnippetsShortcut)}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem
				disabled={!state.selectedText}
				onClick={() =>
					useSnippetStore.getState().openSnippetsDialog({
						draft: {
							code: state.selectedText,
							language: useSettingStore.getState().defaultCodeLanguage,
						},
					})}
			>
				<BookmarkPlus className="mr-2 size-3.5" />
				Save Selection as Snippet
			</ContextMenuItem>
			<ContextMenuItem
				onClick={() =>
					useDiffStore.getState().openDiff(
						state.selectedText
							? { leftText: state.selectedText, leftLabel: "Selected Text" }
							: undefined,
					)}
			>
				<FileDiff className="mr-2 size-3.5" />
				{state.selectedText ? "Compare Selection in Diff Tool" : "Open Offline Diff Tool"}
			</ContextMenuItem>
			<ContextMenuItem onClick={() => useClipboardStore.getState().openRing()}>
				<ClipboardList className="mr-2 size-3.5" />
				Clipboard History Ring
				<ContextMenuShortcut>{displayShortcut(clipboardShortcut)}</ContextMenuShortcut>
			</ContextMenuItem>

			<ContextMenuSeparator />

			<ContextMenuItem
				disabled={!state.selectedText}
				onClick={() => void handleAddSelectionAsTodo()}
			>
				<CheckSquare className="mr-2 size-3.5" />
				Add Selection as Todo
			</ContextMenuItem>
			<ContextMenuItem onClick={openQuickAddTodo}>
				<PlusSquare className="mr-2 size-3.5" />
				Quick Add Todo
			</ContextMenuItem>

			<ContextMenuSeparator />

			<ContextMenuItem
				disabled={!state.canUndo}
				onClick={() => editor.chain().focus().undo().run()}
			>
				<Undo className="mr-2 size-3.5" />
				Undo
				<ContextMenuShortcut>{formatShortcut("Mod+Z")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem
				disabled={!state.canRedo}
				onClick={() => editor.chain().focus().redo().run()}
			>
				<Redo className="mr-2 size-3.5" />
				Redo
				<ContextMenuShortcut>{formatShortcut("Mod+Shift+Z")}</ContextMenuShortcut>
			</ContextMenuItem>

			<ContextMenuSeparator />

			<ContextMenuItem onClick={() => openFindBar(false)}>
				<Search className="mr-2 size-3.5" />
				Find
				<ContextMenuShortcut>{formatShortcut("Mod+F")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem onClick={() => openFindBar(true)}>
				<Replace className="mr-2 size-3.5" />
				Find &amp; Replace
				<ContextMenuShortcut>{formatShortcut("Mod+H")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem
				disabled={voiceStatus === "loading" || voiceStatus === "transcribing"}
				onClick={() => void toggleVoiceDictation()}
			>
				{voiceStatus === "recording"
					? <MicOff className="mr-2 size-3.5 text-destructive" />
					: <Mic className="mr-2 size-3.5" />}
				{voiceStatus === "recording"
					? "Stop Voice Dictation"
					: "Voice Dictation"}
				<ContextMenuShortcut>{formatShortcut("Ctrl+Shift+M")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem
				disabled={voiceStatus === "loading" || voiceStatus === "transcribing"}
				onClick={() => void toggleVoiceDictation("meeting")}
			>
				<Headphones className="mr-2 size-3.5" />
				{voiceStatus === "recording"
					? "Stop Meeting Audio Capture"
					: "Meeting Audio (Mic + System)"}
			</ContextMenuItem>

			<ContextMenuSeparator />

			<ContextMenuItem onClick={() => void addFile()}>
				<FilePlus className="mr-2 size-3.5" />
				New Tab
				<ContextMenuShortcut>{formatShortcut("Mod+T")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem onClick={() => void saveFile()}>
				<Save className="mr-2 size-3.5" />
				Save
				<ContextMenuShortcut>{formatShortcut("Mod+S")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem onClick={() => void togglePinFile()}>
				{isActivePinned
					? (
							<>
								<PinOff className="mr-2 size-3.5" />
								Unpin Note
							</>
						)
					: (
							<>
								<Pin className="mr-2 size-3.5" />
								Pin Note
							</>
						)}
				<ContextMenuShortcut>{formatShortcut("Mod+Shift+P")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem onClick={() => openEncryptDialog()}>
				<Lock className="mr-2 size-3.5" />
				{isActiveEncrypted ? "Lock Note" : "Encrypt & Lock"}
				<ContextMenuShortcut>{formatShortcut("Mod+Shift+L")}</ContextMenuShortcut>
			</ContextMenuItem>
			<ContextMenuItem onClick={editorDetailToggle}>
				<PanelTop className="mr-2 size-3.5" />
				{editorDetailOpen ? "Hide" : "Show"} Formatting Toolbar
			</ContextMenuItem>
			<ContextMenuItem onClick={() => requestCloseTab()}>
				<X className="mr-2 size-3.5" />
				Close Tab
				<ContextMenuShortcut>{formatShortcut("Mod+W")}</ContextMenuShortcut>
			</ContextMenuItem>
		</ContextMenuContent>
	);
}
