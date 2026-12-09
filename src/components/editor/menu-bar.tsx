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
		<div className="flex w-full flex-col border-b">
			<div className="relative flex items-center justify-between">
				<SidebarTrigger
					className="flex-shrink-0 rounded-none border-r"
					title={`Toggle Sidebar (${formatShortcut("Mod+\\")})`}
				/>
				<div
					ref={tabStripRef}
					onWheel={handleWheel}
					className="scrollbar-none flex w-full items-center overflow-x-auto border-r"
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
								className="group/tab relative flex flex-shrink-0 items-center"
							>
								<TabsTrigger
									value={file.id}
									title={displayName}
									className="relative h-7 min-w-28 max-w-44 justify-start gap-1 rounded-none border-r pl-2 pr-6 font-normal hover:bg-foreground/5 before:absolute before:inset-x-0 before:top-0 before:hidden before:h-[1.5px] before:w-full before:bg-primary before:content-[''] data-[state=active]:before:block"
								>
									{file.pinned && (
										<Pin className="size-3 flex-shrink-0 text-primary" />
									)}
									{file.encrypted && (
										unlockedFileIds.includes(file.id)
											? <LockOpen className="size-3 flex-shrink-0 text-emerald-500" />
											: <Lock className="size-3 flex-shrink-0 text-amber-500" />
									)}
									<span className={cn("min-w-0 truncate text-left text-xs", !file.fileName && "italic opacity-85")}>
										{displayName}
									</span>
								</TabsTrigger>
								<div className="absolute right-1 flex size-5 flex-shrink-0 items-center justify-center">
									{!file.saved && (
										<span className="flex items-center justify-center group-hover/tab:hidden">
											<span className="size-2 rounded-full bg-slate-700/80 dark:bg-white/85" />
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
											"size-5! hidden cursor-pointer group-hover/tab:flex",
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
					className="size-7 flex-shrink-0 hover:bg-transparent"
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
