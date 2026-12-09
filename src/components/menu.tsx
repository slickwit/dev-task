import { invoke, isTauri } from "@tauri-apps/api/core";
import { Code, ExternalLink, Search } from "lucide-react";
import { useCallback } from "react";

import AboutDialog from "@/components/dialogs/about-dialog";
import { useFileContext } from "@/components/providers/file-provider";
import {
	Menubar,
	MenubarCheckboxItem,
	MenubarContent,
	MenubarItem,
	MenubarMenu,
	MenubarSeparator,
	MenubarShortcut,
	MenubarTrigger,
} from "@/components/ui/menubar";
import { useBoolean } from "@/hooks/use-boolean";
import {
	exportActiveNoteAsMarkdown,
	exportWorkspaceBackup,
	importMarkdownNotes,
	importWorkspaceBackup,
} from "@/lib/export-import";
import { formatShortcut, getAppWindow } from "@/lib/tauri";
import { useEditorStore } from "@/store/editor.store";
import { useFileStore } from "@/store/file.store";
import { useSettingStore } from "@/store/setting.store";
import { useTodoStore } from "@/store/todo.store";

import ThemeToggle from "./menu-theme";
import { Button } from "./ui/button";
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
		openQuickAddTodo,
		openCommandPalette,
		openEncryptDialog,
		openSelectiveExport,
		notify,
	} = useFileContext();
	const aboutDialog = useBoolean(false);
	const activeTabId = useFileStore(state => state.activeTabId);
	const files = useFileStore(state => state.files);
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
	const editor = useEditorStore(state => state.editor);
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
		await invoke("hide_main_window");
	}, [flushFileSaves, flushTodoSaves]);

	const handleQuitApp = useCallback(async () => {
		await Promise.allSettled([
			flushFileSaves(),
			flushTodoSaves(),
		]);
		if (isTauri()) {
			await invoke("quit_app");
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
			await invoke("todo_create_window");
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
				className="titlebar z-50 flex h-9 w-full flex-shrink-0 items-center justify-between border-b bg-background px-0.5"
				data-tauri-drag-region
			>
				<Menubar className="gap-0 rounded-none border-0 bg-transparent p-0 shadow-none [&>button]:h-9">
					<MenubarMenu>
						<MenubarTrigger className="h-9 rounded-none font-bold text-primary">
							<Code className="mr-1 h-3.5 w-4" />
							<span className="text-xs font-bold">DevTask~</span>
						</MenubarTrigger>
						<MenubarContent sideOffset={0} className="w-64 rounded-sm">
							<MenubarItem className="text-xs" onClick={aboutDialog.onTrue}>
								About App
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
								<MenubarShortcut>Ctrl+Shift+Space</MenubarShortcut>
							</MenubarItem>
							<MenubarSeparator />
							<MenubarItem className="text-xs" onClick={() => void handleQuitApp()}>
								Quit DevTask~
							</MenubarItem>
						</MenubarContent>
					</MenubarMenu>
					<MenubarMenu>
						<MenubarTrigger className="relative rounded-none">File</MenubarTrigger>
						<MenubarContent sideOffset={0} className="w-72 rounded-sm">
							<MenubarItem className="text-xs" onClick={() => void addFile()}>
								New Tab <MenubarShortcut>{formatShortcut("Mod+T")}</MenubarShortcut>
							</MenubarItem>
							<MenubarItem className="text-xs" onClick={openQuickAddTodo}>
								Quick Add Todo <MenubarShortcut>{formatShortcut("Mod+Shift+T")}</MenubarShortcut>
							</MenubarItem>
							<MenubarItem
								className="text-xs"
								disabled={!activeTabId}
								onClick={() => void togglePinFile()}
							>
								{isActivePinned ? "Unpin Note" : "Pin Note"}
								<MenubarShortcut>{formatShortcut("Mod+Shift+P")}</MenubarShortcut>
							</MenubarItem>
							<MenubarItem
								className="text-xs"
								disabled={!activeTabId || (isActiveEncrypted && !isActiveUnlocked)}
								onClick={() => openEncryptDialog()}
							>
								{isActiveEncrypted ? "Lock Note" : "Encrypt & Lock Note…"}
								<MenubarShortcut>{formatShortcut("Mod+Shift+L")}</MenubarShortcut>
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
								Save <MenubarShortcut>{formatShortcut("Mod+S")}</MenubarShortcut>
							</MenubarItem>
							<MenubarItem className="text-xs" onClick={() => void saveAll()}>
								Save All <MenubarShortcut>{formatShortcut("Mod+Shift+S")}</MenubarShortcut>
							</MenubarItem>
							<MenubarSeparator />
							<MenubarItem
								className="text-xs"
								onClick={async () => {
									notify(await importMarkdownNotes());
								}}
							>
								Import Note (.md / .txt)…
								<MenubarShortcut>{formatShortcut("Mod+O")}</MenubarShortcut>
							</MenubarItem>
							<MenubarItem
								className="text-xs"
								disabled={!activeTabId}
								onClick={async () => {
									notify(await exportActiveNoteAsMarkdown());
								}}
							>
								Export Note (.md)…
								<MenubarShortcut>{formatShortcut("Mod+Shift+E")}</MenubarShortcut>
							</MenubarItem>
							<MenubarSeparator />
							<MenubarItem
								className="text-xs"
								onClick={async () => {
									notify(await importWorkspaceBackup());
								}}
							>
								Import Backup (.json)…
								<MenubarShortcut>{formatShortcut("Mod+Alt+O")}</MenubarShortcut>
							</MenubarItem>
							<MenubarItem
								className="text-xs"
								onClick={openSelectiveExport}
							>
								Export Selected (.md / .json)…
								<MenubarShortcut>{formatShortcut("Mod+Shift+B")}</MenubarShortcut>
							</MenubarItem>
							<MenubarItem
								className="text-xs"
								onClick={async () => {
									notify(await exportWorkspaceBackup());
								}}
							>
								Export All Backup (.json)…
								<MenubarShortcut>{formatShortcut("Mod+Alt+E")}</MenubarShortcut>
							</MenubarItem>
						</MenubarContent>
					</MenubarMenu>
					<MenubarMenu>
						<MenubarTrigger className="rounded-none">Edit</MenubarTrigger>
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
						</MenubarContent>
					</MenubarMenu>

					<MenubarMenu>
						<MenubarTrigger className="rounded-none">View</MenubarTrigger>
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
							<MenubarSeparator />
							<MenubarItem className="text-xs" onClick={openCommandPalette}>
								Quick Search…
								<MenubarShortcut>{formatShortcut("Mod+K")}</MenubarShortcut>
							</MenubarItem>
							<MenubarItem className="text-xs" onClick={() => void handleOpenTodo()}>
								Open Todo Window
							</MenubarItem>
						</MenubarContent>
					</MenubarMenu>

					<ThemeToggle />
				</Menubar>
				<div className="flex items-center gap-x-2">
					<Button
						type="button"
						variant="ghost"
						onClick={openCommandPalette}
						className="h-7 gap-2 rounded-sm border bg-muted/40 px-2.5 text-xs text-muted-foreground hover:text-foreground"
						title={`Quick Search (${formatShortcut("Mod+K")})`}
						aria-label="Open Quick Search"
					>
						<Search className="size-3.5" />
						<span className="hidden sm:inline">Search…</span>
						<kbd className="hidden rounded border bg-background px-1 font-mono text-[10px] sm:inline">
							{formatShortcut("Mod+K")}
						</kbd>
					</Button>
					<Button
						type="button"
						variant="ghost"
						onClick={() => void handleOpenTodo()}
						className="h-7 gap-1.5 rounded-sm border border-primary/25 bg-primary/10 px-2.5 text-xs font-medium text-primary hover:bg-primary/20 hover:text-primary"
					>
						Todo List <ExternalLink className="size-3" />
					</Button>
					<WindowsControls />
				</div>
			</header>
			<AboutDialog open={aboutDialog.value} onClose={aboutDialog.onFalse} />
		</>
	);
}
