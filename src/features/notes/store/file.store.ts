import type { EditorEvents } from "@tiptap/core";

import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { LazyStore } from "@tauri-apps/plugin-store";
import { z } from "zod";
import { create } from "zustand";

import { decryptNoteContent, encryptNoteContent } from "@/features/notes/api/crypto.api";
import { extractPlainTextFromHtml } from "@/features/notes/lib/file-display";
import { normalizeTagList } from "@/features/notes/lib/tags";
import { useSettingStore } from "@/features/settings/store/setting.store";
import { debounceAsync } from "@/shared/lib/debounce";

// ----------------------------------------------------------------------

const tauriFileStore = new LazyStore(".files.dat", { autoSave: 600 });

// In-memory-only session passwords and dirty tracking for unlocked encrypted notes.
// Never persisted to disk or exposed in serialized state.
const unlockedPasswords = new Map<string, string>();
const dirtyEncryptedIds = new Set<string>();

export const fileSchema = z.object({
	id: z.string().min(1),
	fileName: z.string().nullable(),
	content: z.string(),
	saved: z.boolean(),
	pinned: z.boolean().optional(),
	tags: z.array(z.string()).optional(),
	encrypted: z.boolean().optional(),
	encryptedContent: z.string().optional(),
	createdAt: z.number(),
	updatedAt: z.number().nullable(),
});

export const trashedFileSchema = fileSchema.extend({
	deletedAt: z.number(),
});

export const TRASH_RETENTION_DAYS = 30;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export const persistedFileStoreSchema = z.object({
	activeTabId: z.string().nullable(),
	openedTabIds: z.array(z.string()),
	files: z.array(fileSchema),
});

export type TFile = z.infer<typeof fileSchema>;
export type TTrashedFile = z.infer<typeof trashedFileSchema>;
export type TPersistedFileStore = z.infer<typeof persistedFileStoreSchema>;

export interface IFileStoreState extends TPersistedFileStore {
	trashedFiles: TTrashedFile[];
	unlockedFileIds: string[];
	_hasHydrated: boolean;
}

interface IFileStoreActions {
	setTabById: (id: string) => Promise<void>;
	setTab: (index: number) => Promise<void>;
	cycleTab: (direction: 1 | -1) => Promise<void>;
	closeTab: (id?: string) => Promise<void>;
	closeAllTabs: () => Promise<void>;
	editorUpdate: (editorUpdate: EditorEvents["update"], id: string) => void;
	updateFileContent: (id: string, content: string) => void;
	addFile: (fileName?: string, initialContent?: string) => Promise<boolean>;
	updateFileName: (fileName: string, id: string) => Promise<boolean>;
	saveFile: (id?: string) => Promise<void>;
	saveAll: () => Promise<void>;
	deleteFile: (id?: string) => Promise<void>;
	restoreFromTrash: (id: string) => Promise<void>;
	permanentlyDeleteFromTrash: (id: string) => Promise<void>;
	emptyTrash: () => Promise<void>;
	togglePinFile: (id?: string) => Promise<void>;
	updateFileTags: (id: string, tags: string[]) => Promise<void>;
	encryptFile: (id: string, password: string) => Promise<{ ok: boolean; error?: string }>;
	unlockFile: (id: string, password: string) => Promise<{ ok: boolean; error?: string }>;
	lockFile: (id: string) => Promise<void>;
	lockAllFiles: () => Promise<void>;
	decryptFilePermanently: (id: string, password?: string) => Promise<{ ok: boolean; error?: string }>;
	importFiles: (incoming: Array<{
		fileName: string | null;
		content: string;
		pinned?: boolean;
		tags?: string[];
		encrypted?: boolean;
		encryptedContent?: string;
		createdAt?: number;
		updatedAt?: number | null;
	}>) => Promise<TFile[]>;
	flushPendingSave: () => Promise<void>;
}

const defaultState: IFileStoreState = {
	activeTabId: null,
	files: [],
	openedTabIds: [],
	trashedFiles: [],
	unlockedFileIds: [],
	_hasHydrated: false,
};

function createEmptyFile(fileName: string | null = null, content = ""): TFile {
	return {
		id: crypto.randomUUID(),
		fileName,
		content,
		saved: true,
		pinned: false,
		createdAt: Date.now(),
		updatedAt: null,
	};
}

