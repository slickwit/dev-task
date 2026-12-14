import type { Editor as TipTapEditor } from "@tiptap/core";

import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { DOMParser } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import {
	Bold,
	Code,
	CodeSquare,
	Eye,
	EyeOff,
	FilePlus,
	Italic,
	List,
	ListOrdered,
	ListTodo,
	Lock,
	LockOpen,
	Quote,
	Redo,
	SeparatorHorizontal,
	ShieldOff,
	Strikethrough,
	Undo,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { CachedTabState } from "@/features/editor/types/editor.types";
import type { TFile } from "@/features/notes/store/file.store";

import { extensions } from "@/features/editor/extensions/extensions";
import { useEditorStore } from "@/features/editor/store/editor.store";
import { getFileDisplayName } from "@/features/notes/lib/file-display";
import { getSavedTabScroll, pruneSavedTabScrolls, saveTabScroll } from "@/features/notes/lib/scroll-cache";
import { useFileContext } from "@/features/notes/providers/file-provider";
import { useFileStore } from "@/features/notes/store/file.store";
import { useSettingStore } from "@/features/settings/store/setting.store";
import VoiceMicButton from "@/features/voice/components/voice-mic-button";
import { debounce } from "@/shared/lib/debounce";
import { formatShortcut } from "@/shared/lib/tauri";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { ContextMenu, ContextMenuTrigger } from "@/shared/ui/context-menu";
import { Input } from "@/shared/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Tabs, TabsList } from "@/shared/ui/tabs";

import EditorContextMenuContent from "./editor-context-menu-content";
import FindReplaceBar from "./find-replace-bar";
import HtmlPreviewPane from "./html-preview-pane";
import EditorMenuBar from "./menu-bar";
import SlashCommandMenu from "./slash-command-menu";
import SplitEditorPane from "./split-editor-pane";
import "./tiptap.css";

// ----------------------------------------------------------------------

function resolveTargetBlock(
	editor: TipTapEditor,
	pos: number | null,
): { from: number; to: number; label: string } | null {
	const doc = editor.state.doc;
	const resolvedPos = pos !== null && pos >= 0 && pos <= doc.content.size
		? doc.resolve(pos)
		: editor.state.selection.$from;

	// Direct leaf block right under cursor (e.g. horizontalRule)
	const nodeAfter = resolvedPos.nodeAfter;
	if (nodeAfter && nodeAfter.isBlock && nodeAfter.isAtom) {
		return {
			from: resolvedPos.pos,
			to: resolvedPos.pos + nodeAfter.nodeSize,
			label: nodeAfter.type.name === "horizontalRule"
				? "Divider"
				: "Block",
		};
	}

	// Walk up from deepest node to find the most specific deletable block
	for (let depth = resolvedPos.depth; depth >= 1; depth--) {
		const node = resolvedPos.node(depth);
		const typeName = node.type.name;

		if (typeName === "codeBlock") {
			return {
				from: resolvedPos.before(depth),
				to: resolvedPos.after(depth),
				label: "Code Block",
			};
		}
		if (typeName === "heading") {
			return {
				from: resolvedPos.before(depth),
				to: resolvedPos.after(depth),
				label: "Heading",
			};
		}
		if (typeName === "blockquote") {
			return {
				from: resolvedPos.before(depth),
				to: resolvedPos.after(depth),
				label: "Blockquote",
			};
		}
		if (typeName === "taskItem" || typeName === "listItem") {
			const parentDepth = depth - 1;
			if (parentDepth >= 1 && resolvedPos.node(parentDepth).childCount === 1) {
				return {
					from: resolvedPos.before(parentDepth),
					to: resolvedPos.after(parentDepth),
					label: typeName === "taskItem"
						? "Task List"
						: "List",
				};
			}
			return {
				from: resolvedPos.before(depth),
				to: resolvedPos.after(depth),
				label: typeName === "taskItem"
					? "Task Item"
					: "List Item",
			};
		}
		if (typeName === "paragraph" && depth === 1) {
			return {
				from: resolvedPos.before(depth),
				to: resolvedPos.after(depth),
				label: "Paragraph",
			};
		}
	}

	if (resolvedPos.depth >= 1) {
		return {
			from: resolvedPos.before(1),
			to: resolvedPos.after(1),
			label: "Block",
		};
	}

	return null;
}

function createEditorStateFromHtml(editor: TipTapEditor, html: string): EditorState {
	const element = document.createElement("div");
	element.innerHTML = html || "";
	const doc = DOMParser.fromSchema(editor.schema).parse(element);
	return EditorState.create({
		doc,
		plugins: editor.state.plugins,
	});
}

export default function Editor() {
	const activeTabId = useFileStore(state => state.activeTabId);
	const openedTabIds = useFileStore(state => state.openedTabIds);
	const files = useFileStore(state => state.files);
	const unlockedFileIds = useFileStore(state => state.unlockedFileIds);
	const setTabById = useFileStore(state => state.setTabById);
	const addFile = useFileStore(state => state.addFile);
	const updateFileContent = useFileStore(state => state.updateFileContent);
	const unlockFile = useFileStore(state => state.unlockFile);
	const lockFile = useFileStore(state => state.lockFile);
	const decryptFilePermanently = useFileStore(state => state.decryptFilePermanently);
	const spellCheck = useSettingStore(state => state.spellCheck);
	const showWordCount = useSettingStore(state => state.showWordCount);
	const setEditor = useEditorStore(state => state.setEditor);
	const splitTabId = useEditorStore(state => state.splitTabId);
	const htmlPreviewOpen = useEditorStore(state => state.htmlPreviewOpen);
	const {
		editorDetailOpen,
		findBarOpen,
		findShowReplace,
		closeFindBar,
		toggleFindReplace,
		notify,
	} = useFileContext();

	const activeTab = activeTabId
		? files.find(f => f.id === activeTabId) ?? null
		: null;
	const isActiveLocked = Boolean(activeTab?.encrypted && !unlockedFileIds.includes(activeTab.id));
	const isActiveEncryptedUnlocked = Boolean(activeTab?.encrypted && unlockedFileIds.includes(activeTab.id));

	const stateCacheRef = useRef<Map<string, CachedTabState>>(new Map());
	const activeIdRef = useRef<string | null>(null);
	const lastLoadedKeyRef = useRef<string | null>(null);
	const isSwitchingRef = useRef(false);
	const scrollContainerRef = useRef<HTMLDivElement | null>(null);
	const [confirmDecryptId, setConfirmDecryptId] = useState<string | null>(null);
	const [contextTargetBlock, setContextTargetBlock] = useState<{ from: number; to: number; label: string } | null>(null);

	const persistScroll = useRef(
		debounce((fileId: string, scrollTop: number) => {
			saveTabScroll(fileId, scrollTop);
		}, 150),
	).current;

	const editor = useEditor({
		extensions,
		content: activeTab?.content ?? "",
		editorProps: {
			attributes: {
				class: "min-h-full px-8 py-5 focus:outline-none [&_h1]:text-2xl [&_h2]:text-xl [&_h3]:text-lg",
			},
			handleClick: (_view, _pos, event) => {
				const target = event.target;
				if (!(target instanceof HTMLElement)) {
					return false;
				}
				const link = target.closest("a[href]");
				if (!link) {
					return false;
				}
				const href = link.getAttribute("href");
				if (!href) {
					return false;
				}
				// Open links in system browser on Ctrl/Cmd+Click (keeping normal click for editing cursor)
				if (event.ctrlKey || event.metaKey) {
					event.preventDefault();
					if (isTauri()) {
						void openUrl(href).catch(err => console.error("Failed to open link:", err));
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
		immediatelyRender: true,
		enableContentCheck: false,
		enablePasteRules: true,
		enableInputRules: true,
		onUpdate: ({ editor: currentEditor }) => {
			if (isSwitchingRef.current || !activeIdRef.current) {
				return;
			}
			updateFileContent(activeIdRef.current, currentEditor.getHTML());
		},
	});

	// Expose active editor instance to menubar Edit actions (never expose for locked notes)
	useEffect(() => {
		setEditor(activeTabId && !isActiveLocked
			? editor
			: null);
		return () => setEditor(null);
	}, [
		editor,
		activeTabId,
		isActiveLocked,
		setEditor,
	]);

	useEffect(() => {
		setConfirmDecryptId(null);
	}, [activeTabId, isActiveLocked]);

	// Evict closed or newly-locked tabs from the ProseMirror EditorState cache
	useEffect(() => {
		const openSet = new Set(openedTabIds);
		const unlockedSet = new Set(unlockedFileIds);
		const lockedSet = new Set(
			files
				.filter(f => f.encrypted && !unlockedSet.has(f.id))
				.map(f => f.id),
		);
		for (const cachedId of stateCacheRef.current.keys()) {
			if (!openSet.has(cachedId) || lockedSet.has(cachedId)) {
				stateCacheRef.current.delete(cachedId);
			}
		}
	}, [openedTabIds, files, unlockedFileIds]);

	useEffect(() => {
		pruneSavedTabScrolls(new Set(files.map(f => f.id)));
	}, [files]);

	// Persist active tab's scroll offset immediately when the window unloads
	useEffect(() => {
		const handleBeforeUnload = () => {
			if (activeIdRef.current && scrollContainerRef.current) {
				saveTabScroll(activeIdRef.current, scrollContainerRef.current.scrollTop);
			}
		};
		window.addEventListener("beforeunload", handleBeforeUnload);
		return () => window.removeEventListener("beforeunload", handleBeforeUnload);
	}, []);

	// Swap ProseMirror EditorState when activeTabId or lock status changes
	useEffect(() => {
		if (!editor) {
			return;
		}

		const nextKey = activeTabId
			? `${activeTabId}:${isActiveLocked ? "locked" : "open"}`
			: null;
		if (lastLoadedKeyRef.current === nextKey) {
			return;
		}

		const prevId = activeIdRef.current;
		const wasPreviouslyOpen = lastLoadedKeyRef.current?.endsWith(":open") ?? false;

		// Save previous open tab's state & scroll offset before switching away
		if (prevId && wasPreviouslyOpen) {
			const currentScrollTop = scrollContainerRef.current?.scrollTop;
			if (currentScrollTop !== undefined) {
				saveTabScroll(prevId, currentScrollTop);
			}
			const prevFile = useFileStore.getState().files.find(f => f.id === prevId);
			const prevIsLocked = Boolean(
				prevFile?.encrypted && !useFileStore.getState().unlockedFileIds.includes(prevId),
			);
			if (!prevIsLocked && openedTabIds.includes(prevId)) {
				stateCacheRef.current.set(prevId, {
					state: editor.state,
					scrollTop: currentScrollTop ?? getSavedTabScroll(prevId),
				});
			}
		}

		activeIdRef.current = activeTabId;
		lastLoadedKeyRef.current = nextKey;

		if (!activeTabId) {
			return;
		}

		// Clear live ProseMirror DOM whenever the active note is locked so no plaintext lingers
		if (isActiveLocked) {
			stateCacheRef.current.delete(activeTabId);
			isSwitchingRef.current = true;
			try {
				editor.view.updateState(createEditorStateFromHtml(editor, ""));
			}
			finally {
				isSwitchingRef.current = false;
			}
			return;
		}

		const targetFile = useFileStore.getState().files.find(f => f.id === activeTabId);
		if (!targetFile) {
			return;
		}

		isSwitchingRef.current = true;
		let targetScrollTop = getSavedTabScroll(activeTabId);
		try {
			const cached = stateCacheRef.current.get(activeTabId);
			if (cached) {
				editor.view.updateState(cached.state);
				targetScrollTop = cached.scrollTop;
			}
			else {
				const freshState = createEditorStateFromHtml(editor, targetFile.content);
				editor.view.updateState(freshState);
			}

			// Trigger a no-op transaction so useEditorState subscribers refresh immediately
			const tr = editor.state.tr.setMeta("addToHistory", false);
			editor.view.dispatch(tr);

			// Focus without browser auto-scrolling back to cursor/top, then restore scroll offset after layout
			if (editor.view.dom instanceof HTMLElement) {
				editor.view.dom.focus({ preventScroll: true });
			}
			if (scrollContainerRef.current) {
				scrollContainerRef.current.scrollTop = targetScrollTop;
			}
			requestAnimationFrame(() => {
				if (scrollContainerRef.current && activeIdRef.current === activeTabId) {
					scrollContainerRef.current.scrollTop = targetScrollTop;
				}
			});
		}
		finally {
			isSwitchingRef.current = false;
		}
	}, [
		editor,
		activeTabId,
		isActiveLocked,
		openedTabIds,
	]);

	return (
		<div className="flex h-full min-h-0 flex-col">
			<Tabs
				value={activeTabId ?? ""}
				className="flex h-full min-h-0 flex-col"
				onValueChange={value => void setTabById(value)}
			>
				<TabsList className="h-8 w-full flex-shrink-0 rounded-none bg-transparent p-0">
					<EditorMenuBar />
				</TabsList>

				{activeTab && editor
					? isActiveLocked
						? (
								<LockedNoteView
									key={activeTab.id}
									file={activeTab}
									onUnlock={async (password) => {
										const result = await unlockFile(activeTab.id, password);
										if (result.ok) {
											notify({ ok: true, message: "Note unlocked for this session." });
										}
										return result;
									}}
								/>
							)
						: (
								<div className="flex min-h-0 flex-1 flex-col">
									{isActiveEncryptedUnlocked && (
										<div className="flex flex-shrink-0 items-center justify-between gap-2 border-b bg-amber-500/10 px-3 py-1 text-xs">
											<div className="flex min-w-0 items-center gap-1.5 text-amber-600 dark:text-amber-400">
												<LockOpen className="size-3.5 flex-shrink-0" />
												<span className="truncate font-medium">
													Encrypted note unlocked for this session
												</span>
											</div>
											<div className="flex flex-shrink-0 items-center gap-1">
												<Button
													type="button"
													size="sm"
													variant="ghost"
													className="h-6 px-2 text-xs"
													onClick={async () => {
														await lockFile(activeTab.id);
														notify({ ok: true, message: "Note locked." });
													}}
												>
													<Lock className="size-3" />
													Lock Now
												</Button>
												{confirmDecryptId === activeTab.id
													? (
															<Button
																type="button"
																size="sm"
																variant="destructive"
																className="h-6 px-2 text-xs"
																onClick={async () => {
																	setConfirmDecryptId(null);
																	const res = await decryptFilePermanently(activeTab.id);
																	if (res.ok) {
																		notify({ ok: true, message: "Encryption removed from note." });
																	}
																	else {
																		notify({ ok: false, message: res.error ?? "Failed to remove lock." });
																	}
																}}
															>
																Confirm Decrypt
															</Button>
														)
													: (
															<Button
																type="button"
																size="sm"
																variant="ghost"
																className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
																onClick={() => setConfirmDecryptId(activeTab.id)}
															>
																<ShieldOff className="size-3" />
																Remove Lock
															</Button>
														)}
											</div>
										</div>
									)}
									<EditorHeader editor={editor} open={editorDetailOpen} />
									<div className="flex min-h-0 flex-1 overflow-hidden">
										<div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
											<FindReplaceBar
												editor={editor}
												open={findBarOpen}
												showReplace={findShowReplace}
												activeTabId={activeTabId}
												onToggleReplace={toggleFindReplace}
												onClose={closeFindBar}
											/>
											<SlashCommandMenu editor={editor} />
											<ContextMenu>
												<ContextMenuTrigger asChild>
													<div
														ref={scrollContainerRef}
														onContextMenu={(e) => {
															const coords = editor.view.posAtCoords({
																left: e.clientX,
																top: e.clientY,
															});
															setContextTargetBlock(resolveTargetBlock(editor, coords?.pos ?? null));
														}}
														onScroll={(e) => {
															if (!isSwitchingRef.current && activeIdRef.current) {
																persistScroll(activeIdRef.current, e.currentTarget.scrollTop);
															}
														}}
														className="min-h-0 flex-1 overflow-y-auto"
														spellCheck={spellCheck}
													>
														<EditorContent editor={editor} className="h-full" />
													</div>
												</ContextMenuTrigger>
												<EditorContextMenuContent editor={editor} targetBlock={contextTargetBlock} />
											</ContextMenu>
										</div>
										{htmlPreviewOpen
											? <HtmlPreviewPane />
											: splitTabId
												? <SplitEditorPane />
												: null}
									</div>
									<EditorFooter editor={editor} showWordCount={showWordCount} />
								</div>
							)
					: (
							<div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground">
								<FilePlus className="size-10 opacity-40" />
								<div className="space-y-1">
									<p className="text-sm font-medium text-foreground">No open files</p>
									<p className="text-xs">
										Press {formatShortcut("Mod+T")} to open a new tab, {formatShortcut("Ctrl+Shift+M")} to dictate, or select a file from the sidebar.
									</p>
								</div>
								<div className="flex items-center gap-2">
									<Button type="button" size="sm" variant="outline" onClick={() => void addFile()}>
										New File
									</Button>
									<VoiceMicButton className="border-border/70 px-3 py-1" />
								</div>
							</div>
						)}
			</Tabs>
		</div>
	);
}

function LockedNoteView({
	file,
	onUnlock,
}: {
	file: TFile;
	onUnlock: (password: string) => Promise<{ ok: boolean; error?: string }>;
}) {
	const [password, setPassword] = useState("");
	const [showPassword, setShowPassword] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [unlocking, setUnlocking] = useState(false);

	const displayName = getFileDisplayName(file, 40);

	const handleSubmit = async (event: React.FormEvent) => {
		event.preventDefault();
		if (!password || unlocking) {
			return;
		}
		setError(null);
		setUnlocking(true);
		const result = await onUnlock(password);
		setUnlocking(false);
		if (!result.ok) {
			setError(result.error ?? "Incorrect password.");
		}
	};

	return (
		<div className="flex flex-1 flex-col items-center justify-center p-6">
			<div className="w-full max-w-sm space-y-4 rounded-xl border bg-card/60 p-6 shadow-sm">
				<div className="flex flex-col items-center gap-2 text-center">
					<div className="flex size-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
						<Lock className="size-6" />
					</div>
					<div className="min-w-0 max-w-full space-y-0.5">
						<h2 className="truncate text-base font-semibold text-foreground">
							{displayName}
						</h2>
						<p className="text-xs text-muted-foreground">
							Encrypted locally with AES-256-GCM. Enter your password to unlock.
						</p>
					</div>
				</div>

				<form onSubmit={e => void handleSubmit(e)} className="space-y-3">
					<div className="relative">
						<Input
							type={showPassword ? "text" : "password"}
							placeholder="Enter note password"
							value={password}
							onChange={(e) => {
								setPassword(e.target.value);
								if (error) {
									setError(null);
								}
							}}
							autoFocus
							disabled={unlocking}
							className="pr-9 text-sm"
						/>
						<button
							type="button"
							onClick={() => setShowPassword(prev => !prev)}
							className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
							aria-label={showPassword ? "Hide password" : "Show password"}
							tabIndex={-1}
						>
							{showPassword
								? <EyeOff className="size-4" />
								: <Eye className="size-4" />}
						</button>
					</div>

					{error && (
						<p className="text-xs font-medium text-destructive">{error}</p>
					)}

					<Button
						type="submit"
						className="w-full"
						size="sm"
						disabled={!password || unlocking}
					>
						<LockOpen className="size-3.5" />
						{unlocking ? "Decrypting…" : "Unlock Note"}
					</Button>
				</form>
			</div>
		</div>
	);
}

function EditorHeader({ editor, open }: { editor: TipTapEditor; open: boolean }) {
	const state = useEditorState({
		editor,
		selector: ({ editor: current }) => {
			let headingLevel = "paragraph";
			if (current.isActive("heading", { level: 1 })) {
				headingLevel = "1";
			}
			else if (current.isActive("heading", { level: 2 })) {
				headingLevel = "2";
			}
			else if (current.isActive("heading", { level: 3 })) {
				headingLevel = "3";
			}

			return {
				headingLevel,
				isBold: current.isActive("bold"),
				canBold: current.can().chain().focus().toggleBold().run(),
				isItalic: current.isActive("italic"),
				canItalic: current.can().chain().focus().toggleItalic().run(),
				isStrike: current.isActive("strike"),
				canStrike: current.can().chain().focus().toggleStrike().run(),
				isBulletList: current.isActive("bulletList"),
				isOrderedList: current.isActive("orderedList"),
				isTaskList: current.isActive("taskList"),
				isBlockquote: current.isActive("blockquote"),
				isCode: current.isActive("code"),
				canCode: current.can().chain().focus().toggleCode().run(),
				isCodeBlock: current.isActive("codeBlock"),
				canUndo: current.can().chain().focus().undo().run(),
				canRedo: current.can().chain().focus().redo().run(),
			};
		},
	});

	return (
		<div
			className={cn(
				"flex w-full flex-shrink-0 flex-wrap items-center overflow-hidden transition-[height]",
				open ? "h-7 border-b" : "h-0",
			)}
		>
			<div className="flex items-center border-r">
				<Select
					value={state.headingLevel}
					onValueChange={(value) => {
						if (value === "paragraph") {
							editor.chain().focus().setParagraph().run();
						}
						else {
							editor.chain().focus().setHeading({
								level: Number(value) as 1 | 2 | 3,
							}).run();
						}
					}}
				>
					<SelectTrigger className="h-7 w-[140px] rounded-none border-0 border-r shadow-none">
						<SelectValue placeholder="Text style" className="text-xs" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem className="text-xs" value="paragraph">Paragraph</SelectItem>
						<SelectItem className="text-xs" value="1">Heading 1</SelectItem>
						<SelectItem className="text-xs" value="2">Heading 2</SelectItem>
						<SelectItem className="text-xs" value="3">Heading 3</SelectItem>
					</SelectContent>
				</Select>
				<Button
					type="button"
					onClick={() => editor.chain().focus().toggleBold().run()}
					disabled={!state.canBold}
					className={cn("size-7 flex-shrink-0 rounded-none", state.isBold && "border-0 bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground")}
					variant="ghost"
					size="icon"
					title="Bold"
					aria-label="Bold"
				>
					<Bold />
				</Button>
				<Button
					type="button"
					onClick={() => editor.chain().focus().toggleItalic().run()}
					disabled={!state.canItalic}
					className={cn("size-7 flex-shrink-0 rounded-none", state.isItalic && "border-0 bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground")}
					variant="ghost"
					size="icon"
					title="Italic"
					aria-label="Italic"
				>
					<Italic />
				</Button>
				<Button
					type="button"
					onClick={() => editor.chain().focus().toggleStrike().run()}
					disabled={!state.canStrike}
					className={cn("size-7 flex-shrink-0 rounded-none", state.isStrike && "border-0 bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground")}
					variant="ghost"
					size="icon"
					title="Strikethrough"
					aria-label="Strikethrough"
				>
					<Strikethrough />
				</Button>
			</div>
			<div className="flex items-center border-r">
				<Button
					type="button"
					onClick={() => editor.chain().focus().toggleBulletList().run()}
					className={cn("size-7 flex-shrink-0 rounded-none", state.isBulletList && "border-0 bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground")}
					variant="ghost"
					size="icon"
					title="Unordered List"
					aria-label="Unordered List"
				>
					<List />
				</Button>
				<Button
					type="button"
					onClick={() => editor.chain().focus().toggleOrderedList().run()}
					className={cn("size-7 flex-shrink-0 rounded-none", state.isOrderedList && "border-0 bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground")}
					variant="ghost"
					size="icon"
					title="Ordered List"
					aria-label="Ordered List"
				>
					<ListOrdered />
				</Button>
				<Button
					type="button"
					onClick={() => editor.chain().focus().toggleTaskList().run()}
					className={cn("size-7 flex-shrink-0 rounded-none", state.isTaskList && "border-0 bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground")}
					variant="ghost"
					size="icon"
					title="Task Checklist"
					aria-label="Task Checklist"
				>
					<ListTodo />
				</Button>
				<Button
					type="button"
					onClick={() => editor.chain().focus().toggleBlockquote().run()}
					className={cn("size-7 flex-shrink-0 rounded-none", state.isBlockquote && "border-0 bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground")}
					variant="ghost"
					size="icon"
					title="Blockquote"
					aria-label="Blockquote"
				>
					<Quote />
				</Button>
				<Button
					type="button"
					onClick={() => editor.chain().focus().setHorizontalRule().run()}
					title="Horizontal Rule"
					aria-label="Horizontal Rule"
					className="size-7 flex-shrink-0 rounded-none"
					variant="ghost"
					size="icon"
				>
					<SeparatorHorizontal />
				</Button>
			</div>
			<Button
				type="button"
				onClick={() => editor.chain().focus().toggleCode().run()}
				disabled={!state.canCode}
				className={cn("size-7 flex-shrink-0 rounded-none", state.isCode && "border-0 bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground")}
				variant="ghost"
				size="icon"
				title="Inline Code"
				aria-label="Inline Code"
			>
				<Code />
			</Button>
			<Button
				type="button"
				onClick={() => editor.chain().focus().toggleCodeBlock({ language: useSettingStore.getState().defaultCodeLanguage }).run()}
				className={cn("size-7 flex-shrink-0 rounded-none", state.isCodeBlock && "border-0 bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground")}
				variant="ghost"
				size="icon"
				title="Code Block"
				aria-label="Code Block"
			>
				<CodeSquare />
			</Button>
			<div className="flex items-center gap-x-1 border-l">
				<Button
					type="button"
					onClick={() => editor.chain().focus().undo().run()}
					disabled={!state.canUndo}
					className="size-7 flex-shrink-0 rounded-none"
					title="Undo"
					aria-label="Undo"
					size="icon"
					variant="ghost"
				>
					<Undo />
				</Button>
				<Button
					type="button"
					onClick={() => editor.chain().focus().redo().run()}
					disabled={!state.canRedo}
					className="size-7 flex-shrink-0 rounded-none"
					title="Redo"
					aria-label="Redo"
					size="icon"
					variant="ghost"
				>
					<Redo />
				</Button>
			</div>
		</div>
	);
}

function EditorFooter({ editor, showWordCount }: { editor: TipTapEditor; showWordCount: boolean }) {
	const counts = useEditorState({
		editor,
		selector: ({ editor: current }) => ({
			characters: current.storage.characterCount.characters(),
			words: current.storage.characterCount.words(),
		}),
	});

	return (
		<div className="flex flex-shrink-0 items-center justify-between gap-x-3 bg-transparent px-3 py-1 text-xs tracking-wide text-muted-foreground">
			<VoiceMicButton />
			{showWordCount && (
				<div className="flex items-center gap-x-3">
					<span>Char: {counts.characters}</span>
					<span>Words: {counts.words}</span>
				</div>
			)}
		</div>
	);
}
