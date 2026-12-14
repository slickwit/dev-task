import { z } from "zod";

export const vaultAuthModeSchema = z.enum(["machine", "custom"]);

export type VaultAuthMode = z.infer<typeof vaultAuthModeSchema>;

export const vaultFolderSchema = z.object({
	id: z.string(),
	name: z.string(),
	parentId: z.string().nullable().optional(),
	createdAt: z.number(),
});

export type VaultFolder = z.infer<typeof vaultFolderSchema>;

export const vaultFileEntrySchema = z.object({
	id: z.string(),
	name: z.string(),
	folderId: z.string().nullable().optional(),
	sizeBytes: z.number(),
	extension: z.string(),
	createdAt: z.number(),
	updatedAt: z.number(),
});

export type VaultFileEntry = z.infer<typeof vaultFileEntrySchema>;

export const vaultIndexSchema = z.object({
	version: z.number(),
	authMode: vaultAuthModeSchema,
	verifier: z.string().nullable().optional(),
	folders: z.array(vaultFolderSchema),
	files: z.array(vaultFileEntrySchema),
});

export const vaultExportBundleSchema = z.object({
	index: vaultIndexSchema,
	blobs: z.record(z.string(), z.string()),
});

export type VaultExportBundle = z.infer<typeof vaultExportBundleSchema>;

export interface VaultStatus {
	initialized: boolean;
	unlocked: boolean;
	authMode: VaultAuthMode;
	fileCount: number;
	folderCount: number;
	hasUnlockedSession: boolean;
	vaultPath: string;
}

export interface VaultSnapshot {
	status: VaultStatus;
	folders: VaultFolder[];
	files: VaultFileEntry[];
}

export interface VaultFilePreview {
	isText: boolean;
	content: string | null;
}

export interface DroppedVaultFile {
	relativeFolder: string[];
	name: string;
	contentBase64: string;
}

export interface VaultExportProgress {
	current: number;
	total: number;
	stage: string;
	fileName: string | null;
}

export interface NativeBackupImportResult {
	workspaceJson: string;
	importedVaultFiles: number;
}
