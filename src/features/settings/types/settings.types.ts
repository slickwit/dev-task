import type * as React from "react";
import type { infer as ZodInfer } from "zod";

import type { customThemeExportSchema, customThemeSchema } from "@/features/settings/lib/custom-theme";
import type { editorLineHeightSchema, themeModeSchema, themePresetSchema } from "@/features/settings/store/setting.store";
import type { TVoiceEngine, TVoiceLocalModel } from "@/features/voice/types/voice.types";
import type { ExportImportFeedback } from "@/shared/types/shared.types";

import type { TShortcutMap } from "./shortcuts.types";

export type TThemeColorPreset = ZodInfer<typeof themePresetSchema>;
export type TThemeMode = ZodInfer<typeof themeModeSchema>;
export type TEditorLineHeight = ZodInfer<typeof editorLineHeightSchema>;
export type TCustomTheme = ZodInfer<typeof customThemeSchema>;
export type TCustomThemeExport = ZodInfer<typeof customThemeExportSchema>;

export type SettingsTab = "editor" | "appearance" | "voice" | "behavior";
export type SettingsSection = "editor" | "appearance" | "voice" | "shortcuts" | "behavior";

export interface ISettingState {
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
	clipboardCaptureEnabled: boolean;
	clipboardSkipSecrets: boolean;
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
	voiceInputDeviceName: string;
	voiceInputGain: number;
	shortcuts: TShortcutMap;
	_hasHydrated: boolean;
}

export interface ISettingActions {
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
	updateClipboardCaptureEnabled: (enabled: boolean) => Promise<void>;
	updateClipboardSkipSecrets: (skip: boolean) => Promise<void>;
	updateVoiceEngine: (engine: TVoiceEngine) => Promise<void>;
	updateVoiceLocalModel: (model: TVoiceLocalModel) => Promise<void>;
	updateVoiceGroqApiKey: (apiKey: string) => Promise<void>;
	updateVoiceOpenAiApiKey: (apiKey: string) => Promise<void>;
	updateVoiceLanguage: (language: string) => Promise<void>;
	updateVoiceBeepEnabled: (enabled: boolean) => Promise<void>;
	updateVoiceIncludeTimestamp: (enabled: boolean) => Promise<void>;
	updateVoiceLiveStreaming: (enabled: boolean) => Promise<void>;
	updateVoiceMeetingButtonEnabled: (enabled: boolean) => Promise<void>;
	updateVoiceInputDeviceName: (deviceName: string) => Promise<void>;
	updateVoiceInputGain: (gain: number) => Promise<void>;
	updateShortcuts: (next: TShortcutMap) => Promise<{ ok: boolean; error?: string }>;
	resetSettings: () => Promise<void>;
}

export interface VoiceApiKeyFieldProps {
	provider: "groq" | "openai";
	configured: boolean;
	migrationError: string | null;
	onSave: (apiKey: string) => Promise<void>;
}

export interface SettingsDialogProps {
	open: boolean;
	onClose: () => void;
	onNotify: (feedback: ExportImportFeedback) => void;
}

export interface CustomThemeDialogProps {
	open: boolean;
	onClose: () => void;
	onNotify: (feedback: ExportImportFeedback) => void;
}

export interface ShortcutsPanelProps {
	onNotify: (feedback: ExportImportFeedback) => void;
	onDirtyChange?: (dirty: boolean) => void;
	onRecordingChange?: (recording: boolean) => void;
	saveHandlerRef?: React.MutableRefObject<(() => Promise<boolean>) | null>;
}

export interface VoiceSettingsPanelProps {
	onOpenShortcuts?: () => void;
	onNotify?: (feedback: ExportImportFeedback) => void;
}

export interface ThemeProviderProps {
	children?: React.ReactNode;
}
