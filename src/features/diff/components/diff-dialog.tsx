import {
	AlertTriangle,
	ArrowLeftRight,
	CheckCircle2,
	Columns2,
	Eraser,
	FileDiff,
	List,
	PanelTop,
} from "lucide-react";
import { useMemo, useState } from "react";

import type { InlineToken } from "@/features/diff/types/diff.types";

import { computeLineDiff, normalizeForDiff } from "@/features/diff/lib/diff-engine";
import { useDiffStore } from "@/features/diff/store/diff.store";
import { extractPlainTextFromHtml, getFileDisplayName } from "@/features/notes/lib/file-display";
import { useFileStore } from "@/features/notes/store/file.store";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/shared/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";

// ----------------------------------------------------------------------

function renderTokens(tokens: InlineToken[] | undefined, fallbackText: string, side: "left" | "right") {
	if (!tokens || tokens.length === 0) {
		return fallbackText || "\u00A0";
	}
	return tokens.map((tok, idx) => {
		const isHighlight = (side === "left" && tok.type === "remove") || (side === "right" && tok.type === "add");
		return (
			<span
				key={idx}
				className={cn(
					isHighlight && (side === "left"
						? "rounded-[2px] bg-red-500/30 text-red-950 dark:bg-red-500/35 dark:text-red-100"
						: "rounded-[2px] bg-emerald-500/30 text-emerald-950 dark:bg-emerald-500/35 dark:text-emerald-100"),
				)}
			>
				{tok.text}
			</span>
		);
	});
}

