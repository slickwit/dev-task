import { useEffect } from "react";

import { applyColorPresetToDom, applyThemeModeToDom, useSettingStore } from "@/store/setting.store";

interface ThemeProviderProps {
	children?: React.ReactNode;
}

export default function ThemeProvider({ children }: ThemeProviderProps) {
	const themeMode = useSettingStore(state => state.themeMode);
	const themeColorPreset = useSettingStore(state => state.themeColorPreset);

	useEffect(() => {
		applyColorPresetToDom(themeColorPreset);
	}, [themeColorPreset]);

	useEffect(() => {
		applyThemeModeToDom(themeMode);

		if (themeMode !== "system") {
			return;
		}

		const mql = window.matchMedia("(prefers-color-scheme: dark)");
		const handleChange = () => applyThemeModeToDom("system");
		mql.addEventListener("change", handleChange);
		return () => mql.removeEventListener("change", handleChange);
	}, [themeMode]);

	return <>{children}</>;
}
