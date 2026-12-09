import { HardDriveDownload, Save } from "lucide-react";
import { useEffect, useState } from "react";

import type { TFile } from "@/store/file.store";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { getFileDisplayName } from "@/lib/file-display";

// ----------------------------------------------------------------------

interface CloseUnsavedTabDialogProps {
	file: TFile | null;
	onCancel: () => void;
	onSaveAndClose: (dontShowAgain: boolean) => Promise<void> | void;
	onCloseWithoutSaving: (dontShowAgain: boolean) => Promise<void> | void;
}

export default function CloseUnsavedTabDialog({
	file,
	onCancel,
	onSaveAndClose,
	onCloseWithoutSaving,
}: CloseUnsavedTabDialogProps) {
	const [dontShowAgain, setDontShowAgain] = useState(false);

	useEffect(() => {
		if (file) {
			setDontShowAgain(false);
		}
	}, [file]);

	const displayName = file
		? getFileDisplayName(file, 28)
		: "";

	return (
		<Dialog
			open={Boolean(file)}
			onOpenChange={(isOpen) => {
				if (!isOpen) {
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
							<DialogTitle className="block truncate text-base" title={displayName}>
								Close &ldquo;{displayName}&rdquo;?
							</DialogTitle>
							<DialogDescription className="mt-0.5 text-xs">
								This tab has unsaved changes.
							</DialogDescription>
						</div>
					</div>
				</DialogHeader>

				<div className="rounded-md border bg-muted/40 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
					<span className="font-medium text-foreground">Don&apos;t worry, it will be cached!</span>{" "}
					Your latest edits are automatically stored locally and will still be there when you reopen this note from the sidebar.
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
						Save &amp; Close
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
