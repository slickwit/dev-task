import { Loader2, Mic } from "lucide-react";

import type { VoiceInitDialogProps } from "@/features/voice/types/voice.types";

import { useVoiceStore } from "@/features/voice/store/voice.store";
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

export default function VoiceInitDialog({ onCancel }: Pick<VoiceInitDialogProps, "onCancel">) {
	const initModal = useVoiceStore(state => state.initModal);

	return (
		<Dialog
			open={initModal.open}
			onOpenChange={(nextOpen) => {
				if (!nextOpen) {
					onCancel();
				}
			}}
		>
			<DialogContent className="sm:max-w-[420px]">
				<DialogHeader>
					<div className="flex items-center gap-2.5">
						<div className="flex size-9 flex-shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
							<Mic className="size-4" />
						</div>
						<div className="min-w-0">
							<DialogTitle className="text-sm">Initializing Local Speech Model</DialogTitle>
							<DialogDescription className="text-xs">
								Preparing <span className="font-medium text-foreground">{initModal.modelLabel}</span> for offline dictation. Recording will start automatically once ready.
							</DialogDescription>
						</div>
					</div>
				</DialogHeader>

				<div className="space-y-2 py-2">
					<div className="flex items-center justify-between gap-2 text-xs">
						<span className="flex min-w-0 items-center gap-1.5 truncate text-muted-foreground">
							<Loader2 className="size-3.5 flex-shrink-0 animate-spin text-primary" />
							<span className="truncate">{initModal.statusText}</span>
						</span>
						{typeof initModal.percent === "number" && (
							<span className="flex-shrink-0 font-mono text-[11px] font-medium tabular-nums text-foreground">
								{initModal.percent}%
							</span>
						)}
					</div>

					<div className="h-2 w-full overflow-hidden rounded-full bg-muted">
						<div
							className={initModal.percent === null
								? "h-full w-1/3 animate-pulse rounded-full bg-primary"
								: "h-full rounded-full bg-primary transition-all duration-150"}
							style={initModal.percent !== null
								? { width: `${Math.max(4, initModal.percent)}%` }
								: undefined}
						/>
					</div>

					<p className="text-[11px] text-muted-foreground">
						First-time setup downloads and caches the quantized GGML model locally (~57 MB for Base.en). Future sessions start instantly offline.
					</p>
				</div>

				<DialogFooter className="flex-row justify-end">
					<Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={onCancel}>
						Cancel
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
