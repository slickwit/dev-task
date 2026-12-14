import {
	ChevronDown,
	ChevronLeft,
	ChevronRight,
	ChevronUp,
	Columns2,
	FilePlus,
	Globe,
	Lock,
	LockOpen,
	Pencil,
	Pin,
	PinOff,
	Tag,
	Trash2,
	X,
	XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useEditorStore } from "@/features/editor/store/editor.store";
import NewUpdateFile from "@/features/notes/components/new-update-file";
import { getFileDisplayName } from "@/features/notes/lib/file-display";
import { useFileContext } from "@/features/notes/providers/file-provider";
import { selectOpenedTabs, useFileStore } from "@/features/notes/store/file.store";
import { useBoolean } from "@/shared/hooks/use-boolean";
import { formatShortcut } from "@/shared/lib/tauri";
import { cn } from "@/shared/lib/utils";
import { Button, buttonVariants } from "@/shared/ui/button";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuSeparator,
	ContextMenuTrigger,
} from "@/shared/ui/context-menu";
import { SidebarTrigger } from "@/shared/ui/sidebar";
import { TabsTrigger } from "@/shared/ui/tabs";

// ----------------------------------------------------------------------

export default function EditorMenuBar() {
	const {
		editorDetailOpen,
		editorDetailToggle,
		openEncryptDialog,
		openTagsDialog,
		requestCloseTab,
		requestCloseAllTabs,
		notify,
	} = useFileContext();
	const files = useFileStore(state => state.files);
	const openedTabIds = useFileStore(state => state.openedTabIds);
	const activeTabId = useFileStore(state => state.activeTabId);
	const unlockedFileIds = useFileStore(state => state.unlockedFileIds);
	const setTabById = useFileStore(state => state.setTabById);
	const togglePinFile = useFileStore(state => state.togglePinFile);
	const deleteFile = useFileStore(state => state.deleteFile);
	const splitTabId = useEditorStore(state => state.splitTabId);
	const openSplit = useEditorStore(state => state.openSplit);
	const toggleSplit = useEditorStore(state => state.toggleSplit);
	const htmlPreviewOpen = useEditorStore(state => state.htmlPreviewOpen);
	const toggleHtmlPreview = useEditorStore(state => state.toggleHtmlPreview);
	const tabStripRef = useRef<HTMLDivElement | null>(null);
	const tabRefs = useRef<Map<string, HTMLDivElement>>(new Map());
	const [canScrollLeft, setCanScrollLeft] = useState(false);
	const [canScrollRight, setCanScrollRight] = useState(false);
	const newFileDialog = useBoolean();
	const renameFileDialog = useBoolean();
	const [renameTarget, setRenameTarget] = useState<{ id?: string; name?: string | null }>({
		id: undefined,
		name: undefined,
	});

	const updateScrollButtons = useCallback(() => {
		const el = tabStripRef.current;
		if (!el) {
			return;
		}
		setCanScrollLeft(el.scrollLeft > 1);
		setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
	}, []);

	const openedTab = useMemo(
		() => selectOpenedTabs({ files, openedTabIds }),
		[files, openedTabIds],
	);

	const activeUpdatedAt = useMemo(() => {
		if (!activeTabId) {
			return null;
		}
		return files.find(f => f.id === activeTabId)?.updatedAt ?? null;
	}, [files, activeTabId]);

	// Keep the active tab scrolled into view on tab switch AND while typing
	useEffect(() => {
		if (!activeTabId) {
			return;
		}
		const tabEl = tabRefs.current.get(activeTabId);
		const stripEl = tabStripRef.current;
		if (!tabEl || !stripEl) {
			return;
		}
		const tabRect = tabEl.getBoundingClientRect();
		const stripRect = stripEl.getBoundingClientRect();
		const isOutOfView = tabRect.left < stripRect.left || tabRect.right > stripRect.right;
		if (isOutOfView) {
			tabEl.scrollIntoView({
				behavior: "smooth",
				inline: "nearest",
				block: "nearest",
			});
		}
		updateScrollButtons();
	}, [activeTabId, activeUpdatedAt, updateScrollButtons]);

	useEffect(() => {
		updateScrollButtons();
		const el = tabStripRef.current;
		if (!el || typeof ResizeObserver === "undefined") {
			return;
		}
		const observer = new ResizeObserver(() => {
			updateScrollButtons();
		});
		observer.observe(el);
		return () => observer.disconnect();
	}, [openedTab.length, updateScrollButtons]);

	const scrollTabsBy = (delta: number) => {
		const el = tabStripRef.current;
		if (!el) {
			return;
		}
		el.scrollBy({ left: delta, behavior: "smooth" });
	};

	const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
		const el = tabStripRef.current;
		if (!el || event.deltaY === 0) {
			return;
		}
		if (el.scrollWidth > el.clientWidth) {
			el.scrollLeft += event.deltaY;
			updateScrollButtons();
		}
	};

	return (
		<div className="flex h-8 w-full flex-col border-b bg-sidebar/70">
			<div className="relative flex h-full items-center justify-between">
				<SidebarTrigger
					className="size-8 flex-shrink-0 rounded-none border-r text-muted-foreground hover:bg-accent/50 hover:text-foreground"
					title={`Toggle Sidebar (${formatShortcut("Mod+\\")})`}
				/>
				{canScrollLeft && (
					<Button
						type="button"
						variant="ghost"
						size="icon"
						onClick={() => scrollTabsBy(-180)}
						className="h-full w-6 flex-shrink-0 rounded-none border-r text-muted-foreground hover:bg-accent/60 hover:text-foreground [&_svg]:size-3.5"
						title="Scroll tabs left"
						aria-label="Scroll tabs left"
					>
						<ChevronLeft />
					</Button>
				)}
				<div
					ref={tabStripRef}
					onWheel={handleWheel}
					onScroll={updateScrollButtons}
					className="scrollbar-none flex h-full w-full items-center overflow-x-auto border-r"
				>
					{openedTab.map((file) => {
						const displayName = getFileDisplayName(file);
						const isUnlocked = Boolean(file.encrypted && unlockedFileIds.includes(file.id));
						return (
							<ContextMenu key={file.id}>
								<ContextMenuTrigger asChild>
									<div
										ref={(el) => {
											if (el) {
												tabRefs.current.set(file.id, el);
											}
											else {
												tabRefs.current.delete(file.id);
											}
										}}
										className="group/tab relative flex h-full flex-shrink-0 items-center data-[state=open]:bg-accent/70"
									>
										<TabsTrigger
											value={file.id}
											title={displayName}
											className="relative h-full min-w-28 max-w-44 justify-start gap-1.5 rounded-none border-r bg-transparent pl-2.5 pr-7 font-normal text-muted-foreground transition-colors hover:bg-background/50 hover:text-foreground before:absolute before:inset-x-0 before:top-0 before:hidden before:h-[2px] before:w-full before:bg-primary before:content-[''] data-[state=active]:bg-background data-[state=active]:font-medium data-[state=active]:text-foreground data-[state=active]:shadow-none data-[state=active]:before:block"
										>
											{file.pinned && (
												<Pin className="size-3 flex-shrink-0 text-primary" />
											)}
											{file.encrypted && (
												isUnlocked
													? <LockOpen className="size-3 flex-shrink-0 text-emerald-500" />
													: <Lock className="size-3 flex-shrink-0 text-amber-500" />
											)}
											<span className={cn("min-w-0 truncate text-left text-xs", !file.fileName && "italic opacity-80")}>
												{displayName}
											</span>
										</TabsTrigger>
										<div className="absolute right-1.5 flex size-5 flex-shrink-0 items-center justify-center">
											{!file.saved && (
												<span
													title="Cached locally (unsaved)"
													className="flex items-center justify-center group-hover/tab:hidden"
												>
													<span className="size-1.5 rounded-full bg-primary/75" />
												</span>
											)}
											<button
												type="button"
												aria-label={`Close ${displayName}`}
												title="Close tab"
												className={cn(
													buttonVariants({
														size: "icon",
														variant: "ghost",
													}),
													"size-5! hidden cursor-pointer text-muted-foreground hover:text-foreground group-hover/tab:flex",
												)}
												onClick={(e) => {
													e.stopPropagation();
													requestCloseTab(file.id);
												}}
											>
												<X className="size-3" />
											</button>
										</div>
									</div>
								</ContextMenuTrigger>
								<ContextMenuContent className="w-48">
									<ContextMenuItem onClick={() => void togglePinFile(file.id)}>
										{file.pinned
											? (
													<>
														<PinOff className="mr-2 size-3.5" />
														Unpin Note
													</>
												)
											: (
													<>
														<Pin className="mr-2 size-3.5" />
														Pin Note
													</>
												)}
									</ContextMenuItem>
									<ContextMenuItem onClick={() => openTagsDialog(file.id)}>
										<Tag className="mr-2 size-3.5" />
										Edit Tags
									</ContextMenuItem>
									<ContextMenuItem
										onClick={() => {
											if (file.encrypted && !isUnlocked) {
												void setTabById(file.id);
											}
											else {
												openEncryptDialog(file.id);
											}
										}}
									>
										{file.encrypted
											? isUnlocked
												? (
														<>
															<Lock className="mr-2 size-3.5" />
															Lock Note
														</>
													)
												: (
														<>
															<LockOpen className="mr-2 size-3.5" />
															Open to Unlock
														</>
													)
											: (
													<>
														<Lock className="mr-2 size-3.5" />
														Encrypt &amp; Lock
													</>
												)}
									</ContextMenuItem>
									<ContextMenuItem onClick={() => openSplit(file.id)}>
										<Columns2 className="mr-2 size-3.5" />
										Open to the Right (Split)
									</ContextMenuItem>
									<ContextMenuItem onClick={newFileDialog.onTrue}>
										<FilePlus className="mr-2 size-3.5" />
										New File
									</ContextMenuItem>
									<ContextMenuSeparator />
									<ContextMenuItem
										onClick={() => {
											setRenameTarget({
												id: file.id,
												name: file.fileName,
											});
											renameFileDialog.onTrue();
										}}
									>
										<Pencil className="mr-2 size-3.5" />
										Rename
									</ContextMenuItem>
									<ContextMenuItem onClick={() => requestCloseTab(file.id)}>
										<X className="mr-2 size-3.5" />
										Close Tab
									</ContextMenuItem>
									<ContextMenuItem onClick={requestCloseAllTabs}>
										<XCircle className="mr-2 size-3.5" />
										Close All Tabs
									</ContextMenuItem>
									<ContextMenuSeparator />
									<ContextMenuItem
										className="text-destructive focus:bg-destructive/10 focus:text-destructive"
										onClick={async () => {
											await deleteFile(file.id);
											notify({ ok: true, message: `Moved "${displayName}" to Trash.` });
										}}
									>
										<Trash2 className="mr-2 size-3.5" />
										Move to Trash
									</ContextMenuItem>
								</ContextMenuContent>
							</ContextMenu>
						);
					})}
				</div>
				{canScrollRight && (
					<Button
						type="button"
						variant="ghost"
						size="icon"
						onClick={() => scrollTabsBy(180)}
						className="h-full w-6 flex-shrink-0 rounded-none border-r text-muted-foreground hover:bg-accent/60 hover:text-foreground [&_svg]:size-3.5"
						title="Scroll tabs right"
						aria-label="Scroll tabs right"
					>
						<ChevronRight />
					</Button>
				)}
				<Button
					type="button"
					className={cn(
						"size-8 flex-shrink-0 rounded-none hover:bg-accent/50 hover:text-foreground",
						htmlPreviewOpen ? "text-primary" : "text-muted-foreground",
					)}
					variant="ghost"
					size="icon"
					onClick={toggleHtmlPreview}
					title={htmlPreviewOpen ? "Close HTML Live Preview" : "HTML Live Preview"}
					aria-label="Toggle HTML Live Preview"
				>
					<Globe className="size-3.5" />
				</Button>
				<Button
					type="button"
					className={cn(
						"size-8 flex-shrink-0 rounded-none hover:bg-accent/50 hover:text-foreground",
						splitTabId ? "text-primary" : "text-muted-foreground",
					)}
					variant="ghost"
					size="icon"
					onClick={() => toggleSplit(activeTabId, openedTabIds, files.map(f => f.id))}
					title={splitTabId ? "Close Split View" : "Split Editor Side-by-Side"}
					aria-label="Toggle Split Editor"
				>
					<Columns2 className="size-3.5" />
				</Button>
				<Button
					type="button"
					className="size-8 flex-shrink-0 rounded-none text-muted-foreground hover:bg-accent/50 hover:text-foreground"
					variant="ghost"
					size="icon"
					onClick={editorDetailToggle}
					title="Editor Formatting Toolbar"
					aria-label="Toggle editor formatting toolbar"
				>
					{editorDetailOpen
						? <ChevronUp />
						: <ChevronDown />}
				</Button>
			</div>
			<NewUpdateFile open={newFileDialog.value} onClose={newFileDialog.onFalse} />
			<NewUpdateFile open={renameFileDialog.value} onClose={renameFileDialog.onFalse} {...renameTarget} />
		</div>
	);
}
