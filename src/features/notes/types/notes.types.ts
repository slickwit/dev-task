import type { EditorEvents } from "@tiptap/core";
import type * as React from "react";
import type { infer as ZodInfer } from "zod";

import type { workspaceBackupSchema } from "@/features/notes/lib/export-import";
import type { fileSchema, persistedFileStoreSchema, trashedFileSchema } from "@/features/notes/store/file.store";
import type { TVoiceMode } from "@/features/voice/types/voice.types";
import type { ExportImportFeedback } from "@/shared/types/shared.types";

export type TFile = ZodInfer<typeof fileSchema>;
export type TTrashedFile = ZodInfer<typeof trashedFileSchema>;
export type TPersistedFileStore = ZodInfer<typeof persistedFileStoreSchema>;
export type TWorkspaceBackup = ZodInfer<typeof workspaceBackupSchema>;

export interface IFileStoreState extends TPersistedFileStore {
	trashedFiles: TTrashedFile[];
	unlockedFileIds: string[];
	_hasHydrated: boolean;
}

export interface IFileStoreActions {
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

export interface FileSearchResult {
	file: TFile;
	displayName: string;
	snippet: string;
	score: number;
}

export interface IFileContext {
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

export interface CloseUnsavedTabDialogProps {
	files: TFile[];
	mode: "single" | "all";
	onCancel: () => void;
	onSaveAndClose: (dontShowAgain: boolean) => Promise<void> | void;
	onCloseWithoutSaving: (dontShowAgain: boolean) => Promise<void> | void;
}

export interface EncryptNoteDialogProps {
	file: TFile | null;
	onClose: () => void;
	onSuccess: (message: string) => void;
}

export interface ManageTagsDialogProps {
	file: TFile | null;
	onClose: () => void;
}

export interface TrashDialogProps {
	open: boolean;
	onClose: () => void;
	onNotify: (feedback: ExportImportFeedback) => void;
}

export interface NewUpdateFileProps {
	open: boolean;
	onClose: () => void;
	id?: string;
	name?: string | null;
}

export interface CommandPaletteProps {
	open: boolean;
	onClose: () => void;
	onOpenQuickAddTodo: () => void;
	onToggleToolbar: () => void;
	onOpenEncryptDialog: (id?: string) => void;
	onOpenSelectiveExport: () => void;
	onNotify: (feedback: ExportImportFeedback) => void;
}

export interface PaletteItem {
	id: string;
	kind: "file" | "command";
	title: string;
	subtitle?: string;
	shortcut?: string;
	icon: React.ReactNode;
	isUntitled?: boolean;
	onSelect: () => unknown;
}

export type ExportFormat = "json" | "md";

export interface SelectiveExportDialogProps {
	open: boolean;
	onClose: () => void;
	onNotify: (feedback: ExportImportFeedback) => void;
}
