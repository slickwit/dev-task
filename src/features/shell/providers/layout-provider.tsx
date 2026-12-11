import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef } from "react";

import { useFileStore } from "@/features/notes/store/file.store";
import { useSettingStore } from "@/features/settings/store/setting.store";
import { closeSplashscreen } from "@/features/shell/api/shell.api";
import { useTodoStore } from "@/features/todos/store/todo.store";

// ----------------------------------------------------------------------

interface LayoutProviderProps {
	children?: React.ReactNode;
}

const SPLASH_MIN_DURATION_MS = 650;

export default function LayoutProvider({ children }: LayoutProviderProps) {
	const settingsHydrated = useSettingStore(state => state._hasHydrated);
	const filesHydrated = useFileStore(state => state._hasHydrated);
	const todosHydrated = useTodoStore(state => state._hasHydrated);
	const closedSplashRef = useRef(false);

	useEffect(() => {
		if (!settingsHydrated || !filesHydrated || !todosHydrated || closedSplashRef.current || !isTauri()) {
			return;
		}
		if (getCurrentWindow().label !== "main") {
			return;
		}
		closedSplashRef.current = true;
		const timer = setTimeout(() => {
			void closeSplashscreen().catch((error) => {
				console.error("Failed to close splashscreen:", error);
			});
		}, SPLASH_MIN_DURATION_MS);
		return () => clearTimeout(timer);
	}, [settingsHydrated, filesHydrated, todosHydrated]);

	if (!settingsHydrated || !todosHydrated)
		return null;

	return (
		<>
			{children}
		</>
	);
}
