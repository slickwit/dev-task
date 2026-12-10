import { useEffect } from "react";

import { applyResolvedThemeToDom, useSettingStore } from "@/features/settings/store/setting.store";

interface ThemeProviderProps {
	children?: React.ReactNode;
}

export default function ThemeProvider({ children }: ThemeProviderProps) {
	const themeMode = useSettingStore(state => state.themeMode);
	const themeColorPreset = useSettingStore(state => state.themeColorPreset);
	const customThemes = useSettingStore(state => state.customThemes);
	const activeCustomThemeId = useSettingStore(state => state.activeCustomThemeId);

	useEffect(() => {
		applyResolvedThemeToDom({
			themeColorPreset,
			themeMode,
			customThemes,
			activeCustomThemeId,
		});

		if (themeMode !== "system") {
			return;
		}

		const mql = window.matchMedia("(prefers-color-scheme: dark)");
		const handleChange = () => {
			applyResolvedThemeToDom(useSettingStore.getState());
		};
		mql.addEventListener("change", handleChange);
		return () => mql.removeEventListener("change", handleChange);
	}, [
		themeColorPreset,
		themeMode,
		customThemes,
		activeCustomThemeId,
	]);

	return <>{children}</>;
}
