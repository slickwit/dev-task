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
	FilePlus,
	Italic,
	List,
	ListOrdered,
	ListTodo,
	Quote,
	Redo,
	SeparatorHorizontal,
	Strikethrough,
	Undo,
} from "lucide-react";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { ContextMenu, ContextMenuTrigger } from "@/components/ui/context-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList } from "@/components/ui/tabs";
import { debounce } from "@/lib/debounce";
import { getSavedTabScroll, pruneSavedTabScrolls, saveTabScroll } from "@/lib/scroll-cache";
import { formatShortcut } from "@/lib/tauri";
import { cn } from "@/lib/utils";
import { useEditorStore } from "@/store/editor.store";
import { useFileStore } from "@/store/file.store";

import { useFileContext } from "../providers/file-provider";
import EditorContextMenuContent from "./editor-context-menu-content";
import { extensions } from "./extensions/extensions";
import EditorMenuBar from "./menu-bar";
import "./tiptap.css";

// ----------------------------------------------------------------------

interface CachedTabState {
	state: EditorState;
	scrollTop: number;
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
	const setTabById = useFileStore(state => state.setTabById);
	const addFile = useFileStore(state => state.addFile);
	const updateFileContent = useFileStore(state => state.updateFileContent);
	const setEditor = useEditorStore(state => state.setEditor);
	const { editorDetailOpen } = useFileContext();

	const activeTab = activeTabId
		? files.find(f => f.id === activeTabId) ?? null
		: null;

	const stateCacheRef = useRef<Map<string, CachedTabState>>(new Map());
	const activeIdRef = useRef<string | null>(null);
	const isSwitchingRef = useRef(false);
	const scrollContainerRef = useRef<HTMLDivElement | null>(null);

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
				class: "min-h-full px-6 py-4 focus:outline-none [&_h1]:text-3xl [&_h2]:text-xl [&_h3]:text-lg [&_pre]:bg-zinc-900 dark:[&_pre]:bg-zinc-800",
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

	// Expose active editor instance to menubar Edit actions
	useEffect(() => {
		setEditor(activeTabId ? editor : null);
		return () => setEditor(null);
	}, [editor, activeTabId, setEditor]);

	// Evict closed tabs from the EditorState cache and prune deleted file scroll entries
	useEffect(() => {
		const openSet = new Set(openedTabIds);
		for (const cachedId of stateCacheRef.current.keys()) {
			if (!openSet.has(cachedId)) {
				stateCacheRef.current.delete(cachedId);
			}
		}
	}, [openedTabIds]);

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

	// Swap ProseMirror EditorState when activeTabId changes (preserving per-tab undo history & scroll)
	useEffect(() => {
		if (!editor) {
			return;
		}

		const prevId = activeIdRef.current;
		if (prevId === activeTabId) {
			return;
		}

		// Save previous tab's state & scroll offset before switching away
		if (prevId) {
			const currentScrollTop = scrollContainerRef.current?.scrollTop;
			if (currentScrollTop !== undefined) {
				saveTabScroll(prevId, currentScrollTop);
			}
			if (openedTabIds.includes(prevId)) {
				stateCacheRef.current.set(prevId, {
					state: editor.state,
					scrollTop: currentScrollTop ?? getSavedTabScroll(prevId),
				});
			}
		}

		activeIdRef.current = activeTabId;

		if (!activeTabId) {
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
	}, [editor, activeTabId, openedTabIds]);

	return (
		<div className="flex h-full min-h-0 flex-col">
			<Tabs
				value={activeTabId ?? ""}
				className="flex h-full min-h-0 flex-col"
				onValueChange={value => void setTabById(value)}
			>
				<TabsList className="h-7 w-full flex-shrink-0 rounded-none bg-transparent p-0">
					<EditorMenuBar />
				</TabsList>

				{activeTab && editor
					? (
							<div className="flex min-h-0 flex-1 flex-col">
								<EditorHeader editor={editor} open={editorDetailOpen} />
								<ContextMenu>
									<ContextMenuTrigger asChild>
										<div
											ref={scrollContainerRef}
											onScroll={(e) => {
												if (!isSwitchingRef.current && activeIdRef.current) {
													persistScroll(activeIdRef.current, e.currentTarget.scrollTop);
												}
											}}
											className="min-h-0 flex-1 overflow-y-auto"
											spellCheck={false}
										>
											<EditorContent editor={editor} className="h-full" />
										</div>
									</ContextMenuTrigger>
									<EditorContextMenuContent editor={editor} />
								</ContextMenu>
								<EditorFooter editor={editor} />
							</div>
						)
					: (
							<div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground">
								<FilePlus className="size-10 opacity-40" />
								<div className="space-y-1">
									<p className="text-sm font-medium text-foreground">No open files</p>
									<p className="text-xs">
										Press {formatShortcut("Mod+T")} to open a new tab or select a file from the sidebar.
									</p>
								</div>
								<Button type="button" size="sm" variant="outline" onClick={() => void addFile()}>
									New File
								</Button>
							</div>
						)}
			</Tabs>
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
				onClick={() => editor.chain().focus().toggleCodeBlock().run()}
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

function EditorFooter({ editor }: { editor: TipTapEditor }) {
	const counts = useEditorState({
		editor,
		selector: ({ editor: current }) => ({
			characters: current.storage.characterCount.characters(),
			words: current.storage.characterCount.words(),
		}),
	});

	return (
		<div className="flex flex-shrink-0 items-center justify-end gap-x-3 bg-transparent px-3 py-1 text-xs tracking-wide text-muted-foreground">
			<span>Char: {counts.characters}</span>
			<span>Words: {counts.words}</span>
		</div>
	);
}
