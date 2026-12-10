import "@fontsource-variable/inter";
import React from "react";
import ReactDOM from "react-dom/client";

import { ErrorBoundary } from "@/components/error-boundary";
import SettingsApp from "@/components/settings/settings-app";
import "@/globals.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
	<React.StrictMode>
		<ErrorBoundary>
			<SettingsApp />
		</ErrorBoundary>
	</React.StrictMode>,
);
