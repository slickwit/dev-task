import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import * as React from "react";

import type { ExportImportFeedback } from "@/lib/export-import";
import type { TFile } from "@/store/file.store";

import CloseUnsavedTabDialog from "@/components/dialogs/close-unsaved-tab-dialog";
import CommandPalette from "@/components/dialogs/command-palette";
import EncryptNoteDialog from "@/components/dialogs/encrypt-note-dialog";
import ManageTagsDialog from "@/components/dialogs/manage-tags-dialog";
import QuickAddTodo from "@/components/dialogs/quick-add-todo";
import SelectiveExportDialog from "@/components/dialogs/selective-export-dialog";
import SettingsDialog from "@/components/dialogs/settings-dialog";
import TrashDialog from "@/components/dialogs/trash-dialog";
import { useBoolean } from "@/hooks/use-boolean";
import { useEventListener } from "@/hooks/use-event-listener";
import { MicrophoneRecorder } from "@/lib/audio-recorder";
import {
	exportActiveNoteAsMarkdown,
	exportWorkspaceBackup,
	importMarkdownNotes,
	importWorkspaceBackup,
} from "@/lib/export-import";
import { playMicErrorBeep, playMicStartBeep, playMicStopBeep } from "@/lib/sound";
import { cn } from "@/lib/utils";
import {
	escapeHtmlForParagraph,
	formatTranscriptForNote,
	transcribeAudio,
} from "@/lib/voice-transcription";
import { useEditorStore } from "@/store/editor.store";
import { isEmptyUntitledNote, useFileStore } from "@/store/file.store";
import { useSettingStore } from "@/store/setting.store";
import { useVoiceStore } from "@/store/voice.store";

// ----------------------------------------------------------------------