export function migrateFileStoreData(raw: {
	files?: unknown;
	openedTabIds?: unknown;
	activeTabId?: unknown;
	openedTab?: unknown;
	activeTab?: unknown;
}): { data: TPersistedFileStore; migrated: boolean } | null {
	const filesResult = z.array(fileSchema).safeParse(raw.files);
	if (!filesResult.success) {
		return null;
	}

	const fileMap = new Map<string, TFile>();
	for (const file of filesResult.data) {
		fileMap.set(file.id, file);
	}

	let migrated = false;
	let openedTabIds: string[] = [];
	let activeTabId: string | null = null;

	const parsedOpenedIds = z.array(z.string()).safeParse(raw.openedTabIds);
	if (parsedOpenedIds.success) {
		openedTabIds = parsedOpenedIds.data;
	}
	else if (raw.openedTab !== undefined) {
		const legacyOpened = z.array(fileSchema).safeParse(raw.openedTab);
		if (legacyOpened.success) {
			migrated = true;
			for (const legacyFile of legacyOpened.data) {
				const existing = fileMap.get(legacyFile.id);
				if (!existing) {
					fileMap.set(legacyFile.id, legacyFile);
				}
				else if (!legacyFile.saved && existing.saved) {
					fileMap.set(legacyFile.id, legacyFile);
				}
				openedTabIds.push(legacyFile.id);
			}
		}
	}

	const parsedActiveId = z.string().nullable().safeParse(raw.activeTabId);
	if (parsedActiveId.success) {
		activeTabId = parsedActiveId.data;
	}
	else if (raw.activeTab !== undefined) {
		migrated = true;
		if (raw.activeTab === null) {
			activeTabId = null;
		}
		else {
			const legacyActive = fileSchema.safeParse(raw.activeTab);
			if (legacyActive.success) {
				if (!fileMap.has(legacyActive.data.id)) {
					fileMap.set(legacyActive.data.id, legacyActive.data);
				}
				activeTabId = legacyActive.data.id;
			}
		}
	}

	// Deduplicate openedTabIds and filter out dangling references
	const seen = new Set<string>();
	openedTabIds = openedTabIds.filter((id) => {
		if (!fileMap.has(id) || seen.has(id)) {
			return false;
		}
		seen.add(id);
		return true;
	});

	// Ensure activeTabId points to an existing file and is present in openedTabIds
	if (activeTabId !== null && !fileMap.has(activeTabId)) {
		activeTabId = openedTabIds[0] ?? null;
	}
	if (activeTabId !== null && !seen.has(activeTabId)) {
		openedTabIds.push(activeTabId);
	}

	return {
		data: {
			files: Array.from(fileMap.values()),
			openedTabIds,
			activeTabId,
		},
		migrated,
	};
}

export function isEmptyUntitledNote(file: Pick<TFile, "fileName" | "content" | "encrypted">): boolean {
	if (file.encrypted || file.fileName?.trim()) {
		return false;
	}
	return extractPlainTextFromHtml(file.content).trim().length === 0;
}

/**
 * Strips in-memory decrypted plaintext from encrypted files before writing to
 * disk or exporting JSON backups so secrets are only ever persisted as ciphertext.
 */
export function prepareFilesForDisk(files: TFile[]): TFile[] {
	return files.map(file =>
		file.encrypted
			? { ...file, content: "" }
			: file,
	);
}

let readLatestFiles: () => TFile[] = () => [];
let applySyncedCiphertexts: (updates: Map<string, string>) => void = () => {};

async function syncDirtyEncryptedFiles(files: TFile[]): Promise<TFile[]> {
	if (dirtyEncryptedIds.size === 0) {
		return files;
	}

	const nextFiles = [...files];
	const updatedCiphertexts = new Map<string, string>();

	for (let i = 0; i < nextFiles.length; i++) {
		const file = nextFiles[i];
		if (!file.encrypted || !dirtyEncryptedIds.has(file.id)) {
			continue;
		}
		const password = unlockedPasswords.get(file.id);
		if (!password) {
			dirtyEncryptedIds.delete(file.id);
			continue;
		}
		const snapshotContent = file.content;
		const ciphertext = await encryptNoteContent(snapshotContent, password);
		nextFiles[i] = { ...file, encryptedContent: ciphertext };
		updatedCiphertexts.set(file.id, ciphertext);
		const currentInStore = readLatestFiles().find(f => f.id === file.id);
		if (!currentInStore || currentInStore.content === snapshotContent) {
			dirtyEncryptedIds.delete(file.id);
		}
	}

	if (updatedCiphertexts.size > 0) {
		applySyncedCiphertexts(updatedCiphertexts);
	}

	return nextFiles;
}

