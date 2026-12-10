import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { EditorContent, useEditor } from "@tiptap/react";
import { FileDiff, Lock, X } from "lucide-react";
import { useEffect, useRef } from "react";

import { useDiffStore } from "@/features/diff/store/diff.store";
import { extensions } from "@/features/editor/extensions/extensions";
import { useEditorStore } from "@/features/editor/store/editor.store";
import { extractPlainTextFromHtml, getFileDisplayName } from "@/features/notes/lib/file-display";
import { useFileStore } from "@/features/notes/store/file.store";
import { useSettingStore } from "@/features/settings/store/setting.store";
import { Button } from "@/shared/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";

// ----------------------------------------------------------------------

export default function SplitEditorPane() {
	const splitTabId = useEditorStore(state => state.splitTabId);
	const openSplit = useEditorStore(state => state.openSplit);
	const closeSplit = useEditorStore(state => state.closeSplit);
	const files = useFileStore(state => state.files);
	const activeTabId = useFileStore(state => state.activeTabId);
	const unlockedFileIds = useFileStore(state => state.unlockedFileIds);
	const updateFileContent = useFileStore(state => state.updateFileContent);
	const spellCheck = useSettingStore(state => state.spellCheck);

	const splitFile = splitTabId
		? files.find(f => f.id === splitTabId) ?? null
		: null;
	const activeFile = activeTabId
		? files.find(f => f.id === activeTabId) ?? null
		: null;
	const isLocked = Boolean(splitFile?.encrypted && !unlockedFileIds.includes(splitFile.id));

	const splitIdRef = useRef<string | null>(null);
	const isSyncingRef = useRef(false);

	const splitEditor = useEditor({
		extensions,
		content: splitFile && !isLocked
			? splitFile.content
			: "",
		editorProps: {
			attributes: {
				class: "min-h-full px-6 py-5 focus:outline-none [&_h1]:text-2xl [&_h2]:text-xl [&_h3]:text-lg",
			},
			handleClick: (_view, _pos, event) => {
				const target = event.target;
				if (!(target instanceof HTMLElement)) {
					return false;
				}
				const link = target.closest("a[href]");
				const href = link?.getAttribute("href");
				if (href && (event.ctrlKey || event.metaKey)) {
					event.preventDefault();
					if (isTauri()) {
						void openUrl(href).catch(() => {});
					}
					else {
						window.open(href, "_blank", "noopener,noreferrer");
					}
					return true;
				}
				return false;
			},
		},
		shouldRerenderOnTransaction: false,
		onUpdate: ({ editor: current }) => {
			if (isSyncingRef.current || !splitIdRef.current) {
				return;
			}
			updateFileContent(splitIdRef.current, current.getHTML());
		},
	});

	// Close split pane automatically if the target file was deleted
	useEffect(() => {
		if (splitTabId && !splitFile) {
			closeSplit();
		}
	}, [splitTabId, splitFile, closeSplit]);

	// Load content when switching which note is shown in the split pane
	useEffect(() => {
		if (!splitEditor || splitEditor.isDestroyed) {
			return;
		}
		splitIdRef.current = isLocked ? null : splitTabId;
		const nextHtml = splitFile && !isLocked
			? splitFile.content
			: "";
		if (splitEditor.getHTML() === nextHtml) {
			return;
		}
		isSyncingRef.current = true;
		try {
			splitEditor.commands.setContent(nextHtml, { emitUpdate: false });
		}
		finally {
			isSyncingRef.current = false;
		}
	}, [
		splitEditor,
		splitTabId,
		isLocked,
		splitFile?.content,
	]);

	if (!splitTabId || !splitFile) {
		return null;
	}

	const canCompareBoth = Boolean(
		activeFile
		&& (!activeFile.encrypted || unlockedFileIds.includes(activeFile.id))
		&& !isLocked,
	);

	return (
		<section className="flex min-h-0 min-w-0 flex-1 flex-col border-l bg-background">
			<div className="flex h-8 flex-shrink-0 items-center justify-between gap-2 border-b bg-sidebar/50 px-2.5">
				<div className="flex min-w-0 items-center gap-1.5">
					<span className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
						Split
					</span>
					<Select value={splitFile.id} onValueChange={id => openSplit(id)}>
						<SelectTrigger className="h-6 max-w-[200px] border-border/60 bg-background/80 text-xs">
							<SelectValue />
						</SelectTrigger>
						<SelectContent className="max-h-60">
							{files.map(f => (
								<SelectItem key={f.id} value={f.id} className="text-xs">
									{getFileDisplayName(f, 32)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>

				<div className="flex flex-shrink-0 items-center gap-1">
					{canCompareBoth && (
						<Button
							type="button"
							variant="ghost"
							size="sm"
							className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
							onClick={() => {
								if (!activeFile) {
									return;
								}
								useDiffStore.getState().openDiff({
									leftText: extractPlainTextFromHtml(activeFile.content),
									rightText: extractPlainTextFromHtml(splitFile.content),
									leftLabel: getFileDisplayName(activeFile, 30),
									rightLabel: getFileDisplayName(splitFile, 30),
								});
							}}
							title="Compare Left and Right notes in Diff Tool"
						>
							<FileDiff className="size-3.5" />
							<span>Diff Both</span>
						</Button>
					)}
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className="size-6 text-muted-foreground hover:text-foreground [&_svg]:size-3.5"
						onClick={closeSplit}
						title="Close Split View"
						aria-label="Close Split View"
					>
						<X />
					</Button>
				</div>
			</div>

			{isLocked
				? (
						<div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground">
							<Lock className="size-8 text-amber-500/80" />
							<p className="text-xs font-medium text-foreground">
								&ldquo;{getFileDisplayName(splitFile, 32)}&rdquo; is locked
							</p>
							<p className="text-[11px]">
								Open and unlock it in the primary pane to view it in Split View.
							</p>
						</div>
					)
				: (
						<div className="min-h-0 flex-1 overflow-y-auto" spellCheck={spellCheck}>
							<EditorContent editor={splitEditor} className="h-full" />
						</div>
					)}
		</section>
	);
}
