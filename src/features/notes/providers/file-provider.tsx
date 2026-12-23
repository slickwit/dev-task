import { isTauri } from "@tauri-apps/api/core";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import * as React from "react";

import type { IFileContext, TFile } from "@/features/notes/types/notes.types";
import type { VaultExportProgress } from "@/features/vault/types/vault.types";
import type { ExportImportFeedback } from "@/shared/types/shared.types";

import {
	onClipboardHistoryUpdated,
	onClipboardOpenRing,
} from "@/features/clipboard/api/clipboard.api";
import ClipboardRingDialog from "@/features/clipboard/components/clipboard-ring-dialog";
import { useClipboardStore } from "@/features/clipboard/store/clipboard.store";
import DiffDialog from "@/features/diff/components/diff-dialog";
import { useDiffStore } from "@/features/diff/store/diff.store";
import { useEditorStore } from "@/features/editor/store/editor.store";
import CloseUnsavedTabDialog from "@/features/notes/components/close-unsaved-tab-dialog";
import CommandPalette from "@/features/notes/components/command-palette";
import EncryptNoteDialog from "@/features/notes/components/encrypt-note-dialog";
import ManageTagsDialog from "@/features/notes/components/manage-tags-dialog";
import SelectiveExportDialog from "@/features/notes/components/selective-export-dialog";
import TrashDialog from "@/features/notes/components/trash-dialog";
import {
	exportActiveNoteAsMarkdown,
	exportWorkspaceBackup,
	importMarkdownNotes,
	importWorkspaceBackup,
} from "@/features/notes/lib/export-import";
import { isEmptyUntitledNote, useFileStore } from "@/features/notes/store/file.store";
import { openSettingsWindow as launchSettingsWindow } from "@/features/settings/api/settings.api";
import SettingsDialog from "@/features/settings/components/settings-dialog";
import { matchesShortcut } from "@/features/settings/lib/shortcuts";
import { useSettingStore } from "@/features/settings/store/setting.store";
import SnippetsDialog from "@/features/snippets/components/snippets-dialog";
import { useSnippetStore } from "@/features/snippets/store/snippet.store";
import QuickAddTodo from "@/features/todos/components/quick-add-todo";
import TodoSyncConflictDialog from "@/features/todos/components/todo-sync-conflict-dialog";
import { onVaultImportProgress } from "@/features/vault/api/vault.api";
import KeyVaultDialog from "@/features/vault/components/key-vault-dialog";
import { useVaultUiStore } from "@/features/vault/store/vault.store";
import { onVoiceToggleShortcut } from "@/features/voice/api/voice.api";
import VoiceInitDialog from "@/features/voice/components/voice-init-dialog";
import { useVoiceDictation } from "@/features/voice/hooks/use-voice-dictation";
import { useBoolean } from "@/shared/hooks/use-boolean";
import { useEventListener } from "@/shared/hooks/use-event-listener";
import { cn } from "@/shared/lib/utils";

// ----------------------------------------------------------------------

const FileContext = React.createContext<IFileContext | null>(null);

function useFileContext() {
	const context = React.useContext(FileContext);
	if (!context) {
		throw new Error("useFileContext must be used within a FileProvider.");
	}
	return context;
}

function isEditableInputTarget(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) {
		return false;
	}
	const tagName = target.tagName;
	if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
		return true;
	}
	return Boolean(target.closest("[role='dialog']"));
}

