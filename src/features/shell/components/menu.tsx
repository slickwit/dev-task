import { isTauri } from "@tauri-apps/api/core";
import { Code, ExternalLink, Search } from "lucide-react";
import { useCallback } from "react";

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
import {
	exportActiveNoteAsMarkdown,
	exportWorkspaceBackup,
	importMarkdownNotes,
	importWorkspaceBackup,
} from "@/features/notes/lib/export-import";
import { useFileContext } from "@/features/notes/providers/file-provider";
import { useFileStore } from "@/features/notes/store/file.store";
import ThemeToggle from "@/features/settings/components/menu-theme";
import { displayShortcut } from "@/features/settings/lib/shortcuts";
import { useSettingStore } from "@/features/settings/store/setting.store";
import { hideMainWindow, quitApplication } from "@/features/shell/api/shell.api";
import AboutDialog from "@/features/shell/components/about-dialog";
import { useSnippetStore } from "@/features/snippets/store/snippet.store";
import { openTodoWindow } from "@/features/todos/api/todos.api";
import { useTodoStore } from "@/features/todos/store/todo.store";
import { useVaultUiStore } from "@/features/vault/store/vault.store";
import { useVoiceStore } from "@/features/voice/store/voice.store";
import { useBoolean } from "@/shared/hooks/use-boolean";
import { formatShortcut, getAppWindow } from "@/shared/lib/tauri";
import { Button } from "@/shared/ui/button";
import {
	Menubar,
	MenubarCheckboxItem,
	MenubarContent,
	MenubarItem,
	MenubarMenu,
	MenubarSeparator,
	MenubarShortcut,
	MenubarSub,
	MenubarSubContent,
	MenubarSubTrigger,
	MenubarTrigger,
} from "@/shared/ui/menubar";

import WindowsControls from "./windows-controls";

// ----------------------------------------------------------------------

interface MenuProps {
	sidebarOpen?: boolean;
	onToggleSidebar?: () => void;
}

