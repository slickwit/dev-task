import { useState } from "react";

import AppSidebar from "@/components/app-sidebar";
import Menu from "@/components/menu";
import { FileProvider } from "@/components/providers/file-provider";
import { SidebarProvider } from "@/components/ui/sidebar";
import { useSettingStore } from "@/store/setting.store";

import LayoutProvider from "./components/providers/layout-provider";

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
