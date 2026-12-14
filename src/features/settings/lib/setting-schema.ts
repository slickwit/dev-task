import { LazyStore } from "@tauri-apps/plugin-store";
import { z } from "zod";

import type {
	ISettingState,
	TThemeColorPreset,
	TThemeMode,
} from "@/features/settings/types/settings.types";

import {
	applyCustomThemeVarsToDom,
	clearCustomThemeVarsFromDom,
	customThemeSchema,
} from "@/features/settings/lib/custom-theme";
import { DEFAULT_SHORTCUTS } from "@/features/settings/lib/shortcuts";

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

export const tauriSettingStore = new LazyStore(".settings.dat", { autoSave: 600 });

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
export const clipboardCaptureEnabledSchema = z.boolean();
export const clipboardSkipSecretsSchema = z.boolean();
export const spellCheckSchema = z.boolean();
export const showWordCountSchema = z.boolean();
export const voiceEngineSchema = z.enum(["local", "groq", "openai"]);
export const voiceLocalModelSchema = z.enum([
	"tiny.en",
	"base.en",
	"small.en",
	"base",
]);
export const voiceApiKeySchema = z.string().max(512);
export const voiceLanguageSchema = z.string().min(2).max(12);
export const VOICE_GAIN_MIN = 0.25;
export const VOICE_GAIN_MAX = 2.5;
export const VOICE_GAIN_DEFAULT = 1.0;

export const voiceBeepEnabledSchema = z.boolean();
export const voiceIncludeTimestampSchema = z.boolean();
export const voiceLiveStreamingSchema = z.boolean();
export const voiceMeetingButtonEnabledSchema = z.boolean();
export const voiceInputDeviceNameSchema = z.string().max(256);
export const voiceInputDeviceIdSchema = z.string().max(256);
export const voiceInputDeviceLabelSchema = z.string().max(256);
export const voiceInputGainSchema = z.number().min(VOICE_GAIN_MIN).max(VOICE_GAIN_MAX);
export const customThemesListSchema = z.array(customThemeSchema);

export const defaultSettingState: ISettingState = {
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
	clipboardCaptureEnabled: true,
	clipboardSkipSecrets: true,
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
	voiceInputDeviceName: "",
	voiceInputGain: VOICE_GAIN_DEFAULT,
	shortcuts: { ...DEFAULT_SHORTCUTS },
	_hasHydrated: false,
};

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
