import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Coffee, File, FilePlus, Lock, LockOpen, Pencil, Pin, PinOff, Plus, Search, Tag, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import type { TFile } from "@/store/file.store";

import NewUpdateFile from "@/components/dialogs/new-update-file";
import { useFileContext } from "@/components/providers/file-provider";
import { Button } from "@/components/ui/button";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from "@/components/ui/context-menu";
import { Input } from "@/components/ui/input";
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useBoolean } from "@/hooks/use-boolean";
import { getFileDisplayName } from "@/lib/file-display";
import { getTagBadgeClass, getTagDotClass } from "@/lib/tags";
import { cn } from "@/lib/utils";
import { useFileStore } from "@/store/file.store";

export default function AppSidebar() {
	const activeTabId = useFileStore(state => state.activeTabId);
	const files = useFileStore(state => state.files);
	const trashedFiles = useFileStore(state => state.trashedFiles);
	const unlockedFileIds = useFileStore(state => state.unlockedFileIds);
	const setTabById = useFileStore(state => state.setTabById);
	const deleteFile = useFileStore(state => state.deleteFile);
	const togglePinFile = useFileStore(state => state.togglePinFile);
	const { openEncryptDialog, openTagsDialog, openTrashDialog, notify } = useFileContext();

	const [filterQuery, setFilterQuery] = useState("");
	const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null);
	const [selFileDetail, setSelFileDetail] = useState<{ name?: string | null; id?: string }>({
		name: undefined,
		id: undefined,
	});
	const updateFileDialog = useBoolean();
	const newFileDialog = useBoolean();
	const contentRef = useRef<HTMLDivElement | null>(null);
	const itemRefs = useRef<Map<string, HTMLLIElement>>(new Map());
	const [lastPinnedId, setLastPinnedId] = useState<string | null>(null);

	const allTags = useMemo(() => {
		const counts = new Map<string, number>();
		for (const file of files) {
			for (const tag of file.tags ?? []) {
				counts.set(tag, (counts.get(tag) ?? 0) + 1);
			}
		}
		return Array.from(counts.entries())
			.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
			.map(([tag]) => tag);
	}, [files]);

	// Clear tag filter if that tag no longer exists on any note
	useEffect(() => {
		if (activeTagFilter && !allTags.includes(activeTagFilter)) {
			setActiveTagFilter(null);
		}
	}, [activeTagFilter, allTags]);

	const { pinnedFiles, unpinnedFiles, visibleCount } = useMemo(() => {
		const q = filterQuery.trim().toLowerCase();
		const tagQuery = q.replace(/^#/, "");
		const pinned: TFile[] = [];
		const unpinned: TFile[] = [];

		for (const file of files) {
			if (activeTagFilter && !(file.tags ?? []).includes(activeTagFilter)) {
				continue;
			}
			if (q) {
				const title = getFileDisplayName(file, 50).toLowerCase();
				const matchesTag = (file.tags ?? []).some(t => t.includes(tagQuery));
				if (!title.includes(q) && !matchesTag) {
					continue;
				}
			}
			if (file.pinned) {
				pinned.push(file);
			}
			else {
				unpinned.push(file);
			}
		}
		return {
			pinnedFiles: pinned,
			unpinnedFiles: unpinned,
			visibleCount: pinned.length + unpinned.length,
		};
	}, [files, filterQuery, activeTagFilter]);

	const activeFileMeta = useMemo(() => {
		if (!activeTabId) {
			return { updatedAt: null, pinned: false };
		}
		const active = files.find(f => f.id === activeTabId);
		return {
			updatedAt: active?.updatedAt ?? null,
			pinned: Boolean(active?.pinned),
		};
	}, [files, activeTabId]);

	const scrollFileIntoView = (fileId: string, forceTop = false) => {
		requestAnimationFrame(() => {
			const itemEl = itemRefs.current.get(fileId);
			const containerEl = contentRef.current;
			if (!itemEl || !containerEl) {
				return;
			}
			if (forceTop) {
				itemEl.scrollIntoView({
					behavior: "smooth",
					block: "start",
				});
				return;
			}
			const itemRect = itemEl.getBoundingClientRect();
			const containerRect = containerEl.getBoundingClientRect();
			const isOutOfView = itemRect.top < containerRect.top || itemRect.bottom > containerRect.bottom;
			if (isOutOfView) {
				itemEl.scrollIntoView({
					behavior: "smooth",
					block: "nearest",
				});
			}
		});
	};

	useEffect(() => {
		if (!activeTabId) {
			return;
		}
		scrollFileIntoView(activeTabId, activeFileMeta.pinned);
	}, [activeTabId, activeFileMeta.updatedAt, activeFileMeta.pinned]);

	useEffect(() => {
		if (!lastPinnedId) {
			return;
		}
		scrollFileIntoView(lastPinnedId, true);
		setLastPinnedId(null);
	}, [lastPinnedId, pinnedFiles.length]);

	const handleOpenExternalLink = async () => {
		const url = "https://www.buymeacoffee.com/dykennethrx";
		try {
			if (isTauri()) {
				await openUrl(url);
			}
			else {
				window.open(url, "_blank", "noopener,noreferrer");
			}
		}
		catch (error) {
			console.error("Failed to open external link:", error);
		}
	};

	const renderFileItem = (f: TFile) => {
		const displayName = getFileDisplayName(f);
		const isUnlocked = Boolean(f.encrypted && unlockedFileIds.includes(f.id));
		const tags = f.tags ?? [];
		const tooltip = tags.length > 0
			? `${displayName} (${tags.map(t => `#${t}`).join(" ")})`
			: displayName;
		return (
			<ContextMenu key={f.id}>
				<SidebarMenuItem
					ref={(el) => {
						if (el) {
							itemRefs.current.set(f.id, el);
						}
						else {
							itemRefs.current.delete(f.id);
						}
					}}
				>
					<ContextMenuTrigger asChild>
						<SidebarMenuButton
							isActive={f.id === activeTabId}
							title={tooltip}
							onClick={() => {
								void setTabById(f.id);
							}}
							className="h-7 rounded-md px-2 text-xs text-sidebar-foreground/90 transition-colors hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground [&>svg]:size-3.5"
						>
							{f.pinned
								? <Pin className="text-primary" />
								: f.encrypted
									? isUnlocked
										? <LockOpen className="text-emerald-500" />
										: <Lock className="text-amber-500" />
									: <File className="text-muted-foreground" />}
							<span className={cn("min-w-0 flex-1 truncate", !f.fileName && "italic opacity-80")}>
								{displayName}
							</span>
							{tags.length > 0 && (
								<span className="ml-auto flex flex-shrink-0 items-center gap-0.5">
									{tags.slice(0, 2).map(tag => (
										<span
											key={tag}
											className={cn("size-1.5 rounded-full", getTagDotClass(tag))}
											title={`#${tag}`}
										/>
									))}
								</span>
							)}
							{f.pinned && f.encrypted && (
								isUnlocked
									? <LockOpen className="size-3 flex-shrink-0 text-emerald-500" />
									: <Lock className="size-3 flex-shrink-0 text-amber-500" />
							)}
						</SidebarMenuButton>
					</ContextMenuTrigger>
				</SidebarMenuItem>
				<ContextMenuContent className="w-48">
					<ContextMenuItem
						onClick={() => {
							const willPin = !f.pinned;
							void togglePinFile(f.id);
							if (willPin) {
								setLastPinnedId(f.id);
							}
						}}
					>
						{f.pinned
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
					<ContextMenuItem onClick={() => openTagsDialog(f.id)}>
						<Tag className="mr-2 size-3.5" />
						Edit Tags…
					</ContextMenuItem>
					<ContextMenuItem
						onClick={() => {
							if (f.encrypted && !isUnlocked) {
								void setTabById(f.id);
							}
							else {
								openEncryptDialog(f.id);
							}
						}}
					>
						{f.encrypted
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
										Encrypt &amp; Lock…
									</>
								)}
					</ContextMenuItem>
					<ContextMenuItem onClick={newFileDialog.onTrue}>
						<FilePlus className="mr-2 size-3.5" />
						New File
					</ContextMenuItem>
					<ContextMenuSeparator />
					<ContextMenuItem onClick={() => {
						setSelFileDetail({
							id: f.id,
							name: f.fileName,
						});
						updateFileDialog.onTrue();
					}}
					>
						<Pencil className="mr-2 size-3.5" />
						Rename
					</ContextMenuItem>
					<ContextMenuItem
						className="text-destructive focus:bg-destructive/10 focus:text-destructive"
						onClick={async () => {
							await deleteFile(f.id);
							notify({ ok: true, message: `Moved "${displayName}" to Trash.` });
						}}
					>
						<Trash2 className="mr-2 size-3.5" />
						Move to Trash
					</ContextMenuItem>
				</ContextMenuContent>
			</ContextMenu>
		);
	};

	return (
		<>
			<Sidebar>
				<SidebarHeader className="flex h-8 flex-row items-center justify-between border-b px-2.5 py-0">
					<div className="flex items-center gap-1.5">
						<span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
							Explorer
						</span>
						<span className="rounded-full bg-sidebar-accent px-1.5 py-0 text-[10px] font-medium tabular-nums text-muted-foreground">
							{files.length}
						</span>
					</div>
					<Button
						type="button"
						variant="ghost"
						size="icon"
						onClick={newFileDialog.onTrue}
						className="size-6 text-muted-foreground hover:bg-sidebar-accent hover:text-foreground [&_svg]:size-3.5"
						title="New File"
						aria-label="New File"
					>
						<Plus />
					</Button>
				</SidebarHeader>

				{/* Sidebar quick filter & tag pills */}
				<div className="space-y-1.5 border-b border-sidebar-border/70 px-2 py-1.5">
					<div className="relative flex items-center">
						<Search className="pointer-events-none absolute left-2 size-3 text-muted-foreground" />
						<Input
							value={filterQuery}
							onChange={e => setFilterQuery(e.target.value)}
							placeholder="Filter notes…"
							className="h-6 bg-background/60 pr-6 pl-6 text-[11px]"
						/>
						{filterQuery && (
							<button
								type="button"
								onClick={() => setFilterQuery("")}
								className="absolute right-1.5 text-muted-foreground hover:text-foreground"
								aria-label="Clear sidebar filter"
							>
								<X className="size-3" />
							</button>
						)}
					</div>
					{allTags.length > 0 && (
						<div className="scrollbar-none flex items-center gap-1 overflow-x-auto pb-0.5">
							<button
								type="button"
								onClick={() => setActiveTagFilter(null)}
								className={cn(
									"flex-shrink-0 rounded-full border px-1.5 py-0 text-[10px] font-medium transition-colors",
									activeTagFilter === null
										? "border-primary/40 bg-primary/15 text-primary"
										: "border-transparent bg-sidebar-accent/60 text-muted-foreground hover:text-foreground",
								)}
							>
								All
							</button>
							{allTags.map(tag => (
								<button
									key={tag}
									type="button"
									onClick={() => setActiveTagFilter(prev => (prev === tag
										? null
										: tag))}
									className={cn(
										"flex-shrink-0 rounded-full border px-1.5 py-0 text-[10px] font-medium transition-colors",
										activeTagFilter === tag
											? getTagBadgeClass(tag)
											: "border-transparent bg-sidebar-accent/60 text-muted-foreground hover:text-foreground",
									)}
								>
									#{tag}
								</button>
							))}
						</div>
					)}
				</div>

				<ContextMenu>
					<ContextMenuTrigger asChild>
						<SidebarContent ref={contentRef} className="px-1.5 py-1.5">
							{visibleCount === 0 && (filterQuery || activeTagFilter) && (
								<div className="px-2 py-6 text-center text-xs text-muted-foreground">
									<p>No matching notes.</p>
									<button
										type="button"
										onClick={() => {
											setFilterQuery("");
											setActiveTagFilter(null);
										}}
										className="mt-1 text-[11px] text-primary hover:underline"
									>
										Reset filter
									</button>
								</div>
							)}
							{pinnedFiles.length > 0 && (
								<div className="mb-1.5 border-b border-sidebar-border/70 pb-1.5">
									<div className="flex items-center gap-1 px-2 pt-0.5 pb-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
										<Pin className="size-2.5 text-primary/80" />
										<span>Pinned</span>
									</div>
									<SidebarMenu className="gap-0.5">
										{pinnedFiles.map(renderFileItem)}
									</SidebarMenu>
								</div>
							)}
							<div>
								{pinnedFiles.length > 0 && unpinnedFiles.length > 0 && (
									<div className="px-2 pt-0.5 pb-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
										Notes
									</div>
								)}
								<SidebarMenu className="gap-0.5">
									{unpinnedFiles.map(renderFileItem)}
								</SidebarMenu>
							</div>
						</SidebarContent>
					</ContextMenuTrigger>
					<ContextMenuContent className="w-40">
						<ContextMenuItem onClick={newFileDialog.onTrue}>
							New File
						</ContextMenuItem>
					</ContextMenuContent>
				</ContextMenu>
				<SidebarFooter className="gap-1 border-t border-sidebar-border/70 p-1.5">
					<button
						type="button"
						onClick={openTrashDialog}
						className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
						title="Open Trash / Recently Deleted"
					>
						<span className="flex items-center gap-1.5">
							<Trash2 className="size-3.5" />
							<span>Trash</span>
						</span>
						{trashedFiles.length > 0 && (
							<span className="rounded-full bg-sidebar-accent px-1.5 py-0 text-[10px] tabular-nums text-foreground">
								{trashedFiles.length}
							</span>
						)}
					</button>
					<button
						type="button"
						onClick={() => void handleOpenExternalLink()}
						className="flex w-full items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
						title="Support DevTask~ on Buy Me A Coffee"
						aria-label="Support on Buy Me A Coffee"
					>
						<Coffee className="size-3.5 text-amber-500" />
						<span>Buy me a coffee</span>
					</button>
				</SidebarFooter>
			</Sidebar>
			<NewUpdateFile open={newFileDialog.value} onClose={newFileDialog.onFalse} />
			<NewUpdateFile open={updateFileDialog.value} onClose={updateFileDialog.onFalse} {...selFileDetail} />
		</>
	);
}
