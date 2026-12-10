import { Plus, Tag, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import type { TFile } from "@/features/notes/store/file.store";

import { getFileDisplayName } from "@/features/notes/lib/file-display";
import {
	getTagBadgeClass,
	MAX_TAGS_PER_NOTE,
	normalizeTag,
	SUGGESTED_TAGS,
} from "@/features/notes/lib/tags";
import { useFileStore } from "@/features/notes/store/file.store";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";

// ----------------------------------------------------------------------

interface ManageTagsDialogProps {
	file: TFile | null;
	onClose: () => void;
}

export default function ManageTagsDialog({ file, onClose }: ManageTagsDialogProps) {
	const files = useFileStore(state => state.files);
	const updateFileTags = useFileStore(state => state.updateFileTags);
	const [draftTags, setDraftTags] = useState<string[]>([]);
	const [inputValue, setInputValue] = useState("");

	useEffect(() => {
		if (file) {
			setDraftTags(file.tags ?? []);
			setInputValue("");
		}
	}, [file]);

	const availableQuickTags = useMemo(() => {
		const set = new Set<string>(SUGGESTED_TAGS);
		for (const f of files) {
			for (const t of f.tags ?? []) {
				set.add(t);
			}
		}
		return Array.from(set).sort((a, b) => a.localeCompare(b));
	}, [files]);

	if (!file) {
		return null;
	}

	const displayName = getFileDisplayName(file, 36);

	const addTag = (raw: string) => {
		const cleaned = normalizeTag(raw);
		if (!cleaned || draftTags.includes(cleaned) || draftTags.length >= MAX_TAGS_PER_NOTE) {
			return;
		}
		setDraftTags(prev => [...prev, cleaned]);
		setInputValue("");
	};

	const removeTag = (tag: string) => {
		setDraftTags(prev => prev.filter(t => t !== tag));
	};

	const toggleTag = (tag: string) => {
		if (draftTags.includes(tag)) {
			removeTag(tag);
		}
		else {
			addTag(tag);
		}
	};

	const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "Enter" || event.key === ",") {
			event.preventDefault();
			addTag(inputValue);
		}
	};

	const handleSave = async () => {
		const finalTags = inputValue.trim()
			? [...draftTags, inputValue]
			: draftTags;
		await updateFileTags(file.id, finalTags);
		onClose();
	};

	return (
		<Dialog
			open={Boolean(file)}
			onOpenChange={(isOpen) => {
				if (!isOpen) {
					onClose();
				}
			}}
		>
			<DialogContent className="overflow-hidden sm:max-w-[420px]">
				<DialogHeader className="min-w-0">
					<div className="flex min-w-0 items-center gap-2.5">
						<div className="flex size-9 flex-shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
							<Tag className="size-4" />
						</div>
						<div className="min-w-0 flex-1">
							<DialogTitle className="truncate text-base">Edit Tags</DialogTitle>
							<DialogDescription className="truncate text-xs">
								{displayName}
							</DialogDescription>
						</div>
					</div>
				</DialogHeader>

				<div className="space-y-3">
					{/* Current tags */}
					<div className="min-h-10 rounded-md border bg-muted/20 p-2">
						{draftTags.length === 0
							? (
									<p className="py-1 text-xs text-muted-foreground">
										No tags yet. Type a tag below or click a suggestion.
									</p>
								)
							: (
									<div className="flex flex-wrap gap-1.5">
										{draftTags.map(tag => (
											<span
												key={tag}
												className={cn(
													"inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
													getTagBadgeClass(tag),
												)}
											>
												<span>#{tag}</span>
												<button
													type="button"
													onClick={() => removeTag(tag)}
													className="rounded-full opacity-70 hover:opacity-100"
													aria-label={`Remove tag ${tag}`}
												>
													<X className="size-3" />
												</button>
											</span>
										))}
									</div>
								)}
					</div>

					{/* Add custom tag input */}
					<div className="flex items-center gap-1.5">
						<Input
							value={inputValue}
							onChange={e => setInputValue(e.target.value)}
							onKeyDown={handleKeyDown}
							placeholder="Add tag (e.g. work, api, env)…"
							className="h-8 text-xs"
							autoFocus
							disabled={draftTags.length >= MAX_TAGS_PER_NOTE}
						/>
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="h-8 px-2.5 text-xs"
							disabled={!normalizeTag(inputValue) || draftTags.length >= MAX_TAGS_PER_NOTE}
							onClick={() => addTag(inputValue)}
						>
							<Plus className="size-3.5" />
							Add
						</Button>
					</div>

					{/* Quick suggestions */}
					<div className="space-y-1.5">
						<p className="text-[11px] font-medium text-muted-foreground">
							Quick Tags
						</p>
						<div className="flex flex-wrap gap-1.5">
							{availableQuickTags.map((tag) => {
								const selected = draftTags.includes(tag);
								return (
									<button
										key={tag}
										type="button"
										onClick={() => toggleTag(tag)}
										className={cn(
											"rounded-full border px-2 py-0.5 text-[11px] transition-colors",
											selected
												? getTagBadgeClass(tag)
												: "border-border bg-muted/30 text-muted-foreground hover:bg-accent hover:text-foreground",
										)}
									>
										#{tag}
									</button>
								);
							})}
						</div>
					</div>
				</div>

				<DialogFooter className="gap-2 pt-1 sm:gap-2">
					<Button type="button" variant="ghost" size="sm" onClick={onClose}>
						Cancel
					</Button>
					<Button type="button" size="sm" onClick={() => void handleSave()}>
						Save Tags
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
