import "@fontsource-variable/inter";
import React from "react";
import ReactDOM from "react-dom/client";

import { ErrorBoundary } from "@/components/error-boundary";
import LayoutProvider from "@/components/providers/layout-provider";
import ThemeProvider from "@/components/providers/theme-provider";
import { useTodoStore } from "@/store/todo.store";

import "../../globals.css";
import App from "./app";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
	<React.StrictMode>
		<ErrorBoundary>
			<ThemeProvider>
				<TodoProvider />
			</ThemeProvider>
		</ErrorBoundary>
	</React.StrictMode>,
);

function TodoProvider() {
	const hydrated = useTodoStore(state => state._hasHydrated);
	if (!hydrated)
		return null;
	return (
		<LayoutProvider>
			<App />
		</LayoutProvider>
	);
}
