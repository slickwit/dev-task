import AppSidebar from "@/components/app-sidebar";
import Menu from "@/components/menu";
import { FileProvider } from "@/components/providers/file-provider";
import { SidebarProvider } from "@/components/ui/sidebar";

import LayoutProvider from "./components/providers/layout-provider";

// ----------------------------------------------------------------------

interface LayoutProps {
	children?: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
	return (
		<LayoutProvider>
			<FileProvider>
				<div className="flex h-svh w-full flex-col overflow-hidden">
					<Menu />
					<div className="min-h-0 flex-1 overflow-hidden">
						<SidebarProvider className="h-full min-h-0">
							<AppSidebar />
							<main className="h-full min-h-0 min-w-0 flex-1 overflow-hidden">
								{children}
							</main>
						</SidebarProvider>
					</div>
				</div>
			</FileProvider>
		</LayoutProvider>
	);
}