function FileProvider({ children }: { children?: React.ReactNode }) {
	const showMenu = useBoolean(false);
	const [findBarOpen, setFindBarOpen] = React.useState(false);
	const [findShowReplace, setFindShowReplace] = React.useState(false);
	const quickAddTodoDialog = useBoolean(false);
	const keyVaultOpen = useVaultUiStore(state => state.keyVaultOpen);
	const closeKeyVault = useVaultUiStore(state => state.closeKeyVault);
	const [importProgress, setImportProgress] = React.useState<VaultExportProgress | null>(null);

	React.useEffect(() => {
		let unlisten: (() => void) | undefined;
		let disposed = false;
		void onVaultImportProgress((progress) => {
			if (disposed) {
				return;
			}
			if (progress.stage === "done") {
				setImportProgress(null);
			}
			else {
				setImportProgress(progress);
			}
		}).then((fn) => {
			if (disposed) {
				fn();
			}
			else {
				unlisten = fn;
			}
		});
		return () => {
			disposed = true;
			unlisten?.();
		};
	}, []);

	const openFindBar = React.useCallback((withReplace = false) => {
		setFindBarOpen(true);
		if (withReplace) {
			setFindShowReplace(true);
		}
	}, []);

	const closeFindBar = React.useCallback(() => {
		setFindBarOpen(false);
		setFindShowReplace(false);
	}, []);

	const toggleFindReplace = React.useCallback(() => {
		setFindShowReplace(prev => !prev);
	}, []);
	const commandPaletteDialog = useBoolean(false);
	const [commandPaletteMode, setCommandPaletteMode] = React.useState<"all" | "commands">("all");
	const selectiveExportDialog = useBoolean(false);
	const trashDialog = useBoolean(false);
	const settingsDialog = useBoolean(false);
	const [pendingClose, setPendingClose] = React.useState<{
		mode: "single" | "all";
		files: TFile[];
	} | null>(null);
	const [pendingEncryptFile, setPendingEncryptFile] = React.useState<TFile | null>(null);
	const [pendingTagsFile, setPendingTagsFile] = React.useState<TFile | null>(null);
	const [toast, setToast] = React.useState<{ ok: boolean; message: string } | null>(null);
	const toastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

	const notify = React.useCallback((feedback: ExportImportFeedback) => {
		if (feedback.cancelled || !feedback.message) {
			return;
		}
		setToast({ ok: feedback.ok, message: feedback.message });
		if (toastTimerRef.current) {
			clearTimeout(toastTimerRef.current);
		}
		toastTimerRef.current = setTimeout(() => {
			setToast(null);
		}, 3200);
	}, []);

	React.useEffect(() => {
		return () => {
			if (toastTimerRef.current) {
				clearTimeout(toastTimerRef.current);
			}
		};
	}, []);

	const {
		toggleVoiceDictation,
		cancelVoiceDictation,
		cancelInitModal,
	} = useVoiceDictation(notify);

	// Listen for Rust global shortcut (works even when app is unfocused/minimized)
	React.useEffect(() => {
		if (!isTauri()) {
			return;
		}
		let active = true;
		let unlisten: (() => void) | null = null;
		void onVoiceToggleShortcut(() => {
			if (active) {
				void toggleVoiceDictation();
			}
		}).then((fn) => {
			if (active) {
				unlisten = fn;
			}
			else {
				fn();
			}
		});
		return () => {
			active = false;
			unlisten?.();
		};
	}, [toggleVoiceDictation]);

	// Sync live clipboard history updates & Rust global shortcut Ctrl+Shift+V
	React.useEffect(() => {
		if (!isTauri()) {
			return;
		}
		void useClipboardStore.getState().refresh();
		let active = true;
		let unlistenUpdated: (() => void) | null = null;
		let unlistenOpen: (() => void) | null = null;

		void onClipboardHistoryUpdated((entries) => {
			if (active) {
				useClipboardStore.getState().setItems(entries);
			}
		}).then((fn) => {
			if (active) {
				unlistenUpdated = fn;
			}
			else {
				fn();
			}
		});

		void onClipboardOpenRing(() => {
			if (active) {
				useClipboardStore.getState().openRing();
			}
		}).then((fn) => {
			if (active) {
				unlistenOpen = fn;
			}
			else {
				fn();
			}
		});

		return () => {
			active = false;
			unlistenUpdated?.();
			unlistenOpen?.();
		};
	}, []);

	const hydrated = useFileStore(state => state._hasHydrated);
	const activeTabId = useFileStore(state => state.activeTabId);
	const addFile = useFileStore(state => state.addFile);
	const closeTab = useFileStore(state => state.closeTab);
	const closeAllTabs = useFileStore(state => state.closeAllTabs);
	const saveFile = useFileStore(state => state.saveFile);
	const saveAll = useFileStore(state => state.saveAll);
	const setTab = useFileStore(state => state.setTab);
	const cycleTab = useFileStore(state => state.cycleTab);
	const togglePinFile = useFileStore(state => state.togglePinFile);
	const lockFile = useFileStore(state => state.lockFile);
	const updateConfirmCloseUnsaved = useSettingStore(state => state.updateConfirmCloseUnsaved);

	const openEncryptDialog = React.useCallback((id?: string) => {
		const { files, activeTabId: currentActiveId, unlockedFileIds } = useFileStore.getState();
		const targetId = id ?? currentActiveId;
		if (!targetId) {
			return;
		}
		const targetFile = files.find(f => f.id === targetId);
		if (!targetFile) {
			return;
		}
		if (targetFile.encrypted) {
			if (unlockedFileIds.includes(targetFile.id)) {
				void lockFile(targetFile.id).then(() => {
					notify({ ok: true, message: "Note locked." });
				});
			}
			return;
		}
		setPendingEncryptFile(targetFile);
	}, [lockFile, notify]);

	const openTagsDialog = React.useCallback((id?: string) => {
		const { files, activeTabId: currentActiveId } = useFileStore.getState();
		const targetId = id ?? currentActiveId;
		if (!targetId) {
			return;
		}
		const targetFile = files.find(f => f.id === targetId);
		if (targetFile) {
			setPendingTagsFile(targetFile);
		}
	}, []);

	const requestCloseTab = React.useCallback((id?: string) => {
		const { files, activeTabId: currentActiveId } = useFileStore.getState();
		const targetId = id ?? currentActiveId;
		if (!targetId) {
			return;
		}
		const targetFile = files.find(f => f.id === targetId);
		if (!targetFile) {
			void closeTab(targetId);
			return;
		}

		const shouldConfirm = useSettingStore.getState().confirmCloseUnsaved;
		if (!targetFile.saved && !isEmptyUntitledNote(targetFile) && shouldConfirm) {
			setPendingClose({
				mode: "single",
				files: [targetFile],
			});
			return;
		}

		void closeTab(targetId);
	}, [closeTab]);

	const requestCloseAllTabs = React.useCallback(() => {
		const { files, openedTabIds } = useFileStore.getState();
		if (openedTabIds.length === 0) {
			return;
		}
		const openedSet = new Set(openedTabIds);
		const unsavedOpenTabs = files.filter(
			f => openedSet.has(f.id) && !f.saved && !isEmptyUntitledNote(f),
		);
		const shouldConfirm = useSettingStore.getState().confirmCloseUnsaved;

		if (unsavedOpenTabs.length > 0 && shouldConfirm) {
			setPendingClose({ mode: "all", files: unsavedOpenTabs });
			return;
		}

		void closeAllTabs();
	}, [closeAllTabs]);

	const handleSaveAndClose = React.useCallback(async (dontShowAgain: boolean) => {
		if (!pendingClose) {
			return;
		}
		const current = pendingClose;
		setPendingClose(null);
		if (dontShowAgain) {
			await updateConfirmCloseUnsaved(false);
		}
		if (current.mode === "all") {
			await saveAll();
			await closeAllTabs();
		}
		else if (current.files[0]) {
			await saveFile(current.files[0].id);
			await closeTab(current.files[0].id);
		}
	}, [
		pendingClose,
		updateConfirmCloseUnsaved,
		saveFile,
		saveAll,
		closeTab,
		closeAllTabs,
	]);

	const handleCloseWithoutSaving = React.useCallback(async (dontShowAgain: boolean) => {
		if (!pendingClose) {
			return;
		}
		const current = pendingClose;
		setPendingClose(null);
		if (dontShowAgain) {
			await updateConfirmCloseUnsaved(false);
		}
		if (current.mode === "all") {
			await closeAllTabs();
		}
		else if (current.files[0]) {
			await closeTab(current.files[0].id);
		}
	}, [
		pendingClose,
		updateConfirmCloseUnsaved,
		closeTab,
		closeAllTabs,
	]);

	const openSettingsWindow = React.useCallback(() => {
		if (isTauri()) {
			void launchSettingsWindow().catch((err) => {
				console.error("Failed to open settings window:", err);
				settingsDialog.onTrue();
			});
		}
		else {
			settingsDialog.onToggle();
		}
	}, [settingsDialog]);

	useEventListener("keydown", (e: KeyboardEvent) => {
		// Ctrl+Tab / Ctrl+Shift+Tab cycles open tabs (works on Windows, Linux, and macOS)
		if (e.ctrlKey && !e.altKey && !e.metaKey && e.key === "Tab") {
			if (isEditableInputTarget(e.target)) {
				return;
			}
			e.preventDefault();
			void cycleTab(e.shiftKey
				? -1
				: 1);
			return;
		}

		const shortcuts = useSettingStore.getState().shortcuts;

		// Command Palette & Action Palette work even from inside the editor
		if (matchesShortcut(e, shortcuts.commandPalette)) {
			e.preventDefault();
			if (commandPaletteDialog.value && commandPaletteMode !== "all") {
				setCommandPaletteMode("all");
			}
			else {
				setCommandPaletteMode("all");
				commandPaletteDialog.onToggle();
			}
			return;
		}

		if (matchesShortcut(e, shortcuts.actionPalette)) {
			e.preventDefault();
			if (commandPaletteDialog.value && commandPaletteMode !== "commands") {
				setCommandPaletteMode("commands");
			}
			else {
				setCommandPaletteMode("commands");
				commandPaletteDialog.onToggle();
			}
			return;
		}

		if (matchesShortcut(e, shortcuts.openSettings)) {
			e.preventDefault();
			openSettingsWindow();
			return;
		}

		if (matchesShortcut(e, shortcuts.openSnippets)) {
			e.preventDefault();
			const snippetState = useSnippetStore.getState();
			if (snippetState.dialogOpen) {
				snippetState.closeSnippetsDialog();
			}
			else {
				snippetState.openSnippetsDialog();
			}
			return;
		}

		if (matchesShortcut(e, shortcuts.openDiffTool)) {
			e.preventDefault();
			const diffState = useDiffStore.getState();
			if (diffState.open) {
				diffState.closeDiff();
			}
			else {
				diffState.openDiff();
			}
			return;
		}

		if (matchesShortcut(e, shortcuts.toggleSplitView)) {
			e.preventDefault();
			const { activeTabId: curActive, openedTabIds, files } = useFileStore.getState();
			useEditorStore.getState().toggleSplit(curActive, openedTabIds, files.map(f => f.id));
			return;
		}

		if (matchesShortcut(e, shortcuts.toggleHtmlPreview)) {
			e.preventDefault();
			useEditorStore.getState().toggleHtmlPreview();
			return;
		}

		// Find & Find/Replace work inside the editor (skip when a modal dialog is open)
		if (matchesShortcut(e, shortcuts.find) || matchesShortcut(e, shortcuts.findReplace)) {
			const inDialog = e.target instanceof HTMLElement && Boolean(e.target.closest("[role='dialog']"));
			if (!inDialog) {
				e.preventDefault();
				openFindBar(matchesShortcut(e, shortcuts.findReplace));
				return;
			}
		}

		if (isEditableInputTarget(e.target)) {
			return;
		}

		if (matchesShortcut(e, shortcuts.importBackup)) {
			e.preventDefault();
			void importWorkspaceBackup().then(notify);
			return;
		}
		if (matchesShortcut(e, shortcuts.exportAllBackup)) {
			e.preventDefault();
			void exportWorkspaceBackup().then(notify);
			return;
		}
		if (matchesShortcut(e, shortcuts.newTab)) {
			e.preventDefault();
			void addFile();
			return;
		}
		if (matchesShortcut(e, shortcuts.closeTab)) {
			e.preventDefault();
			requestCloseTab();
			return;
		}
		if (matchesShortcut(e, shortcuts.save)) {
			e.preventDefault();
			void saveFile(activeTabId ?? undefined);
			return;
		}
		if (matchesShortcut(e, shortcuts.saveAll)) {
			e.preventDefault();
			void saveAll();
			return;
		}
		if (matchesShortcut(e, shortcuts.importNote)) {
			e.preventDefault();
			void importMarkdownNotes().then(notify);
			return;
		}
		if (matchesShortcut(e, shortcuts.exportNote)) {
			e.preventDefault();
			void exportActiveNoteAsMarkdown().then(notify);
			return;
		}
		if (matchesShortcut(e, shortcuts.quickAddTodo)) {
			e.preventDefault();
			quickAddTodoDialog.onTrue();
			return;
		}
		if (matchesShortcut(e, shortcuts.togglePin)) {
			e.preventDefault();
			void togglePinFile();
			return;
		}
		if (matchesShortcut(e, shortcuts.toggleEncrypt)) {
			e.preventDefault();
			openEncryptDialog();
			return;
		}
		if (matchesShortcut(e, shortcuts.exportSelected)) {
			e.preventDefault();
			selectiveExportDialog.onTrue();
			return;
		}
		if (matchesShortcut(e, shortcuts.editTags)) {
			e.preventDefault();
			openTagsDialog();
			return;
		}
		if (!isTauri() && matchesShortcut(e, shortcuts.globalVoiceDictation)) {
			e.preventDefault();
			void toggleVoiceDictation();
			return;
		}
		if (!isTauri() && matchesShortcut(e, shortcuts.globalClipboardRing)) {
			e.preventDefault();
			useClipboardStore.getState().toggleRing();
			return;
		}

		// Quick tab jump Mod+1..9
		if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && /^[1-9]$/.test(e.key)) {
			e.preventDefault();
			void setTab(Number(e.key) - 1);
		}
	});

	const contextValue = React.useMemo<IFileContext>(() => ({
		editorDetailOpen: showMenu.value,
		editorDetailToggle: showMenu.onToggle,
		findBarOpen,
		findShowReplace,
		openFindBar,
		closeFindBar,
		toggleFindReplace,
		openQuickAddTodo: quickAddTodoDialog.onTrue,
		openCommandPalette: commandPaletteDialog.onTrue,
		openEncryptDialog,
		openTagsDialog,
		openSelectiveExport: selectiveExportDialog.onTrue,
		openTrashDialog: trashDialog.onTrue,
		openSettingsDialog: openSettingsWindow,
		toggleVoiceDictation,
		cancelVoiceDictation,
		requestCloseTab,
		requestCloseAllTabs,
		notify,
	}), [
		showMenu.value,
		showMenu.onToggle,
		findBarOpen,
		findShowReplace,
		openFindBar,
		closeFindBar,
		toggleFindReplace,
		quickAddTodoDialog.onTrue,
		commandPaletteDialog.onTrue,
		openEncryptDialog,
		openTagsDialog,
		selectiveExportDialog.onTrue,
		trashDialog.onTrue,
		openSettingsWindow,
		toggleVoiceDictation,
		cancelVoiceDictation,
		requestCloseTab,
		requestCloseAllTabs,
		notify,
	]);

	if (!hydrated) {
		return null;
	}

	return (
		<FileContext.Provider value={contextValue}>
			{children}
			<QuickAddTodo open={quickAddTodoDialog.value} onClose={quickAddTodoDialog.onFalse} />
			<TodoSyncConflictDialog />
			<CommandPalette
				open={commandPaletteDialog.value}
				mode={commandPaletteMode}
				onClose={commandPaletteDialog.onFalse}
				onOpenQuickAddTodo={quickAddTodoDialog.onTrue}
				onToggleToolbar={showMenu.onToggle}
				onOpenEncryptDialog={openEncryptDialog}
				onOpenSelectiveExport={selectiveExportDialog.onTrue}
				onNotify={notify}
			/>
			<SelectiveExportDialog
				open={selectiveExportDialog.value}
				onClose={selectiveExportDialog.onFalse}
				onNotify={notify}
			/>
			<TrashDialog
				open={trashDialog.value}
				onClose={trashDialog.onFalse}
				onNotify={notify}
			/>
			<SettingsDialog
				open={settingsDialog.value}
				onClose={settingsDialog.onFalse}
				onNotify={notify}
			/>
			<SnippetsDialog onNotify={notify} />
			<KeyVaultDialog open={keyVaultOpen} onClose={closeKeyVault} onNotify={notify} />
			<DiffDialog />
			<ClipboardRingDialog onNotify={notify} />
			<VoiceInitDialog
				onCancel={cancelInitModal}
			/>
			<EncryptNoteDialog
				file={pendingEncryptFile}
				onClose={() => setPendingEncryptFile(null)}
				onSuccess={message => notify({ ok: true, message })}
			/>
			<ManageTagsDialog
				file={pendingTagsFile}
				onClose={() => setPendingTagsFile(null)}
			/>
			<CloseUnsavedTabDialog
				files={pendingClose?.files ?? []}
				mode={pendingClose?.mode ?? "single"}
				onCancel={() => setPendingClose(null)}
				onSaveAndClose={handleSaveAndClose}
				onCloseWithoutSaving={handleCloseWithoutSaving}
			/>
			{importProgress && (
				<div
					role="status"
					aria-live="polite"
					className="fixed right-4 bottom-8 z-50 w-72 space-y-1.5 rounded-md border border-emerald-500/40 bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg"
				>
					<div className="flex items-center justify-between gap-2">
						<span className="flex min-w-0 items-center gap-2">
							<Loader2 className="size-3.5 shrink-0 animate-spin text-emerald-500" />
							<span className="truncate">
								{importProgress.fileName
									? `Restoring ${importProgress.current}/${importProgress.total}: ${importProgress.fileName}`
									: "Reading workspace backup…"}
							</span>
						</span>
						{importProgress.total > 0 && importProgress.stage === "vault" && (
							<span className="shrink-0 font-mono text-[11px] text-emerald-500">
								{Math.min(100, Math.round((importProgress.current / importProgress.total) * 100))}%
							</span>
						)}
					</div>
					{importProgress.total > 0 && importProgress.stage === "vault" && (
						<div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-500/20">
							<div
								className="h-full bg-emerald-500 transition-all duration-150"
								style={{
									width: `${Math.min(100, Math.round((importProgress.current / importProgress.total) * 100))}%`,
								}}
							/>
						</div>
					)}
				</div>
			)}
			{toast && !importProgress && (
				<div
					role="status"
					aria-live="polite"
					className={cn(
						"fixed right-4 bottom-8 z-50 flex items-center gap-2 rounded-md border px-3 py-2 text-xs shadow-lg animate-in fade-in-0 slide-in-from-bottom-2",
						toast.ok
							? "bg-popover text-popover-foreground"
							: "border-destructive bg-destructive text-destructive-foreground",
					)}
				>
					{toast.ok
						? <CheckCircle2 className="size-3.5 text-emerald-500" />
						: <AlertCircle className="size-3.5" />}
					<span>{toast.message}</span>
				</div>
			)}
		</FileContext.Provider>
	);
}

export { FileProvider, useFileContext };
