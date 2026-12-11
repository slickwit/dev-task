import { isTauri } from "@tauri-apps/api/core";
import { LazyStore } from "@tauri-apps/plugin-store";
import { z } from "zod";
import { create } from "zustand";

import type { TCustomTheme } from "@/features/settings/lib/custom-theme";
import type { TShortcutMap } from "@/features/settings/lib/shortcuts";
import type { TVoiceEngine, TVoiceLocalModel } from "@/features/voice/lib/voice-transcription";

import {
	hasVoiceProviderApiKey,
	setVoiceProviderApiKey,
	syncCloseToTray,
	syncGlobalShortcuts,
} from "@/features/settings/api/settings.api";
import {
	applyCustomThemeVarsToDom,
	clearCustomThemeVarsFromDom,
	customThemeSchema,
} from "@/features/settings/lib/custom-theme";
import {
	DEFAULT_SHORTCUTS,
	resolveShortcuts,
	shortcutMapSchema,
	toTauriGlobalAccelerator,
} from "@/features/settings/lib/shortcuts";

// ----------------------------------------------------------------------

export const PRESET_OPTIONS = [
	["default", "#2962e0"],
	["orange", "#e8650c"],
	["coffee", "#a56231"],
	["rose", "#dd1d4a"],
	["zinc", "#252529"],
	["midnight", "#214ec9"],
	["purple", "#7230db"],
	["green", "#178c68"],
] as const;

export const THEME_MODES = ["light", "dark", "system"] as const;

export const SIDEBAR_MIN_WIDTH = 160;
export const SIDEBAR_MAX_WIDTH = 400;
export const SIDEBAR_DEFAULT_WIDTH = 192;

export const EDITOR_FONT_MIN = 12;
export const EDITOR_FONT_MAX = 20;
export const EDITOR_FONT_DEFAULT = 14;

export const CODE_FONT_MIN = 10;
export const CODE_FONT_MAX = 16;
export const CODE_FONT_DEFAULT = 12;

export const LINE_HEIGHT_OPTIONS = ["compact", "comfortable", "relaxed"] as const;
export const LINE_HEIGHT_VALUES: Record<(typeof LINE_HEIGHT_OPTIONS)[number], string> = {
	compact: "1.45",
	comfortable: "1.65",
	relaxed: "1.85",
};

export const CODE_LANGUAGE_OPTIONS = [
	"ts",
	"js",
	"json",
	"bash",
	"python",
	"rs",
	"sql",
	"postgres",
	"go",
	"html",
	"css",
	"yaml",
	"toml",
	"markdown",
	"php",
	"java",
	"csharp",
	"cpp",
	"ruby",
	"dockerfile",
	"powershell",
	"shell",
	"diff",
	"ini",
] as const;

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
export const editorFontSizeSchema = z.number().min(EDITOR_FONT_MIN).max(EDITOR_FONT_MAX);
export const codeFontSizeSchema = z.number().min(CODE_FONT_MIN).max(CODE_FONT_MAX);
export const editorLineHeightSchema = z.enum(LINE_HEIGHT_OPTIONS);
export const defaultCodeLanguageSchema = z.string().min(1).max(24);
export const confirmCloseUnsavedSchema = z.boolean();
export const closeToTraySchema = z.boolean();
export const spellCheckSchema = z.boolean();
export const showWordCountSchema = z.boolean();
export const voiceEngineSchema = z.enum(["local", "groq", "openai"]);
export const voiceLocalModelSchema = z.enum(["tiny.en", "base.en", "tiny"]);
export const voiceApiKeySchema = z.string().max(512);
export const voiceLanguageSchema = z.string().min(2).max(12);
export const VOICE_GAIN_MIN = 0.25;
export const VOICE_GAIN_MAX = 2.5;
export const VOICE_GAIN_DEFAULT = 1.0;

export const voiceBeepEnabledSchema = z.boolean();
export const voiceIncludeTimestampSchema = z.boolean();
export const voiceLiveStreamingSchema = z.boolean();
export const voiceMeetingButtonEnabledSchema = z.boolean();
export const voiceInputDeviceIdSchema = z.string().max(256);
export const voiceInputDeviceLabelSchema = z.string().max(256);
export const voiceInputGainSchema = z.number().min(VOICE_GAIN_MIN).max(VOICE_GAIN_MAX);
export const customThemesListSchema = z.array(customThemeSchema);

export type TThemeColorPreset = z.infer<typeof themePresetSchema>;
export type TThemeMode = z.infer<typeof themeModeSchema>;
export type TEditorLineHeight = z.infer<typeof editorLineHeightSchema>;

interface ISettingState {
	themeColorPreset: TThemeColorPreset;
	themeMode: TThemeMode;
	customThemes: TCustomTheme[];
	activeCustomThemeId: string | null;
	sidebarWidth: number;
	editorFontSize: number;
	codeFontSize: number;
	editorLineHeight: TEditorLineHeight;
	defaultCodeLanguage: string;
	spellCheck: boolean;
	showWordCount: boolean;
	confirmCloseUnsaved: boolean;
	closeToTray: boolean;
	voiceEngine: TVoiceEngine;
	voiceLocalModel: TVoiceLocalModel;
	voiceGroqApiKeyConfigured: boolean;
	voiceOpenAiApiKeyConfigured: boolean;
	voiceApiKeyMigrationError: string | null;
	voiceLanguage: string;
	voiceBeepEnabled: boolean;
	voiceIncludeTimestamp: boolean;
	voiceLiveStreaming: boolean;
	voiceMeetingButtonEnabled: boolean;
	voiceInputDeviceId: string;
	voiceInputDeviceLabel: string;
	voiceInputGain: number;
	shortcuts: TShortcutMap;
	_hasHydrated: boolean;
}

