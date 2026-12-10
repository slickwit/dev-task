import "@fontsource-variable/inter";
import React from "react";
import ReactDOM from "react-dom/client";

import SettingsApp from "@/features/settings/components/settings-app";
import { ErrorBoundary } from "@/shared/components/error-boundary";
import "@/globals.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
	<React.StrictMode>
		<ErrorBoundary>
			<SettingsApp />
		</ErrorBoundary>
	</React.StrictMode>,
);
