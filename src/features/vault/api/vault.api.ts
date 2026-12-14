import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

import type {
	DroppedVaultFile,
	NativeBackupImportResult,
	VaultAuthMode,
	VaultExportBundle,
	VaultExportProgress,
	VaultFileEntry,
	VaultFilePreview,
	VaultFolder,
	VaultSnapshot,
	VaultStatus,
} from "@/features/vault/types/vault.types";

function requireTauri(): void {
	if (!isTauri()) {
		throw new Error("Key Vault requires the native Tauri desktop runtime.");
	}
}

export async function openKeyVaultWindow(): Promise<void> {
	requireTauri();
	return invoke("vault_create_window");
}

export async function getVaultStatus(): Promise<VaultStatus> {
	if (!isTauri()) {
		return {
			initialized: false,
			unlocked: false,
			authMode: "machine",
			fileCount: 0,
			folderCount: 0,
			hasUnlockedSession: false,
			vaultPath: "",
		};
	}
	return invoke<VaultStatus>("vault_get_status");
}

export async function unlockVault(password?: string | null): Promise<VaultSnapshot> {
	requireTauri();
	return invoke<VaultSnapshot>("vault_unlock", {
		password: password && password.length > 0
			? password
			: null,
	});
}

export async function lockVault(): Promise<VaultStatus> {
	requireTauri();
	return invoke<VaultStatus>("vault_lock");
}

export async function verifyVaultAuth(password?: string | null): Promise<void> {
	requireTauri();
	return invoke("vault_verify_auth", {
		password: password && password.length > 0
			? password
			: null,
	});
}

export async function getVaultSnapshot(): Promise<VaultSnapshot> {
	requireTauri();
	return invoke<VaultSnapshot>("vault_get_snapshot");
}

export async function changeVaultAuthMode(
	newMode: VaultAuthMode,
	newPassword?: string | null,
): Promise<VaultStatus> {
	requireTauri();
	return invoke<VaultStatus>("vault_change_auth_mode", {
		newMode,
		newPassword: newPassword && newPassword.length > 0
			? newPassword
			: null,
	});
}

export async function createVaultFolder(
	name: string,
	parentId: string | null = null,
): Promise<VaultFolder> {
	requireTauri();
	return invoke<VaultFolder>("vault_create_folder", { name, parentId });
}

export async function renameVaultFolder(id: string, name: string): Promise<void> {
	requireTauri();
	return invoke("vault_rename_folder", { id, name });
}

export async function deleteVaultFolder(id: string): Promise<void> {
	requireTauri();
	return invoke("vault_delete_folder", { id });
}

export async function importVaultFiles(
	paths: string[],
	folderId: string | null = null,
): Promise<VaultFileEntry[]> {
	requireTauri();
	return invoke<VaultFileEntry[]>("vault_import_files", { paths, folderId });
}

export async function importVaultDirectory(
	dirPath: string,
	parentFolderId: string | null = null,
): Promise<VaultSnapshot> {
	requireTauri();
	return invoke<VaultSnapshot>("vault_import_directory", { dirPath, parentFolderId });
}

export async function importVaultPaths(
	paths: string[],
	parentFolderId: string | null = null,
): Promise<VaultSnapshot> {
	requireTauri();
	return invoke<VaultSnapshot>("vault_import_paths", { paths, parentFolderId });
}

export async function importDroppedVaultEntries(
	entries: DroppedVaultFile[],
	parentFolderId: string | null = null,
): Promise<VaultSnapshot> {
	requireTauri();
	return invoke<VaultSnapshot>("vault_import_dropped_entries", { entries, parentFolderId });
}

export async function beginDropUpload(): Promise<string> {
	requireTauri();
	return invoke<string>("vault_begin_drop_upload");
}

export async function appendDropChunk(uploadId: string, chunkBase64: string): Promise<void> {
	requireTauri();
	return invoke("vault_append_drop_chunk", { uploadId, chunkBase64 });
}

export async function finishDropUpload(
	uploadId: string,
	relativeFolder: string[],
	name: string,
	parentFolderId: string | null = null,
): Promise<VaultSnapshot> {
	requireTauri();
	return invoke<VaultSnapshot>("vault_finish_drop_upload", {
		uploadId,
		relativeFolder,
		name,
		parentFolderId,
	});
}

export async function abortDropUpload(uploadId: string): Promise<void> {
	requireTauri();
	return invoke("vault_abort_drop_upload", { uploadId });
}

export async function readVaultFilePreview(id: string): Promise<VaultFilePreview> {
	requireTauri();
	return invoke<VaultFilePreview>("vault_read_file_preview", { id });
}

export async function exportDecryptedVaultFile(id: string, destPath: string): Promise<void> {
	requireTauri();
	return invoke("vault_export_decrypted_file", { id, destPath });
}

export async function deleteVaultFile(id: string): Promise<void> {
	requireTauri();
	return invoke("vault_delete_file", { id });
}

export async function openVaultFileLocation(
	fileId: string | null = null,
	folderId: string | null = null,
): Promise<string> {
	requireTauri();
	return invoke<string>("vault_open_file_location", { fileId, folderId });
}

export async function revealEncryptedVaultStorage(): Promise<void> {
	requireTauri();
	return invoke("vault_reveal_encrypted_storage");
}

export async function exportVaultEncryptedBundle(): Promise<VaultExportBundle | null> {
	if (!isTauri()) {
		return null;
	}
	return invoke<VaultExportBundle | null>("vault_export_encrypted_bundle");
}

export async function writeWorkspaceBackupStreaming(
	targetPath: string,
	workspaceJson: string,
	includeKeyVault: boolean,
): Promise<number> {
	requireTauri();
	return invoke<number>("vault_write_workspace_backup", {
		targetPath,
		workspaceJson,
		includeKeyVault,
	});
}

export async function onVaultExportProgress(
	handler: (progress: VaultExportProgress) => void,
): Promise<() => void> {
	if (!isTauri()) {
		return () => {};
	}
	return listen<VaultExportProgress>("vault://export-progress", event => handler(event.payload));
}

export async function importWorkspaceBackupNative(
	sourcePath: string,
): Promise<NativeBackupImportResult> {
	requireTauri();
	return invoke<NativeBackupImportResult>("vault_import_workspace_backup", { sourcePath });
}

export async function onVaultImportProgress(
	handler: (progress: VaultExportProgress) => void,
): Promise<() => void> {
	if (!isTauri()) {
		return () => {};
	}
	return listen<VaultExportProgress>("vault://import-progress", event => handler(event.payload));
}

export async function importVaultEncryptedBundle(bundle: VaultExportBundle): Promise<VaultStatus> {
	requireTauri();
	return invoke<VaultStatus>("vault_import_encrypted_bundle", { bundle });
}
