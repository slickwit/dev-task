import { Loader2, Mic } from "lucide-react";

import { useFileContext } from "@/features/notes/providers/file-provider";
import { displayShortcut } from "@/features/settings/lib/shortcuts";
import { useSettingStore } from "@/features/settings/store/setting.store";
import { useVoiceStore } from "@/features/voice/store/voice.store";
import { cn } from "@/shared/lib/utils";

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
	const voiceShortcut = useSettingStore(state => state.shortcuts.globalVoiceDictation);
	const { toggleVoiceDictation } = useFileContext();

	const shortcutHint = displayShortcut(voiceShortcut);

	if (status === "recording") {
		const level = Math.max(0, Math.min(1, audioLevel));
		const glowBlur = Math.round(6 + level * 18);
		const glowSpread = Math.round(1 + level * 6);
		const haloScale = 1 + level * 0.55;
		const haloOpacity = 0.22 + level * 0.55;

		return (
			<button
				type="button"
				onClick={() => void toggleVoiceDictation()}
				className={cn(
					"inline-flex items-center gap-2 rounded-full border border-primary/35 bg-primary/10 px-2.5 py-0.5 text-xs text-primary transition-colors hover:bg-primary/15",
					className,
				)}
				title={shortcutHint
					? `Stop voice dictation (${shortcutHint})`
					: "Stop voice dictation"}
				aria-label="Stop voice dictation"
			>
				<span className="relative flex size-4 items-center justify-center">
					<span
						className="pointer-events-none absolute inset-0 rounded-full bg-primary/35 transition-transform duration-75"
						style={{
							transform: `scale(${haloScale})`,
							opacity: haloOpacity,
							boxShadow: `0 0 ${glowBlur}px ${glowSpread}px color-mix(in srgb, var(--primary) ${Math.round(30 + level * 55)}%, transparent)`,
						}}
					/>
					<Mic className="relative size-3.5 text-primary" />
				</span>
				<span className="font-mono text-[11px] font-medium tabular-nums">
					{formatElapsed(elapsedSeconds)}
				</span>
				{progressLabel && (
					<span className="text-[10px] opacity-80">
						· {progressLabel}
					</span>
				)}
			</button>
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
			title={shortcutHint
				? `Voice Dictation (${shortcutHint})`
				: "Voice Dictation"}
			aria-label="Start voice dictation"
		>
			<Mic className="size-3.5" />
			<span className="text-[11px]">Dictate</span>
		</button>
	);
}