const defaultState: ISettingState = {
	themeColorPreset: "default",
	themeMode: "system",
	customThemes: [],
	activeCustomThemeId: null,
	sidebarWidth: SIDEBAR_DEFAULT_WIDTH,
	editorFontSize: EDITOR_FONT_DEFAULT,
	codeFontSize: CODE_FONT_DEFAULT,
	editorLineHeight: "comfortable",
	defaultCodeLanguage: "ts",
	spellCheck: false,
	showWordCount: true,
	confirmCloseUnsaved: true,
	closeToTray: true,
	voiceEngine: "local",
	voiceLocalModel: "base.en",
	voiceGroqApiKeyConfigured: false,
	voiceOpenAiApiKeyConfigured: false,
	voiceApiKeyMigrationError: null,
	voiceLanguage: "en",
	voiceBeepEnabled: true,
	voiceIncludeTimestamp: false,
	voiceLiveStreaming: true,
	voiceMeetingButtonEnabled: true,
	voiceInputDeviceId: "default",
	voiceInputDeviceLabel: "",
	voiceInputGain: VOICE_GAIN_DEFAULT,
	shortcuts: { ...DEFAULT_SHORTCUTS },
	_hasHydrated: false,
};

interface ISettingAction {
	updateColorPreset: (theme: TThemeColorPreset) => Promise<void>;
	updateThemeMode: (mode: TThemeMode) => Promise<void>;
	selectCustomTheme: (id: string) => Promise<void>;
	saveCustomTheme: (input: Omit<TCustomTheme, "id"> & { id?: string }, activate?: boolean) => Promise<TCustomTheme>;
	deleteCustomTheme: (id: string) => Promise<void>;
	importCustomThemes: (incoming: TCustomTheme[], activateFirst?: boolean) => Promise<TCustomTheme[]>;
	updateSidebarWidth: (width: number) => Promise<void>;
	updateEditorFontSize: (size: number) => Promise<void>;
	updateCodeFontSize: (size: number) => Promise<void>;
	updateEditorLineHeight: (lineHeight: TEditorLineHeight) => Promise<void>;
	updateDefaultCodeLanguage: (lang: string) => Promise<void>;
	updateSpellCheck: (enabled: boolean) => Promise<void>;
	updateShowWordCount: (show: boolean) => Promise<void>;
	updateConfirmCloseUnsaved: (confirm: boolean) => Promise<void>;
	updateCloseToTray: (enabled: boolean) => Promise<void>;
	updateVoiceEngine: (engine: TVoiceEngine) => Promise<void>;
	updateVoiceLocalModel: (model: TVoiceLocalModel) => Promise<void>;
	updateVoiceGroqApiKey: (apiKey: string) => Promise<void>;
	updateVoiceOpenAiApiKey: (apiKey: string) => Promise<void>;
	updateVoiceLanguage: (language: string) => Promise<void>;
	updateVoiceBeepEnabled: (enabled: boolean) => Promise<void>;
	updateVoiceIncludeTimestamp: (enabled: boolean) => Promise<void>;
	updateVoiceLiveStreaming: (enabled: boolean) => Promise<void>;
	updateVoiceMeetingButtonEnabled: (enabled: boolean) => Promise<void>;
	updateVoiceInputDevice: (deviceId: string, label?: string) => Promise<void>;
	updateVoiceInputGain: (gain: number) => Promise<void>;
	updateShortcuts: (next: TShortcutMap) => Promise<{ ok: boolean; error?: string }>;
	resetSettings: () => Promise<void>;
}

export function applyEditorTypographyToDom(state: Pick<
	ISettingState,
	"editorFontSize" | "codeFontSize" | "editorLineHeight"
>) {
	if (typeof document === "undefined") {
		return;
	}
	const root = document.documentElement;
	root.style.setProperty("--editor-font-size", `${state.editorFontSize}px`);
	root.style.setProperty("--editor-code-font-size", `${state.codeFontSize}px`);
	root.style.setProperty("--editor-line-height", LINE_HEIGHT_VALUES[state.editorLineHeight]);
}

export function resolveIsDarkMode(mode: TThemeMode): boolean {
	const prefersDark = typeof window !== "undefined"
		&& window.matchMedia?.("(prefers-color-scheme: dark)").matches;
	return mode === "dark" || (mode === "system" && prefersDark);
}

export function applyColorPresetToDom(preset: TThemeColorPreset) {
	if (typeof document === "undefined") {
		return;
	}
	clearCustomThemeVarsFromDom();
	document.documentElement.setAttribute("data-theme", preset);
	if (typeof localStorage !== "undefined") {
		localStorage.setItem("themeColorPreset", preset);
	}
}

export function applyThemeModeToDom(mode: TThemeMode) {
	if (typeof document === "undefined") {
		return;
	}
	const isDark = resolveIsDarkMode(mode);
	document.documentElement.classList.toggle("dark", isDark);
	document.documentElement.style.colorScheme = isDark ? "dark" : "light";
	if (typeof localStorage !== "undefined") {
		localStorage.setItem("theme", mode);
	}
}

export function applyResolvedThemeToDom(state: Pick<
	ISettingState,
	"themeColorPreset" | "themeMode" | "customThemes" | "activeCustomThemeId"
>) {
	applyThemeModeToDom(state.themeMode);
	const activeCustom = state.activeCustomThemeId
		? state.customThemes.find(t => t.id === state.activeCustomThemeId) ?? null
		: null;
	if (activeCustom) {
		applyCustomThemeVarsToDom(activeCustom, resolveIsDarkMode(state.themeMode));
	}
	else {
		applyColorPresetToDom(state.themeColorPreset);
	}
}

