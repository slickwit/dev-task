import React from "react";
import ReactDOM from "react-dom/client";

import { ErrorBoundary } from "@/components/error-boundary";
import ThemeProvider from "@/components/providers/theme-provider";

import App from "./App";
import Layout from "./layout";
import "./globals.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
	<React.StrictMode>
		<ErrorBoundary>
			<ThemeProvider attribute="class" defaultTheme="system" enableSystem>
				<Layout>
					<App />
				</Layout>
			</ThemeProvider>
		</ErrorBoundary>
	</React.StrictMode>,
);
