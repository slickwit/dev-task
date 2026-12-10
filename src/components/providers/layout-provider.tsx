import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef } from "react";

import { useFileStore } from "@/store/file.store";
import { useSettingStore } from "@/store/setting.store";

// ----------------------------------------------------------------------

interface LayoutProviderProps {
	children?: React.ReactNode;
}

const SPLASH_MIN_DURATION_MS = 650;

export default function LayoutProvider({ children }: LayoutProviderProps) {
	const settingsHydrated = useSettingStore(state => state._hasHydrated);
	const filesHydrated = useFileStore(state => state._hasHydrated);
	const closedSplashRef = useRef(false);

	useEffect(() => {
		if (!settingsHydrated || !filesHydrated || closedSplashRef.current || !isTauri()) {
			return;
		}
		if (getCurrentWindow().label !== "main") {
			return;
		}
		closedSplashRef.current = true;
		const timer = setTimeout(() => {
			void invoke("close_splashscreen").catch((error) => {
				console.error("Failed to close splashscreen:", error);
			});
		}, SPLASH_MIN_DURATION_MS);
		return () => clearTimeout(timer);
	}, [settingsHydrated, filesHydrated]);

	if (!settingsHydrated)
		return null;

	return (
		<>
			{children}
		</>
	);
}
