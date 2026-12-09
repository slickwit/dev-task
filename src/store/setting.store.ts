import { isTauri } from "@tauri-apps/api/core";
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

const tauriSettingStore = new LazyStore(".settings.dat", { autoSave: 600 });

const settingSchema = z.object({
	themeColorPreset: z.enum(["default", "orange", "coffee", "rose", "zinc", "midnight", "purple", "green"]),
});

interface ISettingState extends z.infer<typeof settingSchema> {
	_hasHydrated: boolean;
}

const defaultState: ISettingState = {
	themeColorPreset: "default",
	_hasHydrated: false,
};

interface ISettingAction {
	updateColorPreset: (theme: ISettingState["themeColorPreset"]) => Promise<void>;
}

export const useSettingStore = create<ISettingState & ISettingAction>()(set => ({
	...defaultState,
	updateColorPreset: async (name) => {
		set({ themeColorPreset: name });
		document.documentElement?.setAttribute?.("data-theme", name);
		if (isTauri()) {
			await tauriSettingStore.set("themeColorPreset", name);
			await tauriSettingStore.save();
		}
	},
}));

async function hydrateSettingStore() {
	try {
		if (!isTauri()) {
			return;
		}
		const unparsedColorPreset = await tauriSettingStore.get("themeColorPreset");
		if (unparsedColorPreset !== undefined) {
			const parsedSetting = settingSchema.safeParse({ themeColorPreset: unparsedColorPreset });
			if (parsedSetting.success) {
				document.documentElement?.setAttribute?.("data-theme", parsedSetting.data.themeColorPreset);
				useSettingStore.setState(parsedSetting.data);
			}
		}
	}
	catch (error) {
		console.error("Failed to hydrate setting store:", error);
	}
	finally {
		useSettingStore.setState({ _hasHydrated: true });
	}
}

void hydrateSettingStore();
