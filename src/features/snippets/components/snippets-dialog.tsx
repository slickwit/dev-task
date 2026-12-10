import {
	Braces,
	Check,
	Code2,
	Copy,
	FileCode2,
	Pencil,
	Pin,
	PinOff,
	Plus,
	Search,
	Trash2,
	X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import type { ExportImportFeedback } from "@/features/notes/lib/export-import";
import type { TSnippet } from "@/features/snippets/store/snippet.store";

import { useEditorStore } from "@/features/editor/store/editor.store";
import { getTagBadgeClass, normalizeTag } from "@/features/notes/lib/tags";
import { useFileStore } from "@/features/notes/store/file.store";
import { CODE_LANGUAGE_OPTIONS } from "@/features/settings/store/setting.store";
import {
	extractSnippetVariables,
	interpolateSnippet,
} from "@/features/snippets/lib/snippet-variables";
import { sortSnippets, useSnippetStore } from "@/features/snippets/store/snippet.store";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";

// ----------------------------------------------------------------------

interface SnippetsDialogProps {
	onNotify: (feedback: ExportImportFeedback) => void;
}

interface EditorFormState {
	mode: "create" | "edit";
	editId?: string;
	title: string;
	description: string;
	language: string;
	tagsText: string;
	code: string;
}

function escapeHtml(raw: string): string {
	return raw
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;");
}

export default function SnippetsDialog({ onNotify }: SnippetsDialogProps) {
	const open = useSnippetStore(state => state.dialogOpen);
	const snippets = useSnippetStore(state => state.snippets);
	const pendingDraft = useSnippetStore(state => state.pendingDraft);
	const selectedId = useSnippetStore(state => state.selectedSnippetId);
	const closeDialog = useSnippetStore(state => state.closeSnippetsDialog);
	const clearPendingDraft = useSnippetStore(state => state.clearPendingDraft);
	const selectSnippet = useSnippetStore(state => state.selectSnippet);
	const addSnippet = useSnippetStore(state => state.addSnippet);
	const updateSnippet = useSnippetStore(state => state.updateSnippet);
	const deleteSnippet = useSnippetStore(state => state.deleteSnippet);
	const togglePinSnippet = useSnippetStore(state => state.togglePinSnippet);
	const recordSnippetUse = useSnippetStore(state => state.recordSnippetUse);

	const [searchQuery, setSearchQuery] = useState("");
	const [varValues, setVarValues] = useState<Record<string, string>>({});
	const [copiedId, setCopiedId] = useState<string | null>(null);
	const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
	const [form, setForm] = useState<EditorFormState | null>(null);

	// Open directly in Create mode when launched from "Save Code Block as Snippet"
	useEffect(() => {
		if (open && pendingDraft) {
			setForm({
				mode: "create",
				title: pendingDraft.title ?? "",
				description: pendingDraft.description ?? "",
				language: pendingDraft.language || "ts",
				tagsText: (pendingDraft.tags ?? []).join(", "),
				code: pendingDraft.code,
			});
			clearPendingDraft();
		}
		else if (!open) {
			setForm(null);
			setConfirmDeleteId(null);
		}
	}, [open, pendingDraft, clearPendingDraft]);

	const orderedSnippets = useMemo(() => sortSnippets(snippets), [snippets]);

	const filteredSnippets = useMemo(() => {
		const q = searchQuery.trim().toLowerCase();
		if (!q) {
			return orderedSnippets;
		}
		const tagQuery = q.startsWith("#")
			? q.slice(1)
			: null;
		return orderedSnippets.filter((item) => {
			if (tagQuery !== null) {
				return (item.tags ?? []).some(t => t.toLowerCase().includes(tagQuery));
			}
			return (
				item.title.toLowerCase().includes(q)
				|| (item.description ?? "").toLowerCase().includes(q)
				|| item.language.toLowerCase().includes(q)
				|| item.code.toLowerCase().includes(q)
				|| (item.tags ?? []).some(t => t.toLowerCase().includes(q))
			);
		});
	}, [orderedSnippets, searchQuery]);

	const activeSnippet: TSnippet | null = useMemo(() => {
		if (selectedId) {
			const match = snippets.find(s => s.id === selectedId);
			if (match) {
				return match;
			}
		}
		return filteredSnippets[0] ?? orderedSnippets[0] ?? null;
	}, [
		selectedId,
		snippets,
		filteredSnippets,
		orderedSnippets,
	]);

	const activeVariables = useMemo(
		() => (activeSnippet
			? extractSnippetVariables(activeSnippet.code)
			: []),
		[activeSnippet],
	);

	// Reset variable inputs whenever user switches to a different snippet
	useEffect(() => {
		if (!activeSnippet) {
			setVarValues({});
			return;
		}
		const initial: Record<string, string> = {};
		for (const v of extractSnippetVariables(activeSnippet.code)) {
			initial[v.name] = v.defaultValue;
		}
		setVarValues(initial);
		setConfirmDeleteId(null);
	}, [activeSnippet?.id, activeSnippet?.code]);

	const resolvedCode = useMemo(() => {
		if (!activeSnippet) {
			return "";
		}
		return interpolateSnippet(activeSnippet.code, varValues);
	}, [activeSnippet, varValues]);

	const detectedDraftVars = useMemo(
		() => (form
			? extractSnippetVariables(form.code)
			: []),
		[form],
	);

	const handleCopyResolved = async () => {
		if (!activeSnippet) {
			return;
		}
		try {
			await navigator.clipboard.writeText(resolvedCode);
			void recordSnippetUse(activeSnippet.id);
			setCopiedId(activeSnippet.id);
			setTimeout(setCopiedId, 1600, null);
			onNotify({ ok: true, message: `Copied "${activeSnippet.title}" to clipboard.` });
		}
		catch {
			onNotify({ ok: false, message: "Failed to copy snippet to clipboard." });
		}
	};

	const handleInsertIntoNote = async () => {
		if (!activeSnippet) {
			return;
		}
		const { activeTabId, files, unlockedFileIds, addFile } = useFileStore.getState();
		const activeFile = activeTabId
			? files.find(f => f.id === activeTabId) ?? null
			: null;
		const isLocked = Boolean(activeFile?.encrypted && !unlockedFileIds.includes(activeFile.id));
		const editor = useEditorStore.getState().editor;

		void recordSnippetUse(activeSnippet.id);

		if (!activeFile || isLocked || !editor || editor.isDestroyed) {
			const html = `<pre><code class="language-${escapeHtml(activeSnippet.language)}">${escapeHtml(resolvedCode)}</code></pre>`;
			await addFile(activeSnippet.title, html);
			closeDialog();
			onNotify({ ok: true, message: `Created new note from "${activeSnippet.title}".` });
			return;
		}

		editor
			.chain()
			.focus()
			.insertContent({
				type: "codeBlock",
				attrs: { language: activeSnippet.language },
				content: resolvedCode
					? [
							{ type: "text", text: resolvedCode },
						]
					: [],
			})
			.run();

		closeDialog();
		onNotify({ ok: true, message: `Inserted "${activeSnippet.title}" into note.` });
	};

	const handleStartCreate = () => {
		setForm({
			mode: "create",
			title: "",
			description: "",
			language: "bash",
			tagsText: "",
			code: "",
		});
	};

	const handleStartEdit = (snippet: TSnippet) => {
		setForm({
			mode: "edit",
			editId: snippet.id,
			title: snippet.title,
			description: snippet.description ?? "",
			language: snippet.language,
			tagsText: (snippet.tags ?? []).join(", "),
			code: snippet.code,
		});
	};

	const handleSaveForm = async (event: React.FormEvent) => {
		event.preventDefault();
		if (!form) {
			return;
		}
		if (!form.title.trim() || !form.code.trim()) {
			onNotify({ ok: false, message: "Snippet title and code are required." });
			return;
		}

		const parsedTags = form.tagsText
			.split(/[,\s]+/)
			.map(t => normalizeTag(t))
			.filter((t): t is string => Boolean(t));

		if (form.mode === "edit" && form.editId) {
			await updateSnippet(form.editId, {
				title: form.title,
				description: form.description,
				language: form.language,
				tags: parsedTags,
				code: form.code,
			});
			onNotify({ ok: true, message: "Snippet updated." });
		}
		else {
			await addSnippet({
				title: form.title,
				description: form.description,
				language: form.language,
				tags: parsedTags,
				code: form.code,
			});
			onNotify({ ok: true, message: "Snippet saved to vault." });
		}
		setForm(null);
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(nextOpen) => {
				if (!nextOpen) {
					closeDialog();
				}
			}}
		>
			<DialogContent className="flex h-[540px] max-h-[calc(100vh-2rem)] flex-col overflow-hidden p-0 sm:max-w-[800px]">
				<DialogHeader className="flex-shrink-0 border-b px-5 py-3.5">
					<div className="flex items-center justify-between pr-6">
						<div className="flex items-center gap-2.5">
							<div className="flex size-8 flex-shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
								<Code2 className="size-4" />
							</div>
							<div>
								<DialogTitle className="text-sm">Code Snippets Vault</DialogTitle>
								<DialogDescription className="text-xs">
									Reusable developer commands &amp; templates with live <code className="font-mono">{"{{variable}}"}</code> placeholders.
								</DialogDescription>
							</div>
						</div>
						<Button
							type="button"
							size="sm"
							variant={form?.mode === "create"
								? "secondary"
								: "outline"}
							className="h-7 text-xs"
							onClick={handleStartCreate}
						>
							<Plus className="size-3.5" />
							New Snippet
						</Button>
					</div>
				</DialogHeader>

				<div className="flex min-h-0 flex-1 divide-x overflow-hidden">
					{/* Left Column: Search + Snippet List */}
					<aside className="flex w-64 flex-shrink-0 flex-col bg-sidebar/40">
						<div className="border-b p-2.5">
							<div className="relative">
								<Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
								<Input
									value={searchQuery}
									onChange={e => setSearchQuery(e.target.value)}
									placeholder="Filter title, lang, #tag..."
									className="h-7 pl-8 pr-7 text-xs"
								/>
								{searchQuery && (
									<button
										type="button"
										onClick={() => setSearchQuery("")}
										className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
										aria-label="Clear filter"
									>
										<X className="size-3" />
									</button>
								)}
							</div>
						</div>

						<div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
							{filteredSnippets.length === 0 && (
								<div className="px-3 py-8 text-center text-xs text-muted-foreground">
									{snippets.length === 0
										? "No snippets saved yet."
										: "No snippets match your search."}
								</div>
							)}

							{filteredSnippets.map((item) => {
								const isSelected = !form && activeSnippet?.id === item.id;
								const varCount = extractSnippetVariables(item.code).length;
								return (
									<button
										key={item.id}
										type="button"
										onClick={() => {
											setForm(null);
											selectSnippet(item.id);
										}}
										className={cn(
											"flex w-full flex-col items-start gap-1 rounded-md border px-2.5 py-2 text-left transition-colors",
											isSelected
												? "border-primary/50 bg-primary/10 text-foreground"
												: "border-transparent hover:bg-muted/50",
										)}
									>
										<div className="flex w-full items-center gap-1.5">
											{item.pinned && <Pin className="size-3 flex-shrink-0 text-primary" />}
											<span className="truncate text-xs font-medium text-foreground">
												{item.title}
											</span>
										</div>
										<div className="flex w-full items-center gap-1.5 text-[10px] text-muted-foreground">
											<span className="rounded bg-muted px-1.5 py-0.2 font-mono uppercase">
												{item.language}
											</span>
											{varCount > 0 && (
												<span className="inline-flex items-center gap-0.5 rounded bg-primary/10 px-1.5 py-0.2 font-mono text-primary">
													<Braces className="size-2.5" />
													{varCount}
												</span>
											)}
											{(item.tags ?? []).slice(0, 2).map(tag => (
												<span key={tag} className="truncate opacity-80">
													#{tag}
												</span>
											))}
										</div>
									</button>
								);
							})}
						</div>
					</aside>

					{/* Right Column: Form OR Variable Fill + Preview */}
					<div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
						{form
							? (
									<form onSubmit={e => void handleSaveForm(e)} className="flex min-h-0 flex-1 flex-col p-4">
										<div className="mb-3 flex items-center justify-between">
											<h3 className="text-xs font-semibold text-foreground">
												{form.mode === "create"
													? "Create New Snippet"
													: "Edit Snippet"}
											</h3>
											<Button
												type="button"
												variant="ghost"
												size="sm"
												className="h-6 px-2 text-xs"
												onClick={() => setForm(null)}
											>
												Cancel
											</Button>
										</div>

										<div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
											<div className="grid grid-cols-[1fr_130px] gap-2.5">
												<div className="space-y-1">
													<label className="text-[11px] font-medium text-muted-foreground">Title</label>
													<Input
														value={form.title}
														onChange={e => setForm(prev => (prev
															? { ...prev, title: e.target.value }
															: prev))}
														placeholder="e.g. Docker: Rebuild Service"
														className="h-8 text-xs"
														autoFocus
													/>
												</div>
												<div className="space-y-1">
													<label className="text-[11px] font-medium text-muted-foreground">Language</label>
													<Select
														value={form.language}
														onValueChange={val => setForm(prev => (prev
															? { ...prev, language: val }
															: prev))}
													>
														<SelectTrigger className="h-8 font-mono text-xs">
															<SelectValue />
														</SelectTrigger>
														<SelectContent className="max-h-52">
															{CODE_LANGUAGE_OPTIONS.map(lang => (
																<SelectItem key={lang} value={lang} className="font-mono text-xs">
																	{lang}
																</SelectItem>
															))}
														</SelectContent>
													</Select>
												</div>
											</div>

											<div className="grid grid-cols-2 gap-2.5">
												<div className="space-y-1">
													<label className="text-[11px] font-medium text-muted-foreground">Description (optional)</label>
													<Input
														value={form.description}
														onChange={e => setForm(prev => (prev
															? { ...prev, description: e.target.value }
															: prev))}
														placeholder="Short note on what this does"
														className="h-8 text-xs"
													/>
												</div>
												<div className="space-y-1">
													<label className="text-[11px] font-medium text-muted-foreground">Tags (comma separated)</label>
													<Input
														value={form.tagsText}
														onChange={e => setForm(prev => (prev
															? { ...prev, tagsText: e.target.value }
															: prev))}
														placeholder="git, docker, sql"
														className="h-8 text-xs"
													/>
												</div>
											</div>

											<div className="space-y-1">
												<div className="flex items-center justify-between">
													<label className="text-[11px] font-medium text-muted-foreground">
														Snippet Code
													</label>
													<span className="text-[10px] text-muted-foreground">
														Tip: Use <code className="font-mono text-foreground">{"{{name}}"}</code> or <code className="font-mono text-foreground">{"{{name:default}}"}</code>
													</span>
												</div>
												<textarea
													value={form.code}
													onChange={e => setForm(prev => (prev
														? { ...prev, code: e.target.value }
														: prev))}
													onKeyDown={(e) => {
														if (e.key === "Tab") {
															e.preventDefault();
															const target = e.currentTarget;
															const start = target.selectionStart;
															const end = target.selectionEnd;
															const next = `${form.code.slice(0, start)}\t${form.code.slice(end)}`;
															setForm(prev => (prev
																? { ...prev, code: next }
																: prev));
															requestAnimationFrame(() => {
																target.selectionStart = start + 1;
																target.selectionEnd = start + 1;
															});
														}
													}}
													rows={8}
													placeholder="git checkout -b {{type:feat}}/{{ticket}}-{{slug}}"
													className="w-full resize-none rounded-md border bg-[#131722] p-2.5 font-mono text-xs leading-relaxed text-slate-100 focus:border-primary focus:outline-none dark:bg-sidebar"
												/>
												{detectedDraftVars.length > 0 && (
													<div className="flex flex-wrap items-center gap-1 pt-0.5 text-[11px] text-muted-foreground">
														<span>Variables:</span>
														{detectedDraftVars.map(v => (
															<span
																key={v.name}
																className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.2 font-mono text-[10px] text-primary"
															>
																{v.name}
																{v.defaultValue
																	? `=${v.defaultValue}`
																	: ""}
															</span>
														))}
													</div>
												)}
											</div>
										</div>

										<div className="mt-3 flex flex-shrink-0 items-center justify-end gap-2 border-t pt-3">
											<Button
												type="button"
												variant="ghost"
												size="sm"
												className="h-7 text-xs"
												onClick={() => setForm(null)}
											>
												Cancel
											</Button>
											<Button type="submit" size="sm" className="h-7 text-xs">
												<Check className="size-3.5" />
												{form.mode === "create"
													? "Save Snippet"
													: "Update Snippet"}
											</Button>
										</div>
									</form>
								)
							: activeSnippet
								? (
										<div className="flex min-h-0 flex-1 flex-col p-4">
											{/* Header Details & Item Actions */}
											<div className="flex flex-shrink-0 items-start justify-between gap-3">
												<div className="min-w-0">
													<div className="flex items-center gap-2">
														<h3 className="truncate text-sm font-semibold text-foreground">
															{activeSnippet.title}
														</h3>
														<span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
															{activeSnippet.language}
														</span>
													</div>
													{activeSnippet.description && (
														<p className="mt-0.5 text-xs text-muted-foreground">
															{activeSnippet.description}
														</p>
													)}
													{(activeSnippet.tags ?? []).length > 0 && (
														<div className="mt-1.5 flex flex-wrap gap-1">
															{(activeSnippet.tags ?? []).map(tag => (
																<span
																	key={tag}
																	className={cn(
																		"rounded border px-1.5 py-0.2 text-[10px] font-medium",
																		getTagBadgeClass(tag),
																	)}
																>
																	#{tag}
																</span>
															))}
														</div>
													)}
												</div>

												<div className="flex flex-shrink-0 items-center gap-1">
													<Button
														type="button"
														variant="ghost"
														size="icon"
														className="size-7"
														onClick={() => void togglePinSnippet(activeSnippet.id)}
														title={activeSnippet.pinned ? "Unpin snippet" : "Pin snippet"}
													>
														{activeSnippet.pinned
															? <PinOff className="size-3.5" />
															: <Pin className="size-3.5" />}
													</Button>
													<Button
														type="button"
														variant="ghost"
														size="icon"
														className="size-7"
														onClick={() => handleStartEdit(activeSnippet)}
														title="Edit snippet"
													>
														<Pencil className="size-3.5" />
													</Button>
													{confirmDeleteId === activeSnippet.id
														? (
																<Button
																	type="button"
																	variant="destructive"
																	size="sm"
																	className="h-7 px-2 text-xs"
																	onClick={async () => {
																		await deleteSnippet(activeSnippet.id);
																		setConfirmDeleteId(null);
																		onNotify({ ok: true, message: "Snippet deleted." });
																	}}
																>
																	Confirm
																</Button>
															)
														: (
																<Button
																	type="button"
																	variant="ghost"
																	size="icon"
																	className="size-7 text-muted-foreground hover:text-destructive"
																	onClick={() => setConfirmDeleteId(activeSnippet.id)}
																	title="Delete snippet"
																>
																	<Trash2 className="size-3.5" />
																</Button>
															)}
												</div>
											</div>

											{/* Scrollable Variables + Live Code Preview */}
											<div className="mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
												{activeVariables.length > 0 && (
													<div className="rounded-md border bg-muted/20 p-3">
														<p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
															<Braces className="size-3.5 text-primary" />
															<span>Fill Variables</span>
														</p>
														<div className="grid grid-cols-2 gap-2">
															{activeVariables.map((v, idx) => (
																<div key={v.name} className="space-y-1">
																	<label className="block font-mono text-[11px] text-muted-foreground">
																		{v.name}
																	</label>
																	<Input
																		value={varValues[v.name] ?? ""}
																		onChange={e =>
																			setVarValues(prev => ({
																				...prev,
																				[v.name]: e.target.value,
																			}))}
																		onKeyDown={(e) => {
																			if (e.key === "Enter" && !e.shiftKey) {
																				e.preventDefault();
																				void handleCopyResolved();
																			}
																		}}
																		placeholder={v.defaultValue || `Enter ${v.name}`}
																		className="h-7 font-mono text-xs"
																		autoFocus={idx === 0}
																	/>
																</div>
															))}
														</div>
													</div>
												)}

												<div className="space-y-1">
													<span className="block text-[11px] font-medium text-muted-foreground">
														{activeVariables.length > 0
															? "Live Resolved Preview"
															: "Snippet Code"}
													</span>
													<pre className="max-h-60 overflow-auto rounded-md border bg-[#131722] p-3 font-mono text-xs leading-relaxed text-slate-100 dark:bg-sidebar">
														<code>{resolvedCode}</code>
													</pre>
												</div>
											</div>

											{/* Action Footer */}
											<div className="mt-3 flex flex-shrink-0 items-center justify-between gap-2 border-t pt-3">
												<span className="text-[11px] text-muted-foreground">
													Used {activeSnippet.usageCount ?? 0} {(activeSnippet.usageCount ?? 0) === 1
														? "time"
														: "times"}
												</span>
												<div className="flex items-center gap-2">
													<Button
														type="button"
														variant="outline"
														size="sm"
														className="h-7 text-xs"
														onClick={() => void handleInsertIntoNote()}
													>
														<FileCode2 className="size-3.5" />
														Insert into Note
													</Button>
													<Button
														type="button"
														size="sm"
														className="h-7 text-xs"
														onClick={() => void handleCopyResolved()}
													>
														{copiedId === activeSnippet.id
															? <Check className="size-3.5" />
															: <Copy className="size-3.5" />}
														{copiedId === activeSnippet.id
															? "Copied"
															: "Copy Snippet"}
													</Button>
												</div>
											</div>
										</div>
									)
								: (
										<div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground">
											<Code2 className="size-8 opacity-40" />
											<p className="text-xs">Select a snippet or create a new one to get started.</p>
										</div>
									)}
					</div>
				</div>
			</DialogContent>
		</Dialog>
	);
}
