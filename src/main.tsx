import "@fontsource-variable/inter";
import React from "react";
import ReactDOM from "react-dom/client";

import ThemeProvider from "@/features/settings/providers/theme-provider";
import { ErrorBoundary } from "@/shared/components/error-boundary";

import App from "./app";
import Layout from "./layout";
import "./globals.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
	<React.StrictMode>
		<ErrorBoundary>
			<ThemeProvider>
				<Layout>
					<App />
				</Layout>
			</ThemeProvider>
		</ErrorBoundary>
	</React.StrictMode>,
);
