import { Code } from "lucide-react";

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { formatShortcut } from "@/lib/tauri";

interface AboutDialogProps {
	open: boolean;
	onClose: () => void;
}

const SHORTCUTS = [
	["New Tab", "Mod+T"],
	["Close Tab", "Mod+W"],
	["Save File", "Mod+S"],
	["Save All", "Mod+Shift+S"],
	["Switch Tab 1–9", "Mod+1"],
	["Toggle Sidebar", "Mod+\\"],
] as const;

export default function AboutDialog({ open, onClose }: AboutDialogProps) {
	return (
		<Dialog
			open={open}
			onOpenChange={(isOpen) => {
				if (!isOpen) {
					onClose();
				}
			}}
		>
			<DialogContent className="sm:max-w-[420px]">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-2">
						<Code className="size-5 text-primary" />
						<span>DevTask~</span>
					</DialogTitle>
					<DialogDescription>
						Desktop scratchpad for developer notes, code snippets, and quick todos.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-3 text-xs text-muted-foreground">
					<p>
						Built with Tauri v2, React, TipTap, and Rust. Notes auto-save locally so your work stays ready between sessions.
					</p>
					<div className="rounded-md border p-3">
						<p className="mb-2 font-medium text-foreground">Keyboard Shortcuts</p>
						<div className="grid grid-cols-2 gap-y-1.5">
							{SHORTCUTS.map(([label, keys]) => (
								<div key={label} className="contents">
									<span>{label}</span>
									<span className="text-right font-mono text-foreground">{formatShortcut(keys)}</span>
								</div>
							))}
						</div>
					</div>
				</div>
			</DialogContent>
		</Dialog>
	);
}
