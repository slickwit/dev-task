import { getVersion } from "@tauri-apps/api/app";
import { isTauri } from "@tauri-apps/api/core";
import { Code } from "lucide-react";
import { useEffect, useState } from "react";

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { formatShortcut } from "@/lib/tauri";

import packageJson from "../../../package.json";

interface AboutDialogProps {
	open: boolean;
	onClose: () => void;
}

const SHORTCUTS = [
	["Quick Search", "Mod+K"],
	["New Tab", "Mod+T"],
	["Close Tab", "Mod+W"],
	["Save File", "Mod+S"],
	["Save All", "Mod+Shift+S"],
	["Switch Tab 1–9", "Mod+1"],
	["Toggle Sidebar", "Mod+\\"],
] as const;

export default function AboutDialog({ open, onClose }: AboutDialogProps) {
	const [version, setVersion] = useState(packageJson.version);

	useEffect(() => {
		if (!open || !isTauri()) {
			return;
		}
		void getVersion().then(setVersion).catch(() => {});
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
			<DialogContent className="sm:max-w-[420px]">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-2">
						<Code className="size-5 text-primary" />
						<span>DevTask~</span>
						<span className="rounded bg-muted px-1.5 py-0.5 text-xs font-normal text-muted-foreground">
							v{version}
						</span>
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
