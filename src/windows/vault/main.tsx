import "@fontsource-variable/inter";
import React from "react";
import ReactDOM from "react-dom/client";

import KeyVaultApp from "@/features/vault/components/key-vault-app";
import { ErrorBoundary } from "@/shared/components/error-boundary";
import "@/globals.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
	<React.StrictMode>
		<ErrorBoundary>
			<KeyVaultApp />
		</ErrorBoundary>
	</React.StrictMode>,
);
