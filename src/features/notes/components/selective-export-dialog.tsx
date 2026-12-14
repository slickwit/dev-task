import {
	ChevronDown,
	ChevronRight,
	Download,
	File,
	FileCode2,
	FileJson2,
	Loader2,
	Lock,
	LockOpen,
	Pin,
	Search,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import type { VaultExportProgress } from "@/features/vault/types/vault.types";
import type { ExportImportFeedback } from "@/shared/types/shared.types";

import { exportSelectedAsJson, exportSelectedAsMarkdown } from "@/features/notes/lib/export-import";
import { getFileDisplayName } from "@/features/notes/lib/file-display";
import { useFileStore } from "@/features/notes/store/file.store";
import { useTodoStore } from "@/features/todos/store/todo.store";
import { getVaultStatus, onVaultExportProgress } from "@/features/vault/api/vault.api";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";

// ----------------------------------------------------------------------

type ExportFormat = "json" | "md";

interface SelectiveExportDialogProps {
	open: boolean;
	onClose: () => void;
	onNotify: (feedback: ExportImportFeedback) => void;
}

export default function SelectiveExportDialog({
	open,
	onClose,
	onNotify,
}: SelectiveExportDialogProps) {
	const files = useFileStore(state => state.files);
	const unlockedFileIds = useFileStore(state => state.unlockedFileIds);
	const todos = useTodoStore(state => state.todos);

	const [format, setFormat] = useState<ExportFormat>("json");
	const [filter, setFilter] = useState("");
	const [selectedFileIds, setSelectedFileIds] = useState<Set<string>>(new Set());
	const [selectedTodoIndices, setSelectedTodoIndices] = useState<Set<number>>(new Set());
	const [todosExpanded, setTodosExpanded] = useState(false);
	const [includeKeyVault, setIncludeKeyVault] = useState(true);
	const [vaultFileCount, setVaultFileCount] = useState(0);
	const [exporting, setExporting] = useState(false);
	const [exportProgress, setExportProgress] = useState<VaultExportProgress | null>(null);

	const validTodoEntries = useMemo(
		() => todos
			.map((item, index) => ({ item, index }))
			.filter(entry => entry.item.todo.trim().length > 0),
		[todos],
	);

	// Reset selections whenever the dialog opens
	useEffect(() => {
		if (!open) {
			return;
		}
		setFormat("json");
		setFilter("");
		setTodosExpanded(false);
		setExporting(false);
		setExportProgress(null);
		setSelectedFileIds(new Set(files.map(f => f.id)));
		setSelectedTodoIndices(new Set(validTodoEntries.map(e => e.index)));
		void getVaultStatus()
			.then((status) => {
				setVaultFileCount(status.fileCount);
				setIncludeKeyVault(status.fileCount > 0);
			})
			.catch(() => {
				setVaultFileCount(0);
				setIncludeKeyVault(false);
			});
	}, [open, files, validTodoEntries]);

	const unlockedSet = useMemo(() => new Set(unlockedFileIds), [unlockedFileIds]);

	const isFileLockedForFormat = (fileId: string, isEncrypted?: boolean) =>
		format === "md" && Boolean(isEncrypted && !unlockedSet.has(fileId));

	const sortedFiles = useMemo(() => {
		const pinned = files.filter(f => f.pinned);
		const regular = files.filter(f => !f.pinned);
		return [
			...pinned,
			...regular,
		];
	}, [files]);

	const filteredFiles = useMemo(() => {
		const q = filter.trim().toLowerCase();
		if (!q) {
			return sortedFiles;
		}
		return sortedFiles.filter(f =>
			getFileDisplayName(f, 50).toLowerCase().includes(q),
		);
	}, [sortedFiles, filter]);

	const hasPinned = useMemo(() => files.some(f => f.pinned), [files]);

	const selectableFiles = useMemo(
		() => files.filter(f => !isFileLockedForFormat(f.id, f.encrypted)),
		[files, format, unlockedSet],
	);

	const effectiveSelectedFiles = useMemo(
		() => selectableFiles.filter(f => selectedFileIds.has(f.id)),
		[selectableFiles, selectedFileIds],
	);

	const effectiveSelectedTodos = useMemo(
		() => validTodoEntries
			.filter(entry => selectedTodoIndices.has(entry.index))
			.map(entry => entry.item),
		[validTodoEntries, selectedTodoIndices],
	);

	const allTodosSelected = validTodoEntries.length > 0
		&& effectiveSelectedTodos.length === validTodoEntries.length;

	const toggleFile = (id: string) => {
		setSelectedFileIds((prev) => {
			const next = new Set(prev);
			if (next.has(id)) {
				next.delete(id);
			}
			else {
				next.add(id);
			}
			return next;
		});
	};

	const toggleTodo = (index: number) => {
		setSelectedTodoIndices((prev) => {
			const next = new Set(prev);
			if (next.has(index)) {
				next.delete(index);
			}
			else {
				next.add(index);
			}
			return next;
		});
	};

	const toggleAllTodos = (checked: boolean) => {
		setSelectedTodoIndices(
			checked
				? new Set(validTodoEntries.map(e => e.index))
				: new Set(),
		);
	};

	const handleExport = async () => {
		if (exporting) {
			return;
		}
		setExporting(true);
		setExportProgress(null);
		const unlisten = await onVaultExportProgress((progress) => {
			setExportProgress(progress);
		});
		try {
			const feedback = format === "json"
				? await exportSelectedAsJson(
						effectiveSelectedFiles,
						effectiveSelectedTodos,
						includeKeyVault && vaultFileCount > 0,
					)
				: await exportSelectedAsMarkdown(effectiveSelectedFiles, effectiveSelectedTodos);

			onNotify(feedback);
			if (feedback.ok) {
				onClose();
			}
		}
		finally {
			unlisten();
			setExporting(false);
			setExportProgress(null);
		}
	};

	const canExport = effectiveSelectedFiles.length > 0
		|| effectiveSelectedTodos.length > 0
		|| (format === "json" && includeKeyVault && vaultFileCount > 0);

	return (
		<Dialog
			open={open}
			onOpenChange={(isOpen) => {
				if (!isOpen && !exporting) {
					onClose();
				}
			}}
		>
			<DialogContent className="overflow-hidden sm:max-w-[480px]">
				<DialogHeader>
					<DialogTitle className="text-base">Export Selected Notes &amp; Todos</DialogTitle>
					<DialogDescription className="text-xs">
						Choose the format and pick exactly which notes and todos to include.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-3">
					{/* Format selector */}
					<div className="grid grid-cols-2 gap-2">
						<button
							type="button"
							onClick={() => setFormat("json")}
							className={cn(
								"flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors",
								format === "json"
									? "border-primary bg-primary/10"
									: "bg-muted/20 hover:bg-muted/40",
							)}
						>
							<FileJson2 className={cn("mt-0.5 size-4 flex-shrink-0", format === "json"
								? "text-primary"
								: "text-muted-foreground")}
							/>
							<div className="min-w-0">
								<p className="text-xs font-semibold text-foreground">JSON Backup (.json)</p>
								<p className="text-[11px] text-muted-foreground">
									Re-importable; keeps encrypted notes locked
								</p>
							</div>
						</button>
						<button
							type="button"
							onClick={() => setFormat("md")}
							className={cn(
								"flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors",
								format === "md"
									? "border-primary bg-primary/10"
									: "bg-muted/20 hover:bg-muted/40",
							)}
						>
							<FileCode2 className={cn("mt-0.5 size-4 flex-shrink-0", format === "md"
								? "text-primary"
								: "text-muted-foreground")}
							/>
							<div className="min-w-0">
								<p className="text-xs font-semibold text-foreground">Markdown (.md)</p>
								<p className="text-[11px] text-muted-foreground">
									Clean readable document for sharing
								</p>
							</div>
						</button>
					</div>

					{/* Notes selection */}
					<div className="space-y-1.5">
						<div className="flex items-center justify-between gap-2">
							<span className="text-xs font-semibold text-foreground">
								Notes ({effectiveSelectedFiles.length}/{selectableFiles.length})
							</span>
							<div className="flex items-center gap-2 text-[11px]">
								<button
									type="button"
									className="text-primary hover:underline"
									onClick={() => setSelectedFileIds(new Set(selectableFiles.map(f => f.id)))}
								>
									All
								</button>
								{hasPinned && (
									<button
										type="button"
										className="text-primary hover:underline"
										onClick={() =>
											setSelectedFileIds(new Set(selectableFiles.filter(f => f.pinned).map(f => f.id)))}
									>
										Pinned
									</button>
								)}
								<button
									type="button"
									className="text-muted-foreground hover:text-foreground hover:underline"
									onClick={() => setSelectedFileIds(new Set())}
								>
									None
								</button>
							</div>
						</div>

						{files.length > 5 && (
							<div className="relative">
								<Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
								<Input
									value={filter}
									onChange={e => setFilter(e.target.value)}
									placeholder="Filter notes…"
									className="h-7 pl-8 text-xs"
								/>
							</div>
						)}

						<div className="max-h-44 overflow-y-auto rounded-md border bg-muted/15 p-1">
							{filteredFiles.length === 0
								? (
										<p className="py-4 text-center text-xs text-muted-foreground">
											No matching notes.
										</p>
									)
								: filteredFiles.map((file) => {
										const locked = isFileLockedForFormat(file.id, file.encrypted);
										const checked = !locked && selectedFileIds.has(file.id);
										const displayName = getFileDisplayName(file, 44);
										return (
											<label
												key={file.id}
												className={cn(
													"flex items-center gap-2 rounded px-2 py-1.5 text-xs transition-colors",
													locked
														? "cursor-not-allowed opacity-50"
														: "cursor-pointer hover:bg-accent/60",
												)}
											>
												<Checkbox
													checked={checked}
													disabled={locked}
													onCheckedChange={() => {
														if (!locked) {
															toggleFile(file.id);
														}
													}}
												/>
												{file.encrypted
													? unlockedSet.has(file.id)
														? <LockOpen className="size-3.5 flex-shrink-0 text-emerald-500" />
														: <Lock className="size-3.5 flex-shrink-0 text-amber-500" />
													: file.pinned
														? <Pin className="size-3.5 flex-shrink-0 text-primary" />
														: <File className="size-3.5 flex-shrink-0 text-muted-foreground" />}
												<span className={cn("min-w-0 flex-1 truncate", !file.fileName && "italic")}>
													{displayName}
												</span>
												{locked && (
													<span className="flex-shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-600 dark:text-amber-400">
														Unlock for .md
													</span>
												)}
											</label>
										);
									})}
						</div>
					</div>

					{/* Todos selection */}
					<div className="rounded-md border bg-muted/15">
						<div className="flex items-center justify-between px-2.5 py-2">
							<label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
								<Checkbox
									checked={allTodosSelected}
									disabled={validTodoEntries.length === 0}
									onCheckedChange={checked => toggleAllTodos(Boolean(checked))}
								/>
								<span>
									Include Todo List ({effectiveSelectedTodos.length}/{validTodoEntries.length})
								</span>
							</label>
							{validTodoEntries.length > 0 && (
								<button
									type="button"
									onClick={() => setTodosExpanded(prev => !prev)}
									className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
								>
									<span>{todosExpanded ? "Hide" : "Choose"}</span>
									{todosExpanded
										? <ChevronDown className="size-3.5" />
										: <ChevronRight className="size-3.5" />}
								</button>
							)}
						</div>

						{todosExpanded && validTodoEntries.length > 0 && (
							<div className="max-h-28 space-y-0.5 overflow-y-auto border-t p-1">
								{validTodoEntries.map(({ item, index }) => (
									<label
										key={`${index}-${item.todo}`}
										className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-accent/60"
									>
										<Checkbox
											checked={selectedTodoIndices.has(index)}
											onCheckedChange={() => toggleTodo(index)}
										/>
										<span className={cn("min-w-0 flex-1 truncate", item.completed && "line-through opacity-60")}>
											{item.todo}
										</span>
									</label>
								))}
							</div>
						)}
					</div>

					{format === "json" && (
						<div className="rounded-md border bg-muted/15 px-2.5 py-2">
							<label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-medium text-foreground">
								<span className="flex items-center gap-2">
									<Checkbox
										checked={includeKeyVault && vaultFileCount > 0}
										disabled={vaultFileCount === 0}
										onCheckedChange={checked => setIncludeKeyVault(Boolean(checked))}
									/>
									<span>
										Include Encrypted Key Vault ({vaultFileCount} file{vaultFileCount === 1
											? ""
											: "s"})
									</span>
								</span>
								<span className="text-[10px] font-normal text-muted-foreground">
									Streamed in Rust
								</span>
							</label>
						</div>
					)}

					{exporting && (
						<div className="space-y-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs">
							<div className="flex items-center justify-between gap-2 text-emerald-700 dark:text-emerald-300">
								<span className="flex min-w-0 items-center gap-2">
									<Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
									<span className="truncate">
										{exportProgress?.fileName
											? `Packing ${exportProgress.current} / ${exportProgress.total}: ${exportProgress.fileName}`
											: "Writing backup file…"}
									</span>
								</span>
								{exportProgress && exportProgress.total > 0 && (
									<span className="shrink-0 font-mono text-[11px]">
										{Math.min(100, Math.round((exportProgress.current / exportProgress.total) * 100))}%
									</span>
								)}
							</div>
							{exportProgress && exportProgress.total > 0 && (
								<div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-500/20">
									<div
										className="h-full bg-emerald-500 transition-all duration-150"
										style={{
											width: `${Math.min(100, Math.round((exportProgress.current / exportProgress.total) * 100))}%`,
										}}
									/>
								</div>
							)}
						</div>
					)}
				</div>

				<DialogFooter className="flex-row items-center justify-between gap-2 pt-1 sm:justify-between">
					<span className="text-[11px] text-muted-foreground">
						{effectiveSelectedFiles.length} note{effectiveSelectedFiles.length === 1
							? ""
							: "s"}
						{effectiveSelectedTodos.length > 0
							? `, ${effectiveSelectedTodos.length} todo${effectiveSelectedTodos.length === 1
								? ""
								: "s"}`
							: ""}
					</span>
					<div className="flex items-center gap-2">
						<Button
							type="button"
							variant="ghost"
							size="sm"
							onClick={onClose}
							disabled={exporting}
						>
							Cancel
						</Button>
						<Button
							type="button"
							size="sm"
							disabled={!canExport || exporting}
							onClick={() => void handleExport()}
						>
							<Download className="size-3.5" />
							{exporting
								? "Exporting…"
								: format === "json"
									? "Export .json"
									: "Export .md"}
						</Button>
					</div>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
