import { invoke, isTauri } from "@tauri-apps/api/core";
import { LazyStore } from "@tauri-apps/plugin-store";
import { z } from "zod";
import { create } from "zustand";

// ----------------------------------------------------------------------

export const PRESET_OPTIONS = [
	["default", "#88a3f1"],
	["orange", "#F97316"],
	["coffee", "#bb8658"],
	["rose", "#E11D48"],
	["zinc", "#18181B"],
	["midnight", "#d3d3d3"],
	["purple", "#7738DC"],
	["green", "#005b4c"],
] as const;

export const THEME_MODES = ["light", "dark", "system"] as const;

export const SIDEBAR_MIN_WIDTH = 160;
export const SIDEBAR_MAX_WIDTH = 400;
export const SIDEBAR_DEFAULT_WIDTH = 192;

const tauriSettingStore = new LazyStore(".settings.dat", { autoSave: 600 });

export const themePresetSchema = z.enum([
	"default",
	"orange",
	"coffee",
	"rose",
	"zinc",
	"midnight",
	"purple",
	"green",
]);
export const themeModeSchema = z.enum(THEME_MODES);
export const sidebarWidthSchema = z.number().min(SIDEBAR_MIN_WIDTH).max(SIDEBAR_MAX_WIDTH);
export const confirmCloseUnsavedSchema = z.boolean();
export const closeToTraySchema = z.boolean();

export type TThemeColorPreset = z.infer<typeof themePresetSchema>;
export type TThemeMode = z.infer<typeof themeModeSchema>;

interface ISettingState {
	themeColorPreset: TThemeColorPreset;
	themeMode: TThemeMode;
	sidebarWidth: number;
	confirmCloseUnsaved: boolean;
	closeToTray: boolean;
	_hasHydrated: boolean;
}

const defaultState: ISettingState = {
	themeColorPreset: "default",
	themeMode: "system",
	sidebarWidth: SIDEBAR_DEFAULT_WIDTH,
	confirmCloseUnsaved: true,
	closeToTray: true,
	_hasHydrated: false,
};

interface ISettingAction {
	updateColorPreset: (theme: TThemeColorPreset) => Promise<void>;
	updateThemeMode: (mode: TThemeMode) => Promise<void>;
	updateSidebarWidth: (width: number) => Promise<void>;
	updateConfirmCloseUnsaved: (confirm: boolean) => Promise<void>;
	updateCloseToTray: (enabled: boolean) => Promise<void>;
}

export function applyColorPresetToDom(preset: TThemeColorPreset) {
	if (typeof document === "undefined") {
		return;
	}
	document.documentElement.setAttribute("data-theme", preset);
}

export function applyThemeModeToDom(mode: TThemeMode) {
	if (typeof document === "undefined") {
		return;
	}
	const prefersDark = typeof window !== "undefined"
		&& window.matchMedia?.("(prefers-color-scheme: dark)").matches;
	const isDark = mode === "dark" || (mode === "system" && prefersDark);
	document.documentElement.classList.toggle("dark", isDark);
	document.documentElement.style.colorScheme = isDark ? "dark" : "light";
}

export const useSettingStore = create<ISettingState & ISettingAction>()(set => ({
	...defaultState,

	updateColorPreset: async (name) => {
		set({ themeColorPreset: name });
		applyColorPresetToDom(name);
		if (isTauri()) {
			await tauriSettingStore.set("themeColorPreset", name);
			await tauriSettingStore.save();
		}
	},

	updateThemeMode: async (mode) => {
		set({ themeMode: mode });
		applyThemeModeToDom(mode);
		if (typeof localStorage !== "undefined") {
			localStorage.setItem("theme", mode);
		}
		if (isTauri()) {
			await tauriSettingStore.set("themeMode", mode);
			await tauriSettingStore.save();
		}
	},

	updateSidebarWidth: async (width) => {
		const clamped = Math.round(Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, width)));
		set({ sidebarWidth: clamped });
		if (isTauri()) {
			await tauriSettingStore.set("sidebarWidth", clamped);
			await tauriSettingStore.save();
		}
	},

	updateConfirmCloseUnsaved: async (confirm) => {
		set({ confirmCloseUnsaved: confirm });
		if (isTauri()) {
			await tauriSettingStore.set("confirmCloseUnsaved", confirm);
			await tauriSettingStore.save();
		}
	},

	updateCloseToTray: async (enabled) => {
		set({ closeToTray: enabled });
		if (isTauri()) {
			await invoke("set_close_to_tray", { enabled }).catch((error) => {
				console.error("Failed to sync closeToTray with backend:", error);
			});
			await tauriSettingStore.set("closeToTray", enabled);
			await tauriSettingStore.save();
		}
	},
}));

