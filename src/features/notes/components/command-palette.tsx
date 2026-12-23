import { isTauri } from "@tauri-apps/api/core";
import {
	CheckSquare,
	ClipboardList,
	Code2,
	Columns2,
	Copy,
	Download,
	ExternalLink,
	EyeOff,
	File,
	FileDiff,
	FilePlus,
	FolderInput,
	FolderOutput,
	Globe,
	Headphones,
	Lock,
	LockOpen,
	Mic,
	MicOff,
	Moon,
	PanelTop,
	Pin,
	PinOff,
	Replace,
	Save,
	Search,
	Settings,
	Sparkles,
	Sun,
	Tag,
	Terminal,
	Trash2,
	Upload,
	Wrench,
} from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import type { ExportImportFeedback } from "@/shared/types/shared.types";

import { useClipboardStore } from "@/features/clipboard/store/clipboard.store";
import { useDiffStore } from "@/features/diff/store/diff.store";
import {
	applySelectionTransform,
	convertTimestamp,
	decodeBase64,
	decodeJwt,
	dedupeLines,
	encodeBase64,
	formatJsonText,
	generateUuid,
	getCurrentIsoTimestamp,
	insertTextAtCursor,
	sortLines,
} from "@/features/editor/lib/dev-utils";
import { NOTE_TEMPLATES } from "@/features/editor/lib/slash-commands";
import { useEditorStore } from "@/features/editor/store/editor.store";
import {
	exportActiveNoteAsMarkdown,
	exportWorkspaceBackup,
	importMarkdownNotes,
	importWorkspaceBackup,
} from "@/features/notes/lib/export-import";
import { searchFiles } from "@/features/notes/lib/search";
import { useFileContext } from "@/features/notes/providers/file-provider";
import { useFileStore } from "@/features/notes/store/file.store";
import { displayShortcut } from "@/features/settings/lib/shortcuts";
import { useSettingStore } from "@/features/settings/store/setting.store";
import { hideMainWindow } from "@/features/shell/api/shell.api";
import { sortSnippets, useSnippetStore } from "@/features/snippets/store/snippet.store";
import { openTodoWindow } from "@/features/todos/api/todos.api";
import { useVaultUiStore } from "@/features/vault/store/vault.store";
import { useVoiceStore } from "@/features/voice/store/voice.store";
import { formatShortcut } from "@/shared/lib/tauri";
import { cn } from "@/shared/lib/utils";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/shared/ui/dialog";

// ----------------------------------------------------------------------

interface CommandPaletteProps {
	open: boolean;
	mode?: "all" | "commands";
	onClose: () => void;
	onOpenQuickAddTodo: () => void;
	onToggleToolbar: () => void;
	onOpenEncryptDialog: (id?: string) => void;
	onOpenSelectiveExport: () => void;
	onNotify: (feedback: ExportImportFeedback) => void;
}

interface PaletteItem {
	id: string;
	kind: "file" | "command";
	title: string;
	subtitle?: string;
	shortcut?: string;
	icon: React.ReactNode;
	isUntitled?: boolean;
	onSelect: () => unknown;
}

