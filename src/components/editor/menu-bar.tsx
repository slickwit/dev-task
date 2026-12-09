import { ChevronDown, ChevronUp, Lock, LockOpen, Pin, X } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { TabsTrigger } from "@/components/ui/tabs";
import { getFileDisplayName } from "@/lib/file-display";
import { formatShortcut } from "@/lib/tauri";
import { cn } from "@/lib/utils";
import { selectOpenedTabs, useFileStore } from "@/store/file.store";

import { useFileContext } from "../providers/file-provider";

// ----------------------------------------------------------------------

export default function EditorMenuBar() {
	const { editorDetailOpen, editorDetailToggle, requestCloseTab } = useFileContext();
	const files = useFileStore(state => state.files);
	const openedTabIds = useFileStore(state => state.openedTabIds);
	const activeTabId = useFileStore(state => state.activeTabId);
	const unlockedFileIds = useFileStore(state => state.unlockedFileIds);
	const tabStripRef = useRef<HTMLDivElement | null>(null);
	const tabRefs = useRef<Map<string, HTMLDivElement>>(new Map());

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
	}, [activeTabId, activeUpdatedAt]);

	const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
		const el = tabStripRef.current;
		if (!el || event.deltaY === 0) {
			return;
		}
		if (el.scrollWidth > el.clientWidth) {
			el.scrollLeft += event.deltaY;
		}
	};

	return (
		<div className="flex h-8 w-full flex-col border-b bg-sidebar/70">
			<div className="relative flex h-full items-center justify-between">
				<SidebarTrigger
					className="size-8 flex-shrink-0 rounded-none border-r text-muted-foreground hover:bg-accent/50 hover:text-foreground"
					title={`Toggle Sidebar (${formatShortcut("Mod+\\")})`}
				/>
				<div
					ref={tabStripRef}
					onWheel={handleWheel}
					className="scrollbar-none flex h-full w-full items-center overflow-x-auto border-r"
				>
					{openedTab.map((file) => {
						const displayName = getFileDisplayName(file);
						return (
							<div
								key={file.id}
								ref={(el) => {
									if (el) {
										tabRefs.current.set(file.id, el);
									}
									else {
										tabRefs.current.delete(file.id);
									}
								}}
								className="group/tab relative flex h-full flex-shrink-0 items-center"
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
										unlockedFileIds.includes(file.id)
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
						);
					})}
				</div>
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
		</div>
	);
}
