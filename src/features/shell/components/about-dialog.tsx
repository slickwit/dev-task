import { getVersion } from "@tauri-apps/api/app";
import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Code, ExternalLink, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";

import { formatShortcut } from "@/shared/lib/tauri";
import { Button } from "@/shared/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/shared/ui/dialog";

import packageJson from "../../../../package.json";

interface AboutDialogProps {
	open: boolean;
	onClose: () => void;
}

const SHORTCUT_GROUPS = [
	{
		label: "Navigation & Tabs",
		items: [
			["Summon / Hide App (Global)", "Ctrl+Shift+Space"],
			["Quick Search & Commands", "Mod+K"],
			["Settings", "Mod+,"],
			["Find in Note", "Mod+F"],
			["Find & Replace", "Mod+H"],
			["Slash Commands (in editor)", "/"],
			["New Tab", "Mod+T"],
			["Close Tab", "Mod+W"],
			["Next Tab", "Ctrl+Tab"],
			["Previous Tab", "Ctrl+Shift+Tab"],
			["Switch Tab 1–9", "Mod+1"],
			["Toggle Sidebar", "Mod+\\"],
		],
	},
	{
		label: "Notes, Todos & Backup",
		items: [
			["Pin / Unpin Note", "Mod+Shift+P"],
			["Edit Note Tags", "Mod+Shift+G"],
			["Encrypt / Lock Note", "Mod+Shift+L"],
			["Quick Add Todo", "Mod+Shift+T"],
			["Save / Save All", "Mod+S"],
			["Import Note (.md / .txt)", "Mod+O"],
			["Export Note (.md)", "Mod+Shift+E"],
			["Export Selected (.md / .json)", "Mod+Shift+B"],
			["Import / Export Backup", "Mod+Alt+O"],
		],
	},
] as const;

const TECH_STACK = [
	"Tauri v2",
	"React 19",
	"TipTap v3",
	"Tailwind v4",
	"Rust",
] as const;

export default function AboutDialog({ open, onClose }: AboutDialogProps) {
	const [version, setVersion] = useState(packageJson.version);

	useEffect(() => {
		if (!open || !isTauri()) {
			return;
		}
		void getVersion().then(setVersion).catch(() => {});
	}, [open]);

	const openExternal = async (url: string) => {
		try {
			if (isTauri()) {
				await openUrl(url);
			}
			else {
				window.open(url, "_blank", "noopener,noreferrer");
			}
		}
		catch (error) {
			console.error("Failed to open link:", error);
		}
	};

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
				<DialogHeader className="space-y-3">
					<div className="flex items-center gap-3">
						<div className="flex size-11 flex-shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
							<Code className="size-6" />
						</div>
						<div className="min-w-0">
							<DialogTitle className="flex items-center gap-2 text-lg">
								<span>DevTask~</span>
								<span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
									v{version}
								</span>
							</DialogTitle>
							<DialogDescription className="mt-0.5 text-xs">
								Local-first desktop scratchpad for developer notes, code snippets, and todos.
							</DialogDescription>
						</div>
					</div>
				</DialogHeader>

				<div className="space-y-3 text-xs text-muted-foreground">
					<div className="flex flex-wrap items-center gap-1.5">
						{TECH_STACK.map(tech => (
							<span
								key={tech}
								className="rounded-md border bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-foreground"
							>
								{tech}
							</span>
						))}
					</div>

					<div className="max-h-56 space-y-3 overflow-y-auto rounded-md border bg-muted/20 p-3">
						{SHORTCUT_GROUPS.map(group => (
							<div key={group.label}>
								<p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-foreground uppercase">
									<Sparkles className="size-3 text-primary" />
									{group.label}
								</p>
								<div className="grid grid-cols-2 gap-y-1">
									{group.items.map(([label, keys]) => (
										<div key={label} className="contents">
											<span>{label}</span>
											<span className="text-right font-mono text-foreground">
												{formatShortcut(keys)}
											</span>
										</div>
									))}
								</div>
							</div>
						))}
					</div>

					<div className="flex items-center justify-between border-t pt-3">
						<span className="text-[11px]">
							Created by <span className="font-medium text-foreground">Kenneth Ryan Dy</span>
						</span>
						<div className="flex items-center gap-1.5">
							<Button
								type="button"
								variant="outline"
								size="sm"
								className="h-7 px-2.5 text-xs"
								onClick={() => void openExternal("https://github.com/slickwit/dev-task")}
							>
								GitHub
								<ExternalLink className="size-3" />
							</Button>
							<Button
								type="button"
								variant="outline"
								size="sm"
								className="h-7 px-2.5 text-xs"
								onClick={() => void openExternal("https://github.com/slickwit/dev-task/releases")}
							>
								Releases
								<ExternalLink className="size-3" />
							</Button>
						</div>
					</div>
				</div>
			</DialogContent>
		</Dialog>
	);
}