export default function CommandPalette({
	open,
	mode = "all",
	onClose,
	onOpenQuickAddTodo,
	onToggleToolbar,
	onOpenEncryptDialog,
	onOpenSelectiveExport,
	onNotify,
}: CommandPaletteProps) {
	const [query, setQuery] = useState("");
	const [selectedIndex, setSelectedIndex] = useState(0);
	const listRef = useRef<HTMLDivElement | null>(null);

	const files = useFileStore(state => state.files);
	const activeTabId = useFileStore(state => state.activeTabId);
	const unlockedFileIds = useFileStore(state => state.unlockedFileIds);
	const setTabById = useFileStore(state => state.setTabById);
	const addFile = useFileStore(state => state.addFile);
	const saveFile = useFileStore(state => state.saveFile);
	const saveAll = useFileStore(state => state.saveAll);
	const togglePinFile = useFileStore(state => state.togglePinFile);
	const lockAllFiles = useFileStore(state => state.lockAllFiles);
	const activeFile = activeTabId
		? files.find(f => f.id === activeTabId)
		: undefined;
	const isActivePinned = Boolean(activeFile?.pinned);
	const isActiveEncrypted = Boolean(activeFile?.encrypted);
	const isActiveUnlocked = Boolean(activeTabId && unlockedFileIds.includes(activeTabId));
	const { openFindBar, openTagsDialog, openTrashDialog, openSettingsDialog, toggleVoiceDictation } = useFileContext();
	const voiceStatus = useVoiceStore(state => state.status);
	const trashedCount = useFileStore(state => state.trashedFiles.length);
	const editor = useEditorStore(state => state.editor);
	const themeMode = useSettingStore(state => state.themeMode);
	const updateThemeMode = useSettingStore(state => state.updateThemeMode);
	const openSnippetsShortcut = useSettingStore(state => state.shortcuts.openSnippets);
	const openDiffShortcut = useSettingStore(state => state.shortcuts.openDiffTool);
	const clipboardShortcut = useSettingStore(state => state.shortcuts.globalClipboardRing);
	const toggleSplitShortcut = useSettingStore(state => state.shortcuts.toggleSplitView);
	const toggleHtmlPreviewShortcut = useSettingStore(state => state.shortcuts.toggleHtmlPreview);
	const snippets = useSnippetStore(state => state.snippets);
	const splitTabId = useEditorStore(state => state.splitTabId);
	const toggleSplit = useEditorStore(state => state.toggleSplit);
	const htmlPreviewOpen = useEditorStore(state => state.htmlPreviewOpen);
	const toggleHtmlPreview = useEditorStore(state => state.toggleHtmlPreview);
	const openedTabIds = useFileStore(state => state.openedTabIds);

	useEffect(() => {
		if (open) {
			setQuery("");
			setSelectedIndex(0);
		}
	}, [open]);

	const deferredQuery = useDeferredValue(query);

	const items = useMemo<PaletteItem[]>(() => {
		const trimmed = deferredQuery.trim();
		const hasCommandPrefix = trimmed.startsWith(">");
		const commandsOnly = mode === "commands" || hasCommandPrefix;
		const effectiveQuery = hasCommandPrefix
			? trimmed.slice(1).trim().toLowerCase()
			: trimmed.toLowerCase();

		const commands: PaletteItem[] = [
			{
				id: "cmd:new-file",
				kind: "command",
				title: "New File",
				subtitle: "Create a new scratchpad tab",
				shortcut: formatShortcut("Mod+T"),
				icon: <FilePlus className="size-4 text-primary" />,
				onSelect: () => addFile(),
			},
			{
				id: "cmd:find-in-note",
				kind: "command",
				title: "Find in Current Note",
				subtitle: "Search and highlight text inside the active note",
				shortcut: formatShortcut("Mod+F"),
				icon: <Search className="size-4 text-primary" />,
				onSelect: () => openFindBar(false),
			},
			{
				id: "cmd:replace-in-note",
				kind: "command",
				title: "Find & Replace in Current Note",
				subtitle: "Search and replace occurrences inside the active note",
				shortcut: formatShortcut("Mod+H"),
				icon: <Replace className="size-4 text-primary" />,
				onSelect: () => openFindBar(true),
			},
			{
				id: "cmd:copy-note-markdown",
				kind: "command",
				title: "Copy Active Note as Markdown",
				subtitle: "Copy the current note formatted as Markdown to the clipboard",
				icon: <Copy className="size-4 text-primary" />,
				onSelect: async () => {
					const editor = useEditorStore.getState().editor;
					if (!editor) {
						onNotify({ ok: false, message: "Open a note first to copy it." });
						return;
					}
					const storage = editor.storage as unknown as { markdown?: { getMarkdown?: () => string } };
					const markdown = storage.markdown?.getMarkdown?.() ?? editor.getText();
					await navigator.clipboard.writeText(markdown);
					onNotify({ ok: true, message: "Copied active note as Markdown." });
				},
			},
			{
				id: "cmd:copy-note-text",
				kind: "command",
				title: "Copy Active Note as Plain Text",
				subtitle: "Copy the current note's plain text to the clipboard",
				icon: <Copy className="size-4 text-muted-foreground" />,
				onSelect: async () => {
					const editor = useEditorStore.getState().editor;
					if (!editor) {
						onNotify({ ok: false, message: "Open a note first to copy it." });
						return;
					}
					await navigator.clipboard.writeText(editor.getText());
					onNotify({ ok: true, message: "Copied active note as plain text." });
				},
			},
			...NOTE_TEMPLATES.map(tpl => ({
				id: `cmd:template:${tpl.id}`,
				kind: "command" as const,
				title: `New Note from Template: ${tpl.name}`,
				subtitle: tpl.description,
				icon: <Sparkles className="size-4 text-primary" />,
				onSelect: () => addFile(tpl.name, tpl.buildHtml()),
			})),
			{
				id: "cmd:quick-todo",
				kind: "command",
				title: "Quick Add Todo",
				subtitle: "Add one or more items to your Todo list",
				shortcut: formatShortcut("Mod+Shift+T"),
				icon: <CheckSquare className="size-4 text-primary" />,
				onSelect: () => onOpenQuickAddTodo(),
			},
			{
				id: "cmd:snippets-vault",
				kind: "command",
				title: "Open Snippets Vault",
				subtitle: `Browse and insert reusable code snippets (${snippets.length} saved)`,
				shortcut: displayShortcut(openSnippetsShortcut),
				icon: <Code2 className="size-4 text-primary" />,
				onSelect: () => useSnippetStore.getState().openSnippetsDialog(),
			},
			{
				id: "cmd:key-vault",
				kind: "command",
				title: "Open Key Vault",
				subtitle: "Encrypted storage for .pem, SSH keys, and recovery files",
				icon: <Lock className="size-4 text-emerald-500" />,
				onSelect: () => useVaultUiStore.getState().openKeyVault(),
			},
			{
				id: "cmd:clipboard-ring",
				kind: "command",
				title: "Open Clipboard History Ring",
				subtitle: "Browse, decode JSON/JWT, and insert recently copied items",
				shortcut: displayShortcut(clipboardShortcut),
				icon: <ClipboardList className="size-4 text-primary" />,
				onSelect: () => useClipboardStore.getState().openRing(),
			},
			{
				id: "cmd:diff-tool",
				kind: "command",
				title: "Open Offline Text / JSON Diff Tool",
				subtitle: "Compare two JSON payloads, configs, or notes side-by-side",
				shortcut: displayShortcut(openDiffShortcut),
				icon: <FileDiff className="size-4 text-primary" />,
				onSelect: () => useDiffStore.getState().openDiff(),
			},
			{
				id: "cmd:toggle-split",
				kind: "command",
				title: splitTabId ? "Close Split Editor View" : "Toggle Split Editor View",
				subtitle: "View and edit two notes side-by-side",
				shortcut: displayShortcut(toggleSplitShortcut),
				icon: <Columns2 className="size-4 text-primary" />,
				onSelect: () => toggleSplit(activeTabId, openedTabIds, files.map(f => f.id)),
			},
			{
				id: "cmd:toggle-html-preview",
				kind: "command",
				title: htmlPreviewOpen ? "Close HTML Live Preview" : "Open HTML Live Preview",
				subtitle: "Preview HTML/CSS/JS blocks side-by-side in a sandboxed pane",
				shortcut: displayShortcut(toggleHtmlPreviewShortcut),
				icon: <Globe className="size-4 text-primary" />,
				onSelect: () => toggleHtmlPreview(),
			},
			{
				id: "cmd:voice-dictation",
				kind: "command",
				title: voiceStatus === "recording"
					? "Stop Voice Dictation"
					: "Start Voice Dictation",
				subtitle: voiceStatus === "recording"
					? "Stop recording and transcribe into your note"
					: "Record voice and transcribe into active or new note",
				shortcut: formatShortcut("Ctrl+Shift+M"),
				icon: voiceStatus === "recording"
					? <MicOff className="size-4 text-destructive" />
					: <Mic className="size-4 text-primary" />,
				onSelect: () => toggleVoiceDictation(),
			},
			...(isTauri()
				? [
						{
							id: "cmd:meeting-audio",
							kind: "command" as const,
							title: voiceStatus === "recording"
								? "Stop Meeting Audio Capture"
								: "Start Meeting Audio (Mic + System)",
							subtitle: "Transcribe both your mic and system call audio (Zoom/Teams/Meet)",
							icon: <Headphones className="size-4 text-primary" />,
							onSelect: () => toggleVoiceDictation("meeting"),
						},
					]
				: []),
			{
				id: "cmd:open-todo",
				kind: "command",
				title: "Open Todo Window",
				subtitle: "Open or focus the always-on-top Todo window",
				icon: <ExternalLink className="size-4 text-primary" />,
				onSelect: async () => {
					await openTodoWindow();
				},
			},
			{
				id: "cmd:toggle-pin",
				kind: "command",
				title: isActivePinned
					? "Unpin Current Note"
					: "Pin Current Note",
				subtitle: isActivePinned
					? "Move note out of the Pinned section"
					: "Pin note to the top of the sidebar",
				shortcut: formatShortcut("Mod+Shift+P"),
				icon: isActivePinned
					? <PinOff className="size-4 text-primary" />
					: <Pin className="size-4 text-primary" />,
				onSelect: () => togglePinFile(),
			},
			...(activeTabId
				? [
						{
							id: "cmd:edit-tags",
							kind: "command" as const,
							title: "Edit Tags for Current Note",
							subtitle: "Add or remove #tags on the active note",
							shortcut: formatShortcut("Mod+Shift+G"),
							icon: <Tag className="size-4 text-primary" />,
							onSelect: () => openTagsDialog(),
						},
					]
				: []),
			...(!isActiveEncrypted || isActiveUnlocked
				? [
						{
							id: "cmd:toggle-lock",
							kind: "command" as const,
							title: isActiveEncrypted
								? "Lock Current Note"
								: "Encrypt & Lock Current Note",
							subtitle: isActiveEncrypted
								? "Re-lock this encrypted note immediately"
								: "Protect the active note with AES-256-GCM encryption",
							shortcut: formatShortcut("Mod+Shift+L"),
							icon: <Lock className="size-4 text-amber-500" />,
							onSelect: () => onOpenEncryptDialog(),
						},
					]
				: []),
			...(unlockedFileIds.length > 0
				? [
						{
							id: "cmd:lock-all",
							kind: "command" as const,
							title: `Lock All Unlocked Notes (${unlockedFileIds.length})`,
							subtitle: "Clear decrypted content from memory for all encrypted notes",
							icon: <Lock className="size-4 text-amber-500" />,
							onSelect: async () => {
								await lockAllFiles();
								onNotify({ ok: true, message: "All unlocked notes locked." });
							},
						},
					]
				: []),
			{
				id: "cmd:save",
				kind: "command",
				title: "Save Current File",
				shortcut: formatShortcut("Mod+S"),
				icon: <Save className="size-4 text-primary" />,
				onSelect: () => saveFile(),
			},
			{
				id: "cmd:save-all",
				kind: "command",
				title: "Save All Files",
				shortcut: formatShortcut("Mod+Shift+S"),
				icon: <Save className="size-4 text-primary" />,
				onSelect: () => saveAll(),
			},
			{
				id: "cmd:export-md",
				kind: "command",
				title: "Export Note as Markdown (.md)",
				subtitle: "Save the active note to a .md file",
				shortcut: formatShortcut("Mod+Shift+E"),
				icon: <Download className="size-4 text-primary" />,
				onSelect: async () => {
					onNotify(await exportActiveNoteAsMarkdown());
				},
			},
			{
				id: "cmd:import-md",
				kind: "command",
				title: "Import Markdown / Text Note",
				subtitle: "Import .md or .txt files as new notes",
				shortcut: formatShortcut("Mod+O"),
				icon: <Upload className="size-4 text-primary" />,
				onSelect: async () => {
					onNotify(await importMarkdownNotes());
				},
			},
			{
				id: "cmd:selective-export",
				kind: "command",
				title: "Export Selected Notes & Todos (.md / .json)",
				subtitle: "Choose specific notes and todos to export as Markdown or JSON",
				shortcut: formatShortcut("Mod+Shift+B"),
				icon: <FolderOutput className="size-4 text-primary" />,
				onSelect: () => onOpenSelectiveExport(),
			},
			{
				id: "cmd:export-backup",
				kind: "command",
				title: "Export Workspace Backup (.json)",
				subtitle: "Back up all notes and todos to a JSON file",
				shortcut: formatShortcut("Mod+Alt+E"),
				icon: <FolderOutput className="size-4 text-primary" />,
				onSelect: async () => {
					onNotify(await exportWorkspaceBackup());
				},
			},
			{
				id: "cmd:import-backup",
				kind: "command",
				title: "Import Workspace Backup (.json)",
				subtitle: "Merge notes and todos from a DevTask~ JSON backup",
				shortcut: formatShortcut("Mod+Alt+O"),
				icon: <FolderInput className="size-4 text-primary" />,
				onSelect: async () => {
					onNotify(await importWorkspaceBackup());
				},
			},
			...(editor
				? [
						{
							id: "cmd:dev-uuid",
							kind: "command" as const,
							title: "Dev Tool: Insert UUID v4",
							subtitle: "Insert a random UUID v4 at the editor cursor",
							icon: <Wrench className="size-4 text-primary" />,
							onSelect: () => onNotify(insertTextAtCursor(editor, generateUuid(), "Inserted UUID v4.")),
						},
						{
							id: "cmd:dev-timestamp",
							kind: "command" as const,
							title: "Dev Tool: Insert ISO Timestamp",
							subtitle: "Insert the current UTC ISO 8601 timestamp",
							icon: <Wrench className="size-4 text-primary" />,
							onSelect: () => onNotify(insertTextAtCursor(editor, getCurrentIsoTimestamp(), "Inserted ISO timestamp.")),
						},
						{
							id: "cmd:dev-jwt",
							kind: "command" as const,
							title: "Dev Tool: Decode Selected JWT",
							subtitle: "Decode selected JWT into a formatted JSON code block",
							icon: <Wrench className="size-4 text-primary" />,
							onSelect: () => onNotify(applySelectionTransform(editor, decodeJwt, {
								asCodeBlockLanguage: "json",
								successMessage: "Decoded JWT into JSON block.",
							})),
						},
						{
							id: "cmd:dev-b64-enc",
							kind: "command" as const,
							title: "Dev Tool: Base64 Encode Selection",
							subtitle: "Encode the selected text as UTF-8 Base64",
							icon: <Wrench className="size-4 text-primary" />,
							onSelect: () => onNotify(applySelectionTransform(editor, encodeBase64, {
								successMessage: "Encoded selection to Base64.",
							})),
						},
						{
							id: "cmd:dev-b64-dec",
							kind: "command" as const,
							title: "Dev Tool: Base64 Decode Selection",
							subtitle: "Decode the selected Base64 / Base64URL text",
							icon: <Wrench className="size-4 text-primary" />,
							onSelect: () => onNotify(applySelectionTransform(editor, decodeBase64, {
								successMessage: "Decoded Base64 selection.",
							})),
						},
						{
							id: "cmd:dev-json-fmt",
							kind: "command" as const,
							title: "Dev Tool: Format Selected JSON",
							subtitle: "Pretty-print the selected JSON text",
							icon: <Wrench className="size-4 text-primary" />,
							onSelect: () => onNotify(applySelectionTransform(editor, formatJsonText, {
								successMessage: "Formatted JSON selection.",
							})),
						},
						{
							id: "cmd:dev-ts-convert",
							kind: "command" as const,
							title: "Dev Tool: Convert Unix ↔ ISO Timestamp",
							subtitle: "Convert selected Unix epoch seconds/ms or ISO date",
							icon: <Wrench className="size-4 text-primary" />,
							onSelect: () => onNotify(applySelectionTransform(editor, convertTimestamp, {
								successMessage: "Converted timestamp.",
							})),
						},
						{
							id: "cmd:dev-sort-lines",
							kind: "command" as const,
							title: "Dev Tool: Sort Selected Lines",
							subtitle: "Sort selected lines alphabetically",
							icon: <Wrench className="size-4 text-primary" />,
							onSelect: () => onNotify(applySelectionTransform(editor, sortLines, {
								successMessage: "Sorted selected lines.",
							})),
						},
						{
							id: "cmd:dev-dedupe-lines",
							kind: "command" as const,
							title: "Dev Tool: Deduplicate Selected Lines",
							subtitle: "Remove duplicate lines from selection",
							icon: <Wrench className="size-4 text-primary" />,
							onSelect: () => onNotify(applySelectionTransform(editor, dedupeLines, {
								successMessage: "Removed duplicate lines.",
							})),
						},
					]
				: []),
			{
				id: "cmd:open-settings",
				kind: "command",
				title: "Open Settings",
				subtitle: "Adjust editor font size, line height, theme, and behavior",
				shortcut: formatShortcut("Mod+,"),
				icon: <Settings className="size-4 text-primary" />,
				onSelect: () => openSettingsDialog(),
			},
			{
				id: "cmd:open-trash",
				kind: "command",
				title: trashedCount > 0
					? `Open Trash / Recently Deleted (${trashedCount})`
					: "Open Trash / Recently Deleted",
				subtitle: "Restore recently deleted notes or empty Trash",
				icon: <Trash2 className="size-4 text-muted-foreground" />,
				onSelect: () => openTrashDialog(),
			},
			{
				id: "cmd:toggle-toolbar",
				kind: "command",
				title: "Toggle Formatting Toolbar",
				icon: <PanelTop className="size-4 text-primary" />,
				onSelect: () => onToggleToolbar(),
			},
			{
				id: "cmd:hide-to-tray",
				kind: "command",
				title: "Hide to System Tray",
				subtitle: "Hide DevTask~ to the system tray (summon anytime with Ctrl+Shift+Space)",
				shortcut: "Ctrl+Shift+Space",
				icon: <EyeOff className="size-4 text-primary" />,
				onSelect: async () => {
					await hideMainWindow();
				},
			},
			{
				id: "cmd:toggle-theme",
				kind: "command",
				title: themeMode === "dark"
					? "Switch to Light Mode"
					: "Switch to Dark Mode",
				icon: themeMode === "dark"
					? <Sun className="size-4 text-primary" />
					: <Moon className="size-4 text-primary" />,
				onSelect: () => updateThemeMode(themeMode === "dark"
					? "light"
					: "dark"),
			},
		];

		const matchedCommands = effectiveQuery
			? commands.filter(cmd =>
					cmd.title.toLowerCase().includes(effectiveQuery)
					|| cmd.subtitle?.toLowerCase().includes(effectiveQuery),
				)
			: commands;

		if (commandsOnly) {
			return matchedCommands;
		}

		const matchedFiles: PaletteItem[] = searchFiles(files, effectiveQuery).map(result => ({
			id: `file:${result.file.id}`,
			kind: "file",
			title: result.displayName,
			subtitle: result.file.tags?.length
				? `${result.file.tags.map(t => `#${t}`).join(" ")} · ${result.snippet || "Empty note"}`
				: result.snippet || "Empty note",
			shortcut: result.file.id === activeTabId
				? "Active"
				: result.file.encrypted
					? unlockedFileIds.includes(result.file.id)
						? "Unlocked"
						: "Locked"
					: result.file.pinned
						? "Pinned"
						: undefined,
			icon: result.file.encrypted
				? unlockedFileIds.includes(result.file.id)
					? <LockOpen className="size-4 text-emerald-500" />
					: <Lock className="size-4 text-amber-500" />
				: result.file.pinned
					? <Pin className="size-4 text-primary" />
					: <File className="size-4 text-muted-foreground" />,
			isUntitled: !result.file.fileName,
			onSelect: () => setTabById(result.file.id),
		}));

		const matchedSnippets: PaletteItem[] = effectiveQuery
			? sortSnippets(snippets)
					.filter(s =>
						s.title.toLowerCase().includes(effectiveQuery)
						|| (s.description ?? "").toLowerCase().includes(effectiveQuery)
						|| s.language.toLowerCase().includes(effectiveQuery)
						|| (s.tags ?? []).some(t => t.toLowerCase().includes(effectiveQuery)),
					)
					.slice(0, 6)
					.map(s => ({
						id: `snippet:${s.id}`,
						kind: "command" as const,
						title: `Snippet: ${s.title}`,
						subtitle: s.description || `${s.language.toUpperCase()} snippet`,
						shortcut: s.language.toUpperCase(),
						icon: <Code2 className="size-4 text-primary" />,
						onSelect: () => useSnippetStore.getState().openSnippetsDialog({ snippetId: s.id }),
					}))
			: [];

		return [
			...matchedFiles,
			...matchedSnippets,
			...matchedCommands,
		];
	}, [
		mode,
		deferredQuery,
		files,
		snippets,
		openSnippetsShortcut,
		openDiffShortcut,
		toggleSplitShortcut,
		toggleHtmlPreviewShortcut,
		splitTabId,
		toggleSplit,
		htmlPreviewOpen,
		toggleHtmlPreview,
		openedTabIds,
		activeTabId,
		addFile,
		saveFile,
		saveAll,
		togglePinFile,
		lockAllFiles,
		isActivePinned,
		isActiveEncrypted,
		isActiveUnlocked,
		unlockedFileIds,
		voiceStatus,
		toggleVoiceDictation,
		setTabById,
		onOpenQuickAddTodo,
		onToggleToolbar,
		onOpenEncryptDialog,
		onOpenSelectiveExport,
		openFindBar,
		openTagsDialog,
		openTrashDialog,
		openSettingsDialog,
		trashedCount,
		editor,
		onNotify,
		themeMode,
		updateThemeMode,
	]);

	useEffect(() => {
		setSelectedIndex(0);
	}, [query]);

	useEffect(() => {
		const activeEl = listRef.current?.querySelector<HTMLElement>(`[data-index="${selectedIndex}"]`);
		activeEl?.scrollIntoView({ block: "nearest" });
	}, [selectedIndex]);

	const runItem = (item: PaletteItem | undefined) => {
		if (!item) {
			return;
		}
		onClose();
		void item.onSelect();
	};

	const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "ArrowDown") {
			event.preventDefault();
			setSelectedIndex(prev => (items.length > 0
				? (prev + 1) % items.length
				: 0));
		}
		else if (event.key === "ArrowUp") {
			event.preventDefault();
			setSelectedIndex(prev => (items.length > 0
				? (prev - 1 + items.length) % items.length
				: 0));
		}
		else if (event.key === "Enter") {
			event.preventDefault();
			runItem(items[selectedIndex]);
		}
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(isOpen) => {
				if (!isOpen) {
					onClose();
				}
			}}
		>
			<DialogContent className="top-[20%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-[540px] [&>button]:hidden">
				<DialogTitle className="sr-only">
					{mode === "commands"
						? "Action and Command Palette"
						: "Quick Search and Command Palette"}
				</DialogTitle>
				<DialogDescription className="sr-only">
					{mode === "commands"
						? "Filter and run note or workspace actions."
						: "Search notes by title or content, or prefix with > to filter commands."}
				</DialogDescription>
				<div className="flex items-center border-b px-3">
					{mode === "commands"
						? <Terminal className="mr-2 size-4 flex-shrink-0 text-primary" />
						: <Search className="mr-2 size-4 flex-shrink-0 text-muted-foreground" />}
					<input
						value={query}
						onChange={e => setQuery(e.target.value)}
						onKeyDown={handleKeyDown}
						placeholder={mode === "commands"
							? "Type a note or workspace action (copy, format, export, settings…)"
							: "Search notes, code snippets, or type > for commands…"}
						autoFocus
						autoComplete="off"
						spellCheck={false}
						className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
					/>
					<kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
						ESC
					</kbd>
				</div>

				<div ref={listRef} className="max-h-80 overflow-y-auto p-1.5">
					{items.length === 0
						? (
								<div className="flex flex-col items-center justify-center gap-1.5 py-8 text-center text-xs text-muted-foreground">
									<Terminal className="size-5 opacity-50" />
									<p>No matching notes or commands.</p>
								</div>
							)
						: items.map((item, idx) => (
								<button
									key={item.id}
									type="button"
									data-index={idx}
									onMouseEnter={() => setSelectedIndex(idx)}
									onClick={() => runItem(item)}
									className={cn(
										"flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors",
										idx === selectedIndex
											? "bg-accent text-accent-foreground"
											: "hover:bg-accent/50",
									)}
								>
									<span className="flex-shrink-0">{item.icon}</span>
									<div className="min-w-0 flex-1">
										<p className={cn("truncate text-xs font-medium", item.isUntitled && "italic")}>
											{item.title}
										</p>
										{item.subtitle && (
											<p className="truncate text-[11px] text-muted-foreground">
												{item.subtitle}
											</p>
										)}
									</div>
									{item.shortcut && (
										<span className="flex-shrink-0 font-mono text-[11px] text-muted-foreground">
											{item.shortcut}
										</span>
									)}
								</button>
							))}
				</div>
			</DialogContent>
		</Dialog>
	);
}
