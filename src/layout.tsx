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
				<SidebarProvider>
					<div className="min-h-svh w-full">
						<Menu />
						<div className="flex w-full">
							<AppSidebar />
							<main className="w-full">
								{children}
							</main>
						</div>
					</div>
				</SidebarProvider>
			</FileProvider>
		</LayoutProvider>
	);
}
