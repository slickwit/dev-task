import { FileText, HardDriveDownload, Save } from "lucide-react";
import { useEffect, useState } from "react";

import type { TFile } from "@/features/notes/store/file.store";

import { getFileDisplayName } from "@/features/notes/lib/file-display";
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

// ----------------------------------------------------------------------

interface CloseUnsavedTabDialogProps {
	files: TFile[];
	mode: "single" | "all";
	onCancel: () => void;
	onSaveAndClose: (dontShowAgain: boolean) => Promise<void> | void;
	onCloseWithoutSaving: (dontShowAgain: boolean) => Promise<void> | void;
}

export default function CloseUnsavedTabDialog({
	files,
	mode,
	onCancel,
	onSaveAndClose,
	onCloseWithoutSaving,
}: CloseUnsavedTabDialogProps) {
	const [dontShowAgain, setDontShowAgain] = useState(false);
	const isOpen = files.length > 0;
	const isMultiple = mode === "all" && files.length > 1;
	const singleFile = files[0] ?? null;

	useEffect(() => {
		if (isOpen) {
			setDontShowAgain(false);
		}
	}, [isOpen]);

	const singleDisplayName = singleFile
		? getFileDisplayName(singleFile, 28)
		: "";

	return (
		<Dialog
			open={isOpen}
			onOpenChange={(open) => {
				if (!open) {
					onCancel();
				}
			}}
		>
			<DialogContent className="overflow-hidden sm:max-w-[440px]">
				<DialogHeader className="min-w-0 space-y-3 pr-6">
					<div className="flex min-w-0 items-center gap-3">
						<div className="flex size-10 flex-shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
							<HardDriveDownload className="size-5" />
						</div>
						<div className="min-w-0 flex-1 overflow-hidden">
							<DialogTitle
								className="block truncate text-base"
								title={isMultiple
									? `Close all tabs (${files.length} unsaved)?`
									: singleDisplayName}
							>
								{isMultiple
									? "Close All Tabs?"
									: `Close “${singleDisplayName}”?`}
							</DialogTitle>
							<DialogDescription className="mt-0.5 text-xs">
								{isMultiple
									? `${files.length} open tabs have unsaved changes.`
									: "This tab has unsaved changes."}
							</DialogDescription>
						</div>
					</div>
				</DialogHeader>

				{isMultiple && (
					<div className="max-h-32 space-y-1 overflow-y-auto rounded-md border bg-muted/20 p-2">
						{files.map(file => (
							<div
								key={file.id}
								className="flex items-center gap-2 text-xs text-foreground"
							>
								<FileText className="size-3.5 flex-shrink-0 text-muted-foreground" />
								<span className="min-w-0 flex-1 truncate">
									{getFileDisplayName(file, 42)}
								</span>
							</div>
						))}
					</div>
				)}

				<div className="rounded-md border bg-muted/40 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
					<span className="font-medium text-foreground">
						{isMultiple
							? "Don’t worry, they will be cached!"
							: "Don’t worry, it will be cached!"}
					</span>{" "}
					{isMultiple
						? "Your latest edits are automatically stored locally and will still be there when you reopen these notes from the sidebar."
						: "Your latest edits are automatically stored locally and will still be there when you reopen this note from the sidebar."}
				</div>

				<label
					htmlFor="dont-show-close-unsaved"
					className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground select-none hover:text-foreground"
				>
					<Checkbox
						id="dont-show-close-unsaved"
						checked={dontShowAgain}
						onCheckedChange={checked => setDontShowAgain(checked === true)}
					/>
					<span>Don&apos;t show this again</span>
				</label>

				<DialogFooter className="gap-2 sm:gap-2">
					<Button
						type="button"
						variant="ghost"
						size="sm"
						onClick={onCancel}
					>
						Cancel
					</Button>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => void onCloseWithoutSaving(dontShowAgain)}
					>
						Don&apos;t Save
					</Button>
					<Button
						type="button"
						size="sm"
						onClick={() => void onSaveAndClose(dontShowAgain)}
					>
						<Save className="size-3.5" />
						{isMultiple ? "Save All & Close" : "Save & Close"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
