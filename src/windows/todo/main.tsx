import "@fontsource-variable/inter";
import React from "react";
import ReactDOM from "react-dom/client";

import ThemeProvider from "@/features/settings/providers/theme-provider";
import LayoutProvider from "@/features/shell/providers/layout-provider";
import TodoWindowApp from "@/features/todos/components/todo-window-app";
import { useTodoStore } from "@/features/todos/store/todo.store";

import "../../globals.css";
import { ErrorBoundary } from "@/shared/components/error-boundary";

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
			<TodoWindowApp />
		</LayoutProvider>
	);
}
