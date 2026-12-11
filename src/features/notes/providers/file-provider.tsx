import { isTauri } from "@tauri-apps/api/core";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import * as React from "react";

import type { ExportImportFeedback } from "@/features/notes/lib/export-import";
import type { TFile } from "@/features/notes/store/file.store";
import type { TVoiceMode } from "@/features/voice/store/voice.store";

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
import { getVoiceProviderApiKey, openSettingsWindow as launchSettingsWindow } from "@/features/settings/api/settings.api";
import SettingsDialog from "@/features/settings/components/settings-dialog";
import { matchesShortcut } from "@/features/settings/lib/shortcuts";
import { useSettingStore } from "@/features/settings/store/setting.store";
import SnippetsDialog from "@/features/snippets/components/snippets-dialog";
import { useSnippetStore } from "@/features/snippets/store/snippet.store";
import QuickAddTodo from "@/features/todos/components/quick-add-todo";
import TodoSyncConflictDialog from "@/features/todos/components/todo-sync-conflict-dialog";
import {
	drainMeetingAudio16k,
	onVoiceToggleShortcut,
	startMeetingAudio,
	stopMeetingAudio,
} from "@/features/voice/api/voice.api";
import VoiceInitDialog from "@/features/voice/components/voice-init-dialog";
import { MicrophoneRecorder } from "@/features/voice/lib/audio-recorder";
import { playMicErrorBeep, playMicStartBeep, playMicStopBeep } from "@/features/voice/lib/sound";
import {
	escapeHtmlForParagraph,
	formatTranscriptForNote,
	isLocalModelReady,
	LOCAL_WHISPER_MODELS,
	preloadLocalModel,
	transcribeAudio,
} from "@/features/voice/lib/voice-transcription";
import { useVoiceStore } from "@/features/voice/store/voice.store";
import { useBoolean } from "@/shared/hooks/use-boolean";
import { useEventListener } from "@/shared/hooks/use-event-listener";
import { cn } from "@/shared/lib/utils";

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
	toggleVoiceDictation: (mode?: TVoiceMode) => Promise<void>;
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
	const liveLoopRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
	const voiceStartedAtRef = React.useRef<number>(0);
	const initCancelledRef = React.useRef<boolean>(false);
	const meetingChunksRef = React.useRef<Float32Array[]>([]);
	const liveSessionRef = React.useRef<{
		mode: TVoiceMode;
		targetFileId: string | null;
		createdNewNote: boolean;
		segmentFrom: number | null;
		segmentTo: number | null;
		lastRenderedText: string;
		segmentStartedAt: Date;
		insertAtCursor: boolean;
		inFlight: boolean;
		aborted: boolean;
		wroteAnyText: boolean;
	} | null>(null);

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
			if (liveLoopRef.current) {
				clearInterval(liveLoopRef.current);
			}
			if (liveSessionRef.current) {
				liveSessionRef.current.aborted = true;
			}
			void recorderRef.current?.cancel();
			void stopMeetingAudio().catch(() => {});
		};
	}, []);

	const stopVoiceTimers = React.useCallback(() => {
		if (voiceTimerRef.current) {
			clearInterval(voiceTimerRef.current);
			voiceTimerRef.current = null;
		}
		if (liveLoopRef.current) {
			clearInterval(liveLoopRef.current);
			liveLoopRef.current = null;
		}
	}, []);

	const applyLiveSegmentText = React.useCallback(async (text: string): Promise<void> => {
		const session = liveSessionRef.current;
		if (!session || session.aborted || !text || text === session.lastRenderedText) {
			return;
		}

		// Ensure we have a writable target note (create one if none is open or active is locked)
		if (!session.targetFileId) {
			const { activeTabId: currentActiveId, files, unlockedFileIds, addFile: createNote } = useFileStore.getState();
			const activeFile = currentActiveId
				? files.find(f => f.id === currentActiveId) ?? null
				: null;
			const isLocked = Boolean(activeFile?.encrypted && !unlockedFileIds.includes(activeFile.id));

			if (!activeFile || isLocked) {
				await createNote(undefined, `<p>${escapeHtmlForParagraph(text)}</p>`);
				const newId = useFileStore.getState().activeTabId;
				session.targetFileId = newId;
				session.createdNewNote = true;
				session.segmentFrom = 1;
				session.segmentTo = 1 + text.length;
				session.lastRenderedText = text;
				session.wroteAnyText = true;
				await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
				return;
			}
			session.targetFileId = activeFile.id;
		}

		const { activeTabId: currentActiveId, files, updateFileContent } = useFileStore.getState();
		const editor = useEditorStore.getState().editor;

		if (editor && !editor.isDestroyed && currentActiveId === session.targetFileId) {
			if (session.segmentFrom !== null && session.segmentTo !== null) {
				// Replace the live range in place to refine/correct words as you speak
				const maxPos = editor.state.doc.content.size;
				const from = Math.max(0, Math.min(session.segmentFrom, maxPos));
				const to = Math.max(from, Math.min(session.segmentTo, maxPos));
				const tr = editor.state.tr.insertText(text, from, to);
				editor.view.dispatch(tr);
				session.segmentFrom = from;
				session.segmentTo = from + text.length;
			}
			else if (session.insertAtCursor && editor.isFocused) {
				const { from, to } = editor.state.selection;
				const charBefore = from > 1
					? editor.state.doc.textBetween(from - 1, from, "")
					: "";
				const needsSpace = Boolean(charBefore && !/\s/.test(charBefore));
				const insertion = needsSpace
					? ` ${text}`
					: text;
				const tr = editor.state.tr.insertText(insertion, from, to);
				editor.view.dispatch(tr);
				session.segmentFrom = from + (needsSpace ? 1 : 0);
				session.segmentTo = from + insertion.length;
			}
			else if (editor.isEmpty) {
				editor.commands.setContent(`<p>${escapeHtmlForParagraph(text)}</p>`, { emitUpdate: true });
				session.segmentFrom = 1;
				session.segmentTo = 1 + text.length;
			}
			else {
				const endPos = editor.state.doc.content.size;
				const para = editor.state.schema.nodes.paragraph.create(
					null,
					editor.state.schema.text(text),
				);
				const tr = editor.state.tr.insert(endPos, para);
				editor.view.dispatch(tr);
				session.segmentFrom = endPos + 1;
				session.segmentTo = endPos + 1 + text.length;
			}

			session.lastRenderedText = text;
			session.wroteAnyText = true;
			return;
		}

		// Fallback if the target note is not currently the mounted tab
		const targetFile = files.find(f => f.id === session.targetFileId);
		if (targetFile) {
			const existing = targetFile.content.trim();
			const nextHtml = existing && existing !== "<p></p>"
				? `${existing}<p>${escapeHtmlForParagraph(text)}</p>`
				: `<p>${escapeHtmlForParagraph(text)}</p>`;
			updateFileContent(targetFile.id, nextHtml);
			session.lastRenderedText = text;
			session.wroteAnyText = true;
		}
	}, []);

	const runLiveTranscriptionTick = React.useCallback(async () => {
		const session = liveSessionRef.current;
		if (!session || session.aborted || session.inFlight) {
			return;
		}

		let samples: Float32Array;
		let shouldCommit = false;

		if (session.mode === "meeting") {
			const fresh = await drainMeetingAudio16k();
			if (fresh.length > 0) {
				meetingChunksRef.current.push(fresh);
				let sumSq = 0;
				for (let i = 0; i < fresh.length; i++) {
					sumSq += fresh[i] * fresh[i];
				}
				const rms = Math.sqrt(sumSq / fresh.length);
				useVoiceStore.getState().setAudioLevel(Math.min(1, rms * 5.5));
			}

			const totalSamples = meetingChunksRef.current.reduce((acc, c) => acc + c.length, 0);
			// Transcribe rolling ~2s+ chunks and commit every ~12s in meeting mode
			if (totalSamples < 16000 * 1.6) {
				return;
			}
			const merged = new Float32Array(totalSamples);
			let offset = 0;
			for (const chunk of meetingChunksRef.current) {
				merged.set(chunk, offset);
				offset += chunk.length;
			}
			samples = merged;
			shouldCommit = totalSamples >= 16000 * 12;
			if (shouldCommit) {
				meetingChunksRef.current = [];
			}
		}
		else {
			const recorder = recorderRef.current;
			if (!recorder) {
				return;
			}
			const stats = recorder.getSegmentStats();
			if (!stats.hasSpeech || stats.durationSec < 0.7) {
				return;
			}
			// Auto-commit the sentence on a natural ~1.2s pause or after 15s of continuous speech
			shouldCommit = (stats.silenceDurationSec >= 1.2 && stats.durationSec >= 1.2)
				|| stats.durationSec >= 15;
			samples = shouldCommit
				? recorder.commitSegment()
				: recorder.getSegmentAudio16k();
		}

		const settings = useSettingStore.getState();

		session.inFlight = true;
		try {
			const apiKey = settings.voiceEngine === "groq" || settings.voiceEngine === "openai"
				? (await getVoiceProviderApiKey(settings.voiceEngine)) ?? ""
				: "";
			const rawText = await transcribeAudio(samples, {
				engine: settings.voiceEngine,
				localModel: settings.voiceLocalModel,
				apiKey,
				language: settings.voiceLanguage,
				onProgress: (status, percent) => {
					if (useVoiceStore.getState().status !== "recording") {
						return;
					}
					if (status === "transcribing") {
						useVoiceStore.getState().setProgressLabel(null);
					}
					else if (typeof percent === "number") {
						useVoiceStore.getState().setProgressLabel(`Model ${percent}%`);
					}
					else {
						useVoiceStore.getState().setProgressLabel("Loading model...");
					}
				},
			});

			if (session.aborted) {
				return;
			}

			const formatted = formatTranscriptForNote(rawText, {
				includeTimestamp: settings.voiceIncludeTimestamp,
				now: session.segmentStartedAt,
			});

			if (formatted) {
				await applyLiveSegmentText(formatted);
			}

			if (shouldCommit) {
				session.segmentFrom = null;
				session.segmentTo = null;
				session.lastRenderedText = "";
				session.segmentStartedAt = new Date();
			}
		}
		catch (err) {
			if (!session.aborted && (settings.voiceEngine === "groq" || settings.voiceEngine === "openai")) {
				const message = err instanceof Error
					? err.message
					: "Live transcription error.";
				notify({ ok: false, message });
			}
		}
		finally {
			session.inFlight = false;
			if (useVoiceStore.getState().status === "recording") {
				useVoiceStore.getState().setProgressLabel(null);
			}
		}
	}, [applyLiveSegmentText, notify]);

	const cancelVoiceDictation = React.useCallback(async () => {
		const { status, mode } = useVoiceStore.getState();
		if (status !== "recording") {
			return;
		}
		if (liveSessionRef.current) {
			liveSessionRef.current.aborted = true;
			liveSessionRef.current = null;
		}
		stopVoiceTimers();
		meetingChunksRef.current = [];
		if (mode === "meeting") {
			await stopMeetingAudio().catch(() => {});
		}
		else {
			await recorderRef.current?.cancel();
		}
		if (useSettingStore.getState().voiceBeepEnabled) {
			playMicStopBeep();
		}
		useVoiceStore.getState().reset();
		notify({ ok: true, message: "Voice recording cancelled." });
	}, [notify, stopVoiceTimers]);

	const toggleVoiceDictation = React.useCallback(async (requestedMode: TVoiceMode = "mic") => {
		const voiceStore = useVoiceStore.getState();
		const settings = useSettingStore.getState();

		if (voiceStore.status === "loading" || voiceStore.status === "transcribing") {
			return;
		}

		if (voiceStore.status === "idle") {
			// If using Local Whisper for the first time, initialize & show progress modal before recording
			if (settings.voiceEngine === "local" && !isLocalModelReady(settings.voiceLocalModel)) {
				initCancelledRef.current = false;
				const modelMeta = LOCAL_WHISPER_MODELS[settings.voiceLocalModel];
				voiceStore.setInitModal({
					open: true,
					modelLabel: `${modelMeta.label} (${modelMeta.sizeHint})`,
					percent: null,
					statusText: "Downloading & initializing speech model...",
				});
				try {
					await preloadLocalModel(settings.voiceLocalModel, (info) => {
						if (initCancelledRef.current) {
							return;
						}
						useVoiceStore.getState().setInitModal({
							percent: typeof info.percent === "number"
								? info.percent
								: null,
							statusText: info.file
								? `Loading ${info.file.split("/").pop()}…`
								: "Preparing offline speech model…",
						});
					});
					useVoiceStore.getState().closeInitModal();
					if (initCancelledRef.current) {
						return;
					}
				}
				catch (err) {
					useVoiceStore.getState().closeInitModal();
					if (initCancelledRef.current) {
						return;
					}
					if (settings.voiceBeepEnabled) {
						playMicErrorBeep();
					}
					notify({
						ok: false,
						message: err instanceof Error
							? err.message
							: "Failed to initialize local speech model.",
					});
					return;
				}
			}

			try {
				let loopbackActive = false;
				if (requestedMode === "meeting") {
					meetingChunksRef.current = [];
					const statusInfo = await startMeetingAudio({
						includeMic: true,
						includeSystem: true,
						micName: settings.voiceInputDeviceLabel,
						micGain: settings.voiceInputGain,
					});
					loopbackActive = statusInfo.loopbackActive;
					notify({ ok: true, message: statusInfo.message });
				}
				else {
					if (!recorderRef.current) {
						recorderRef.current = new MicrophoneRecorder();
					}
					await recorderRef.current.start({
						deviceId: settings.voiceInputDeviceId,
						gain: settings.voiceInputGain,
						onLevel: level => useVoiceStore.getState().setAudioLevel(level),
					});
				}
				if (settings.voiceBeepEnabled) {
					playMicStartBeep();
				}

				const editor = useEditorStore.getState().editor;
				liveSessionRef.current = {
					mode: requestedMode,
					targetFileId: null,
					createdNewNote: false,
					segmentFrom: null,
					segmentTo: null,
					lastRenderedText: "",
					segmentStartedAt: new Date(),
					insertAtCursor: Boolean(editor && !editor.isDestroyed && editor.isFocused),
					inFlight: false,
					aborted: false,
					wroteAnyText: false,
				};

				voiceStartedAtRef.current = Date.now();
				voiceStore.setRecording(requestedMode, loopbackActive);
				stopVoiceTimers();
				voiceTimerRef.current = setInterval(() => {
					const secs = Math.floor((Date.now() - voiceStartedAtRef.current) / 1000);
					useVoiceStore.getState().setElapsedSeconds(secs);
				}, 250);

				if (settings.voiceLiveStreaming || requestedMode === "meeting") {
					const pollMs = settings.voiceEngine === "local"
						? 1800
						: 1100;
					liveLoopRef.current = setInterval(() => {
						void runLiveTranscriptionTick();
					}, pollMs);
				}
			}
			catch (err) {
				if (settings.voiceBeepEnabled) {
					playMicErrorBeep();
				}
				meetingChunksRef.current = [];
				liveSessionRef.current = null;
				voiceStore.reset();
				const message = err instanceof Error
					? err.message
					: "Could not start audio capture. Check OS audio permissions.";
				notify({ ok: false, message });
			}
			return;
		}

		// Currently recording -> stop timers, beep, and run final polish pass on remaining audio
		stopVoiceTimers();
		if (settings.voiceBeepEnabled) {
			playMicStopBeep();
		}

		const session = liveSessionRef.current;
		const activeMode = session?.mode ?? voiceStore.mode;
		const remainingStats = activeMode === "mic"
			? recorderRef.current?.getSegmentStats()
			: undefined;

		try {
			let samples: Float32Array;
			if (activeMode === "meeting") {
				const tail = await stopMeetingAudio();
				if (tail.length > 0) {
					meetingChunksRef.current.push(tail);
				}
				const totalLen = meetingChunksRef.current.reduce((acc, c) => acc + c.length, 0);
				samples = new Float32Array(totalLen);
				let off = 0;
				for (const chunk of meetingChunksRef.current) {
					samples.set(chunk, off);
					off += chunk.length;
				}
				meetingChunksRef.current = [];
			}
			else {
				samples = await (recorderRef.current?.stop() ?? Promise.resolve(new Float32Array(0)));
			}

			const hasRemainingSpeech = remainingStats
				? remainingStats.hasSpeech
				: true;

			if (hasRemainingSpeech && samples.length >= 4000) {
				voiceStore.setProcessing("transcribing", "Finalizing...");
				const apiKey = settings.voiceEngine === "groq" || settings.voiceEngine === "openai"
					? (await getVoiceProviderApiKey(settings.voiceEngine)) ?? ""
					: "";
				const rawText = await transcribeAudio(samples, {
					engine: settings.voiceEngine,
					localModel: settings.voiceLocalModel,
					apiKey,
					language: settings.voiceLanguage,
					onProgress: (status, percent) => {
						if (status === "transcribing") {
							useVoiceStore.getState().setProcessing("transcribing", "Finalizing...");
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
					now: session?.segmentStartedAt,
				});

				if (formatted) {
					await applyLiveSegmentText(formatted);
				}
			}

			if (!session?.wroteAnyText) {
				notify({ ok: false, message: "No speech detected." });
			}
			else {
				notify({
					ok: true,
					message: session.createdNewNote
						? "Dictation saved to a new note."
						: "Dictation finished.",
				});
			}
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
			liveSessionRef.current = null;
			useVoiceStore.getState().reset();
		}
	}, [
		applyLiveSegmentText,
		notify,
		runLiveTranscriptionTick,
		stopVoiceTimers,
	]);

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

		// Command Palette & Settings work even from inside the editor
		if (matchesShortcut(e, shortcuts.commandPalette)) {
			e.preventDefault();
			commandPaletteDialog.onToggle();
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
			<DiffDialog />
			<ClipboardRingDialog onNotify={notify} />
			<VoiceInitDialog
				onCancel={() => {
					initCancelledRef.current = true;
					useVoiceStore.getState().closeInitModal();
				}}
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