export default function DiffDialog() {
	const open = useDiffStore(state => state.open);
	const leftText = useDiffStore(state => state.leftText);
	const rightText = useDiffStore(state => state.rightText);
	const leftLabel = useDiffStore(state => state.leftLabel);
	const rightLabel = useDiffStore(state => state.rightLabel);
	const mode = useDiffStore(state => state.mode);
	const viewMode = useDiffStore(state => state.viewMode);
	const sortJsonKeys = useDiffStore(state => state.sortJsonKeys);
	const ignoreWhitespace = useDiffStore(state => state.ignoreWhitespace);

	const closeDiff = useDiffStore(state => state.closeDiff);
	const setLeftText = useDiffStore(state => state.setLeftText);
	const setRightText = useDiffStore(state => state.setRightText);
	const setLeftLabel = useDiffStore(state => state.setLeftLabel);
	const setRightLabel = useDiffStore(state => state.setRightLabel);
	const setMode = useDiffStore(state => state.setMode);
	const setViewMode = useDiffStore(state => state.setViewMode);
	const setSortJsonKeys = useDiffStore(state => state.setSortJsonKeys);
	const setIgnoreWhitespace = useDiffStore(state => state.setIgnoreWhitespace);
	const swapSides = useDiffStore(state => state.swapSides);
	const clearSides = useDiffStore(state => state.clearSides);

	const files = useFileStore(state => state.files);
	const unlockedFileIds = useFileStore(state => state.unlockedFileIds);
	const [showInputs, setShowInputs] = useState(true);

	const availableNotes = useMemo(
		() => files.filter(f => !f.encrypted || unlockedFileIds.includes(f.id)),
		[files, unlockedFileIds],
	);

	const normalizedLeft = useMemo(
		() => normalizeForDiff(leftText, { mode, sortJsonKeys, ignoreWhitespace }),
		[
			leftText,
			mode,
			sortJsonKeys,
			ignoreWhitespace,
		],
	);

	const normalizedRight = useMemo(
		() => normalizeForDiff(rightText, { mode, sortJsonKeys, ignoreWhitespace }),
		[
			rightText,
			mode,
			sortJsonKeys,
			ignoreWhitespace,
		],
	);

	const diff = useMemo(
		() => computeLineDiff(normalizedLeft.text, normalizedRight.text),
		[normalizedLeft.text, normalizedRight.text],
	);

	const loadNoteIntoSide = (side: "left" | "right", fileId: string) => {
		const target = availableNotes.find(f => f.id === fileId);
		if (!target) {
			return;
		}
		const plain = extractPlainTextFromHtml(target.content);
		const label = getFileDisplayName(target, 32);
		if (side === "left") {
			setLeftText(plain);
			setLeftLabel(label);
		}
		else {
			setRightText(plain);
			setRightLabel(label);
		}
	};

	const hasAnyText = leftText.length > 0 || rightText.length > 0;
	const isIdentical = hasAnyText && diff.stats.added === 0 && diff.stats.removed === 0;

	return (
		<Dialog
			open={open}
			onOpenChange={(nextOpen) => {
				if (!nextOpen) {
					closeDiff();
				}
			}}
		>
			<DialogContent className="flex h-[85vh] max-h-[calc(100vh-2rem)] flex-col overflow-hidden p-0 sm:max-w-[960px]">
				<DialogHeader className="flex-shrink-0 border-b px-5 py-3">
					<div className="flex flex-wrap items-center justify-between gap-2 pr-6">
						<div className="flex items-center gap-2.5">
							<div className="flex size-8 flex-shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
								<FileDiff className="size-4" />
							</div>
							<div>
								<DialogTitle className="text-sm">Offline Text &amp; JSON Diff</DialogTitle>
								<DialogDescription className="text-xs">
									Compare JSON payloads, .env configs, code blocks, or notes 100% locally.
								</DialogDescription>
							</div>
						</div>

						{/* Toolbar Controls */}
						<div className="flex flex-wrap items-center gap-1.5">
							<div className="flex items-center rounded-md border bg-muted/30 p-0.5 text-[11px]">
								<button
									type="button"
									onClick={() => setMode("text")}
									className={cn(
										"rounded px-2 py-0.5 font-medium transition-colors",
										mode === "text"
											? "bg-background text-foreground shadow-xs"
											: "text-muted-foreground hover:text-foreground",
									)}
								>
									Text
								</button>
								<button
									type="button"
									onClick={() => setMode("json")}
									className={cn(
										"rounded px-2 py-0.5 font-medium transition-colors",
										mode === "json"
											? "bg-background text-foreground shadow-xs"
											: "text-muted-foreground hover:text-foreground",
									)}
								>
									JSON
								</button>
							</div>

							<div className="flex items-center rounded-md border bg-muted/30 p-0.5 text-[11px]">
								<button
									type="button"
									onClick={() => setViewMode("split")}
									className={cn(
										"inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition-colors",
										viewMode === "split"
											? "bg-background text-foreground shadow-xs"
											: "text-muted-foreground hover:text-foreground",
									)}
								>
									<Columns2 className="size-3" />
									Split
								</button>
								<button
									type="button"
									onClick={() => setViewMode("unified")}
									className={cn(
										"inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition-colors",
										viewMode === "unified"
											? "bg-background text-foreground shadow-xs"
											: "text-muted-foreground hover:text-foreground",
									)}
								>
									<List className="size-3" />
									Unified
								</button>
							</div>

							<Button
								type="button"
								variant="outline"
								size="sm"
								className="h-7 px-2 text-xs"
								onClick={() => setShowInputs(prev => !prev)}
								title={showInputs ? "Collapse input editors" : "Show input editors"}
							>
								<PanelTop className="size-3.5" />
								{showInputs ? "Hide Inputs" : "Edit Inputs"}
							</Button>
							<Button
								type="button"
								variant="outline"
								size="sm"
								className="h-7 px-2 text-xs"
								onClick={swapSides}
								title="Swap left and right"
							>
								<ArrowLeftRight className="size-3.5" />
							</Button>
							<Button
								type="button"
								variant="ghost"
								size="sm"
								className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
								onClick={clearSides}
								title="Clear both sides"
							>
								<Eraser className="size-3.5" />
							</Button>
						</div>
					</div>
				</DialogHeader>

				{/* Options & Stats Strip */}
				<div className="flex flex-shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-muted/20 px-5 py-1.5 text-[11px]">
					<div className="flex items-center gap-4">
						{mode === "json" && (
							<label className="flex cursor-pointer items-center gap-1.5 text-muted-foreground hover:text-foreground">
								<Checkbox
									checked={sortJsonKeys}
									onCheckedChange={c => setSortJsonKeys(Boolean(c))}
								/>
								<span>Sort JSON Keys</span>
							</label>
						)}
						<label className="flex cursor-pointer items-center gap-1.5 text-muted-foreground hover:text-foreground">
							<Checkbox
								checked={ignoreWhitespace}
								onCheckedChange={c => setIgnoreWhitespace(Boolean(c))}
							/>
							<span>Ignore Whitespace</span>
						</label>
					</div>

					<div className="flex items-center gap-3 font-mono">
						{isIdentical
							? (
									<span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
										<CheckCircle2 className="size-3.5" />
										Identical
									</span>
								)
							: (
									<>
										<span className="text-emerald-600 dark:text-emerald-400">+{diff.stats.added} added</span>
										<span className="text-red-600 dark:text-red-400">-{diff.stats.removed} removed</span>
										<span className="text-muted-foreground">{diff.stats.unchanged} unchanged</span>
									</>
								)}
					</div>
				</div>

				{/* Collapsible Input Editors */}
				{showInputs && (
					<div className="grid flex-shrink-0 grid-cols-2 divide-x border-b bg-background">
						{/* Left Input */}
						<div className="flex flex-col p-2.5">
							<div className="mb-1.5 flex items-center justify-between gap-2">
								<span className="truncate text-[11px] font-medium text-muted-foreground">
									{leftLabel}
								</span>
								<Select value="" onValueChange={val => loadNoteIntoSide("left", val)}>
									<SelectTrigger className="h-6 w-40 text-[11px]">
										<SelectValue placeholder="Load from note..." />
									</SelectTrigger>
									<SelectContent className="max-h-52">
										{availableNotes.map(f => (
											<SelectItem key={f.id} value={f.id} className="text-xs">
												{getFileDisplayName(f, 28)}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
							<textarea
								value={leftText}
								onChange={e => setLeftText(e.target.value)}
								placeholder={mode === "json"
									? "Paste original JSON..."
									: "Paste original text..."}
								rows={5}
								className="w-full resize-none rounded border bg-muted/20 p-2 font-mono text-xs leading-relaxed focus:border-primary focus:outline-none"
							/>
							{normalizedLeft.jsonError && (
								<p className="mt-1 flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
									<AlertTriangle className="size-3 flex-shrink-0" />
									<span className="truncate">Left JSON error: {normalizedLeft.jsonError}</span>
								</p>
							)}
						</div>

						{/* Right Input */}
						<div className="flex flex-col p-2.5">
							<div className="mb-1.5 flex items-center justify-between gap-2">
								<span className="truncate text-[11px] font-medium text-muted-foreground">
									{rightLabel}
								</span>
								<Select value="" onValueChange={val => loadNoteIntoSide("right", val)}>
									<SelectTrigger className="h-6 w-40 text-[11px]">
										<SelectValue placeholder="Load from note..." />
									</SelectTrigger>
									<SelectContent className="max-h-52">
										{availableNotes.map(f => (
											<SelectItem key={f.id} value={f.id} className="text-xs">
												{getFileDisplayName(f, 28)}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
							<textarea
								value={rightText}
								onChange={e => setRightText(e.target.value)}
								placeholder={mode === "json"
									? "Paste modified JSON..."
									: "Paste modified text..."}
								rows={5}
								className="w-full resize-none rounded border bg-muted/20 p-2 font-mono text-xs leading-relaxed focus:border-primary focus:outline-none"
							/>
							{normalizedRight.jsonError && (
								<p className="mt-1 flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
									<AlertTriangle className="size-3 flex-shrink-0" />
									<span className="truncate">Right JSON error: {normalizedRight.jsonError}</span>
								</p>
							)}
						</div>
					</div>
				)}

				{/* Diff Output Pane */}
				<div className="min-h-0 flex-1 overflow-auto bg-card/40 font-mono text-xs">
					{!hasAnyText
						? (
								<div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground">
									<FileDiff className="size-8 opacity-35" />
									<p className="font-sans text-xs">
										Paste text/JSON above or load two notes to inspect differences line by line.
									</p>
								</div>
							)
						: viewMode === "split"
							? (
									<div className="min-w-[640px]">
										{diff.rows.map((row, idx) => (
											<div key={idx} className="grid grid-cols-2 divide-x border-b border-border/30 last:border-b-0">
												<div
													className={cn(
														"flex min-w-0 items-stretch",
														row.left.type === "remove" && "bg-red-500/10",
														row.left.type === "empty" && "bg-muted/25",
													)}
												>
													<span className="w-10 flex-shrink-0 border-r border-border/40 px-1.5 py-0.5 text-right text-[10px] text-muted-foreground/70 select-none">
														{row.left.lineNumber ?? ""}
													</span>
													<span className="min-w-0 flex-1 px-2 py-0.5 break-all whitespace-pre-wrap">
														{row.left.type === "empty"
															? "\u00A0"
															: renderTokens(row.left.tokens, row.left.text, "left")}
													</span>
												</div>

												<div
													className={cn(
														"flex min-w-0 items-stretch",
														row.right.type === "add" && "bg-emerald-500/10",
														row.right.type === "empty" && "bg-muted/25",
													)}
												>
													<span className="w-10 flex-shrink-0 border-r border-border/40 px-1.5 py-0.5 text-right text-[10px] text-muted-foreground/70 select-none">
														{row.right.lineNumber ?? ""}
													</span>
													<span className="min-w-0 flex-1 px-2 py-0.5 break-all whitespace-pre-wrap">
														{row.right.type === "empty"
															? "\u00A0"
															: renderTokens(row.right.tokens, row.right.text, "right")}
													</span>
												</div>
											</div>
										))}
									</div>
								)
							: (
									<div>
										{diff.lines.map((line, idx) => (
											<div
												key={idx}
												className={cn(
													"flex items-stretch border-b border-border/30 last:border-b-0",
													line.type === "add" && "bg-emerald-500/10",
													line.type === "remove" && "bg-red-500/10",
												)}
											>
												<span className="w-9 flex-shrink-0 border-r border-border/40 px-1 py-0.5 text-right text-[10px] text-muted-foreground/70 select-none">
													{line.leftLine ?? ""}
												</span>
												<span className="w-9 flex-shrink-0 border-r border-border/40 px-1 py-0.5 text-right text-[10px] text-muted-foreground/70 select-none">
													{line.rightLine ?? ""}
												</span>
												<span
													className={cn(
														"w-5 flex-shrink-0 py-0.5 text-center select-none",
														line.type === "add" && "text-emerald-600 dark:text-emerald-400",
														line.type === "remove" && "text-red-600 dark:text-red-400",
													)}
												>
													{line.type === "add"
														? "+"
														: line.type === "remove"
															? "-"
															: " "}
												</span>
												<span className="min-w-0 flex-1 pr-3 py-0.5 break-all whitespace-pre-wrap">
													{line.text || "\u00A0"}
												</span>
											</div>
										))}
									</div>
								)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
