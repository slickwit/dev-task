import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { File, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import BuyMeCoffeImage from "@/assets/bmc-button.png";
import NewUpdateFile from "@/components/dialogs/new-update-file";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from "@/components/ui/context-menu";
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
import { cn } from "@/lib/utils";
import { useFileStore } from "@/store/file.store";

export default function AppSidebar() {
	const activeTabId = useFileStore(state => state.activeTabId);
	const files = useFileStore(state => state.files);
	const setTabById = useFileStore(state => state.setTabById);
	const deleteFile = useFileStore(state => state.deleteFile);

	const [selFileDetail, setSelFileDetail] = useState<{ name?: string | null; id?: string }>({
		name: undefined,
		id: undefined,
	});
	const updateFileDialog = useBoolean();
	const newFileDialog = useBoolean();
	const contentRef = useRef<HTMLDivElement | null>(null);
	const itemRefs = useRef<Map<string, HTMLLIElement>>(new Map());

	const activeUpdatedAt = useMemo(() => {
		if (!activeTabId) {
			return null;
		}
		return files.find(f => f.id === activeTabId)?.updatedAt ?? null;
	}, [files, activeTabId]);

	useEffect(() => {
		if (!activeTabId) {
			return;
		}
		const itemEl = itemRefs.current.get(activeTabId);
		const containerEl = contentRef.current;
		if (!itemEl || !containerEl) {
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
	}, [activeTabId, activeUpdatedAt]);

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

	return (
		<>
			<Sidebar>
				<SidebarHeader className="border-b p-2">
					<SidebarMenu>
						<SidebarMenuItem>
							<SidebarMenuButton
								className="justify-center hover:bg-primary hover:text-primary-foreground"
								onClick={newFileDialog.onTrue}
							>
								<Plus />
								New File
							</SidebarMenuButton>
						</SidebarMenuItem>
					</SidebarMenu>
				</SidebarHeader>
				<ContextMenu>
					<ContextMenuTrigger asChild>
						<SidebarContent ref={contentRef}>
							<SidebarMenu className="gap-0">
								{files.map((f) => {
									const displayName = getFileDisplayName(f);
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
														title={displayName}
														onClick={() => {
															void setTabById(f.id);
														}}
														className="truncate rounded-none text-sm hover:bg-primary hover:text-primary-foreground data-[state=open]:bg-primary data-[state=open]:text-primary-foreground [&>svg]:size-3.5"
													>
														<File />
														<span className={cn("truncate", !f.fileName && "italic opacity-85")}>
															{displayName}
														</span>
													</SidebarMenuButton>
												</ContextMenuTrigger>
											</SidebarMenuItem>
											<ContextMenuContent className="w-40">
												<ContextMenuItem onClick={newFileDialog.onTrue}>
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
													Rename
												</ContextMenuItem>
												<ContextMenuItem onClick={() => {
													void deleteFile(f.id);
												}}
												>
													Delete
												</ContextMenuItem>
											</ContextMenuContent>
										</ContextMenu>
									);
								})}
							</SidebarMenu>
						</SidebarContent>
					</ContextMenuTrigger>
					<ContextMenuContent className="w-40">
						<ContextMenuItem onClick={newFileDialog.onTrue}>
							New File
						</ContextMenuItem>
					</ContextMenuContent>
				</ContextMenu>
				<SidebarFooter className="items-center">
					<button
						type="button"
						onClick={() => void handleOpenExternalLink()}
						className="w-36 max-w-full"
						title="Support on Buy Me A Coffee"
						aria-label="Support on Buy Me A Coffee"
					>
						<img src={BuyMeCoffeImage} alt="Buy Me A Coffee" width={200} height={200} />
					</button>
				</SidebarFooter>
			</Sidebar>
			<NewUpdateFile open={newFileDialog.value} onClose={newFileDialog.onFalse} />
			<NewUpdateFile open={updateFileDialog.value} onClose={updateFileDialog.onFalse} {...selFileDetail} />
		</>
	);
}
