import { isTauri } from "@tauri-apps/api/core";
import * as React from "react";

import type { TVoiceMode, UseVoiceDictationResult, VoiceCommitEvent } from "@/features/voice/types/voice.types";
import type { ExportImportFeedback } from "@/shared/types/shared.types";

import { clearVoiceDraft, setVoiceDraft } from "@/features/editor/extensions/voice-draft";
import { useEditorStore } from "@/features/editor/store/editor.store";
import { useFileStore } from "@/features/notes/store/file.store";
import { useSettingStore } from "@/features/settings/store/setting.store";
import {
	cancelModelDownload,
	cancelVoiceSession,
	downloadModel,
	getModelStatus,
	onModelDownloadProgress,
	onVoiceCommit,
	onVoiceError,
	onVoiceLevel,
	onVoicePartial,
	startVoiceSession,
	stopVoiceSession,
} from "@/features/voice/api/voice.api";
import { playMicErrorBeep, playMicStartBeep, playMicStopBeep } from "@/features/voice/lib/sound";
import {
	escapeHtmlForParagraph,
	formatTranscriptForNote,
	LOCAL_WHISPER_MODELS,
} from "@/features/voice/lib/voice-transcription";
import { useVoiceStore } from "@/features/voice/store/voice.store";

// ----------------------------------------------------------------------

interface DictationSessionState {
	mode: TVoiceMode;
	targetFileId: string | null;
	createdNewNote: boolean;
	anchorPos: number | null;
	insertAtCursor: boolean;
	wroteAnyText: boolean;
	aborted: boolean;
}

