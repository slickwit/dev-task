import { useState } from "react";

import AppSidebar from "@/features/notes/components/app-sidebar";
import { FileProvider } from "@/features/notes/providers/file-provider";
import { useSettingStore } from "@/features/settings/store/setting.store";
import Menu from "@/features/shell/components/menu";
import LayoutProvider from "@/features/shell/providers/layout-provider";
import { SidebarProvider } from "@/shared/ui/sidebar";

// ----------------------------------------------------------------------

interface LayoutProps {
	children?: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
	return (
		<LayoutProvider>
			<LayoutContent>{children}</LayoutContent>
		</LayoutProvider>
	);
}

function LayoutContent({ children }: LayoutProps) {
	const sidebarWidth = useSettingStore(state => state.sidebarWidth);
	const updateSidebarWidth = useSettingStore(state => state.updateSidebarWidth);
	const [sidebarOpen, setSidebarOpen] = useState(true);

	return (
		<FileProvider>
			<div className="flex h-svh w-full flex-col overflow-hidden">
				<Menu
					sidebarOpen={sidebarOpen}
					onToggleSidebar={() => setSidebarOpen(prev => !prev)}
				/>
				<div className="min-h-0 flex-1 overflow-hidden">
					<SidebarProvider
						className="h-full min-h-0"
						open={sidebarOpen}
						onOpenChange={setSidebarOpen}
						defaultWidth={sidebarWidth}
						onWidthCommit={width => void updateSidebarWidth(width)}
					>
						<AppSidebar />
						<main className="h-full min-h-0 min-w-0 flex-1 overflow-hidden">
							{children}
						</main>
					</SidebarProvider>
				</div>
			</div>
		</FileProvider>
	);
}