export default function Menu({ sidebarOpen = true, onToggleSidebar }: MenuProps) {
	const {
		editorDetailOpen,
		editorDetailToggle,
		openFindBar,
		openQuickAddTodo,
		openCommandPalette,
		openEncryptDialog,
		openTagsDialog,
		openSelectiveExport,
		openTrashDialog,
		openSettingsDialog,
		toggleVoiceDictation,
		notify,
	} = useFileContext();
	const voiceStatus = useVoiceStore(state => state.status);
	const aboutDialog = useBoolean(false);
	const activeTabId = useFileStore(state => state.activeTabId);
	const files = useFileStore(state => state.files);
	const trashedFiles = useFileStore(state => state.trashedFiles);
	const unlockedFileIds = useFileStore(state => state.unlockedFileIds);
	const addFile = useFileStore(state => state.addFile);
	const saveFile = useFileStore(state => state.saveFile);
	const saveAll = useFileStore(state => state.saveAll);
	const togglePinFile = useFileStore(state => state.togglePinFile);
	const lockAllFiles = useFileStore(state => state.lockAllFiles);
	const flushFileSaves = useFileStore(state => state.flushPendingSave);
	const flushTodoSaves = useTodoStore(state => state.flushPendingSave);
	const closeToTray = useSettingStore(state => state.closeToTray);
	const updateCloseToTray = useSettingStore(state => state.updateCloseToTray);
	const shortcuts = useSettingStore(state => state.shortcuts);
	const editor = useEditorStore(state => state.editor);
	const splitTabId = useEditorStore(state => state.splitTabId);
	const toggleSplit = useEditorStore(state => state.toggleSplit);
	const htmlPreviewOpen = useEditorStore(state => state.htmlPreviewOpen);
	const toggleHtmlPreview = useEditorStore(state => state.toggleHtmlPreview);
	const openedTabIds = useFileStore(state => state.openedTabIds);
	const activeFile = activeTabId
		? files.find(f => f.id === activeTabId)
		: undefined;
	const isActivePinned = Boolean(activeFile?.pinned);
	const isActiveEncrypted = Boolean(activeFile?.encrypted);
	const isActiveUnlocked = Boolean(activeTabId && unlockedFileIds.includes(activeTabId));

	const handleHideToTray = useCallback(async () => {
		if (!isTauri()) {
			return;
		}
		await Promise.allSettled([
			flushFileSaves(),
			flushTodoSaves(),
		]);
		await hideMainWindow();
	}, [flushFileSaves, flushTodoSaves]);

	const handleQuitApp = useCallback(async () => {
		await Promise.allSettled([
			flushFileSaves(),
			flushTodoSaves(),
		]);
		if (isTauri()) {
			await quitApplication();
		}
		else {
			await getAppWindow()?.close();
		}
	}, [flushFileSaves, flushTodoSaves]);

	const handleOpenTodo = async () => {
		if (!isTauri()) {
			return;
		}
		try {
			await openTodoWindow();
		}
		catch (error) {
			console.error("Failed to open todo window:", error);
		}
	};

	const handleCut = async () => {
		if (!editor) {
			return;
		}
		const { from, to } = editor.state.selection;
		const selectedText = editor.state.doc.textBetween(from, to, "\n");
		if (!selectedText) {
			return;
		}
		try {
			await navigator.clipboard.writeText(selectedText);
			editor.chain().focus().deleteSelection().run();
		}
		catch {
			document.execCommand("cut");
		}
	};

	const handleCopy = async () => {
		if (!editor) {
			return;
		}
		const { from, to } = editor.state.selection;
		const selectedText = editor.state.doc.textBetween(from, to, "\n");
		if (!selectedText) {
			return;
		}
		try {
			await navigator.clipboard.writeText(selectedText);
		}
		catch {
			document.execCommand("copy");
		}
	};

	const handlePaste = async () => {
		if (!editor) {
			return;
		}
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

	return (
		<>
			<header
				className="titlebar z-50 grid h-9 w-full flex-shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b bg-sidebar pl-1.5"
				data-tauri-drag-region
			>
				<div className="flex h-full min-w-0 items-center" data-tauri-drag-region>
					<Menubar className="h-auto gap-0.5 space-x-0 rounded-none border-0 bg-transparent p-0 shadow-none" data-tauri-drag-region>
						<MenubarMenu>
							<MenubarTrigger className="h-6 gap-1.5 rounded-md px-2 text-xs font-semibold text-foreground hover:bg-sidebar-accent data-[state=open]:bg-sidebar-accent">
								<Code className="size-3.5 text-primary" />
								<span>DevTask~</span>
							</MenubarTrigger>
							<MenubarContent sideOffset={0} className="w-64 rounded-sm">
								<MenubarItem className="text-xs" onClick={aboutDialog.onTrue}>
									About DevTask~
								</MenubarItem>
								<MenubarItem className="text-xs" onClick={openSettingsDialog}>
									Settings
									<MenubarShortcut>{displayShortcut(shortcuts.openSettings)}</MenubarShortcut>
								</MenubarItem>
								<MenubarSeparator />
								<MenubarCheckboxItem
									className="text-xs"
									checked={closeToTray}
									onCheckedChange={checked => void updateCloseToTray(Boolean(checked))}
								>
									Close to System Tray
								</MenubarCheckboxItem>
								<MenubarItem className="text-xs" onClick={() => void handleHideToTray()}>
									Hide to Tray
									<MenubarShortcut>{displayShortcut(shortcuts.globalToggleApp)}</MenubarShortcut>
								</MenubarItem>
								<MenubarSeparator />
								<MenubarItem className="text-xs" onClick={() => void handleQuitApp()}>
									Quit DevTask~
								</MenubarItem>
							</MenubarContent>
						</MenubarMenu>
						<MenubarMenu>
							<MenubarTrigger className="relative h-6 rounded-md px-2 text-xs font-normal text-muted-foreground hover:bg-sidebar-accent hover:text-foreground data-[state=open]:bg-sidebar-accent data-[state=open]:text-foreground">
								File
							</MenubarTrigger>
							<MenubarContent sideOffset={0} className="w-72 rounded-sm">
								<MenubarItem className="text-xs" onClick={() => void addFile()}>
									New Tab <MenubarShortcut>{displayShortcut(shortcuts.newTab)}</MenubarShortcut>
								</MenubarItem>
								<MenubarSub>
									<MenubarSubTrigger className="text-xs">
										New from Template
									</MenubarSubTrigger>
									<MenubarSubContent className="w-52">
										{NOTE_TEMPLATES.map(tpl => (
											<MenubarItem
												key={tpl.id}
												className="text-xs"
												onClick={() => void addFile(tpl.name, tpl.buildHtml())}
											>
												{tpl.name}
											</MenubarItem>
										))}
									</MenubarSubContent>
								</MenubarSub>
								<MenubarItem className="text-xs" onClick={openQuickAddTodo}>
									Quick Add Todo <MenubarShortcut>{displayShortcut(shortcuts.quickAddTodo)}</MenubarShortcut>
								</MenubarItem>
								<MenubarItem
									className="text-xs"
									disabled={!activeTabId}
									onClick={() => void togglePinFile()}
								>
									{isActivePinned ? "Unpin Note" : "Pin Note"}
									<MenubarShortcut>{displayShortcut(shortcuts.togglePin)}</MenubarShortcut>
								</MenubarItem>
								<MenubarItem
									className="text-xs"
									disabled={!activeTabId}
									onClick={() => openTagsDialog()}
								>
									Edit Note Tags
									<MenubarShortcut>{displayShortcut(shortcuts.editTags)}</MenubarShortcut>
								</MenubarItem>
								<MenubarItem
									className="text-xs"
									disabled={!activeTabId || (isActiveEncrypted && !isActiveUnlocked)}
									onClick={() => openEncryptDialog()}
								>
									{isActiveEncrypted ? "Lock Note" : "Encrypt & Lock Note"}
									<MenubarShortcut>{displayShortcut(shortcuts.toggleEncrypt)}</MenubarShortcut>
								</MenubarItem>
								{unlockedFileIds.length > 0 && (
									<MenubarItem
										className="text-xs"
										onClick={async () => {
											await lockAllFiles();
											notify({ ok: true, message: "All unlocked notes locked." });
										}}
									>
										Lock All Unlocked Notes ({unlockedFileIds.length})
									</MenubarItem>
								)}
								<MenubarSeparator />
								<MenubarItem
									className="text-xs"
									disabled={!activeTabId}
									onClick={() => void saveFile()}
								>
									Save <MenubarShortcut>{displayShortcut(shortcuts.save)}</MenubarShortcut>
								</MenubarItem>
								<MenubarItem className="text-xs" onClick={() => void saveAll()}>
									Save All <MenubarShortcut>{displayShortcut(shortcuts.saveAll)}</MenubarShortcut>
								</MenubarItem>
								<MenubarSeparator />
								<MenubarItem
									className="text-xs"
									onClick={async () => {
										notify(await importMarkdownNotes());
									}}
								>
									Import Note (.md / .txt)
									<MenubarShortcut>{displayShortcut(shortcuts.importNote)}</MenubarShortcut>
								</MenubarItem>
								<MenubarItem
									className="text-xs"
									disabled={!activeTabId}
									onClick={async () => {
										notify(await exportActiveNoteAsMarkdown());
									}}
								>
									Export Note (.md)
									<MenubarShortcut>{displayShortcut(shortcuts.exportNote)}</MenubarShortcut>
								</MenubarItem>
								<MenubarSeparator />
								<MenubarItem
									className="text-xs"
									onClick={async () => {
										notify(await importWorkspaceBackup());
									}}
								>
									Import Backup (.json)
									<MenubarShortcut>{displayShortcut(shortcuts.importBackup)}</MenubarShortcut>
								</MenubarItem>
								<MenubarItem
									className="text-xs"
									onClick={openSelectiveExport}
								>
									Export Selected (.md / .json)
									<MenubarShortcut>{displayShortcut(shortcuts.exportSelected)}</MenubarShortcut>
								</MenubarItem>
								<MenubarItem
									className="text-xs"
									onClick={async () => {
										notify(await exportWorkspaceBackup());
									}}
								>
									Export All Backup (.json)
									<MenubarShortcut>{displayShortcut(shortcuts.exportAllBackup)}</MenubarShortcut>
								</MenubarItem>
							</MenubarContent>
						</MenubarMenu>
						<MenubarMenu>
							<MenubarTrigger className="h-6 rounded-md px-2 text-xs font-normal text-muted-foreground hover:bg-sidebar-accent hover:text-foreground data-[state=open]:bg-sidebar-accent data-[state=open]:text-foreground">
								Edit
							</MenubarTrigger>
							<MenubarContent sideOffset={0} className="rounded-sm">
								<MenubarItem
									className="text-xs"
									disabled={!editor || !editor.can().chain().focus().undo().run()}
									onClick={() => editor?.chain().focus().undo().run()}
								>
									Undo <MenubarShortcut>{formatShortcut("Mod+Z")}</MenubarShortcut>
								</MenubarItem>
								<MenubarItem
									className="text-xs"
									disabled={!editor || !editor.can().chain().focus().redo().run()}
									onClick={() => editor?.chain().focus().redo().run()}
								>
									Redo <MenubarShortcut>{formatShortcut("Mod+Shift+Z")}</MenubarShortcut>
								</MenubarItem>
								<MenubarSeparator />
								<MenubarItem
									className="text-xs"
									disabled={!editor}
									onClick={() => void handleCut()}
								>
									Cut <MenubarShortcut>{formatShortcut("Mod+X")}</MenubarShortcut>
								</MenubarItem>
								<MenubarItem
									className="text-xs"
									disabled={!editor}
									onClick={() => void handleCopy()}
								>
									Copy <MenubarShortcut>{formatShortcut("Mod+C")}</MenubarShortcut>
								</MenubarItem>
								<MenubarItem
									className="text-xs"
									disabled={!editor}
									onClick={() => void handlePaste()}
								>
									Paste <MenubarShortcut>{formatShortcut("Mod+V")}</MenubarShortcut>
								</MenubarItem>
								<MenubarSeparator />
								<MenubarItem
									className="text-xs"
									disabled={!editor}
									onClick={() => editor?.chain().focus().selectAll().run()}
								>
									Select All <MenubarShortcut>{formatShortcut("Mod+A")}</MenubarShortcut>
								</MenubarItem>
								<MenubarSeparator />
								<MenubarItem
									className="text-xs"
									disabled={!editor}
									onClick={() => openFindBar(false)}
								>
									Find <MenubarShortcut>{displayShortcut(shortcuts.find)}</MenubarShortcut>
								</MenubarItem>
								<MenubarItem
									className="text-xs"
									disabled={!editor}
									onClick={() => openFindBar(true)}
								>
									Find &amp; Replace <MenubarShortcut>{displayShortcut(shortcuts.findReplace)}</MenubarShortcut>
								</MenubarItem>
								<MenubarSeparator />
								<MenubarItem
									className="text-xs"
									disabled={voiceStatus === "loading" || voiceStatus === "transcribing"}
									onClick={() => void toggleVoiceDictation()}
								>
									{voiceStatus === "recording"
										? "Stop Voice Dictation"
										: "Voice Dictation"}
									<MenubarShortcut>{displayShortcut(shortcuts.globalVoiceDictation)}</MenubarShortcut>
								</MenubarItem>
								{isTauri() && (
									<MenubarItem
										className="text-xs"
										disabled={voiceStatus === "loading" || voiceStatus === "transcribing"}
										onClick={() => void toggleVoiceDictation("meeting")}
									>
										{voiceStatus === "recording"
											? "Stop Meeting Audio Capture"
											: "Meeting Audio Capture (Mic + System)"}
									</MenubarItem>
								)}
								<MenubarSeparator />
								<MenubarSub>
									<MenubarSubTrigger className="text-xs" disabled={!editor}>
										Dev Tools
									</MenubarSubTrigger>
									<MenubarSubContent className="w-52">
										<MenubarItem
											className="text-xs"
											disabled={!editor}
											onClick={() =>
												editor && notify(applySelectionTransform(editor, decodeJwt, {
													asCodeBlockLanguage: "json",
													successMessage: "Decoded JWT into JSON block.",
												}))}
										>
											Decode JWT
										</MenubarItem>
										<MenubarItem
											className="text-xs"
											disabled={!editor}
											onClick={() =>
												editor && notify(applySelectionTransform(editor, encodeBase64, {
													successMessage: "Encoded selection to Base64.",
												}))}
										>
											Base64 Encode
										</MenubarItem>
										<MenubarItem
											className="text-xs"
											disabled={!editor}
											onClick={() =>
												editor && notify(applySelectionTransform(editor, decodeBase64, {
													successMessage: "Decoded Base64 selection.",
												}))}
										>
											Base64 Decode
										</MenubarItem>
										<MenubarItem
											className="text-xs"
											disabled={!editor}
											onClick={() =>
												editor && notify(applySelectionTransform(editor, encodeUrl, {
													successMessage: "URL-encoded selection.",
												}))}
										>
											URL Encode
										</MenubarItem>
										<MenubarItem
											className="text-xs"
											disabled={!editor}
											onClick={() =>
												editor && notify(applySelectionTransform(editor, decodeUrl, {
													successMessage: "URL-decoded selection.",
												}))}
										>
											URL Decode
										</MenubarItem>
										<MenubarSeparator />
										<MenubarItem
											className="text-xs"
											disabled={!editor}
											onClick={() =>
												editor && notify(applySelectionTransform(editor, formatJsonText, {
													successMessage: "Formatted JSON selection.",
												}))}
										>
											Format JSON
										</MenubarItem>
										<MenubarItem
											className="text-xs"
											disabled={!editor}
											onClick={() =>
												editor && notify(applySelectionTransform(editor, minifyJsonText, {
													successMessage: "Minified JSON selection.",
												}))}
										>
											Minify JSON
										</MenubarItem>
										<MenubarItem
											className="text-xs"
											disabled={!editor}
											onClick={() =>
												editor && notify(applySelectionTransform(editor, sortLines, {
													successMessage: "Sorted selected lines.",
												}))}
										>
											Sort Lines
										</MenubarItem>
										<MenubarItem
											className="text-xs"
											disabled={!editor}
											onClick={() =>
												editor && notify(applySelectionTransform(editor, dedupeLines, {
													successMessage: "Removed duplicate lines.",
												}))}
										>
											Deduplicate Lines
										</MenubarItem>
										<MenubarItem
											className="text-xs"
											disabled={!editor}
											onClick={() =>
												editor && notify(applySelectionTransform(editor, convertTimestamp, {
													successMessage: "Converted timestamp.",
												}))}
										>
											Unix ↔ ISO Timestamp
										</MenubarItem>
										<MenubarSeparator />
										<MenubarItem
											className="text-xs"
											disabled={!editor}
											onClick={() =>
												editor && notify(insertTextAtCursor(editor, generateUuid(), "Inserted UUID v4."))}
										>
											Insert UUID v4
										</MenubarItem>
										<MenubarItem
											className="text-xs"
											disabled={!editor}
											onClick={() =>
												editor && notify(insertTextAtCursor(editor, getCurrentIsoTimestamp(), "Inserted ISO timestamp."))}
										>
											Insert ISO Timestamp
										</MenubarItem>
									</MenubarSubContent>
								</MenubarSub>
							</MenubarContent>
						</MenubarMenu>

						<MenubarMenu>
							<MenubarTrigger className="h-6 rounded-md px-2 text-xs font-normal text-muted-foreground hover:bg-sidebar-accent hover:text-foreground data-[state=open]:bg-sidebar-accent data-[state=open]:text-foreground">
								View
							</MenubarTrigger>
							<MenubarContent sideOffset={0} className="w-60 rounded-sm">
								<MenubarCheckboxItem
									className="text-xs"
									checked={sidebarOpen}
									onCheckedChange={() => onToggleSidebar?.()}
								>
									Sidebar
									<MenubarShortcut>{formatShortcut("Mod+\\")}</MenubarShortcut>
								</MenubarCheckboxItem>
								<MenubarCheckboxItem
									className="text-xs"
									checked={editorDetailOpen}
									onCheckedChange={editorDetailToggle}
								>
									Formatting Toolbar
								</MenubarCheckboxItem>
								<MenubarCheckboxItem
									className="text-xs"
									checked={Boolean(splitTabId)}
									onCheckedChange={() => toggleSplit(activeTabId, openedTabIds, files.map(f => f.id))}
								>
									Split Editor View
									<MenubarShortcut>{displayShortcut(shortcuts.toggleSplitView)}</MenubarShortcut>
								</MenubarCheckboxItem>
								<MenubarCheckboxItem
									className="text-xs"
									checked={htmlPreviewOpen}
									onCheckedChange={toggleHtmlPreview}
								>
									HTML Live Preview
									<MenubarShortcut>{displayShortcut(shortcuts.toggleHtmlPreview)}</MenubarShortcut>
								</MenubarCheckboxItem>
								<MenubarSeparator />
								<MenubarItem className="text-xs" onClick={openCommandPalette}>
									Quick Search
									<MenubarShortcut>{displayShortcut(shortcuts.commandPalette)}</MenubarShortcut>
								</MenubarItem>
								<MenubarItem
									className="text-xs"
									onClick={() => useDiffStore.getState().openDiff()}
								>
									Text / JSON Diff Tool
									<MenubarShortcut>{displayShortcut(shortcuts.openDiffTool)}</MenubarShortcut>
								</MenubarItem>
								<MenubarItem
									className="text-xs"
									onClick={() => useSnippetStore.getState().openSnippetsDialog()}
								>
									Snippets Vault
									<MenubarShortcut>{displayShortcut(shortcuts.openSnippets)}</MenubarShortcut>
								</MenubarItem>
								<MenubarItem
									className="text-xs"
									onClick={() => useVaultUiStore.getState().openKeyVault()}
								>
									Key Vault (Encrypted Files)
								</MenubarItem>
								<MenubarItem
									className="text-xs"
									onClick={() => useClipboardStore.getState().openRing()}
								>
									Clipboard History Ring
									<MenubarShortcut>{displayShortcut(shortcuts.globalClipboardRing)}</MenubarShortcut>
								</MenubarItem>
								<MenubarItem className="text-xs" onClick={() => void handleOpenTodo()}>
									Open Todo Window
								</MenubarItem>
								<MenubarSeparator />
								<MenubarItem className="text-xs" onClick={openTrashDialog}>
									Trash / Recently Deleted{trashedFiles.length > 0
										? ` (${trashedFiles.length})`
										: ""}
								</MenubarItem>
							</MenubarContent>
						</MenubarMenu>

						<ThemeToggle />
					</Menubar>
				</div>

				{/* Centered VS Code / Cursor-style command search bar */}
				<div className="flex items-center justify-center px-2" data-tauri-drag-region>
					<Button
						type="button"
						variant="ghost"
						onClick={openCommandPalette}
						className="h-6 w-48 justify-between gap-2 rounded-md border border-border/80 bg-background/70 px-2.5 text-xs font-normal text-muted-foreground hover:border-border hover:bg-background hover:text-foreground sm:w-72 md:w-80"
						title={`Quick Search & Commands (${formatShortcut("Mod+K")})`}
						aria-label="Open Quick Search"
					>
						<span className="flex min-w-0 items-center gap-1.5 truncate">
							<Search className="size-3 flex-shrink-0 opacity-70" />
							<span className="truncate text-[11px]">Search notes &amp; commands…</span>
						</span>
						<kbd className="hidden flex-shrink-0 rounded border border-border/80 bg-muted/60 px-1 py-0 font-mono text-[10px] text-muted-foreground sm:inline">
							{formatShortcut("Mod+K")}
						</kbd>
					</Button>
				</div>

				<div className="flex h-full items-center justify-end gap-2" data-tauri-drag-region>
					<Button
						type="button"
						variant="ghost"
						onClick={() => void handleOpenTodo()}
						className="h-6 gap-1.5 rounded-md border border-border/70 bg-background/50 px-2 text-[11px] font-medium text-foreground/85 hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
						title="Open Always-on-Top Todo Window"
					>
						<span>Todo</span>
						<ExternalLink className="size-3 opacity-80" />
					</Button>
					<div className="h-4 w-px bg-border/80" />
					<WindowsControls />
				</div>
			</header>
			<AboutDialog open={aboutDialog.value} onClose={aboutDialog.onFalse} />
		</>
	);
}