export function useVoiceDictation(
	notify: (feedback: ExportImportFeedback) => void,
): UseVoiceDictationResult {
	const timerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
	const startedAtRef = React.useRef<number>(0);
	const initCancelledRef = React.useRef<boolean>(false);
	const unlistenRefs = React.useRef<Array<() => void>>([]);
	const sessionRef = React.useRef<DictationSessionState | null>(null);
	const commitChainRef = React.useRef<Promise<void>>(Promise.resolve());

	const cleanupListeners = React.useCallback(() => {
		for (const unlisten of unlistenRefs.current) {
			try {
				unlisten();
			}
			catch {
				// Ignore listener cleanup errors during teardown
			}
		}
		unlistenRefs.current = [];
	}, []);

	const stopTimer = React.useCallback(() => {
		if (timerRef.current) {
			clearInterval(timerRef.current);
			timerRef.current = null;
		}
	}, []);

	const clearActiveDraft = React.useCallback(() => {
		const editor = useEditorStore.getState().editor;
		if (editor && !editor.isDestroyed) {
			clearVoiceDraft(editor);
		}
	}, []);

	React.useEffect(() => {
		return () => {
			stopTimer();
			if (sessionRef.current) {
				sessionRef.current.aborted = true;
			}
			cleanupListeners();
			clearActiveDraft();
			void cancelVoiceSession().catch(() => {});
		};
	}, [cleanupListeners, clearActiveDraft, stopTimer]);

	const ensureTargetNote = React.useCallback(async (initialHtml?: string): Promise<boolean> => {
		const session = sessionRef.current;
		if (!session || session.aborted) {
			return false;
		}
		if (session.targetFileId) {
			return true;
		}

		const { activeTabId, files, unlockedFileIds, addFile } = useFileStore.getState();
		const activeFile = activeTabId
			? files.find(f => f.id === activeTabId) ?? null
			: null;
		const isLocked = Boolean(activeFile?.encrypted && !unlockedFileIds.includes(activeFile.id));

		if (!activeFile || isLocked) {
			await addFile(undefined, initialHtml ?? "<p></p>");
			const newId = useFileStore.getState().activeTabId;
			session.targetFileId = newId;
			session.createdNewNote = true;
			session.anchorPos = null;
			await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
			return Boolean(initialHtml);
		}

		session.targetFileId = activeFile.id;
		return false;
	}, []);

	const handlePartialTranscript = React.useCallback(async (rawText: string) => {
		const session = sessionRef.current;
		if (!session || session.aborted) {
			return;
		}

		const settings = useSettingStore.getState();
		const formatted = formatTranscriptForNote(rawText, {
			includeTimestamp: settings.voiceIncludeTimestamp,
		});
		if (!formatted) {
			return;
		}

		// Defer creating a new note until the user actually starts speaking
		if (!session.targetFileId) {
			await ensureTargetNote();
			if (session.aborted) {
				return;
			}
		}

		const currentActiveId = useFileStore.getState().activeTabId;
		const editor = useEditorStore.getState().editor;
		if (!editor || editor.isDestroyed || currentActiveId !== session.targetFileId) {
			return;
		}

		let draftPos: number;
		if (session.anchorPos !== null) {
			draftPos = Math.max(1, Math.min(session.anchorPos, editor.state.doc.content.size));
		}
		else if (session.insertAtCursor && editor.isFocused) {
			draftPos = editor.state.selection.to;
		}
		else if (editor.isEmpty) {
			draftPos = 1;
		}
		else {
			draftPos = Math.max(1, editor.state.doc.content.size - 1);
		}

		setVoiceDraft(editor, formatted, draftPos);
	}, [ensureTargetNote]);

	const handleCommitTranscript = React.useCallback(async (payload: VoiceCommitEvent) => {
		const session = sessionRef.current;
		if (!session || session.aborted) {
			return;
		}

		const settings = useSettingStore.getState();
		const formatted = formatTranscriptForNote(payload.text, {
			includeTimestamp: settings.voiceIncludeTimestamp,
			now: payload.createdAtMs
				? new Date(payload.createdAtMs)
				: new Date(),
		});

		clearActiveDraft();
		if (!formatted) {
			return;
		}

		if (!session.targetFileId) {
			const createdWithContent = await ensureTargetNote(
				`<p>${escapeHtmlForParagraph(formatted)}</p>`,
			);
			if (createdWithContent) {
				session.anchorPos = 1 + formatted.length;
				session.wroteAnyText = true;
				return;
			}
		}

		const { activeTabId, files, updateFileContent } = useFileStore.getState();
		const editor = useEditorStore.getState().editor;

		if (editor && !editor.isDestroyed && activeTabId === session.targetFileId) {
			if (session.anchorPos !== null) {
				const maxPos = editor.state.doc.content.size;
				const pos = Math.max(1, Math.min(session.anchorPos, maxPos));
				const charBefore = pos > 1
					? editor.state.doc.textBetween(pos - 1, pos, "")
					: "";
				const insertion = charBefore && !/\s/.test(charBefore)
					? ` ${formatted}`
					: formatted;
				const tr = editor.state.tr.insertText(insertion, pos, pos);
				editor.view.dispatch(tr);
				session.anchorPos = pos + insertion.length;
			}
			else if (session.insertAtCursor && editor.isFocused) {
				const { from, to } = editor.state.selection;
				const charBefore = from > 1
					? editor.state.doc.textBetween(from - 1, from, "")
					: "";
				const insertion = charBefore && !/\s/.test(charBefore)
					? ` ${formatted}`
					: formatted;
				const tr = editor.state.tr.insertText(insertion, from, to);
				editor.view.dispatch(tr);
				session.anchorPos = from + insertion.length;
			}
			else if (editor.isEmpty) {
				editor.commands.setContent(`<p>${escapeHtmlForParagraph(formatted)}</p>`, { emitUpdate: true });
				session.anchorPos = 1 + formatted.length;
			}
			else {
				const endPos = editor.state.doc.content.size;
				const para = editor.state.schema.nodes.paragraph.create(
					null,
					editor.state.schema.text(formatted),
				);
				const tr = editor.state.tr.insert(endPos, para);
				editor.view.dispatch(tr);
				session.anchorPos = endPos + 1 + formatted.length;
			}

			session.wroteAnyText = true;
			return;
		}

		const targetFile = files.find(f => f.id === session.targetFileId);
		if (targetFile) {
			const existing = targetFile.content.trim();
			const nextHtml = existing && existing !== "<p></p>"
				? `${existing}<p>${escapeHtmlForParagraph(formatted)}</p>`
				: `<p>${escapeHtmlForParagraph(formatted)}</p>`;
			updateFileContent(targetFile.id, nextHtml);
			session.wroteAnyText = true;
		}
	}, [clearActiveDraft, ensureTargetNote]);

	const cancelVoiceDictation = React.useCallback(async () => {
		const { status } = useVoiceStore.getState();
		if (status !== "recording" && status !== "loading") {
			return;
		}
		if (sessionRef.current) {
			sessionRef.current.aborted = true;
			sessionRef.current = null;
		}
		stopTimer();
		clearActiveDraft();
		await cancelVoiceSession().catch(() => {});
		cleanupListeners();
		if (useSettingStore.getState().voiceBeepEnabled) {
			playMicStopBeep();
		}
		useVoiceStore.getState().reset();
		notify({ ok: true, message: "Voice recording cancelled." });
	}, [
		cleanupListeners,
		clearActiveDraft,
		notify,
		stopTimer,
	]);

	const cancelInitModal = React.useCallback(() => {
		const { initModal, closeInitModal } = useVoiceStore.getState();
		initCancelledRef.current = true;
		if (initModal.modelKey) {
			void cancelModelDownload(initModal.modelKey).catch(() => {});
		}
		closeInitModal();
	}, []);

	const toggleVoiceDictation = React.useCallback(async (requestedMode: TVoiceMode = "mic") => {
		const voiceStore = useVoiceStore.getState();
		const settings = useSettingStore.getState();

		if (voiceStore.status === "transcribing") {
			return;
		}

		if (voiceStore.status === "idle") {
			if (!isTauri()) {
				notify({ ok: false, message: "Voice dictation requires the DevTask~ desktop app." });
				return;
			}

			// 1. Download local GGML model if not cached on disk yet
			if (settings.voiceEngine === "local") {
				initCancelledRef.current = false;
				const statuses = await getModelStatus().catch(() => []);
				const targetStatus = statuses.find(m => m.key === settings.voiceLocalModel);
				if (targetStatus && !targetStatus.downloaded) {
					const meta = LOCAL_WHISPER_MODELS[settings.voiceLocalModel];
					voiceStore.setInitModal({
						open: true,
						modelKey: settings.voiceLocalModel,
						modelLabel: `${meta.label} (${meta.sizeHint})`,
						percent: 0,
						statusText: `Downloading ${meta.fileName}…`,
					});
					const unlistenProgress = await onModelDownloadProgress((info) => {
						if (initCancelledRef.current || info.modelKey !== settings.voiceLocalModel) {
							return;
						}
						const stageLabel = info.stage === "verifying"
							? "Verifying model checksum…"
							: info.stage === "loading"
								? "Loading speech model…"
								: `Downloading ${meta.fileName}…`;
						useVoiceStore.getState().setInitModal({
							percent: info.percent,
							statusText: stageLabel,
						});
					});
					try {
						await downloadModel(settings.voiceLocalModel);
					}
					catch (err) {
						unlistenProgress();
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
								: typeof err === "string"
									? err
									: "Failed to download offline speech model.",
						});
						return;
					}
					unlistenProgress();
					useVoiceStore.getState().closeInitModal();
					if (initCancelledRef.current) {
						return;
					}
				}
			}

			// 2. Attach listeners before starting native capture + inference session
			cleanupListeners();
			commitChainRef.current = Promise.resolve();

			const editor = useEditorStore.getState().editor;
			const { activeTabId, files, unlockedFileIds } = useFileStore.getState();
			const activeFile = activeTabId
				? files.find(f => f.id === activeTabId) ?? null
				: null;
			const activeWritable = activeFile
				&& !(activeFile.encrypted && !unlockedFileIds.includes(activeFile.id));

			sessionRef.current = {
				mode: requestedMode,
				targetFileId: activeWritable ? activeFile.id : null,
				createdNewNote: false,
				anchorPos: null,
				insertAtCursor: Boolean(editor && !editor.isDestroyed && editor.isFocused),
				wroteAnyText: false,
				aborted: false,
			};

			try {
				voiceStore.setProcessing("loading", "Starting audio…");

				const unLevel = await onVoiceLevel((payload) => {
					if (useVoiceStore.getState().status === "recording") {
						useVoiceStore.getState().setAudioLevel(payload.level);
					}
				});
				const unPartial = await onVoicePartial((payload) => {
					commitChainRef.current = commitChainRef.current.then(() =>
						handlePartialTranscript(payload.text),
					);
				});
				const unCommit = await onVoiceCommit((payload) => {
					commitChainRef.current = commitChainRef.current.then(() =>
						handleCommitTranscript(payload),
					);
				});
				const unError = await onVoiceError((payload) => {
					if (useSettingStore.getState().voiceBeepEnabled) {
						playMicErrorBeep();
					}
					notify({ ok: false, message: payload.message });
					if (payload.fatal) {
						stopTimer();
						clearActiveDraft();
						void cancelVoiceSession().catch(() => {});
						cleanupListeners();
						sessionRef.current = null;
						useVoiceStore.getState().reset();
					}
				});
				unlistenRefs.current = [unLevel, unPartial, unCommit, unError];

				const statusInfo = await startVoiceSession({
					engine: settings.voiceEngine,
					model: settings.voiceLocalModel,
					language: settings.voiceLanguage,
					deviceName: settings.voiceInputDeviceName || null,
					gain: settings.voiceInputGain,
					meeting: requestedMode === "meeting",
					liveStreaming: settings.voiceLiveStreaming,
				});

				if (sessionRef.current?.aborted) {
					await cancelVoiceSession().catch(() => {});
					cleanupListeners();
					useVoiceStore.getState().reset();
					return;
				}

				if (requestedMode === "meeting") {
					notify({ ok: true, message: statusInfo.message });
				}

				if (settings.voiceBeepEnabled) {
					playMicStartBeep();
				}

				startedAtRef.current = Date.now();
				voiceStore.setRecording(requestedMode, statusInfo.loopbackActive);
				stopTimer();
				timerRef.current = setInterval(() => {
					const secs = Math.floor((Date.now() - startedAtRef.current) / 1000);
					useVoiceStore.getState().setElapsedSeconds(secs);
				}, 250);
			}
			catch (err) {
				if (settings.voiceBeepEnabled) {
					playMicErrorBeep();
				}
				cleanupListeners();
				clearActiveDraft();
				sessionRef.current = null;
				voiceStore.reset();
				const message = err instanceof Error
					? err.message
					: typeof err === "string"
						? err
						: "Could not start voice dictation.";
				notify({ ok: false, message });
			}
			return;
		}

		// Currently recording (or loading) -> stop, flush final phrase, wait for queued commit
		stopTimer();
		if (settings.voiceBeepEnabled) {
			playMicStopBeep();
		}
		voiceStore.setProcessing("transcribing", "Finalizing...");

		try {
			await stopVoiceSession();
			// Allow any final Tauri voice://commit event to enqueue & flush cleanly
			await new Promise<void>(resolve => setTimeout(resolve, 60));
			await commitChainRef.current;

			clearActiveDraft();
			const finishedSession = sessionRef.current;
			if (!finishedSession?.wroteAnyText) {
				notify({ ok: false, message: "No speech detected." });
			}
			else {
				notify({
					ok: true,
					message: finishedSession.createdNewNote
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
				: typeof err === "string"
					? err
					: "Voice transcription failed.";
			notify({ ok: false, message });
		}
		finally {
			clearActiveDraft();
			cleanupListeners();
			sessionRef.current = null;
			useVoiceStore.getState().reset();
		}
	}, [
		cleanupListeners,
		clearActiveDraft,
		handleCommitTranscript,
		handlePartialTranscript,
		notify,
		stopTimer,
	]);

	return {
		toggleVoiceDictation,
		cancelVoiceDictation,
		cancelInitModal,
	};
}
