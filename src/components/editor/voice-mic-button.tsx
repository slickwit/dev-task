import { Loader2, Mic, Square, X } from "lucide-react";

import { useFileContext } from "@/components/providers/file-provider";
import { formatShortcut } from "@/lib/tauri";
import { cn } from "@/lib/utils";
import { useVoiceStore } from "@/store/voice.store";

// ----------------------------------------------------------------------

function formatElapsed(totalSeconds: number): string {
	const mins = Math.floor(totalSeconds / 60);
	const secs = totalSeconds % 60;
	return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function VoiceMicButton({ className }: { className?: string }) {
	const status = useVoiceStore(state => state.status);
	const elapsedSeconds = useVoiceStore(state => state.elapsedSeconds);
	const audioLevel = useVoiceStore(state => state.audioLevel);
	const progressLabel = useVoiceStore(state => state.progressLabel);
	const { toggleVoiceDictation, cancelVoiceDictation } = useFileContext();

	const shortcutHint = formatShortcut("Ctrl+Shift+M");

	if (status === "recording") {
		const ringScale = 1 + Math.min(0.85, audioLevel * 0.9);
		return (
			<div
				className={cn(
					"inline-flex items-center gap-1 rounded-full border border-destructive/40 bg-destructive/15 px-2 py-0.5 text-xs text-destructive shadow-xs backdrop-blur-xs",
					className,
				)}
			>
				<button
					type="button"
					onClick={() => void toggleVoiceDictation()}
					className="inline-flex items-center gap-1.5 font-medium hover:opacity-85"
					title={`Stop & transcribe (${shortcutHint})`}
					aria-label="Stop voice dictation and transcribe"
				>
					<span className="relative flex size-2.5 items-center justify-center">
						<span
							className="absolute inset-0 rounded-full bg-destructive/40 transition-transform duration-75"
							style={{ transform: `scale(${ringScale})` }}
						/>
						<span className="relative size-2 rounded-full bg-destructive" />
					</span>
					<span className="font-mono text-[11px] tabular-nums">
						{formatElapsed(elapsedSeconds)}
					</span>
					{progressLabel && (
						<span className="text-[10px] opacity-80">
							· {progressLabel}
						</span>
					)}
					<Square className="size-2.5 fill-current" />
				</button>
				<button
					type="button"
					onClick={() => void cancelVoiceDictation()}
					className="ml-0.5 rounded-full p-0.5 text-destructive/80 transition-colors hover:bg-destructive/20 hover:text-destructive"
					title="Cancel recording"
					aria-label="Cancel voice recording"
				>
					<X className="size-3" />
				</button>
			</div>
		);
	}

	if (status === "loading" || status === "transcribing") {
		return (
			<div
				className={cn(
					"inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary",
					className,
				)}
				aria-live="polite"
			>
				<Loader2 className="size-3 animate-spin" />
				<span>{progressLabel || "Transcribing..."}</span>
			</div>
		);
	}

	return (
		<button
			type="button"
			onClick={() => void toggleVoiceDictation()}
			className={cn(
				"inline-flex items-center gap-1 rounded-full border border-transparent px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:border-border/60 hover:bg-muted/60 hover:text-foreground",
				className,
			)}
			title={`Voice Dictation (${shortcutHint})`}
			aria-label="Start voice dictation"
		>
			<Mic className="size-3.5" />
			<span className="text-[11px]">Dictate</span>
		</button>
	);
}