interface IFileContext {
	editorDetailOpen: boolean;
	editorDetailToggle: () => void;
	findBarOpen: boolean;
	findShowReplace: boolean;
	openFindBar: (withReplace?: boolean) => void;
	closeFindBar: () => void;
	toggleFindReplace: () => void;
	openQuickAddTodo: () => void;
	openCommandPalette: () => void;
	openEncryptDialog: (id?: string) => void;
	openTagsDialog: (id?: string) => void;
	openSelectiveExport: () => void;
	openTrashDialog: () => void;
	openSettingsDialog: () => void;
	toggleVoiceDictation: () => Promise<void>;
	cancelVoiceDictation: () => Promise<void>;
	requestCloseTab: (id?: string) => void;
	requestCloseAllTabs: () => void;
	notify: (feedback: ExportImportFeedback) => void;
}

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
	const recorderRef = React.useRef<MicrophoneRecorder | null>(null);
	const voiceTimerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
	const voiceStartedAtRef = React.useRef<number>(0);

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
			if (voiceTimerRef.current) {
				clearInterval(voiceTimerRef.current);
			}
			void recorderRef.current?.cancel();
		};
	}, []);

	const stopVoiceTimer = React.useCallback(() => {
		if (voiceTimerRef.current) {
			clearInterval(voiceTimerRef.current);
			voiceTimerRef.current = null;
		}
	}, []);

	const insertDictatedText = React.useCallback(async (text: string): Promise<"active" | "new"> => {
		const { activeTabId: currentActiveId, files, unlockedFileIds, addFile: createNote, updateFileContent } = useFileStore.getState();
		const activeFile = currentActiveId
			? files.find(f => f.id === currentActiveId) ?? null
			: null;
		const isLocked = Boolean(activeFile?.encrypted && !unlockedFileIds.includes(activeFile.id));

		// No open note (or active note is encrypted & locked) -> create a new note with the dictation
		if (!activeFile || isLocked) {
			const html = `<p>${escapeHtmlForParagraph(text)}</p>`;
			await createNote(undefined, html);
			return "new";
		}

		const editor = useEditorStore.getState().editor;
		if (editor && !editor.isDestroyed) {
			if (editor.isFocused) {
				// Insert cleanly at the active cursor position
				const { from } = editor.state.selection;
				const charBefore = from > 1
					? editor.state.doc.textBetween(from - 1, from, "")
					: "";
				const needsSpace = Boolean(charBefore && !/\s/.test(charBefore));
				editor.chain().focus().insertContent(needsSpace
					? ` ${text}`
					: text).run();
			}
			else if (editor.isEmpty) {
				// Unfocused empty note: fill without stealing OS window focus
				editor.commands.setContent(`<p>${escapeHtmlForParagraph(text)}</p>`, { emitUpdate: true });
			}
			else {
				// Unfocused non-empty note: append a new paragraph without stealing focus
				const endPos = editor.state.doc.content.size;
				editor.commands.insertContentAt(endPos, {
					type: "paragraph",
					content: [
						{ type: "text", text },
					],
				});
			}
			return "active";
		}

		// Fallback when editor instance isn't mounted
		const existing = activeFile.content.trim();
		const nextHtml = existing && existing !== "<p></p>"
			? `${existing}<p>${escapeHtmlForParagraph(text)}</p>`
			: `<p>${escapeHtmlForParagraph(text)}</p>`;
		updateFileContent(activeFile.id, nextHtml);
		return "active";
	}, []);

	const cancelVoiceDictation = React.useCallback(async () => {
		const { status } = useVoiceStore.getState();
		if (status !== "recording") {
			return;
		}
		stopVoiceTimer();
		await recorderRef.current?.cancel();
		if (useSettingStore.getState().voiceBeepEnabled) {
			playMicStopBeep();
		}
		useVoiceStore.getState().reset();
		notify({ ok: true, message: "Voice recording cancelled." });
	}, [notify, stopVoiceTimer]);

	const toggleVoiceDictation = React.useCallback(async () => {
		const voiceStore = useVoiceStore.getState();
		const settings = useSettingStore.getState();

		// Ignore while currently transcribing/loading model
		if (voiceStore.status === "loading" || voiceStore.status === "transcribing") {
			return;
		}

		if (voiceStore.status === "idle") {
			if (!recorderRef.current) {
				recorderRef.current = new MicrophoneRecorder();
			}
			try {
				await recorderRef.current.start({
					onLevel: level => useVoiceStore.getState().setAudioLevel(level),
				});
				if (settings.voiceBeepEnabled) {
					playMicStartBeep();
				}
				voiceStartedAtRef.current = Date.now();
				voiceStore.setRecording();
				stopVoiceTimer();
				voiceTimerRef.current = setInterval(() => {
					const secs = Math.floor((Date.now() - voiceStartedAtRef.current) / 1000);
					useVoiceStore.getState().setElapsedSeconds(secs);
				}, 250);
			}
			catch (err) {
				if (settings.voiceBeepEnabled) {
					playMicErrorBeep();
				}
				voiceStore.reset();
				const message = err instanceof Error
					? err.message
					: "Could not access microphone. Check OS microphone permissions.";
				notify({ ok: false, message });
			}
			return;
		}

		// Currently recording -> stop, beep, transcribe, and insert into note
		stopVoiceTimer();
		if (settings.voiceBeepEnabled) {
			playMicStopBeep();
		}

		try {
			const samples = await (recorderRef.current?.stop() ?? Promise.resolve(new Float32Array(0)));
			voiceStore.setProcessing("transcribing", "Transcribing...");

			const rawText = await transcribeAudio(samples, {
				engine: settings.voiceEngine,
				localModel: settings.voiceLocalModel,
				apiKey: settings.voiceApiKey,
				language: settings.voiceLanguage,
				onProgress: (status, percent) => {
					if (status === "transcribing") {
						useVoiceStore.getState().setProcessing("transcribing", "Transcribing...");
					}
					else if (typeof percent === "number") {
						useVoiceStore.getState().setProcessing("loading", `Loading model ${percent}%`);
					}
					else {
						useVoiceStore.getState().setProcessing("loading", "Loading speech model...");
					}
				},
			});

			const formatted = formatTranscriptForNote(rawText, {
				includeTimestamp: settings.voiceIncludeTimestamp,
			});

			if (!formatted) {
				notify({ ok: false, message: "No speech detected." });
				return;
			}

			const target = await insertDictatedText(formatted);
			notify({
				ok: true,
				message: target === "new"
					? "Dictation saved to a new note."
					: "Dictation added to note.",
			});
		}
		catch (err) {
			if (useSettingStore.getState().voiceBeepEnabled) {
				playMicErrorBeep();
			}
			const message = err instanceof Error
				? err.message
				: "Voice transcription failed.";
			notify({ ok: false, message });
		}
		finally {
			useVoiceStore.getState().reset();
		}
	}, [insertDictatedText, notify, stopVoiceTimer]);

	// Listen for Rust global shortcut Ctrl+Shift+M (works even when app is unfocused/minimized)
	React.useEffect(() => {
		if (!isTauri()) {
			return;
		}
		let active = true;
		let unlisten: (() => void) | null = null;
		void listen("voice-toggle-recording", () => {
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

		if (!(e.metaKey || e.ctrlKey)) {
			return;
		}

		const key = e.key.toLowerCase();

		// Allow Ctrl+K / Ctrl+P to toggle Command Palette even from inside the editor
		if (!e.shiftKey && !e.altKey && (key === "k" || key === "p")) {
			e.preventDefault();
			commandPaletteDialog.onToggle();
			return;
		}

		// Allow Ctrl+, to open Global Settings
		if (!e.shiftKey && !e.altKey && e.key === ",") {
			e.preventDefault();
			settingsDialog.onToggle();
			return;
		}

		// Allow Ctrl+F (Find) and Ctrl+H (Find & Replace) inside the editor (skip when a modal dialog is open)
		if (!e.shiftKey && !e.altKey && (key === "f" || key === "h")) {
			const inDialog = e.target instanceof HTMLElement && Boolean(e.target.closest("[role='dialog']"));
			if (!inDialog) {
				e.preventDefault();
				openFindBar(key === "h");
				return;
			}
		}

		if (isEditableInputTarget(e.target)) {
			return;
		}

		if (e.altKey && !e.shiftKey) {
			switch (key) {
				case "o":
					e.preventDefault();
					void importWorkspaceBackup().then(notify);
					break;
				case "e":
					e.preventDefault();
					void exportWorkspaceBackup().then(notify);
					break;
				default:
					break;
			}
			return;
		}

		if (!e.shiftKey) {
			switch (key) {
				case "n":
				case "t":
					e.preventDefault();
					void addFile();
					break;
				case "w":
					e.preventDefault();
					requestCloseTab();
					break;
				case "s":
					e.preventDefault();
					void saveFile(activeTabId ?? undefined);
					break;
				case "o":
					e.preventDefault();
					void importMarkdownNotes().then(notify);
					break;
				case "1":
				case "2":
				case "3":
				case "4":
				case "5":
				case "6":
				case "7":
				case "8":
				case "9":
					e.preventDefault();
					void setTab(Number(e.key) - 1);
					break;
				default:
					break;
			}
		}
		else {
			switch (key) {
				case "s":
					e.preventDefault();
					void saveAll();
					break;
				case "t":
					e.preventDefault();
					quickAddTodoDialog.onTrue();
					break;
				case "p":
					e.preventDefault();
					void togglePinFile();
					break;
				case "e":
					e.preventDefault();
					void exportActiveNoteAsMarkdown().then(notify);
					break;
				case "l":
					e.preventDefault();
					openEncryptDialog();
					break;
				case "b":
					e.preventDefault();
					selectiveExportDialog.onTrue();
					break;
				case "g":
					e.preventDefault();
					openTagsDialog();
					break;
				case "m":
					// Fallback for browser dev mode (in Tauri desktop, Rust handles Ctrl+Shift+M globally)
					if (!isTauri()) {
						e.preventDefault();
						void toggleVoiceDictation();
					}
					break;
				default:
					break;
			}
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
		openSettingsDialog: settingsDialog.onTrue,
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
		settingsDialog.onTrue,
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
			<CommandPalette
				open={commandPaletteDialog.value}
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
			{toast && (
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