async function saveTrashedFilesStorage(trashedFiles: TTrashedFile[]) {
	if (!isTauri()) {
		return;
	}
	const sanitized: TTrashedFile[] = trashedFiles.map(file =>
		file.encrypted
			? { ...file, content: "" }
			: file,
	);
	await tauriFileStore.set("trashedFiles", sanitized);
	await tauriFileStore.save();
}

export function purgeExpiredTrash(trashedFiles: TTrashedFile[], now = Date.now()): TTrashedFile[] {
	return trashedFiles.filter(item => now - item.deletedAt < TRASH_RETENTION_MS);
}

async function saveFileStorage({ files, openedTabIds, activeTabId }: TPersistedFileStore) {
	const syncedFiles = await syncDirtyEncryptedFiles(files);
	if (!isTauri()) {
		return;
	}
	await Promise.all([
		tauriFileStore.set("files", prepareFilesForDisk(syncedFiles)),
		tauriFileStore.set("openedTabIds", openedTabIds),
		tauriFileStore.set("activeTabId", activeTabId),
	]);
	await tauriFileStore.save();
}

const debounceSave = debounceAsync(saveFileStorage, 250);

export const useFileStore = create<IFileStoreState & IFileStoreActions>()((set, get) => ({
	...defaultState,

	setTabById: async (id: string) => {
		const { openedTabIds, files } = get();
		const targetFile = files.find(f => f.id === id);
		if (!targetFile) {
			return;
		}

		const nextOpenedTabIds = openedTabIds.includes(id)
			? openedTabIds
			: [...openedTabIds, id];

		set({
			activeTabId: id,
			openedTabIds: nextOpenedTabIds,
		});
		await saveFileStorage({
			files,
			openedTabIds: nextOpenedTabIds,
			activeTabId: id,
		});
	},

	setTab: async (index: number) => {
		const { openedTabIds, files } = get();
		const selectedId = openedTabIds[index];
		if (!selectedId) {
			return;
		}
		set({ activeTabId: selectedId });
		await saveFileStorage({
			files,
			openedTabIds,
			activeTabId: selectedId,
		});
	},

	cycleTab: async (direction: 1 | -1) => {
		const { openedTabIds, activeTabId, files } = get();
		if (openedTabIds.length <= 1) {
			return;
		}
		const currentIndex = activeTabId
			? openedTabIds.indexOf(activeTabId)
			: -1;
		const nextIndex = currentIndex === -1
			? 0
			: (currentIndex + direction + openedTabIds.length) % openedTabIds.length;
		const nextTabId = openedTabIds[nextIndex];
		set({ activeTabId: nextTabId });
		await saveFileStorage({
			files,
			openedTabIds,
			activeTabId: nextTabId,
		});
	},

	closeTab: async (id?: string) => {
		const { openedTabIds, activeTabId, files } = get();
		const selectedTabId = id ?? activeTabId;
		if (!selectedTabId) {
			return;
		}

		const closedIndex = openedTabIds.indexOf(selectedTabId);
		if (closedIndex === -1) {
			return;
		}

		const selectedTab = files.find(f => f.id === selectedTabId);
		// Flush & re-lock unlocked encrypted note when its tab is closed
		if (selectedTab?.encrypted && unlockedPasswords.has(selectedTabId)) {
			await get().lockFile(selectedTabId);
		}

		const latestState = get();
		const latestFiles = latestState.files;
		const latestSelected = latestFiles.find(f => f.id === selectedTabId);
		const nextOpenedTabIds = latestState.openedTabIds.filter(tabId => tabId !== selectedTabId);

		let nextFiles = latestFiles;
		if (latestSelected && isEmptyUntitledNote(latestSelected)) {
			nextFiles = latestFiles.filter(f => f.id !== selectedTabId);
		}

		const nextActiveTabId
			= selectedTabId !== latestState.activeTabId
				? latestState.activeTabId
				: nextOpenedTabIds[closedIndex] ?? nextOpenedTabIds[closedIndex - 1] ?? null;

		set({
			files: nextFiles,
			openedTabIds: nextOpenedTabIds,
			activeTabId: nextActiveTabId,
		});

		await saveFileStorage({
			files: nextFiles,
			openedTabIds: nextOpenedTabIds,
			activeTabId: nextActiveTabId,
		});
	},

	closeAllTabs: async () => {
		const { openedTabIds, files } = get();
		if (openedTabIds.length === 0) {
			return;
		}

		// Flush & re-lock any unlocked encrypted notes before closing all tabs
		for (const tabId of openedTabIds) {
			const tab = files.find(f => f.id === tabId);
			if (tab?.encrypted && unlockedPasswords.has(tabId)) {
				await get().lockFile(tabId);
			}
		}

		const latestFiles = get().files;
		const openedSet = new Set(openedTabIds);
		const nextFiles = latestFiles.filter(f =>
			!(openedSet.has(f.id) && isEmptyUntitledNote(f)),
		);

		set({
			files: nextFiles,
			openedTabIds: [],
			activeTabId: null,
		});

		await saveFileStorage({
			files: nextFiles,
			openedTabIds: [],
			activeTabId: null,
		});
	},

	updateFileContent: (id: string, content: string) => {
		const { files, openedTabIds, activeTabId } = get();
		const existing = files.find(f => f.id === id);
		if (!existing || existing.content === content) {
			return;
		}
		if (existing.encrypted && !unlockedPasswords.has(id)) {
			return;
		}

		if (existing.encrypted) {
			dirtyEncryptedIds.add(id);
		}

		const now = Date.now();
		const updatedFiles = files.map(f =>
			f.id === id
				? {
						...f,
						content,
						saved: false,
						updatedAt: now,
					}
				: f,
		);

		set({ files: updatedFiles });
		debounceSave({
			files: updatedFiles,
			openedTabIds,
			activeTabId,
		});
	},

	editorUpdate: ({ editor }: EditorEvents["update"], id: string) => {
		get().updateFileContent(id, editor.getHTML());
	},

	addFile: async (fileName, initialContent = "") => {
		const trimmedName = fileName?.trim() || null;
		const { files, openedTabIds } = get();

		let resolvedName = trimmedName;
		if (resolvedName && !initialContent) {
			const exists = files.some(f => f.fileName === resolvedName);
			if (exists) {
				return false;
			}
		}
		else if (resolvedName && initialContent) {
			// Auto-deduplicate template note names cleanly (e.g. "Daily Standup (2)")
			const usedNames = new Set(files.map(f => f.fileName?.trim()).filter(Boolean));
			if (usedNames.has(resolvedName)) {
				let suffix = 2;
				while (usedNames.has(`${resolvedName} (${suffix})`)) {
					suffix += 1;
				}
				resolvedName = `${resolvedName} (${suffix})`;
			}
		}

		const newFile = createEmptyFile(resolvedName, initialContent);
		const nextFiles = [...files, newFile];
		const nextOpenedTabIds = [...openedTabIds, newFile.id];

		set({
			activeTabId: newFile.id,
			files: nextFiles,
			openedTabIds: nextOpenedTabIds,
		});

		await saveFileStorage({
			files: nextFiles,
			openedTabIds: nextOpenedTabIds,
			activeTabId: newFile.id,
		});
		return true;
	},

	updateFileName: async (fileName, id) => {
		const trimmedName = fileName.trim();
		if (!trimmedName || !id) {
			return false;
		}

		const { files, activeTabId, openedTabIds } = get();
		const target = files.find(f => f.id === id);
		if (!target) {
			return false;
		}

		const exists = files.some(f => f.id !== id && f.fileName === trimmedName);
		if (exists) {
			return false;
		}

		const now = Date.now();
		const updatedFiles = files.map(f =>
			f.id === id
				? { ...f, fileName: trimmedName, updatedAt: now }
				: f,
		);

		set({ files: updatedFiles });
		await saveFileStorage({
			files: updatedFiles,
			openedTabIds,
			activeTabId,
		});
		return true;
	},

	saveFile: async (id?: string) => {
		const { files, openedTabIds, activeTabId } = get();
		const targetId = id ?? activeTabId;
		if (!targetId) {
			return;
		}

		const targetExists = files.some(f => f.id === targetId);
		if (!targetExists) {
			return;
		}

		debounceSave.cancel();
		const updatedFiles = files.map(f =>
			f.id === targetId
				? {
						...f,
						saved: true,
						updatedAt: Date.now(),
					}
				: f,
		);

		set({ files: updatedFiles });
		await saveFileStorage({
			files: updatedFiles,
			openedTabIds,
			activeTabId,
		});
	},

	saveAll: async () => {
		const { files, openedTabIds, activeTabId } = get();
		debounceSave.cancel();
		const updatedFiles = files.map(f => (f.saved
			? f
			: {
					...f,
					saved: true,
					updatedAt: Date.now(),
				}));

		set({ files: updatedFiles });
		await saveFileStorage({
			files: updatedFiles,
			openedTabIds,
			activeTabId,
		});
	},

	deleteFile: async (id?: string) => {
		const { files, activeTabId, trashedFiles } = get();
		const selId = id ?? activeTabId;
		if (!selId) {
			return;
		}

		const target = files.find(f => f.id === selId);
		if (!target) {
			return;
		}

		// Flush & re-lock unlocked encrypted note before moving to trash so ciphertext is up-to-date
		let archivedFile: TFile = target;
		if (target.encrypted && unlockedPasswords.has(selId)) {
			const password = unlockedPasswords.get(selId);
			let latestCiphertext = target.encryptedContent;
			if (password && dirtyEncryptedIds.has(selId)) {
				latestCiphertext = await encryptNoteContent(target.content, password);
			}
			archivedFile = {
				...target,
				content: "",
				encryptedContent: latestCiphertext,
			};
		}
		else if (target.encrypted) {
			archivedFile = { ...target, content: "" };
		}

		unlockedPasswords.delete(selId);
		dirtyEncryptedIds.delete(selId);

		const isBlankUntitled = isEmptyUntitledNote(archivedFile);
		const nextTrashedFiles: TTrashedFile[] = isBlankUntitled
			? trashedFiles
			: [
					{
						...archivedFile,
						pinned: false,
						deletedAt: Date.now(),
					},
					...trashedFiles.filter(item => item.id !== selId),
				];

		const latestState = get();
		const closedIndex = latestState.openedTabIds.indexOf(selId);
		const nextFiles = latestState.files.filter(f => f.id !== selId);
		const nextOpenedTabIds = latestState.openedTabIds.filter(tabId => tabId !== selId);
		const nextUnlockedFileIds = latestState.unlockedFileIds.filter(uid => uid !== selId);
		const nextActiveTabId
			= selId !== latestState.activeTabId
				? latestState.activeTabId
				: closedIndex !== -1
					? nextOpenedTabIds[closedIndex] ?? nextOpenedTabIds[closedIndex - 1] ?? null
					: nextOpenedTabIds[0] ?? null;

		set({
			files: nextFiles,
			openedTabIds: nextOpenedTabIds,
			activeTabId: nextActiveTabId,
			trashedFiles: nextTrashedFiles,
			unlockedFileIds: nextUnlockedFileIds,
		});

		await Promise.all([
			saveFileStorage({
				files: nextFiles,
				openedTabIds: nextOpenedTabIds,
				activeTabId: nextActiveTabId,
			}),
			saveTrashedFilesStorage(nextTrashedFiles),
		]);
	},

	restoreFromTrash: async (id: string) => {
		const { trashedFiles, files, openedTabIds } = get();
		const target = trashedFiles.find(item => item.id === id);
		if (!target) {
			return;
		}

		const { deletedAt: _deletedAt, ...restoredBase } = target;
		const usedNames = new Set(
			files
				.map(f => f.fileName?.trim())
				.filter((name): name is string => Boolean(name)),
		);

		let resolvedName = restoredBase.fileName?.trim() || null;
		if (resolvedName && usedNames.has(resolvedName)) {
			let suffix = 2;
			while (usedNames.has(`${resolvedName} (${suffix})`)) {
				suffix += 1;
			}
			resolvedName = `${resolvedName} (${suffix})`;
		}

		const restoredFile: TFile = {
			...restoredBase,
			fileName: resolvedName,
			saved: true,
			updatedAt: Date.now(),
		};

		const nextFiles = [restoredFile, ...files];
		const nextTrashedFiles = trashedFiles.filter(item => item.id !== id);
		const nextOpenedTabIds = openedTabIds.includes(restoredFile.id)
			? openedTabIds
			: [...openedTabIds, restoredFile.id];

		set({
			files: nextFiles,
			trashedFiles: nextTrashedFiles,
			openedTabIds: nextOpenedTabIds,
			activeTabId: restoredFile.id,
		});

		await Promise.all([
			saveFileStorage({
				files: nextFiles,
				openedTabIds: nextOpenedTabIds,
				activeTabId: restoredFile.id,
			}),
			saveTrashedFilesStorage(nextTrashedFiles),
		]);
	},

	permanentlyDeleteFromTrash: async (id: string) => {
		const nextTrashedFiles = get().trashedFiles.filter(item => item.id !== id);
		set({ trashedFiles: nextTrashedFiles });
		await saveTrashedFilesStorage(nextTrashedFiles);
	},

	emptyTrash: async () => {
		if (get().trashedFiles.length === 0) {
			return;
		}
		set({ trashedFiles: [] });
		await saveTrashedFilesStorage([]);
	},

	togglePinFile: async (id?: string) => {
		const { files, openedTabIds, activeTabId } = get();
		const targetId = id ?? activeTabId;
		if (!targetId) {
			return;
		}
		const targetExists = files.some(f => f.id === targetId);
		if (!targetExists) {
			return;
		}

		const updatedFiles = files.map(f =>
			f.id === targetId
				? { ...f, pinned: !f.pinned }
				: f,
		);

		set({ files: updatedFiles });
		await saveFileStorage({
			files: updatedFiles,
			openedTabIds,
			activeTabId,
		});
	},

	updateFileTags: async (id: string, tags: string[]) => {
		const { files, openedTabIds, activeTabId } = get();
		const targetExists = files.some(f => f.id === id);
		if (!targetExists) {
			return;
		}
		const normalized = normalizeTagList(tags);
		const updatedFiles = files.map(f =>
			f.id === id
				? {
						...f,
						tags: normalized.length > 0
							? normalized
							: undefined,
						updatedAt: Date.now(),
					}
				: f,
		);
		set({ files: updatedFiles });
		await saveFileStorage({
			files: updatedFiles,
			openedTabIds,
			activeTabId,
		});
	},

	encryptFile: async (id: string, password: string) => {
		const { files, openedTabIds, activeTabId, unlockedFileIds } = get();
		const target = files.find(f => f.id === id);
		if (!target) {
			return { ok: false, error: "Note not found." };
		}
		if (target.encrypted) {
			return { ok: false, error: "Note is already encrypted." };
		}

		try {
			const ciphertext = await encryptNoteContent(target.content, password);
			debounceSave.cancel();
			unlockedPasswords.delete(id);
			dirtyEncryptedIds.delete(id);

			const updatedFiles = files.map(f =>
				f.id === id
					? {
							...f,
							content: "",
							encrypted: true,
							encryptedContent: ciphertext,
							saved: true,
							updatedAt: Date.now(),
						}
					: f,
			);

			set({
				files: updatedFiles,
				unlockedFileIds: unlockedFileIds.filter(uid => uid !== id),
			});

			await saveFileStorage({
				files: updatedFiles,
				openedTabIds,
				activeTabId,
			});

			return { ok: true };
		}
		catch (error) {
			return {
				ok: false,
				error: error instanceof Error
					? error.message
					: String(error),
			};
		}
	},

	unlockFile: async (id: string, password: string) => {
		const { files, unlockedFileIds } = get();
		const target = files.find(f => f.id === id);
		if (!target || !target.encrypted || !target.encryptedContent) {
			return { ok: false, error: "Encrypted note payload not found." };
		}

		try {
			const plaintext = await decryptNoteContent(target.encryptedContent, password);
			unlockedPasswords.set(id, password);

			const updatedFiles = get().files.map(f =>
				f.id === id
					? { ...f, content: plaintext }
					: f,
			);
			const nextUnlocked = unlockedFileIds.includes(id)
				? unlockedFileIds
				: [...unlockedFileIds, id];

			set({
				files: updatedFiles,
				unlockedFileIds: nextUnlocked,
			});

			return { ok: true };
		}
		catch (error) {
			return {
				ok: false,
				error: error instanceof Error
					? error.message
					: String(error),
			};
		}
	},

	lockFile: async (id: string) => {
		const target = get().files.find(f => f.id === id);
		if (!target || !target.encrypted) {
			return;
		}

		const password = unlockedPasswords.get(id);
		let latestCiphertext = target.encryptedContent;
		if (password && dirtyEncryptedIds.has(id)) {
			latestCiphertext = await encryptNoteContent(target.content, password);
			dirtyEncryptedIds.delete(id);
		}
		unlockedPasswords.delete(id);

		const { files, openedTabIds, activeTabId, unlockedFileIds } = get();
		const updatedFiles = files.map(f =>
			f.id === id
				? {
						...f,
						content: "",
						encryptedContent: latestCiphertext,
						saved: true,
					}
				: f,
		);

		set({
			files: updatedFiles,
			unlockedFileIds: unlockedFileIds.filter(uid => uid !== id),
		});

		await saveFileStorage({
			files: updatedFiles,
			openedTabIds,
			activeTabId,
		});
	},

	lockAllFiles: async () => {
		const ids = [
			...get().unlockedFileIds,
		];
		for (const id of ids) {
			await get().lockFile(id);
		}
	},

	decryptFilePermanently: async (id: string, password?: string) => {
		const target = get().files.find(f => f.id === id);
		if (!target || !target.encrypted) {
			return { ok: false, error: "Note is not encrypted." };
		}

		let plaintext: string;
		if (unlockedPasswords.has(id)) {
			plaintext = target.content;
		}
		else {
			if (!password || !target.encryptedContent) {
				return { ok: false, error: "Password is required to decrypt this note." };
			}
			try {
				plaintext = await decryptNoteContent(target.encryptedContent, password);
			}
			catch (error) {
				return {
					ok: false,
					error: error instanceof Error
						? error.message
						: String(error),
				};
			}
		}

		unlockedPasswords.delete(id);
		dirtyEncryptedIds.delete(id);
		debounceSave.cancel();

		const { files, openedTabIds, activeTabId, unlockedFileIds } = get();
		const updatedFiles = files.map(f =>
			f.id === id
				? {
						...f,
						content: plaintext,
						encrypted: false,
						encryptedContent: undefined,
						saved: true,
						updatedAt: Date.now(),
					}
				: f,
		);

		set({
			files: updatedFiles,
			unlockedFileIds: unlockedFileIds.filter(uid => uid !== id),
		});

		await saveFileStorage({
			files: updatedFiles,
			openedTabIds,
			activeTabId,
		});

		return { ok: true };
	},

	importFiles: async (incoming) => {
		if (incoming.length === 0) {
			return [];
		}

		const { files, openedTabIds } = get();
		const usedNames = new Set(
			files
				.map(f => f.fileName?.trim())
				.filter((name): name is string => Boolean(name)),
		);

		const created: TFile[] = incoming.map((item) => {
			let resolvedName = item.fileName?.trim() || null;
			if (resolvedName && usedNames.has(resolvedName)) {
				let suffix = 2;
				while (usedNames.has(`${resolvedName} (${suffix})`)) {
					suffix += 1;
				}
				resolvedName = `${resolvedName} (${suffix})`;
			}
			if (resolvedName) {
				usedNames.add(resolvedName);
			}

			const isEncrypted = Boolean(item.encrypted && item.encryptedContent);
			const normalizedTags = item.tags
				? normalizeTagList(item.tags)
				: [];
			return {
				id: crypto.randomUUID(),
				fileName: resolvedName,
				content: isEncrypted ? "" : item.content,
				saved: true,
				pinned: Boolean(item.pinned),
				tags: normalizedTags.length > 0
					? normalizedTags
					: undefined,
				encrypted: isEncrypted ? true : undefined,
				encryptedContent: isEncrypted ? item.encryptedContent : undefined,
				createdAt: item.createdAt ?? Date.now(),
				updatedAt: item.updatedAt ?? null,
			};
		});

		const nextFiles = [
			...files,
			...created,
		];
		const firstCreatedId = created[0].id;
		const nextOpenedTabIds = openedTabIds.includes(firstCreatedId)
			? openedTabIds
			: [...openedTabIds, firstCreatedId];

		set({
			files: nextFiles,
			openedTabIds: nextOpenedTabIds,
			activeTabId: firstCreatedId,
		});

		await saveFileStorage({
			files: nextFiles,
			openedTabIds: nextOpenedTabIds,
			activeTabId: firstCreatedId,
		});

		return created;
	},

	flushPendingSave: async () => {
		await debounceSave.flush();
	},
}));

