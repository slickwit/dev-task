import { ChevronDown, ChevronUp, X } from "lucide-react";
import { useMemo } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { TabsTrigger } from "@/components/ui/tabs";
import { getFileDisplayName } from "@/lib/file-display";
import { cn } from "@/lib/utils";
import { selectOpenedTabs, useFileStore } from "@/store/file.store";

import { useFileContext } from "../providers/file-provider";

// ----------------------------------------------------------------------

export default function EditorMenuBar() {
	const { editorDetailOpen, editorDetailToggle } = useFileContext();
	const files = useFileStore(state => state.files);
	const openedTabIds = useFileStore(state => state.openedTabIds);
	const closeTab = useFileStore(state => state.closeTab);
	const openedTab = useMemo(
		() => selectOpenedTabs({
			files,
			openedTabIds,
			activeTabId: null,
			_hasHydrated: true,
		}),
		[files, openedTabIds],
	);

	return (
		<div className="flex w-full flex-col border-b">
			<div className="relative flex items-center justify-between">
				<SidebarTrigger className="flex-shrink-0 rounded-none border-r" />
				<div className="scrollbar-none flex w-full items-center overflow-x-auto border-r">
					{openedTab.map((file) => {
						const displayName = getFileDisplayName(file);
						return (
							<div key={file.id} className="group/tab relative flex flex-shrink-0 items-center">
								<TabsTrigger
									value={file.id}
									title={displayName}
									className="relative h-7 min-w-28 max-w-48 justify-between rounded-none border-r pl-2 pr-6 font-normal hover:bg-foreground/5 before:absolute before:inset-x-0 before:top-0 before:hidden before:h-[1.5px] before:w-full before:bg-primary before:content-[''] data-[state=active]:before:block"
								>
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
											void closeTab(file.id);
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
