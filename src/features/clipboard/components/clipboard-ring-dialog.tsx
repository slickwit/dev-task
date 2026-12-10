import {
	Braces,
	Check,
	ClipboardList,
	Copy,
	FilePlus,
	FileText,
	KeyRound,
	Link2,
	Pause,
	Play,
	Search,
	Trash2,
	X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import type { ClipboardEntry, ClipboardItemKind } from "@/features/clipboard/api/clipboard.api";
import type { ExportImportFeedback } from "@/features/notes/lib/export-import";

import {
	filterClipboardEntries,
	formatRelativeTime,
	transformClipboardItem,
} from "@/features/clipboard/lib/clipboard-detect";
import { useClipboardStore } from "@/features/clipboard/store/clipboard.store";
import { useEditorStore } from "@/features/editor/store/editor.store";
import { useFileStore } from "@/features/notes/store/file.store";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";

// ----------------------------------------------------------------------

const KIND_FILTERS: Array<{ id: ClipboardItemKind | "all"; label: string }> = [
	{ id: "all", label: "All" },
	{ id: "json", label: "JSON" },
	{ id: "jwt", label: "JWT" },
	{ id: "code", label: "Code" },
	{ id: "url", label: "URL" },
	{ id: "text", label: "Text" },
];

const KIND_BADGE_STYLES: Record<ClipboardItemKind, string> = {
	json: "border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
	jwt: "border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400",
	code: "border-blue-500/35 bg-blue-500/10 text-blue-600 dark:text-blue-400",
	url: "border-violet-500/35 bg-violet-500/10 text-violet-600 dark:text-violet-400",
	text: "border-border bg-muted text-muted-foreground",
};

function escapeHtml(raw: string): string {
	return raw
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;");
}

interface ClipboardRingDialogProps {
	onNotify: (feedback: ExportImportFeedback) => void;
}

export default function ClipboardRingDialog({ onNotify }: ClipboardRingDialogProps) {
	const open = useClipboardStore(state => state.open);
	const items = useClipboardStore(state => state.items);
	const paused = useClipboardStore(state => state.paused);
	const closeRing = useClipboardStore(state => state.closeRing);
	const togglePaused = useClipboardStore(state => state.togglePaused);
	const clearAll = useClipboardStore(state => state.clearAll);
	const removeItem = useClipboardStore(state => state.removeItem);
	const copyItem = useClipboardStore(state => state.copyItem);

	const [query, setQuery] = useState("");
	const [kindFilter, setKindFilter] = useState<ClipboardItemKind | "all">("all");
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [copiedId, setCopiedId] = useState<string | null>(null);
	const [showDecoded, setShowDecoded] = useState(false);

	const filtered = useMemo(
		() => filterClipboardEntries(items, query, kindFilter),
		[items, query, kindFilter],
	);

	const activeItem: ClipboardEntry | null = useMemo(() => {
		if (selectedId) {
			const found = filtered.find(i => i.id === selectedId);
			if (found) {
				return found;
			}
		}
		return filtered[0] ?? null;
	}, [filtered, selectedId]);

	const transformed = useMemo(
		() => (activeItem
			? transformClipboardItem(activeItem)
			: null),
		[activeItem],
	);

	useEffect(() => {
		setShowDecoded(false);
	}, [activeItem?.id]);

	useEffect(() => {
		if (!open) {
			setQuery("");
			setKindFilter("all");
			setSelectedId(null);
		}
	}, [open]);

	const activeDisplayText = showDecoded && transformed
		? transformed.output
		: activeItem?.text ?? "";

	const handleCopy = async (text: string, id: string) => {
		try {
			await copyItem(text);
			setCopiedId(id);
			setTimeout(setCopiedId, 1500, null);
			onNotify({ ok: true, message: "Copied to clipboard." });
		}
		catch {
			onNotify({ ok: false, message: "Failed to write to clipboard." });
		}
	};

	const handleInsertIntoNote = async (text: string, asCodeBlockLang?: string) => {
		const { activeTabId, files, unlockedFileIds, addFile } = useFileStore.getState();
		const activeFile = activeTabId
			? files.find(f => f.id === activeTabId) ?? null
			: null;
		const isLocked = Boolean(activeFile?.encrypted && !unlockedFileIds.includes(activeFile.id));
		const editor = useEditorStore.getState().editor;

		if (!activeFile || isLocked || !editor || editor.isDestroyed) {
			const html = asCodeBlockLang
				? `<pre><code class="language-${asCodeBlockLang}">${escapeHtml(text)}</code></pre>`
				: `<p>${escapeHtml(text).replace(/\n/g, "</p><p>")}</p>`;
			await addFile(undefined, html);
			closeRing();
			onNotify({ ok: true, message: "Created a new note from clipboard item." });
			return;
		}

		if (asCodeBlockLang) {
			editor
				.chain()
				.focus()
				.insertContent({
					type: "codeBlock",
					attrs: { language: asCodeBlockLang },
					content: [
						{ type: "text", text },
					],
				})
				.run();
		}
		else {
			editor.chain().focus().insertContent(text).run();
		}

		closeRing();
		onNotify({ ok: true, message: "Inserted clipboard item into note." });
	};

	const handleCreateNewNote = async (text: string, lang?: string) => {
		const html = lang
			? `<pre><code class="language-${lang}">${escapeHtml(text)}</code></pre>`
			: `<p>${escapeHtml(text).replace(/\n/g, "</p><p>")}</p>`;
		await useFileStore.getState().addFile(undefined, html);
		closeRing();
		onNotify({ ok: true, message: "Created new note from clipboard." });
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(nextOpen) => {
				if (!nextOpen) {
					closeRing();
				}
			}}
		>
			<DialogContent className="flex h-[540px] max-h-[calc(100vh-2rem)] flex-col overflow-hidden p-0 sm:max-w-[820px]">
				<DialogHeader className="flex-shrink-0 border-b px-5 py-3">
					<div className="flex items-center justify-between gap-2 pr-6">
						<div className="flex items-center gap-2.5">
							<div className="flex size-8 flex-shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
								<ClipboardList className="size-4" />
							</div>
							<div>
								<DialogTitle className="text-sm">Clipboard History Ring</DialogTitle>
								<DialogDescription className="text-xs">
									Last {items.length}/50 copied items with automatic JSON &amp; JWT detection.
								</DialogDescription>
							</div>
						</div>

						<div className="flex items-center gap-1.5">
							<Button
								type="button"
								variant={paused ? "secondary" : "outline"}
								size="sm"
								className="h-7 text-xs"
								onClick={() => void togglePaused()}
								title={paused ? "Resume clipboard watcher" : "Pause clipboard watcher"}
							>
								{paused
									? <Play className="size-3" />
									: <Pause className="size-3" />}
								{paused ? "Paused" : "Watching"}
							</Button>
							{items.length > 0 && (
								<Button
									type="button"
									variant="ghost"
									size="sm"
									className="h-7 text-xs text-muted-foreground hover:text-destructive"
									onClick={() => void clearAll()}
								>
									<Trash2 className="size-3" />
									Clear
								</Button>
							)}
						</div>
					</div>
				</DialogHeader>

				<div className="flex min-h-0 flex-1 divide-x overflow-hidden">
					{/* Left List */}
					<aside className="flex w-72 flex-shrink-0 flex-col bg-sidebar/40">
						<div className="space-y-2 border-b p-2.5">
							<div className="relative">
								<Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
								<Input
									value={query}
									onChange={e => setQuery(e.target.value)}
									placeholder="Search clipboard history..."
									className="h-7 pl-8 pr-7 text-xs"
									autoFocus
								/>
								{query && (
									<button
										type="button"
										onClick={() => setQuery("")}
										className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
										aria-label="Clear search"
									>
										<X className="size-3" />
									</button>
								)}
							</div>
							<div className="flex flex-wrap gap-1">
								{KIND_FILTERS.map(f => (
									<button
										key={f.id}
										type="button"
										onClick={() => setKindFilter(f.id)}
										className={cn(
											"rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors",
											kindFilter === f.id
												? "bg-primary text-primary-foreground"
												: "bg-muted/60 text-muted-foreground hover:text-foreground",
										)}
									>
										{f.label}
									</button>
								))}
							</div>
						</div>

						<div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
							{filtered.length === 0 && (
								<div className="px-3 py-10 text-center text-xs text-muted-foreground">
									{items.length === 0
										? "Copy text, JSON, or a JWT anywhere on your system to capture it here."
										: "No matching clipboard entries."}
								</div>
							)}

							{filtered.map((entry) => {
								const isSelected = activeItem?.id === entry.id;
								return (
									<div
										key={entry.id}
										onClick={() => setSelectedId(entry.id)}
										className={cn(
											"group flex cursor-pointer flex-col gap-1 rounded-md border px-2.5 py-2 transition-colors",
											isSelected
												? "border-primary/50 bg-primary/10"
												: "border-transparent hover:bg-muted/50",
										)}
									>
										<div className="flex items-center justify-between gap-2">
											<span
												className={cn(
													"rounded border px-1.5 py-0.2 font-mono text-[9px] uppercase",
													KIND_BADGE_STYLES[entry.kind],
												)}
											>
												{entry.kind}
											</span>
											<div className="flex items-center gap-1">
												<span className="text-[10px] text-muted-foreground">
													{formatRelativeTime(entry.copiedAt)}
												</span>
												<button
													type="button"
													onClick={(e) => {
														e.stopPropagation();
														void removeItem(entry.id);
													}}
													className="rounded p-0.5 text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
													title="Remove from history"
													aria-label="Remove clipboard item"
												>
													<X className="size-3" />
												</button>
											</div>
										</div>
										<p className="line-clamp-2 font-mono text-[11px] break-all text-foreground">
											{entry.preview}
										</p>
									</div>
								);
							})}
						</div>
					</aside>

					{/* Right Preview & Actions */}
					<div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-4">
						{activeItem
							? (
									<>
										<div className="flex flex-shrink-0 items-center justify-between gap-2">
											<div className="flex items-center gap-2 text-xs text-muted-foreground">
												<span
													className={cn(
														"rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase",
														KIND_BADGE_STYLES[activeItem.kind],
													)}
												>
													{activeItem.kind}
												</span>
												<span>{activeItem.charCount.toLocaleString()} chars</span>
												<span>·</span>
												<span>{formatRelativeTime(activeItem.copiedAt)}</span>
											</div>

											{transformed && (
												<Button
													type="button"
													size="sm"
													variant={showDecoded ? "default" : "outline"}
													className="h-7 text-xs"
													onClick={() => setShowDecoded(prev => !prev)}
												>
													{activeItem.kind === "jwt"
														? <KeyRound className="size-3.5" />
														: <Braces className="size-3.5" />}
													{showDecoded ? "Show Raw" : transformed.label}
												</Button>
											)}
										</div>

										<div className="mt-3 min-h-0 flex-1 overflow-auto rounded-md border bg-[#131722] p-3 font-mono text-xs leading-relaxed text-slate-100 dark:bg-sidebar">
											<pre className="whitespace-pre-wrap break-all">
												<code>{activeDisplayText}</code>
											</pre>
										</div>

										<div className="mt-3 flex flex-shrink-0 flex-wrap items-center justify-between gap-2 border-t pt-3">
											<Button
												type="button"
												variant="ghost"
												size="sm"
												className="h-7 text-xs"
												onClick={() =>
													void handleCreateNewNote(
														activeDisplayText,
														showDecoded && transformed
															? transformed.language
															: activeItem.kind === "json" || activeItem.kind === "code"
																? activeItem.kind === "json"
																	? "json"
																	: "ts"
																: undefined,
													)}
											>
												<FilePlus className="size-3.5" />
												New Note
											</Button>

											<div className="flex items-center gap-2">
												{activeItem.kind === "url" && (
													<Button
														type="button"
														variant="outline"
														size="sm"
														className="h-7 text-xs"
														onClick={() => void handleInsertIntoNote(activeItem.text)}
													>
														<Link2 className="size-3.5" />
														Insert URL
													</Button>
												)}
												<Button
													type="button"
													variant="outline"
													size="sm"
													className="h-7 text-xs"
													onClick={() =>
														void handleInsertIntoNote(
															activeDisplayText,
															showDecoded && transformed
																? transformed.language
																: activeItem.kind === "json" || activeItem.kind === "code"
																	? activeItem.kind === "json"
																		? "json"
																		: "ts"
																	: undefined,
														)}
												>
													<FileText className="size-3.5" />
													Insert into Note
												</Button>
												<Button
													type="button"
													size="sm"
													className="h-7 text-xs"
													onClick={() => void handleCopy(activeDisplayText, activeItem.id)}
												>
													{copiedId === activeItem.id
														? <Check className="size-3.5" />
														: <Copy className="size-3.5" />}
													{copiedId === activeItem.id
														? "Copied"
														: "Copy"}
												</Button>
											</div>
										</div>
									</>
								)
							: (
									<div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground">
										<ClipboardList className="size-8 opacity-35" />
										<p className="text-xs">Select a clipboard entry to inspect, decode, or insert it.</p>
									</div>
								)}
					</div>
				</div>
			</DialogContent>
		</Dialog>
	);
}
