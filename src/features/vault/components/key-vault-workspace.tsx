import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import {
	Check,
	Copy,
	Download,
	Eye,
	EyeOff,
	FileKey2,
	Folder,
	FolderInput,
	FolderOpen,
	FolderPlus,
	KeyRound,
	Lock,
	LockOpen,
	Plus,
	Search,
	Settings2,
	ShieldCheck,
	Trash2,
	UploadCloud,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import type {
	VaultAuthMode,
	VaultFileEntry,
	VaultFilePreview,
	VaultFolder,
	VaultStatus,
} from "@/features/vault/types/vault.types";
import type { ExportImportFeedback } from "@/shared/types/shared.types";

import {
	changeVaultAuthMode,
	createVaultFolder,
	deleteVaultFile,
	deleteVaultFolder,
	exportDecryptedVaultFile,
	getVaultSnapshot,
	getVaultStatus,
	importVaultDirectory,
	importVaultFiles,
	importVaultPaths,
	lockVault,
	openVaultFileLocation,
	readVaultFilePreview,
	revealEncryptedVaultStorage,
	unlockVault,
} from "@/features/vault/api/vault.api";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

interface KeyVaultWorkspaceProps {
	active: boolean;
	onNotify?: (feedback: ExportImportFeedback) => void;
	onStatusChange?: (status: VaultStatus) => void;
}

function formatBytes(bytes: number): string {
	if (bytes < 1024) {
		return `${bytes} B`;
	}
	if (bytes < 1024 * 1024) {
		return `${(bytes / 1024).toFixed(1)} KB`;
	}
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function KeyVaultWorkspace({ active, onNotify, onStatusChange }: KeyVaultWorkspaceProps) {
	const [status, setStatus] = useState<VaultStatus | null>(null);
	const [folders, setFolders] = useState<VaultFolder[]>([]);
	const [files, setFiles] = useState<VaultFileEntry[]>([]);
	const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
	const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
	const [preview, setPreview] = useState<VaultFilePreview | null>(null);
	const [revealText, setRevealText] = useState(false);
	const [copied, setCopied] = useState(false);

	const [setupMode, setSetupMode] = useState<VaultAuthMode>("machine");
	const [passwordInput, setPasswordInput] = useState("");
	const [confirmInput, setConfirmInput] = useState("");
	const [searchQuery, setSearchQuery] = useState("");
	const [newFolderName, setNewFolderName] = useState("");
	const [creatingFolder, setCreatingFolder] = useState(false);

	const [showAuthSettings, setShowAuthSettings] = useState(false);
	const [nextAuthMode, setNextAuthMode] = useState<VaultAuthMode>("machine");
	const [nextPassword, setNextPassword] = useState("");

	const [isDragOver, setIsDragOver] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const updateStatus = useCallback((nextStatus: VaultStatus) => {
		setStatus(nextStatus);
		onStatusChange?.(nextStatus);
	}, [onStatusChange]);

	const refreshStatus = useCallback(async () => {
		try {
			const nextStatus = await getVaultStatus();
			updateStatus(nextStatus);
			if (nextStatus.unlocked) {
				const snap = await getVaultSnapshot();
				updateStatus(snap.status);
				setFolders(snap.folders);
				setFiles(snap.files);
			}
		}
		catch (err) {
			setError(err instanceof Error
				? err.message
				: String(err));
		}
	}, [updateStatus]);

	useEffect(() => {
		if (!active) {
			return;
		}
		setError(null);
		setPasswordInput("");
		setConfirmInput("");
		setShowAuthSettings(false);
		setCreatingFolder(false);
		setRevealText(false);
		void refreshStatus();
	}, [active, refreshStatus]);

	useEffect(() => {
		if (!active || !isTauri()) {
			setIsDragOver(false);
			return;
		}
		let unlisten: (() => void) | undefined;
		let disposed = false;

		void getCurrentWebview()
			.onDragDropEvent(async (event) => {
				if (disposed) {
					return;
				}
				if (event.payload.type === "enter" || event.payload.type === "over") {
					setIsDragOver(true);
				}
				else if (event.payload.type === "leave") {
					setIsDragOver(false);
				}
				else if (event.payload.type === "drop") {
					setIsDragOver(false);
					const paths = event.payload.paths;
					if (!paths || paths.length === 0) {
						return;
					}
					if (!status?.unlocked) {
						setError("Unlock Key Vault first before dropping files or folders.");
						return;
					}
					setBusy(true);
					setError(null);
					try {
						const snap = await importVaultPaths(paths, currentFolderId);
						updateStatus(snap.status);
						setFolders(snap.folders);
						setFiles(snap.files);
						onNotify?.({
							ok: true,
							message: `Encrypted and imported ${paths.length} dropped item${paths.length === 1
								? ""
								: "s"} into Key Vault.`,
						});
					}
					catch (err) {
						setError(err instanceof Error
							? err.message
							: String(err));
					}
					finally {
						setBusy(false);
					}
				}
			})
			.then((fn) => {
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
	}, [
		active,
		status?.unlocked,
		currentFolderId,
		onNotify,
		updateStatus,
	]);

	const selectedFile = useMemo(
		() => files.find(f => f.id === selectedFileId) ?? null,
		[files, selectedFileId],
	);

	useEffect(() => {
		if (!active || !status?.unlocked || !selectedFileId) {
			setPreview(null);
			setRevealText(false);
			return;
		}
		let cancelled = false;
		void readVaultFilePreview(selectedFileId)
			.then((res) => {
				if (!cancelled) {
					setPreview(res);
				}
			})
			.catch((err) => {
				if (!cancelled) {
					setPreview(null);
					setError(err instanceof Error
						? err.message
						: String(err));
				}
			});
		return () => {
			cancelled = true;
		};
	}, [active, status?.unlocked, selectedFileId]);

	const breadcrumbs = useMemo(() => {
		const map = new Map(folders.map(f => [f.id, f]));
		const chain: VaultFolder[] = [];
		let curr = currentFolderId;
		let guard = 0;
		while (curr && guard < 32) {
			guard += 1;
			const found = map.get(curr);
			if (!found) {
				break;
			}
			chain.unshift(found);
			curr = found.parentId ?? null;
		}
		return chain;
	}, [folders, currentFolderId]);

	const { visibleFolders, visibleFiles } = useMemo(() => {
		const q = searchQuery.trim().toLowerCase();
		if (q) {
			return {
				visibleFolders: folders.filter(f => f.name.toLowerCase().includes(q)),
				visibleFiles: files.filter(f => f.name.toLowerCase().includes(q)),
			};
		}
		return {
			visibleFolders: folders.filter(f => (f.parentId ?? null) === currentFolderId),
			visibleFiles: files.filter(f => (f.folderId ?? null) === currentFolderId),
		};
	}, [
		folders,
		files,
		currentFolderId,
		searchQuery,
	]);

	const handleUnlock = async () => {
		if (!status) {
			return;
		}
		setError(null);

		const isSetup = !status.initialized;
		const effectiveMode = isSetup
			? setupMode
			: status.authMode;
		if (effectiveMode === "custom") {
			if (!passwordInput) {
				setError("Enter a vault password.");
				return;
			}
			if (isSetup && passwordInput !== confirmInput) {
				setError("Passwords do not match.");
				return;
			}
		}

		setBusy(true);
		try {
			const snap = await unlockVault(effectiveMode === "custom"
				? passwordInput
				: null);
			updateStatus(snap.status);
			setFolders(snap.folders);
			setFiles(snap.files);
			setPasswordInput("");
			setConfirmInput("");
		}
		catch (err) {
			setError(err instanceof Error
				? err.message
				: String(err));
		}
		finally {
			setBusy(false);
		}
	};

	const handleLock = async () => {
		setBusy(true);
		setError(null);
		try {
			const next = await lockVault();
			updateStatus(next);
			setFolders([]);
			setFiles([]);
			setSelectedFileId(null);
			setCurrentFolderId(null);
			setPreview(null);
			setShowAuthSettings(false);
		}
		catch (err) {
			setError(err instanceof Error
				? err.message
				: String(err));
		}
		finally {
			setBusy(false);
		}
	};

	const handleCreateFolder = async () => {
		const trimmed = newFolderName.trim();
		if (!trimmed) {
			return;
		}
		setBusy(true);
		setError(null);
		try {
			const created = await createVaultFolder(trimmed, currentFolderId);
			setFolders(prev => [
				...prev,
				created,
			]);
			setNewFolderName("");
			setCreatingFolder(false);
		}
		catch (err) {
			setError(err instanceof Error
				? err.message
				: String(err));
		}
		finally {
			setBusy(false);
		}
	};

	const handleAddFiles = async () => {
		setError(null);
		const picked = await openDialog({
			multiple: true,
			title: "Select sensitive key or recovery files to encrypt",
		});
		if (!picked) {
			return;
		}
		const paths = Array.isArray(picked)
			? picked
			: [picked];
		if (paths.length === 0) {
			return;
		}
		setBusy(true);
		try {
			const added = await importVaultFiles(paths, currentFolderId);
			setFiles(prev => [
				...prev,
				...added,
			]);
			if (added[0]) {
				setSelectedFileId(added[0].id);
			}
			onNotify?.({
				ok: true,
				message: `Encrypted and stored ${added.length} file${added.length === 1
					? ""
					: "s"} in Key Vault.`,
			});
		}
		catch (err) {
			setError(err instanceof Error
				? err.message
				: String(err));
		}
		finally {
			setBusy(false);
		}
	};

	const handleImportFolder = async () => {
		setError(null);
		const picked = await openDialog({
			directory: true,
			multiple: false,
			title: "Select folder to encrypt and import into Key Vault",
		});
		if (!picked || Array.isArray(picked)) {
			return;
		}
		setBusy(true);
		try {
			const snap = await importVaultDirectory(picked, currentFolderId);
			updateStatus(snap.status);
			setFolders(snap.folders);
			setFiles(snap.files);
			onNotify?.({
				ok: true,
				message: "Folder encrypted and imported into Key Vault.",
			});
		}
		catch (err) {
			setError(err instanceof Error
				? err.message
				: String(err));
		}
		finally {
			setBusy(false);
		}
	};

	const handleOpenFileLocation = async (fileId: string | null = selectedFileId) => {
		setBusy(true);
		setError(null);
		try {
			await openVaultFileLocation(fileId, fileId
				? null
				: currentFolderId);
			const next = await getVaultStatus();
			updateStatus(next);
			onNotify?.({
				ok: true,
				message: "Opened unlocked file location. Lock Key Vault when done to wipe the temporary folder.",
			});
		}
		catch (err) {
			setError(err instanceof Error
				? err.message
				: String(err));
		}
		finally {
			setBusy(false);
		}
	};

	const handleSaveDecryptedCopy = async (file: VaultFileEntry) => {
		setError(null);
		const dest = await saveDialog({
			defaultPath: file.name,
			title: "Save decrypted copy",
		});
		if (!dest) {
			return;
		}
		setBusy(true);
		try {
			await exportDecryptedVaultFile(file.id, dest);
			onNotify?.({
				ok: true,
				message: `Saved decrypted copy of ${file.name}.`,
			});
		}
		catch (err) {
			setError(err instanceof Error
				? err.message
				: String(err));
		}
		finally {
			setBusy(false);
		}
	};

	const handleDeleteFile = async (file: VaultFileEntry) => {
		setBusy(true);
		setError(null);
		try {
			await deleteVaultFile(file.id);
			setFiles(prev => prev.filter(f => f.id !== file.id));
			if (selectedFileId === file.id) {
				setSelectedFileId(null);
				setPreview(null);
			}
		}
		catch (err) {
			setError(err instanceof Error
				? err.message
				: String(err));
		}
		finally {
			setBusy(false);
		}
	};

	const handleDeleteFolder = async (folder: VaultFolder) => {
		setBusy(true);
		setError(null);
		try {
			await deleteVaultFolder(folder.id);
			const snap = await getVaultSnapshot();
			updateStatus(snap.status);
			setFolders(snap.folders);
			setFiles(snap.files);
			if (currentFolderId === folder.id) {
				setCurrentFolderId(folder.parentId ?? null);
			}
		}
		catch (err) {
			setError(err instanceof Error
				? err.message
				: String(err));
		}
		finally {
			setBusy(false);
		}
	};

	const handleUpdateAuthMode = async () => {
		setError(null);
		if (nextAuthMode === "custom" && !nextPassword) {
			setError("Enter a new custom password.");
			return;
		}
		setBusy(true);
		try {
			const next = await changeVaultAuthMode(
				nextAuthMode,
				nextAuthMode === "custom"
					? nextPassword
					: null,
			);
			updateStatus(next);
			setNextPassword("");
			setShowAuthSettings(false);
			onNotify?.({
				ok: true,
				message:
					nextAuthMode === "machine"
						? "Key Vault updated to use Machine Lock."
						: "Key Vault custom password updated and files re-encrypted.",
			});
		}
		catch (err) {
			setError(err instanceof Error
				? err.message
				: String(err));
		}
		finally {
			setBusy(false);
		}
	};

	const handleCopyPreview = async () => {
		if (!preview?.content) {
			return;
		}
		await navigator.clipboard.writeText(preview.content);
		setCopied(true);
		setTimeout(setCopied, 1800, false);
	};

	return (
		<div
			className="relative flex min-h-0 flex-1 flex-col gap-3 overflow-hidden"
			onDragOver={e => e.preventDefault()}
			onDrop={e => e.preventDefault()}
		>
			{isDragOver && (
				<div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-emerald-500 bg-emerald-500/10 backdrop-blur-[1px]">
					<UploadCloud className="h-10 w-10 text-emerald-500" />
					<div className="text-sm font-semibold text-foreground">
						{status?.unlocked
							? "Drop files or folders to encrypt into Key Vault"
							: "Unlock Key Vault first to drop files or folders"}
					</div>
					<div className="text-xs text-muted-foreground">
						Folder structure will be preserved and encrypted with Argon2id + AES-256-GCM
					</div>
				</div>
			)}

			{error && (
				<div className="shrink-0 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
					{error}
				</div>
			)}

			{!status?.unlocked
				? (
						<div className="flex flex-1 items-center justify-center p-4">
							<div className="flex w-full max-w-md flex-col gap-4 rounded-xl border border-border bg-muted/20 p-6 shadow-sm">
								<div className="flex flex-col items-center gap-2 text-center">
									<div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
										<ShieldCheck className="h-6 w-6" />
									</div>
									<h2 className="text-sm font-semibold text-foreground">
										{status?.initialized
											? "Key Vault is Locked"
											: "Set Up Your Key Vault"}
									</h2>
									<p className="text-xs text-muted-foreground">
										{status?.initialized
											? `${status.fileCount} encrypted file(s) in ${status.folderCount} folder(s) • ${status.authMode === "machine"
												? "Machine Lock"
												: "Custom Password"}`
											: "Choose how you want to protect your encrypted keys and recovery files."}
									</p>
								</div>

								{!status?.initialized && (
									<div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
										<button
											type="button"
											onClick={() => setSetupMode("machine")}
											className={cn(
												"flex flex-col items-start gap-1 rounded-lg border p-3 text-left text-xs transition-colors",
												setupMode === "machine"
													? "border-primary bg-primary/10"
													: "border-border hover:bg-muted/50",
											)}
										>
											<span className="font-medium">Machine Lock (Default)</span>
											<span className="text-muted-foreground">
												Uses Windows Hello / PIN / lock password.
											</span>
										</button>
										<button
											type="button"
											onClick={() => setSetupMode("custom")}
											className={cn(
												"flex flex-col items-start gap-1 rounded-lg border p-3 text-left text-xs transition-colors",
												setupMode === "custom"
													? "border-primary bg-primary/10"
													: "border-border hover:bg-muted/50",
											)}
										>
											<span className="font-medium">Custom Password</span>
											<span className="text-muted-foreground">
												Portable across machines via backup.
											</span>
										</button>
									</div>
								)}

								{((status?.initialized && status.authMode === "custom")
									|| (!status?.initialized && setupMode === "custom")) && (
									<div className="flex flex-col gap-2">
										<Input
											type="password"
											placeholder={status?.initialized
												? "Enter Key Vault password"
												: "Create Key Vault password"}
											value={passwordInput}
											onChange={e => setPasswordInput(e.target.value)}
											onKeyDown={e => e.key === "Enter" && void handleUnlock()}
										/>
										{!status?.initialized && (
											<Input
												type="password"
												placeholder="Confirm Key Vault password"
												value={confirmInput}
												onChange={e => setConfirmInput(e.target.value)}
												onKeyDown={e => e.key === "Enter" && void handleUnlock()}
											/>
										)}
									</div>
								)}

								<Button className="w-full" onClick={() => void handleUnlock()} disabled={busy}>
									<LockOpen className="mr-1.5 h-4 w-4" />
									{status?.initialized
										? "Unlock Key Vault"
										: "Initialize & Unlock"}
								</Button>
							</div>
						</div>
					)
				: (
						<>
							<div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
								<div className="flex items-center gap-1 text-xs">
									<button
										type="button"
										className={cn(
											"rounded px-1.5 py-0.5 hover:bg-muted",
											currentFolderId === null && "font-semibold text-primary",
										)}
										onClick={() => setCurrentFolderId(null)}
									>
										Vault Root
									</button>
									{breadcrumbs.map(folder => (
										<span key={folder.id} className="flex items-center gap-1">
											<span className="text-muted-foreground">/</span>
											<button
												type="button"
												className={cn(
													"rounded px-1.5 py-0.5 hover:bg-muted",
													currentFolderId === folder.id && "font-semibold text-primary",
												)}
												onClick={() => setCurrentFolderId(folder.id)}
											>
												{folder.name}
											</button>
										</span>
									))}
								</div>

								<div className="flex flex-wrap items-center gap-1.5">
									<div className="relative">
										<Search className="pointer-events-none absolute top-2 left-2 h-3.5 w-3.5 text-muted-foreground" />
										<Input
											placeholder="Filter keys..."
											className="h-7 w-40 pl-7 text-xs"
											value={searchQuery}
											onChange={e => setSearchQuery(e.target.value)}
										/>
									</div>
									<Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setCreatingFolder(v => !v)}>
										<FolderPlus className="mr-1 h-3.5 w-3.5" />
										New Folder
									</Button>
									<Button size="sm" variant="outline" className="h-7 text-xs" onClick={handleImportFolder} disabled={busy}>
										<FolderInput className="mr-1 h-3.5 w-3.5" />
										Import Folder
									</Button>
									<Button size="sm" className="h-7 text-xs" onClick={handleAddFiles} disabled={busy}>
										<Plus className="mr-1 h-3.5 w-3.5" />
										Add Files
									</Button>
									<Button
										size="sm"
										variant="secondary"
										className="h-7 text-xs"
										onClick={() => void handleOpenFileLocation(null)}
										disabled={busy || files.length === 0}
										title="Decrypt current folder to a temporary session directory and open in Explorer"
									>
										<FolderOpen className="mr-1 h-3.5 w-3.5" />
										Open Location
									</Button>
									<Button
										size="sm"
										variant="outline"
										className="h-7 text-xs"
										onClick={() => {
											setNextAuthMode(status.authMode);
											setShowAuthSettings(v => !v);
										}}
									>
										<Settings2 className="mr-1 h-3.5 w-3.5" />
										{status.authMode === "machine"
											? "Machine Lock"
											: "Custom Password"}
									</Button>
									<Button size="sm" variant="destructive" className="h-7 text-xs" onClick={handleLock} disabled={busy}>
										<Lock className="mr-1 h-3.5 w-3.5" />
										Lock
									</Button>
								</div>
							</div>

							{status.hasUnlockedSession && (
								<div className="flex shrink-0 items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-600 dark:text-amber-400">
									<span>
										Decrypted files are temporarily open in Explorer. Lock Key Vault when done to wipe them.
									</span>
									<Button size="sm" variant="outline" className="h-7 text-xs" onClick={handleLock}>
										Lock & Wipe
									</Button>
								</div>
							)}

							{showAuthSettings && (
								<div className="flex shrink-0 flex-wrap items-center gap-2 rounded-md border border-border bg-muted/30 p-2.5 text-xs">
									<span className="font-medium">Unlock mode:</span>
									<Button
										size="sm"
										variant={nextAuthMode === "machine"
											? "default"
											: "outline"}
										className="h-7 text-xs"
										onClick={() => setNextAuthMode("machine")}
									>
										Machine Lock
									</Button>
									<Button
										size="sm"
										variant={nextAuthMode === "custom"
											? "default"
											: "outline"}
										className="h-7 text-xs"
										onClick={() => setNextAuthMode("custom")}
									>
										Custom Password
									</Button>
									{nextAuthMode === "custom" && (
										<Input
											type="password"
											placeholder="New custom password"
											className="h-7 w-48 text-xs"
											value={nextPassword}
											onChange={e => setNextPassword(e.target.value)}
										/>
									)}
									<Button size="sm" className="h-7 text-xs" onClick={handleUpdateAuthMode} disabled={busy}>
										Apply & Re-encrypt
									</Button>
								</div>
							)}

							{creatingFolder && (
								<div className="flex shrink-0 items-center gap-2">
									<Input
										placeholder="Folder name (e.g. SSH, AWS PEM, Recovery)"
										className="h-8 text-xs"
										value={newFolderName}
										onChange={e => setNewFolderName(e.target.value)}
										onKeyDown={e => e.key === "Enter" && void handleCreateFolder()}
									/>
									<Button size="sm" className="h-8 text-xs" onClick={handleCreateFolder} disabled={busy}>
										Create
									</Button>
								</div>
							)}

							<div className="grid min-h-[260px] flex-1 grid-cols-1 gap-3 overflow-hidden md:grid-cols-2">
								<div className="flex flex-col gap-1 overflow-y-auto rounded-md border border-border p-2">
									{visibleFolders.map(folder => (
										<div
											key={folder.id}
											className="group flex items-center justify-between rounded px-2 py-1.5 text-xs hover:bg-muted/60"
										>
											<button
												type="button"
												className="flex flex-1 items-center gap-2 text-left font-medium"
												onClick={() => {
													setCurrentFolderId(folder.id);
													setSearchQuery("");
												}}
											>
												<Folder className="h-4 w-4 text-amber-500" />
												<span className="truncate">{folder.name}</span>
											</button>
											<Button
												size="icon"
												variant="ghost"
												className="h-6 w-6 opacity-0 group-hover:opacity-100"
												onClick={() => void handleDeleteFolder(folder)}
												title="Delete folder and its encrypted files"
											>
												<Trash2 className="h-3.5 w-3.5 text-destructive" />
											</Button>
										</div>
									))}

									{visibleFiles.map(file => (
										<div
											key={file.id}
											className={cn(
												"group flex items-center justify-between rounded px-2 py-1.5 text-xs transition-colors",
												selectedFileId === file.id
													? "bg-primary/15 text-primary"
													: "hover:bg-muted/60",
											)}
										>
											<button
												type="button"
												className="flex min-w-0 flex-1 items-center gap-2 text-left"
												onClick={() => setSelectedFileId(file.id)}
											>
												<FileKey2 className="h-4 w-4 shrink-0 text-emerald-500" />
												<span className="truncate font-medium">{file.name}</span>
												<span className="shrink-0 text-[10px] text-muted-foreground">
													{formatBytes(file.sizeBytes)}
												</span>
											</button>
											<Button
												size="icon"
												variant="ghost"
												className="h-6 w-6 opacity-0 group-hover:opacity-100"
												onClick={() => void handleDeleteFile(file)}
												title="Delete encrypted file"
											>
												<Trash2 className="h-3.5 w-3.5 text-destructive" />
											</Button>
										</div>
									))}

									{visibleFolders.length === 0 && visibleFiles.length === 0 && (
										<div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center text-xs text-muted-foreground">
											<KeyRound className="h-8 w-8 opacity-40" />
											<p>No encrypted files here yet.</p>
											<p>Drag & drop files or folders here, or use Add Files / Import Folder.</p>
										</div>
									)}
								</div>

								<div className="flex flex-col gap-2 overflow-hidden rounded-md border border-border p-3">
									{selectedFile
										? (
												<>
													<div className="flex items-center justify-between gap-2 border-b border-border pb-2">
														<div className="min-w-0">
															<div className="truncate text-xs font-semibold">{selectedFile.name}</div>
															<div className="text-[11px] text-muted-foreground">
																{formatBytes(selectedFile.sizeBytes)} • Encrypted on disk
															</div>
														</div>
														<div className="flex items-center gap-1">
															<Button
																size="sm"
																variant="outline"
																className="h-7 text-xs"
																onClick={() => void handleOpenFileLocation(selectedFile.id)}
																disabled={busy}
															>
																<FolderOpen className="mr-1 h-3.5 w-3.5" />
																Open Location
															</Button>
															<Button
																size="sm"
																variant="outline"
																className="h-7 text-xs"
																onClick={() => void handleSaveDecryptedCopy(selectedFile)}
																disabled={busy}
															>
																<Download className="mr-1 h-3.5 w-3.5" />
																Save Copy
															</Button>
														</div>
													</div>

													{preview?.isText && preview.content !== null
														? (
																<div className="flex min-h-0 flex-1 flex-col gap-1.5">
																	<div className="flex items-center justify-between">
																		<span className="text-[11px] text-muted-foreground">Key / Text Preview</span>
																		<div className="flex items-center gap-1">
																			<Button
																				size="sm"
																				variant="ghost"
																				className="h-6 px-2 text-[11px]"
																				onClick={() => setRevealText(v => !v)}
																			>
																				{revealText
																					? <EyeOff className="mr-1 h-3 w-3" />
																					: <Eye className="mr-1 h-3 w-3" />}
																				{revealText
																					? "Hide"
																					: "Reveal"}
																			</Button>
																			<Button
																				size="sm"
																				variant="ghost"
																				className="h-6 px-2 text-[11px]"
																				onClick={() => void handleCopyPreview()}
																			>
																				{copied
																					? <Check className="mr-1 h-3 w-3 text-emerald-500" />
																					: <Copy className="mr-1 h-3 w-3" />}
																				{copied
																					? "Copied"
																					: "Copy"}
																			</Button>
																		</div>
																	</div>
																	<pre className="min-h-0 flex-1 overflow-auto rounded bg-muted/50 p-2.5 font-mono text-[11px] leading-relaxed break-all whitespace-pre-wrap">
																		{revealText
																			? preview.content
																			: "•".repeat(Math.min(preview.content.length, 240))}
																	</pre>
																</div>
															)
														: (
																<div className="flex flex-1 items-center justify-center text-center text-xs text-muted-foreground">
																	Binary file — use Open Location or Save Copy to access the decrypted file.
																</div>
															)}
												</>
											)
										: (
												<div className="flex flex-1 items-center justify-center text-center text-xs text-muted-foreground">
													Select a file to preview, copy, or open its decrypted location.
												</div>
											)}
								</div>
							</div>

							<div className="flex shrink-0 items-center justify-between gap-2 text-[11px] text-muted-foreground">
								<span className="truncate">Encrypted storage: {status.vaultPath}</span>
								<button
									type="button"
									className="shrink-0 underline hover:text-foreground"
									onClick={() => void revealEncryptedVaultStorage()}
								>
									Reveal Encrypted Storage
								</button>
							</div>
						</>
					)}
		</div>
	);
}
