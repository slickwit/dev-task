import type { Editor } from "@tiptap/core";

import { useEditorState } from "@tiptap/react";
import {
	CaseSensitive,
	ChevronDown,
	ChevronRight,
	ChevronUp,
	Replace,
	ReplaceAll,
	X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import {
	clearSearch,
	getSearchState,
	replaceAllMatches,
	replaceCurrentMatch,
	stepSearchMatch,
	updateSearch,
} from "@/components/editor/extensions/search-replace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

// ----------------------------------------------------------------------

interface FindReplaceBarProps {
	editor: Editor;
	open: boolean;
	showReplace: boolean;
	activeTabId: string | null;
	onToggleReplace: () => void;
	onClose: () => void;
}

export default function FindReplaceBar({
	editor,
	open,
	showReplace,
	activeTabId,
	onToggleReplace,
	onClose,
}: FindReplaceBarProps) {
	const [query, setQuery] = useState("");
	const [replaceTerm, setReplaceTerm] = useState("");
	const [caseSensitive, setCaseSensitive] = useState(false);
	const findInputRef = useRef<HTMLInputElement | null>(null);

	const searchState = useEditorState({
		editor,
		selector: ({ editor: current }) => {
			const st = getSearchState(current);
			return {
				total: st.matches.length,
				currentIndex: st.currentIndex,
			};
		},
	});

	// Pre-fill from single-line editor selection when opening, and focus input
	useEffect(() => {
		if (!open) {
			clearSearch(editor);
			return;
		}

		const { from, to, empty } = editor.state.selection;
		if (!empty) {
			const selected = editor.state.doc.textBetween(from, to, "\n");
			if (selected && !selected.includes("\n") && selected.length <= 80) {
				setQuery(selected);
				updateSearch(editor, { searchTerm: selected, caseSensitive, currentIndex: 0 });
			}
			else if (query) {
				updateSearch(editor, { searchTerm: query, caseSensitive, currentIndex: 0 });
			}
		}
		else if (query) {
			updateSearch(editor, { searchTerm: query, caseSensitive, currentIndex: 0 });
		}

		requestAnimationFrame(() => {
			findInputRef.current?.focus();
			findInputRef.current?.select();
		});
	}, [open, editor]);

	// Re-run active search cleanly when user switches tabs while bar is open
	useEffect(() => {
		if (!open || !query) {
			return;
		}
		updateSearch(editor, { searchTerm: query, caseSensitive, currentIndex: 0 });
	}, [activeTabId]);

	if (!open) {
		return null;
	}

	const handleQueryChange = (next: string) => {
		setQuery(next);
		updateSearch(editor, { searchTerm: next, caseSensitive, currentIndex: 0 });
	};

	const handleToggleCase = () => {
		const next = !caseSensitive;
		setCaseSensitive(next);
		updateSearch(editor, { searchTerm: query, caseSensitive: next, currentIndex: 0 });
	};

	const handleClose = () => {
		clearSearch(editor);
		onClose();
		editor.commands.focus();
	};

	const handleFindKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "Escape") {
			event.preventDefault();
			handleClose();
			return;
		}
		if (event.key === "Enter") {
			event.preventDefault();
			stepSearchMatch(editor, event.shiftKey
				? -1
				: 1);
		}
	};

	const handleReplaceKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "Escape") {
			event.preventDefault();
			handleClose();
			return;
		}
		if (event.key === "Enter") {
			event.preventDefault();
			replaceCurrentMatch(editor, replaceTerm);
		}
	};

	const countLabel = !query
		? ""
		: searchState.total === 0
			? "No results"
			: `${searchState.currentIndex + 1} / ${searchState.total}`;

	return (
		<div
			role="search"
			aria-label="Find and replace in note"
			className="absolute top-2 right-4 z-30 flex items-start gap-1 rounded-lg border bg-popover/95 p-1.5 shadow-lg backdrop-blur-xs animate-in fade-in-0 zoom-in-95 duration-150"
		>
			<Button
				type="button"
				variant="ghost"
				size="icon"
				onClick={onToggleReplace}
				className="mt-0.5 size-6 flex-shrink-0 text-muted-foreground hover:text-foreground [&_svg]:size-3.5"
				title={showReplace ? "Hide Replace" : "Show Replace"}
				aria-label={showReplace ? "Hide replace input" : "Show replace input"}
			>
				{showReplace
					? <ChevronDown />
					: <ChevronRight />}
			</Button>

			<div className="space-y-1.5">
				{/* Find row */}
				<div className="flex items-center gap-1">
					<div className="relative flex items-center">
						<Input
							ref={findInputRef}
							value={query}
							onChange={e => handleQueryChange(e.target.value)}
							onKeyDown={handleFindKeyDown}
							placeholder="Find in note…"
							className="h-7 w-48 pr-14 text-xs sm:w-56"
						/>
						{countLabel && (
							<span
								className={cn(
									"pointer-events-none absolute right-2 text-[10px] tabular-nums",
									searchState.total === 0
										? "text-destructive"
										: "text-muted-foreground",
								)}
							>
								{countLabel}
							</span>
						)}
					</div>

					<Button
						type="button"
						variant="ghost"
						size="icon"
						onClick={handleToggleCase}
						className={cn(
							"size-7 [&_svg]:size-3.5",
							caseSensitive
								? "bg-primary/15 text-primary hover:bg-primary/20 hover:text-primary"
								: "text-muted-foreground hover:text-foreground",
						)}
						title="Match Case"
						aria-label="Toggle match case"
						aria-pressed={caseSensitive}
					>
						<CaseSensitive />
					</Button>

					<Button
						type="button"
						variant="ghost"
						size="icon"
						disabled={searchState.total === 0}
						onClick={() => stepSearchMatch(editor, -1)}
						className="size-7 text-muted-foreground hover:text-foreground [&_svg]:size-3.5"
						title="Previous Match (Shift+Enter)"
						aria-label="Previous match"
					>
						<ChevronUp />
					</Button>

					<Button
						type="button"
						variant="ghost"
						size="icon"
						disabled={searchState.total === 0}
						onClick={() => stepSearchMatch(editor, 1)}
						className="size-7 text-muted-foreground hover:text-foreground [&_svg]:size-3.5"
						title="Next Match (Enter)"
						aria-label="Next match"
					>
						<ChevronDown />
					</Button>

					<Button
						type="button"
						variant="ghost"
						size="icon"
						onClick={handleClose}
						className="size-7 text-muted-foreground hover:text-foreground [&_svg]:size-3.5"
						title="Close (Esc)"
						aria-label="Close find bar"
					>
						<X />
					</Button>
				</div>

				{/* Replace row */}
				{showReplace && (
					<div className="flex items-center gap-1">
						<Input
							value={replaceTerm}
							onChange={e => setReplaceTerm(e.target.value)}
							onKeyDown={handleReplaceKeyDown}
							placeholder="Replace with…"
							className="h-7 w-48 text-xs sm:w-56"
						/>
						<Button
							type="button"
							variant="ghost"
							size="icon"
							disabled={searchState.total === 0}
							onClick={() => replaceCurrentMatch(editor, replaceTerm)}
							className="size-7 text-muted-foreground hover:text-foreground [&_svg]:size-3.5"
							title="Replace (Enter)"
							aria-label="Replace current match"
						>
							<Replace />
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="icon"
							disabled={searchState.total === 0}
							onClick={() => replaceAllMatches(editor, replaceTerm)}
							className="size-7 text-muted-foreground hover:text-foreground [&_svg]:size-3.5"
							title="Replace All"
							aria-label="Replace all matches"
						>
							<ReplaceAll />
						</Button>
					</div>
				)}
			</div>
		</div>
	);
}
