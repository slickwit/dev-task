import { getCurrentWindow } from "@tauri-apps/api/window";
import { AlertCircle, CheckCircle2, Minus, ShieldCheck, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";

import type { ExportImportFeedback } from "@/shared/types/shared.types";

import ThemeProvider from "@/features/settings/providers/theme-provider";
import { useSettingStore } from "@/features/settings/store/setting.store";
import KeyVaultWorkspace from "@/features/vault/components/key-vault-workspace";
import { cn } from "@/shared/lib/utils";

export default function KeyVaultApp() {
	const hydrated = useSettingStore(state => state._hasHydrated);
	const [toast, setToast] = useState<ExportImportFeedback | null>(null);
	const toastTimerRef = useRef<number | null>(null);

	const notify = useCallback((feedback: ExportImportFeedback) => {
		if (feedback.cancelled || !feedback.message) {
			return;
		}
		setToast(feedback);
		if (toastTimerRef.current) {
			window.clearTimeout(toastTimerRef.current);
		}
		toastTimerRef.current = window.setTimeout(() => {
			setToast(null);
		}, 3600);
	}, []);

	if (!hydrated) {
		return null;
	}

	const appWindow = getCurrentWindow();

	return (
		<ThemeProvider>
			<div className="flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground">
				<header
					data-tauri-drag-region
					className="flex h-9 shrink-0 items-center justify-between border-b border-border/70 bg-muted/20 px-3 select-none"
				>
					<div className="flex items-center gap-2 text-xs font-semibold" data-tauri-drag-region>
						<ShieldCheck className="h-4 w-4 text-emerald-500" />
						<span data-tauri-drag-region>DevTask~ Key Vault</span>
					</div>
					<div className="flex items-center gap-1">
						<button
							type="button"
							onClick={() => void appWindow.minimize()}
							className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
							title="Minimize"
						>
							<Minus className="h-3.5 w-3.5" />
						</button>
						<button
							type="button"
							onClick={() => void appWindow.close()}
							className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-destructive hover:text-destructive-foreground"
							title="Close"
						>
							<X className="h-3.5 w-3.5" />
						</button>
					</div>
				</header>

				<main className="flex min-h-0 flex-1 flex-col gap-2 p-4">
					<p className="shrink-0 text-xs text-muted-foreground">
						Encrypted storage (Argon2id + AES-256-GCM) for `.pem`, SSH keys, recovery files, and folders. Drag & drop files or folders directly below.
					</p>
					<KeyVaultWorkspace active onNotify={notify} />
				</main>

				{toast && (
					<div
						role="status"
						aria-live="polite"
						className={cn(
							"fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-md border px-3 py-2 text-xs shadow-lg",
							toast.ok
								? "bg-popover text-popover-foreground"
								: "border-destructive bg-destructive text-destructive-foreground",
						)}
					>
						{toast.ok
							? <CheckCircle2 className="size-3.5 text-emerald-500" />
							: <AlertCircle className="size-3.5" />}
						<span>{toast.message}</span>
					</div>
				)}
			</div>
		</ThemeProvider>
	);
}