readLatestFiles = () => useFileStore.getState().files;
applySyncedCiphertexts = (updates) => {
	useFileStore.setState(state => ({
		files: state.files.map((existing) => {
			const nextCiphertext = updates.get(existing.id);
			return nextCiphertext !== undefined && nextCiphertext !== existing.encryptedContent
				? { ...existing, encryptedContent: nextCiphertext }
				: existing;
		}),
	}));
};

export function selectActiveTab(state: IFileStoreState): TFile | null {
	if (!state.activeTabId) {
		return null;
	}
	return state.files.find(f => f.id === state.activeTabId) ?? null;
}

export function selectOpenedTabs(state: Pick<IFileStoreState, "files" | "openedTabIds">): TFile[] {
	const byId = new Map(state.files.map(f => [f.id, f]));
	const result: TFile[] = [];
	for (const id of state.openedTabIds) {
		const file = byId.get(id);
		if (file) {
			result.push(file);
		}
	}
	return result;
}

async function hydrateFileStore() {
	try {
		if (!isTauri()) {
			const defFile = createEmptyFile();
			useFileStore.setState({
				activeTabId: defFile.id,
				files: [defFile],
				openedTabIds: [defFile.id],
			});
			return;
		}

		const [rawFiles, rawOpenedTabIds, rawActiveTabId, legacyOpenedTab, legacyActiveTab, rawTrashedFiles] = await Promise.all([
			tauriFileStore.get("files"),
			tauriFileStore.get("openedTabIds"),
			tauriFileStore.get("activeTabId"),
			tauriFileStore.get("openedTab"),
			tauriFileStore.get("activeTab"),
			tauriFileStore.get("trashedFiles"),
		]);

		const parsedTrash = z.array(trashedFileSchema).safeParse(rawTrashedFiles);
		if (parsedTrash.success) {
			const purged = purgeExpiredTrash(parsedTrash.data);
			useFileStore.setState({ trashedFiles: purged });
			if (purged.length !== parsedTrash.data.length) {
				await saveTrashedFilesStorage(purged);
			}
		}

		const migratedResult = rawFiles !== undefined
			? migrateFileStoreData({
					files: rawFiles,
					openedTabIds: rawOpenedTabIds,
					activeTabId: rawActiveTabId,
					openedTab: legacyOpenedTab,
					activeTab: legacyActiveTab,
				})
			: null;

		if (migratedResult) {
			useFileStore.setState(migratedResult.data);
			if (migratedResult.migrated) {
				await saveFileStorage(migratedResult.data);
				await Promise.all([
					tauriFileStore.delete("openedTab"),
					tauriFileStore.delete("activeTab"),
				]);
				await tauriFileStore.save();
			}
		}
		else {
			const defFile = createEmptyFile();
			const defaultStoreValue: TPersistedFileStore = {
				activeTabId: defFile.id,
				files: [defFile],
				openedTabIds: [defFile.id],
			};
			useFileStore.setState(defaultStoreValue);
			await saveFileStorage(defaultStoreValue);
		}
	}
	catch (error) {
		console.error("Failed to hydrate file store:", error);
		const defFile = createEmptyFile();
		useFileStore.setState({
			activeTabId: defFile.id,
			files: [defFile],
			openedTabIds: [defFile.id],
		});
	}
	finally {
		useFileStore.setState({ _hasHydrated: true });
	}
}

void hydrateFileStore();

if (typeof window !== "undefined") {
	window.addEventListener("beforeunload", () => {
		void debounceSave.flush();
	});

	if (isTauri()) {
		const win = getCurrentWindow();
		void win.onCloseRequested(async (event) => {
			if (win.label === "main" && useSettingStore.getState().closeToTray) {
				event.preventDefault();
			}
			try {
				await debounceSave.flush();
			}
			catch (error) {
				console.error("Failed to flush file store on close:", error);
			}
		});
	}
}