export const useSettingStore = create<ISettingState & ISettingAction>()((set, get) => ({
	...defaultState,

	updateColorPreset: async (name) => {
		set({
			themeColorPreset: name,
			activeCustomThemeId: null,
		});
		applyResolvedThemeToDom(get());
		if (isTauri()) {
			await Promise.all([
				tauriSettingStore.set("themeColorPreset", name),
				tauriSettingStore.set("activeCustomThemeId", null),
			]);
			await tauriSettingStore.save();
		}
	},

	updateThemeMode: async (mode) => {
		set({ themeMode: mode });
		applyResolvedThemeToDom(get());
		if (typeof localStorage !== "undefined") {
			localStorage.setItem("theme", mode);
		}
		if (isTauri()) {
			await tauriSettingStore.set("themeMode", mode);
			await tauriSettingStore.save();
		}
	},

	selectCustomTheme: async (id) => {
		const exists = get().customThemes.some(t => t.id === id);
		if (!exists) {
			return;
		}
		set({ activeCustomThemeId: id });
		applyResolvedThemeToDom(get());
		if (isTauri()) {
			await tauriSettingStore.set("activeCustomThemeId", id);
			await tauriSettingStore.save();
		}
	},

	saveCustomTheme: async (input, activate = true) => {
		const { customThemes, activeCustomThemeId } = get();
		const normalized: TCustomTheme = {
			id: input.id ?? crypto.randomUUID(),
			name: input.name.trim(),
			primary: input.primary.toLowerCase(),
			lightBackground: input.lightBackground.toLowerCase(),
			darkBackground: input.darkBackground.toLowerCase(),
		};

		const existingIndex = customThemes.findIndex(t => t.id === normalized.id);
		const nextThemes = existingIndex >= 0
			? customThemes.map(t => (t.id === normalized.id
					? normalized
					: t))
			: [...customThemes, normalized];
		const nextActiveId = activate ? normalized.id : activeCustomThemeId;

		set({
			customThemes: nextThemes,
			activeCustomThemeId: nextActiveId,
		});
		applyResolvedThemeToDom(get());

		if (isTauri()) {
			await Promise.all([
				tauriSettingStore.set("customThemes", nextThemes),
				tauriSettingStore.set("activeCustomThemeId", nextActiveId),
			]);
			await tauriSettingStore.save();
		}

		return normalized;
	},

	deleteCustomTheme: async (id) => {
		const { customThemes, activeCustomThemeId } = get();
		const nextThemes = customThemes.filter(t => t.id !== id);
		const nextActiveId = activeCustomThemeId === id
			? null
			: activeCustomThemeId;

		set({
			customThemes: nextThemes,
			activeCustomThemeId: nextActiveId,
		});
		applyResolvedThemeToDom(get());

		if (isTauri()) {
			await Promise.all([
				tauriSettingStore.set("customThemes", nextThemes),
				tauriSettingStore.set("activeCustomThemeId", nextActiveId),
			]);
			await tauriSettingStore.save();
		}
	},

	importCustomThemes: async (incoming, activateFirst = true) => {
		if (incoming.length === 0) {
			return [];
		}

		const { customThemes, activeCustomThemeId } = get();
		const usedNames = new Set(customThemes.map(t => t.name.toLowerCase()));
		const added: TCustomTheme[] = incoming.map((item) => {
			let resolvedName = item.name.trim();
			if (usedNames.has(resolvedName.toLowerCase())) {
				let suffix = 2;
				while (usedNames.has(`${resolvedName} (${suffix})`.toLowerCase())) {
					suffix += 1;
				}
				resolvedName = `${resolvedName} (${suffix})`;
			}
			usedNames.add(resolvedName.toLowerCase());
			return {
				id: crypto.randomUUID(),
				name: resolvedName,
				primary: item.primary.toLowerCase(),
				lightBackground: item.lightBackground.toLowerCase(),
				darkBackground: item.darkBackground.toLowerCase(),
			};
		});

		const nextThemes = [
			...customThemes,
			...added,
		];
		const nextActiveId = activateFirst ? added[0].id : activeCustomThemeId;

		set({
			customThemes: nextThemes,
			activeCustomThemeId: nextActiveId,
		});
		applyResolvedThemeToDom(get());

		if (isTauri()) {
			await Promise.all([
				tauriSettingStore.set("customThemes", nextThemes),
				tauriSettingStore.set("activeCustomThemeId", nextActiveId),
			]);
			await tauriSettingStore.save();
		}

		return added;
	},

	updateSidebarWidth: async (width) => {
		const clamped = Math.round(Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, width)));
		set({ sidebarWidth: clamped });
		if (isTauri()) {
			await tauriSettingStore.set("sidebarWidth", clamped);
			await tauriSettingStore.save();
		}
	},

	updateEditorFontSize: async (size) => {
		const clamped = Math.round(Math.min(EDITOR_FONT_MAX, Math.max(EDITOR_FONT_MIN, size)));
		set({ editorFontSize: clamped });
		applyEditorTypographyToDom(get());
		if (isTauri()) {
			await tauriSettingStore.set("editorFontSize", clamped);
			await tauriSettingStore.save();
		}
	},

	updateCodeFontSize: async (size) => {
		const clamped = Math.round(Math.min(CODE_FONT_MAX, Math.max(CODE_FONT_MIN, size)));
		set({ codeFontSize: clamped });
		applyEditorTypographyToDom(get());
		if (isTauri()) {
			await tauriSettingStore.set("codeFontSize", clamped);
			await tauriSettingStore.save();
		}
	},

	updateEditorLineHeight: async (lineHeight) => {
		set({ editorLineHeight: lineHeight });
		applyEditorTypographyToDom(get());
		if (isTauri()) {
			await tauriSettingStore.set("editorLineHeight", lineHeight);
			await tauriSettingStore.save();
		}
	},

	updateDefaultCodeLanguage: async (lang) => {
		const normalized = lang.trim() || "ts";
		set({ defaultCodeLanguage: normalized });
		if (isTauri()) {
			await tauriSettingStore.set("defaultCodeLanguage", normalized);
			await tauriSettingStore.save();
		}
	},

	updateSpellCheck: async (enabled) => {
		set({ spellCheck: enabled });
		if (isTauri()) {
			await tauriSettingStore.set("spellCheck", enabled);
			await tauriSettingStore.save();
		}
	},

	updateShowWordCount: async (show) => {
		set({ showWordCount: show });
		if (isTauri()) {
			await tauriSettingStore.set("showWordCount", show);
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
			await syncCloseToTray(enabled).catch((error) => {
				console.error("Failed to sync closeToTray with backend:", error);
			});
			await tauriSettingStore.set("closeToTray", enabled);
			await tauriSettingStore.save();
		}
	},

	updateVoiceEngine: async (voiceEngine) => {
		set({ voiceEngine });
		if (isTauri()) {
			await tauriSettingStore.set("voiceEngine", voiceEngine);
			await tauriSettingStore.save();
		}
	},

	updateVoiceLocalModel: async (voiceLocalModel) => {
		set({ voiceLocalModel });
		if (isTauri()) {
			await tauriSettingStore.set("voiceLocalModel", voiceLocalModel);
			await tauriSettingStore.save();
		}
	},

	updateVoiceGroqApiKey: async (voiceGroqApiKey) => {
		const trimmed = voiceApiKeySchema.parse(voiceGroqApiKey.trim());
		const configured = await setVoiceProviderApiKey("groq", trimmed);
		if (isTauri()) {
			await tauriSettingStore.set("voiceGroqApiKeyConfigured", configured);
			await tauriSettingStore.delete("voiceGroqApiKey");
			await tauriSettingStore.delete("voiceApiKey");
			await tauriSettingStore.save();
		}
		set({ voiceGroqApiKeyConfigured: configured, voiceApiKeyMigrationError: null });
	},

	updateVoiceOpenAiApiKey: async (voiceOpenAiApiKey) => {
		const trimmed = voiceApiKeySchema.parse(voiceOpenAiApiKey.trim());
		const configured = await setVoiceProviderApiKey("openai", trimmed);
		if (isTauri()) {
			await tauriSettingStore.set("voiceOpenAiApiKeyConfigured", configured);
			await tauriSettingStore.delete("voiceOpenAiApiKey");
			await tauriSettingStore.delete("voiceApiKey");
			await tauriSettingStore.save();
		}
		set({ voiceOpenAiApiKeyConfigured: configured, voiceApiKeyMigrationError: null });
	},

	updateVoiceLanguage: async (voiceLanguage) => {
		set({ voiceLanguage });
		if (isTauri()) {
			await tauriSettingStore.set("voiceLanguage", voiceLanguage);
			await tauriSettingStore.save();
		}
	},

	updateVoiceBeepEnabled: async (voiceBeepEnabled) => {
		set({ voiceBeepEnabled });
		if (isTauri()) {
			await tauriSettingStore.set("voiceBeepEnabled", voiceBeepEnabled);
			await tauriSettingStore.save();
		}
	},

	updateVoiceIncludeTimestamp: async (voiceIncludeTimestamp) => {
		set({ voiceIncludeTimestamp });
		if (isTauri()) {
			await tauriSettingStore.set("voiceIncludeTimestamp", voiceIncludeTimestamp);
			await tauriSettingStore.save();
		}
	},

	updateVoiceLiveStreaming: async (voiceLiveStreaming) => {
		set({ voiceLiveStreaming });
		if (isTauri()) {
			await tauriSettingStore.set("voiceLiveStreaming", voiceLiveStreaming);
			await tauriSettingStore.save();
		}
	},

	updateVoiceMeetingButtonEnabled: async (voiceMeetingButtonEnabled) => {
		set({ voiceMeetingButtonEnabled });
		if (isTauri()) {
			await tauriSettingStore.set("voiceMeetingButtonEnabled", voiceMeetingButtonEnabled);
			await tauriSettingStore.save();
		}
	},

	updateVoiceInputDevice: async (deviceId, label = "") => {
		const nextId = deviceId || "default";
		set({ voiceInputDeviceId: nextId, voiceInputDeviceLabel: label });
		if (isTauri()) {
			await Promise.all([
				tauriSettingStore.set("voiceInputDeviceId", nextId),
				tauriSettingStore.set("voiceInputDeviceLabel", label),
			]);
			await tauriSettingStore.save();
		}
	},

	updateVoiceInputGain: async (gain) => {
		const clamped = Math.round(Math.max(VOICE_GAIN_MIN, Math.min(VOICE_GAIN_MAX, gain)) * 100) / 100;
		set({ voiceInputGain: clamped });
		if (isTauri()) {
			await tauriSettingStore.set("voiceInputGain", clamped);
			await tauriSettingStore.save();
		}
	},

	updateShortcuts: async (next) => {
		const resolved = resolveShortcuts(next);
		if (isTauri()) {
			try {
				await syncGlobalShortcuts({
					toggleApp: toTauriGlobalAccelerator(resolved.globalToggleApp),
					voiceDictation: toTauriGlobalAccelerator(resolved.globalVoiceDictation),
					clipboardRing: toTauriGlobalAccelerator(resolved.globalClipboardRing),
				});
			}
			catch (err) {
				return {
					ok: false,
					error: typeof err === "string"
						? err
						: err instanceof Error
							? err.message
							: "Failed to register global shortcut.",
				};
			}
		}

		set({ shortcuts: resolved });
		if (isTauri()) {
			await tauriSettingStore.set("shortcuts", resolved);
			await tauriSettingStore.save();
		}
		return { ok: true };
	},

	resetSettings: async () => {
		const preservedCustomThemes = get().customThemes;
		const preservedGroqKeyConfigured = get().voiceGroqApiKeyConfigured;
		const preservedOpenAiKeyConfigured = get().voiceOpenAiApiKeyConfigured;
		const preservedVoiceApiKeyMigrationError = get().voiceApiKeyMigrationError;
		const defaultShortcuts = { ...DEFAULT_SHORTCUTS };
		set({
			...defaultState,
			customThemes: preservedCustomThemes,
			voiceGroqApiKeyConfigured: preservedGroqKeyConfigured,
			voiceOpenAiApiKeyConfigured: preservedOpenAiKeyConfigured,
			voiceApiKeyMigrationError: preservedVoiceApiKeyMigrationError,
			shortcuts: defaultShortcuts,
			_hasHydrated: true,
		});
		applyResolvedThemeToDom(get());
		applyEditorTypographyToDom(get());
		if (isTauri()) {
			await syncCloseToTray(defaultState.closeToTray).catch(() => { });
			await syncGlobalShortcuts({
				toggleApp: toTauriGlobalAccelerator(defaultShortcuts.globalToggleApp),
				voiceDictation: toTauriGlobalAccelerator(defaultShortcuts.globalVoiceDictation),
				clipboardRing: toTauriGlobalAccelerator(defaultShortcuts.globalClipboardRing),
			}).catch(() => { });
			await Promise.all([
				tauriSettingStore.set("themeColorPreset", defaultState.themeColorPreset),
				tauriSettingStore.set("themeMode", defaultState.themeMode),
				tauriSettingStore.set("activeCustomThemeId", null),
				tauriSettingStore.set("editorFontSize", defaultState.editorFontSize),
				tauriSettingStore.set("codeFontSize", defaultState.codeFontSize),
				tauriSettingStore.set("editorLineHeight", defaultState.editorLineHeight),
				tauriSettingStore.set("defaultCodeLanguage", defaultState.defaultCodeLanguage),
				tauriSettingStore.set("spellCheck", defaultState.spellCheck),
				tauriSettingStore.set("showWordCount", defaultState.showWordCount),
				tauriSettingStore.set("confirmCloseUnsaved", defaultState.confirmCloseUnsaved),
				tauriSettingStore.set("closeToTray", defaultState.closeToTray),
				tauriSettingStore.set("voiceEngine", defaultState.voiceEngine),
				tauriSettingStore.set("voiceLocalModel", defaultState.voiceLocalModel),
				tauriSettingStore.set("voiceGroqApiKeyConfigured", preservedGroqKeyConfigured),
				tauriSettingStore.set("voiceOpenAiApiKeyConfigured", preservedOpenAiKeyConfigured),
				tauriSettingStore.delete("voiceApiKey"),
				tauriSettingStore.delete("voiceGroqApiKey"),
				tauriSettingStore.delete("voiceOpenAiApiKey"),
				tauriSettingStore.set("voiceLanguage", defaultState.voiceLanguage),
				tauriSettingStore.set("voiceBeepEnabled", defaultState.voiceBeepEnabled),
				tauriSettingStore.set("voiceIncludeTimestamp", defaultState.voiceIncludeTimestamp),
				tauriSettingStore.set("voiceLiveStreaming", defaultState.voiceLiveStreaming),
				tauriSettingStore.set("voiceMeetingButtonEnabled", defaultState.voiceMeetingButtonEnabled),
				tauriSettingStore.set("voiceInputDeviceId", defaultState.voiceInputDeviceId),
				tauriSettingStore.set("voiceInputDeviceLabel", defaultState.voiceInputDeviceLabel),
				tauriSettingStore.set("voiceInputGain", defaultState.voiceInputGain),
				tauriSettingStore.set("shortcuts", defaultShortcuts),
			]);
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
			useSettingStore.setState({ themeMode: mode });
			applyResolvedThemeToDom(useSettingStore.getState());
			applyEditorTypographyToDom(useSettingStore.getState());
			return;
		}

		const [
			rawPreset,
			rawMode,
			rawSidebarWidth,
			rawConfirmClose,
			rawCloseToTray,
			rawCustomThemes,
			rawActiveCustomId,
			rawEditorFontSize,
			rawCodeFontSize,
			rawLineHeight,
			rawDefaultCodeLang,
			rawSpellCheck,
			rawShowWordCount,
			rawVoiceEngine,
			rawVoiceLocalModel,
			rawVoiceApiKey,
			rawVoiceGroqApiKey,
			rawVoiceOpenAiApiKey,
			rawVoiceGroqApiKeyConfigured,
			rawVoiceOpenAiApiKeyConfigured,
			rawVoiceLanguage,
			rawVoiceBeepEnabled,
			rawVoiceIncludeTimestamp,
			rawVoiceLiveStreaming,
			rawVoiceMeetingButtonEnabled,
			rawVoiceInputDeviceId,
			rawVoiceInputDeviceLabel,
			rawVoiceInputGain,
			rawShortcuts,
		] = await Promise.all([
			tauriSettingStore.get("themeColorPreset"),
			tauriSettingStore.get("themeMode"),
			tauriSettingStore.get("sidebarWidth"),
			tauriSettingStore.get("confirmCloseUnsaved"),
			tauriSettingStore.get("closeToTray"),
			tauriSettingStore.get("customThemes"),
			tauriSettingStore.get("activeCustomThemeId"),
			tauriSettingStore.get("editorFontSize"),
			tauriSettingStore.get("codeFontSize"),
			tauriSettingStore.get("editorLineHeight"),
			tauriSettingStore.get("defaultCodeLanguage"),
			tauriSettingStore.get("spellCheck"),
			tauriSettingStore.get("showWordCount"),
			tauriSettingStore.get("voiceEngine"),
			tauriSettingStore.get("voiceLocalModel"),
			tauriSettingStore.get("voiceApiKey"),
			tauriSettingStore.get("voiceGroqApiKey"),
			tauriSettingStore.get("voiceOpenAiApiKey"),
			tauriSettingStore.get("voiceGroqApiKeyConfigured"),
			tauriSettingStore.get("voiceOpenAiApiKeyConfigured"),
			tauriSettingStore.get("voiceLanguage"),
			tauriSettingStore.get("voiceBeepEnabled"),
			tauriSettingStore.get("voiceIncludeTimestamp"),
			tauriSettingStore.get("voiceLiveStreaming"),
			tauriSettingStore.get("voiceMeetingButtonEnabled"),
			tauriSettingStore.get("voiceInputDeviceId"),
			tauriSettingStore.get("voiceInputDeviceLabel"),
			tauriSettingStore.get("voiceInputGain"),
			tauriSettingStore.get("shortcuts"),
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

		const parsedCustomThemes = customThemesListSchema.safeParse(rawCustomThemes);
		const customThemes = parsedCustomThemes.success
			? parsedCustomThemes.data
			: [];

		const activeCustomThemeId = typeof rawActiveCustomId === "string"
			&& customThemes.some(t => t.id === rawActiveCustomId)
			? rawActiveCustomId
			: null;

		const parsedEditorFontSize = editorFontSizeSchema.safeParse(rawEditorFontSize);
		const editorFontSize = parsedEditorFontSize.success
			? parsedEditorFontSize.data
			: EDITOR_FONT_DEFAULT;

		const parsedCodeFontSize = codeFontSizeSchema.safeParse(rawCodeFontSize);
		const codeFontSize = parsedCodeFontSize.success
			? parsedCodeFontSize.data
			: CODE_FONT_DEFAULT;

		const parsedLineHeight = editorLineHeightSchema.safeParse(rawLineHeight);
		const editorLineHeight = parsedLineHeight.success
			? parsedLineHeight.data
			: "comfortable";

		const parsedDefaultCodeLang = defaultCodeLanguageSchema.safeParse(rawDefaultCodeLang);
		const defaultCodeLanguage = parsedDefaultCodeLang.success
			? parsedDefaultCodeLang.data
			: "ts";

		const parsedSpellCheck = spellCheckSchema.safeParse(rawSpellCheck);
		const spellCheck = parsedSpellCheck.success
			? parsedSpellCheck.data
			: false;

		const parsedShowWordCount = showWordCountSchema.safeParse(rawShowWordCount);
		const showWordCount = parsedShowWordCount.success
			? parsedShowWordCount.data
			: true;

		const parsedVoiceEngine = voiceEngineSchema.safeParse(rawVoiceEngine);
		const voiceEngine = parsedVoiceEngine.success
			? parsedVoiceEngine.data
			: "local";

		const parsedVoiceLocalModel = voiceLocalModelSchema.safeParse(rawVoiceLocalModel);
		const voiceLocalModel = parsedVoiceLocalModel.success
			? parsedVoiceLocalModel.data
			: "base.en";

		const parsedLegacyVoiceKey = voiceApiKeySchema.safeParse(rawVoiceApiKey);
		const legacyKey = parsedLegacyVoiceKey.success
			? parsedLegacyVoiceKey.data.trim()
			: "";
		const parsedGroqKey = voiceApiKeySchema.safeParse(rawVoiceGroqApiKey);
		let legacyGroqKey = parsedGroqKey.success
			? parsedGroqKey.data.trim()
			: "";
		const parsedOpenAiKey = voiceApiKeySchema.safeParse(rawVoiceOpenAiApiKey);
		let legacyOpenAiKey = parsedOpenAiKey.success
			? parsedOpenAiKey.data.trim()
			: "";
		if (legacyKey && !legacyGroqKey && !legacyOpenAiKey) {
			if (legacyKey.startsWith("gsk_")) {
				legacyGroqKey = legacyKey;
			}
			else if (legacyKey.startsWith("sk-")) {
				legacyOpenAiKey = legacyKey;
			}
			else if (voiceEngine === "groq") {
				legacyGroqKey = legacyKey;
			}
			else if (voiceEngine === "openai") {
				legacyOpenAiKey = legacyKey;
			}
		}

		const parsedGroqConfigured = z.boolean().safeParse(rawVoiceGroqApiKeyConfigured);
		const parsedOpenAiConfigured = z.boolean().safeParse(rawVoiceOpenAiApiKeyConfigured);
		let voiceGroqApiKeyConfigured = parsedGroqConfigured.success && parsedGroqConfigured.data;
		let voiceOpenAiApiKeyConfigured = parsedOpenAiConfigured.success && parsedOpenAiConfigured.data;
		let voiceApiKeyMigrationError: string | null = null;
		const hasLegacyKeys = Boolean(legacyKey || legacyGroqKey || legacyOpenAiKey);
		if (hasLegacyKeys) {
			try {
				if (legacyGroqKey) {
					if (!await hasVoiceProviderApiKey("groq")) {
						await setVoiceProviderApiKey("groq", legacyGroqKey);
					}
					voiceGroqApiKeyConfigured = true;
				}
				if (legacyOpenAiKey) {
					if (!await hasVoiceProviderApiKey("openai")) {
						await setVoiceProviderApiKey("openai", legacyOpenAiKey);
					}
					voiceOpenAiApiKeyConfigured = true;
				}
				const unresolvedLegacyKey = legacyKey && !legacyGroqKey && !legacyOpenAiKey;
				if (unresolvedLegacyKey) {
					voiceApiKeyMigrationError = "The previously saved voice API key provider could not be identified. Choose Groq or OpenAI, then save the key again to remove the old plaintext setting.";
				}
				if (!unresolvedLegacyKey) {
					await Promise.all([
						tauriSettingStore.delete("voiceApiKey"),
						tauriSettingStore.delete("voiceGroqApiKey"),
						tauriSettingStore.delete("voiceOpenAiApiKey"),
						tauriSettingStore.set("voiceGroqApiKeyConfigured", voiceGroqApiKeyConfigured),
						tauriSettingStore.set("voiceOpenAiApiKeyConfigured", voiceOpenAiApiKeyConfigured),
					]);
					await tauriSettingStore.save();
				}
			}
			catch (error) {
				voiceApiKeyMigrationError = "Could not move a saved API key into the system credential store. Re-enter and save the key to finish migration.";
				console.error("Failed to migrate voice API keys to the system credential store:", error);
				voiceGroqApiKeyConfigured ||= Boolean(legacyGroqKey);
				voiceOpenAiApiKeyConfigured ||= Boolean(legacyOpenAiKey);
			}
		}
		try {
			[voiceGroqApiKeyConfigured, voiceOpenAiApiKeyConfigured] = await Promise.all([
				hasVoiceProviderApiKey("groq"),
				hasVoiceProviderApiKey("openai"),
			]);
		}
		catch (error) {
			console.error("Failed to read voice API key status from the system credential store:", error);
		}

		const parsedVoiceLanguage = voiceLanguageSchema.safeParse(rawVoiceLanguage);
		const voiceLanguage = parsedVoiceLanguage.success
			? parsedVoiceLanguage.data
			: "en";

		const parsedVoiceBeep = voiceBeepEnabledSchema.safeParse(rawVoiceBeepEnabled);
		const voiceBeepEnabled = parsedVoiceBeep.success
			? parsedVoiceBeep.data
			: true;

		const parsedVoiceTimestamp = voiceIncludeTimestampSchema.safeParse(rawVoiceIncludeTimestamp);
		const voiceIncludeTimestamp = parsedVoiceTimestamp.success
			? parsedVoiceTimestamp.data
			: false;

		const parsedVoiceLiveStreaming = voiceLiveStreamingSchema.safeParse(rawVoiceLiveStreaming);
		const voiceLiveStreaming = parsedVoiceLiveStreaming.success
			? parsedVoiceLiveStreaming.data
			: true;

		const parsedVoiceMeetingButton = voiceMeetingButtonEnabledSchema.safeParse(rawVoiceMeetingButtonEnabled);
		const voiceMeetingButtonEnabled = parsedVoiceMeetingButton.success
			? parsedVoiceMeetingButton.data
			: true;

		const parsedDeviceId = voiceInputDeviceIdSchema.safeParse(rawVoiceInputDeviceId);
		const voiceInputDeviceId = parsedDeviceId.success && parsedDeviceId.data
			? parsedDeviceId.data
			: "default";

		const parsedDeviceLabel = voiceInputDeviceLabelSchema.safeParse(rawVoiceInputDeviceLabel);
		const voiceInputDeviceLabel = parsedDeviceLabel.success
			? parsedDeviceLabel.data
			: "";

		const parsedInputGain = voiceInputGainSchema.safeParse(rawVoiceInputGain);
		const voiceInputGain = parsedInputGain.success
			? parsedInputGain.data
			: VOICE_GAIN_DEFAULT;

		const parsedShortcuts = shortcutMapSchema.safeParse(rawShortcuts);
		const shortcuts = resolveShortcuts(parsedShortcuts.success ? parsedShortcuts.data : undefined);

		useSettingStore.setState({
			themeColorPreset: preset,
			themeMode: mode,
			customThemes,
			activeCustomThemeId,
			sidebarWidth,
			editorFontSize,
			codeFontSize,
			editorLineHeight,
			defaultCodeLanguage,
			spellCheck,
			showWordCount,
			confirmCloseUnsaved,
			closeToTray,
			voiceEngine,
			voiceLocalModel,
			voiceGroqApiKeyConfigured,
			voiceOpenAiApiKeyConfigured,
			voiceApiKeyMigrationError,
			voiceLanguage,
			voiceBeepEnabled,
			voiceIncludeTimestamp,
			voiceLiveStreaming,
			voiceMeetingButtonEnabled,
			voiceInputDeviceId,
			voiceInputDeviceLabel,
			voiceInputGain,
			shortcuts,
		});
		applyResolvedThemeToDom(useSettingStore.getState());
		applyEditorTypographyToDom(useSettingStore.getState());

		void syncCloseToTray(closeToTray).catch((error) => {
			console.error("Failed to sync initial closeToTray setting:", error);
		});

		if (
			shortcuts.globalToggleApp !== DEFAULT_SHORTCUTS.globalToggleApp
			|| shortcuts.globalVoiceDictation !== DEFAULT_SHORTCUTS.globalVoiceDictation
			|| shortcuts.globalClipboardRing !== DEFAULT_SHORTCUTS.globalClipboardRing
		) {
			void syncGlobalShortcuts({
				toggleApp: toTauriGlobalAccelerator(shortcuts.globalToggleApp),
				voiceDictation: toTauriGlobalAccelerator(shortcuts.globalVoiceDictation),
				clipboardRing: toTauriGlobalAccelerator(shortcuts.globalClipboardRing),
			}).catch((error) => {
				console.error("Failed to sync initial global shortcuts:", error);
			});
		}

		void tauriSettingStore.onKeyChange<unknown>("themeColorPreset", (value) => {
			const parsed = themePresetSchema.safeParse(value);
			if (parsed.success && parsed.data !== useSettingStore.getState().themeColorPreset) {
				useSettingStore.setState({ themeColorPreset: parsed.data });
				applyResolvedThemeToDom(useSettingStore.getState());
			}
		});

		void tauriSettingStore.onKeyChange<unknown>("themeMode", (value) => {
			const parsed = themeModeSchema.safeParse(value);
			if (parsed.success && parsed.data !== useSettingStore.getState().themeMode) {
				useSettingStore.setState({ themeMode: parsed.data });
				applyResolvedThemeToDom(useSettingStore.getState());
			}
		});

		void tauriSettingStore.onKeyChange<unknown>("customThemes", (value) => {
			const parsed = customThemesListSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ customThemes: parsed.data });
				applyResolvedThemeToDom(useSettingStore.getState());
			}
		});

		void tauriSettingStore.onKeyChange<unknown>("activeCustomThemeId", (value) => {
			const nextId = typeof value === "string"
				? value
				: null;
			if (nextId !== useSettingStore.getState().activeCustomThemeId) {
				useSettingStore.setState({ activeCustomThemeId: nextId });
				applyResolvedThemeToDom(useSettingStore.getState());
			}
		});

		// Cross-window live sync from dedicated Settings window to main window
		void tauriSettingStore.onKeyChange<unknown>("editorFontSize", (value) => {
			const parsed = editorFontSizeSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ editorFontSize: parsed.data });
				applyEditorTypographyToDom(useSettingStore.getState());
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("codeFontSize", (value) => {
			const parsed = codeFontSizeSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ codeFontSize: parsed.data });
				applyEditorTypographyToDom(useSettingStore.getState());
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("editorLineHeight", (value) => {
			const parsed = editorLineHeightSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ editorLineHeight: parsed.data });
				applyEditorTypographyToDom(useSettingStore.getState());
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("defaultCodeLanguage", (value) => {
			const parsed = defaultCodeLanguageSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ defaultCodeLanguage: parsed.data });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("spellCheck", (value) => {
			const parsed = spellCheckSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ spellCheck: parsed.data });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("showWordCount", (value) => {
			const parsed = showWordCountSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ showWordCount: parsed.data });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("confirmCloseUnsaved", (value) => {
			const parsed = confirmCloseUnsavedSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ confirmCloseUnsaved: parsed.data });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("closeToTray", (value) => {
			const parsed = closeToTraySchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ closeToTray: parsed.data });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("voiceEngine", (value) => {
			const parsed = voiceEngineSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ voiceEngine: parsed.data });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("voiceLocalModel", (value) => {
			const parsed = voiceLocalModelSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ voiceLocalModel: parsed.data });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("voiceGroqApiKeyConfigured", (value) => {
			const parsed = z.boolean().safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ voiceGroqApiKeyConfigured: parsed.data });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("voiceOpenAiApiKeyConfigured", (value) => {
			const parsed = z.boolean().safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ voiceOpenAiApiKeyConfigured: parsed.data });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("voiceLanguage", (value) => {
			const parsed = voiceLanguageSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ voiceLanguage: parsed.data });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("voiceBeepEnabled", (value) => {
			const parsed = voiceBeepEnabledSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ voiceBeepEnabled: parsed.data });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("voiceIncludeTimestamp", (value) => {
			const parsed = voiceIncludeTimestampSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ voiceIncludeTimestamp: parsed.data });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("voiceLiveStreaming", (value) => {
			const parsed = voiceLiveStreamingSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ voiceLiveStreaming: parsed.data });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("voiceMeetingButtonEnabled", (value) => {
			const parsed = voiceMeetingButtonEnabledSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ voiceMeetingButtonEnabled: parsed.data });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("voiceInputDeviceId", (value) => {
			const parsed = voiceInputDeviceIdSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ voiceInputDeviceId: parsed.data || "default" });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("voiceInputDeviceLabel", (value) => {
			const parsed = voiceInputDeviceLabelSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ voiceInputDeviceLabel: parsed.data });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("voiceInputGain", (value) => {
			const parsed = voiceInputGainSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({ voiceInputGain: parsed.data });
			}
		});
		void tauriSettingStore.onKeyChange<unknown>("shortcuts", (value) => {
			const parsed = shortcutMapSchema.safeParse(value);
			if (parsed.success) {
				useSettingStore.setState({
					shortcuts: resolveShortcuts(parsed.data),
				});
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