async function hydrateSettingStore() {
	try {
		if (!isTauri()) {
			const storedLocalMode = typeof localStorage !== "undefined"
				? localStorage.getItem("theme")
				: null;
			const parsedLocalMode = themeModeSchema.safeParse(storedLocalMode);
			const mode = parsedLocalMode.success ? parsedLocalMode.data : "system";
			applyThemeModeToDom(mode);
			applyColorPresetToDom("default");
			useSettingStore.setState({ themeMode: mode });
			return;
		}

		const [rawPreset, rawMode, rawSidebarWidth, rawConfirmClose, rawCloseToTray] = await Promise.all([
			tauriSettingStore.get("themeColorPreset"),
			tauriSettingStore.get("themeMode"),
			tauriSettingStore.get("sidebarWidth"),
			tauriSettingStore.get("confirmCloseUnsaved"),
			tauriSettingStore.get("closeToTray"),
		]);

		let preset: TThemeColorPreset = "default";
		const parsedPreset = themePresetSchema.safeParse(rawPreset);
		if (parsedPreset.success) {
			preset = parsedPreset.data;
		}

		let mode: TThemeMode = "system";
		const parsedMode = themeModeSchema.safeParse(rawMode);
		if (parsedMode.success) {
			mode = parsedMode.data;
		}
		else if (typeof localStorage !== "undefined") {
			// Migrate legacy next-themes localStorage setting if present
			const legacyMode = themeModeSchema.safeParse(localStorage.getItem("theme"));
			if (legacyMode.success) {
				mode = legacyMode.data;
				await tauriSettingStore.set("themeMode", mode);
				await tauriSettingStore.save();
			}
		}

		const parsedWidth = sidebarWidthSchema.safeParse(rawSidebarWidth);
		const sidebarWidth = parsedWidth.success
			? parsedWidth.data
			: SIDEBAR_DEFAULT_WIDTH;

		const parsedConfirmClose = confirmCloseUnsavedSchema.safeParse(rawConfirmClose);
		const confirmCloseUnsaved = parsedConfirmClose.success
			? parsedConfirmClose.data
			: true;

		const parsedCloseToTray = closeToTraySchema.safeParse(rawCloseToTray);
		const closeToTray = parsedCloseToTray.success
			? parsedCloseToTray.data
			: true;

		applyColorPresetToDom(preset);
		applyThemeModeToDom(mode);
		useSettingStore.setState({
			themeColorPreset: preset,
			themeMode: mode,
			sidebarWidth,
			confirmCloseUnsaved,
			closeToTray,
		});

		void invoke("set_close_to_tray", { enabled: closeToTray }).catch((error) => {
			console.error("Failed to sync initial closeToTray setting:", error);
		});

		void tauriSettingStore.onKeyChange<unknown>("themeColorPreset", (value) => {
			const parsed = themePresetSchema.safeParse(value);
			if (parsed.success && parsed.data !== useSettingStore.getState().themeColorPreset) {
				applyColorPresetToDom(parsed.data);
				useSettingStore.setState({ themeColorPreset: parsed.data });
			}
		});

		void tauriSettingStore.onKeyChange<unknown>("themeMode", (value) => {
			const parsed = themeModeSchema.safeParse(value);
			if (parsed.success && parsed.data !== useSettingStore.getState().themeMode) {
				applyThemeModeToDom(parsed.data);
				useSettingStore.setState({ themeMode: parsed.data });
			}
		});
	}
	catch (error) {
		console.error("Failed to hydrate setting store:", error);
		applyColorPresetToDom("default");
		applyThemeModeToDom("system");
	}
	finally {
		useSettingStore.setState({ _hasHydrated: true });
	}
}

void hydrateSettingStore();
