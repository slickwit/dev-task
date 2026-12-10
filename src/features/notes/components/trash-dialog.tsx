import { File, Lock, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import type { ExportImportFeedback } from "@/features/notes/lib/export-import";

import { getFileDisplayName } from "@/features/notes/lib/file-display";
import { TRASH_RETENTION_DAYS, TRASH_RETENTION_MS, useFileStore } from "@/features/notes/store/file.store";
import { Button } from "@/shared/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/shared/ui/dialog";

// ----------------------------------------------------------------------

interface TrashDialogProps {
	open: boolean;
	onClose: () => void;
	onNotify: (feedback: ExportImportFeedback) => void;
}

function formatRelativeDeleted(deletedAt: number): string {
	const diffMs = Math.max(0, Date.now() - deletedAt);
	const mins = Math.floor(diffMs / 60_000);
	if (mins < 1) {
		return "just now";
	}
	if (mins < 60) {
		return `${mins}m ago`;
	}
	const hours = Math.floor(mins / 60);
	if (hours < 24) {
		return `${hours}h ago`;
	}
	const days = Math.floor(hours / 24);
	return `${days}d ago`;
}

function getDaysRemaining(deletedAt: number): number {
	const remainingMs = Math.max(0, deletedAt + TRASH_RETENTION_MS - Date.now());
	return Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}

export default function TrashDialog({ open, onClose, onNotify }: TrashDialogProps) {
	const trashedFiles = useFileStore(state => state.trashedFiles);
	const restoreFromTrash = useFileStore(state => state.restoreFromTrash);
	const permanentlyDeleteFromTrash = useFileStore(state => state.permanentlyDeleteFromTrash);
	const emptyTrash = useFileStore(state => state.emptyTrash);
	const [confirmEmpty, setConfirmEmpty] = useState(false);

	useEffect(() => {
		if (open) {
			setConfirmEmpty(false);
		}
	}, [open]);

	return (
		<Dialog
			open={open}
			onOpenChange={(isOpen) => {
				if (!isOpen) {
					onClose();
				}
			}}
		>
			<DialogContent className="overflow-hidden sm:max-w-[480px]">
				<DialogHeader>
					<div className="flex items-center gap-2.5">
						<div className="flex size-9 flex-shrink-0 items-center justify-center rounded-lg bg-destructive/15 text-destructive">
							<Trash2 className="size-4" />
						</div>
						<div className="min-w-0">
							<DialogTitle className="flex items-center gap-2 text-base">
								<span>Trash</span>
								{trashedFiles.length > 0 && (
									<span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
										{trashedFiles.length}
									</span>
								)}
							</DialogTitle>
							<DialogDescription className="text-xs">
								Deleted notes stay here for {TRASH_RETENTION_DAYS} days before automatic removal.
							</DialogDescription>
						</div>
					</div>
				</DialogHeader>

				{trashedFiles.length === 0
					? (
							<div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
								Trash is empty.
							</div>
						)
					: (
							<div className="max-h-64 space-y-1.5 overflow-y-auto pr-0.5">
								{trashedFiles.map((item) => {
									const displayName = getFileDisplayName(item, 42);
									const daysLeft = getDaysRemaining(item.deletedAt);
									return (
										<div
											key={item.id}
											className="flex items-center justify-between gap-2 rounded-md border bg-muted/15 px-2.5 py-2 text-xs"
										>
											<div className="flex min-w-0 flex-1 items-center gap-2">
												{item.encrypted
													? <Lock className="size-3.5 flex-shrink-0 text-amber-500" />
													: <File className="size-3.5 flex-shrink-0 text-muted-foreground" />}
												<div className="min-w-0 flex-1">
													<p className="truncate font-medium text-foreground">
														{displayName}
													</p>
													<p className="text-[11px] text-muted-foreground">
														Deleted {formatRelativeDeleted(item.deletedAt)} · {daysLeft}d left
													</p>
												</div>
											</div>
											<div className="flex flex-shrink-0 items-center gap-1">
												<Button
													type="button"
													variant="outline"
													size="sm"
													className="h-7 px-2 text-xs"
													onClick={async () => {
														await restoreFromTrash(item.id);
														onNotify({ ok: true, message: `Restored "${displayName}"` });
													}}
												>
													<RotateCcw className="size-3" />
													Restore
												</Button>
												<Button
													type="button"
													variant="ghost"
													size="icon"
													className="size-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive [&_svg]:size-3.5"
													title="Delete permanently"
													aria-label={`Permanently delete ${displayName}`}
													onClick={async () => {
														await permanentlyDeleteFromTrash(item.id);
														onNotify({ ok: true, message: `Permanently deleted "${displayName}"` });
													}}
												>
													<Trash2 />
												</Button>
											</div>
										</div>
									);
								})}
							</div>
						)}

				<DialogFooter className="flex-row items-center justify-between gap-2 pt-1 sm:justify-between">
					<div>
						{trashedFiles.length > 0 && (
							confirmEmpty
								? (
										<Button
											type="button"
											variant="destructive"
											size="sm"
											onClick={async () => {
												const count = trashedFiles.length;
												setConfirmEmpty(false);
												await emptyTrash();
												onNotify({
													ok: true,
													message: `Emptied Trash (${count} note${count === 1
														? ""
														: "s"} removed)`,
												});
											}}
										>
											Confirm Empty Trash
										</Button>
									)
								: (
										<Button
											type="button"
											variant="ghost"
											size="sm"
											className="text-destructive hover:bg-destructive/10 hover:text-destructive"
											onClick={() => setConfirmEmpty(true)}
										>
											<Trash2 className="size-3.5" />
											Empty Trash
										</Button>
									)
						)}
					</div>
					<Button type="button" variant="outline" size="sm" onClick={onClose}>
						Close
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
