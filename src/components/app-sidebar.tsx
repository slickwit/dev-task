import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { File, Lock, LockOpen, Pin, PinOff, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import type { TFile } from "@/store/file.store";

import BuyMeCoffeImage from "@/assets/bmc-button.png";
import NewUpdateFile from "@/components/dialogs/new-update-file";
import { useFileContext } from "@/components/providers/file-provider";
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
	const unlockedFileIds = useFileStore(state => state.unlockedFileIds);
	const setTabById = useFileStore(state => state.setTabById);
	const deleteFile = useFileStore(state => state.deleteFile);
	const togglePinFile = useFileStore(state => state.togglePinFile);
	const { openEncryptDialog } = useFileContext();

	const [selFileDetail, setSelFileDetail] = useState<{ name?: string | null; id?: string }>({
		name: undefined,
		id: undefined,
	});
	const updateFileDialog = useBoolean();
	const newFileDialog = useBoolean();
	const contentRef = useRef<HTMLDivElement | null>(null);
	const itemRefs = useRef<Map<string, HTMLLIElement>>(new Map());
	const [lastPinnedId, setLastPinnedId] = useState<string | null>(null);

	const { pinnedFiles, unpinnedFiles } = useMemo(() => {
		const pinned: TFile[] = [];
		const unpinned: TFile[] = [];
		for (const file of files) {
			if (file.pinned) {
				pinned.push(file);
			}
			else {
				unpinned.push(file);
			}
		}
		return { pinnedFiles: pinned, unpinnedFiles: unpinned };
	}, [files]);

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
							{f.pinned
								? <Pin className="text-primary group-hover/menu-item:text-current" />
								: f.encrypted
									? isUnlocked
										? <LockOpen className="text-emerald-500 group-hover/menu-item:text-current" />
										: <Lock className="text-amber-500 group-hover/menu-item:text-current" />
									: <File />}
							<span className={cn("min-w-0 flex-1 truncate", !f.fileName && "italic opacity-85")}>
								{displayName}
							</span>
							{f.pinned && f.encrypted && (
								isUnlocked
									? <LockOpen className="ml-auto size-3 flex-shrink-0 text-emerald-500 group-hover/menu-item:text-current" />
									: <Lock className="ml-auto size-3 flex-shrink-0 text-amber-500 group-hover/menu-item:text-current" />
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
							{pinnedFiles.length > 0 && (
								<div className="border-b pb-1">
									<div className="flex items-center gap-1 px-2.5 pt-2 pb-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
										<Pin className="size-2.5" />
										<span>Pinned</span>
									</div>
									<SidebarMenu className="gap-0">
										{pinnedFiles.map(renderFileItem)}
									</SidebarMenu>
								</div>
							)}
							<div>
								{pinnedFiles.length > 0 && unpinnedFiles.length > 0 && (
									<div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
										Notes
									</div>
								)}
								<SidebarMenu className="gap-0">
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
