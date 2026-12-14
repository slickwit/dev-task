import { isTauri } from "@tauri-apps/api/core";
import { create } from "zustand";

import type { ISettingActions, ISettingState, TCustomTheme } from "@/features/settings/types/settings.types";

import { setClipboardPaused, setClipboardSkipSecrets } from "@/features/clipboard/api/clipboard.api";
import {
	setVoiceProviderApiKey,
	syncCloseToTray,
	syncGlobalShortcuts,
} from "@/features/settings/api/settings.api";
import {
	applyEditorTypographyToDom,
	applyResolvedThemeToDom,
	CODE_FONT_MAX,
	CODE_FONT_MIN,
	defaultSettingState,
	EDITOR_FONT_MAX,
	EDITOR_FONT_MIN,
	SIDEBAR_MAX_WIDTH,
	SIDEBAR_MIN_WIDTH,
	tauriSettingStore,
	VOICE_GAIN_MAX,
	VOICE_GAIN_MIN,
	voiceApiKeySchema,
} from "@/features/settings/lib/setting-schema";
import { hydrateSettingStore } from "@/features/settings/lib/setting-sync";
import {
	DEFAULT_SHORTCUTS,
	resolveShortcuts,
	toTauriGlobalAccelerator,
} from "@/features/settings/lib/shortcuts";
import { setVoiceGain } from "@/features/voice/api/voice.api";

export * from "@/features/settings/lib/setting-schema";

// ----------------------------------------------------------------------

async function persistSetting(key: string, value: unknown): Promise<void> {
	if (!isTauri()) {
		return;
	}
	await tauriSettingStore.set(key, value);
	await tauriSettingStore.save();
}

export const useSettingStore = create<ISettingState & ISettingActions>()((set, get) => ({
	...defaultSettingState,

	updateColorPreset: async (name) => {
		set({ themeColorPreset: name, activeCustomThemeId: null });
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
		await persistSetting("themeMode", mode);
	},

	selectCustomTheme: async (id) => {
		if (!get().customThemes.some(t => t.id === id)) {
			return;
		}
		set({ activeCustomThemeId: id });
		applyResolvedThemeToDom(get());
		await persistSetting("activeCustomThemeId", id);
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

		set({ customThemes: nextThemes, activeCustomThemeId: nextActiveId });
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

		set({ customThemes: nextThemes, activeCustomThemeId: nextActiveId });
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

		set({ customThemes: nextThemes, activeCustomThemeId: nextActiveId });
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
		await persistSetting("sidebarWidth", clamped);
	},

	updateEditorFontSize: async (size) => {
		const clamped = Math.round(Math.min(EDITOR_FONT_MAX, Math.max(EDITOR_FONT_MIN, size)));
		set({ editorFontSize: clamped });
		applyEditorTypographyToDom(get());
		await persistSetting("editorFontSize", clamped);
	},

	updateCodeFontSize: async (size) => {
		const clamped = Math.round(Math.min(CODE_FONT_MAX, Math.max(CODE_FONT_MIN, size)));
		set({ codeFontSize: clamped });
		applyEditorTypographyToDom(get());
		await persistSetting("codeFontSize", clamped);
	},

	updateEditorLineHeight: async (editorLineHeight) => {
		set({ editorLineHeight });
		applyEditorTypographyToDom(get());
		await persistSetting("editorLineHeight", editorLineHeight);
	},

	updateDefaultCodeLanguage: async (lang) => {
		const normalized = lang.trim() || "ts";
		set({ defaultCodeLanguage: normalized });
		await persistSetting("defaultCodeLanguage", normalized);
	},

	updateSpellCheck: async (spellCheck) => {
		set({ spellCheck });
		await persistSetting("spellCheck", spellCheck);
	},

	updateShowWordCount: async (showWordCount) => {
		set({ showWordCount });
		await persistSetting("showWordCount", showWordCount);
	},

	updateConfirmCloseUnsaved: async (confirmCloseUnsaved) => {
		set({ confirmCloseUnsaved });
		await persistSetting("confirmCloseUnsaved", confirmCloseUnsaved);
	},

	updateCloseToTray: async (closeToTray) => {
		set({ closeToTray });
		if (isTauri()) {
			await syncCloseToTray(closeToTray).catch((error) => {
				console.error("Failed to sync closeToTray with backend:", error);
			});
			await persistSetting("closeToTray", closeToTray);
		}
	},

	updateClipboardCaptureEnabled: async (clipboardCaptureEnabled) => {
		set({ clipboardCaptureEnabled });
		if (isTauri()) {
			await setClipboardPaused(!clipboardCaptureEnabled).catch(() => {});
			await persistSetting("clipboardCaptureEnabled", clipboardCaptureEnabled);
		}
	},

	updateClipboardSkipSecrets: async (clipboardSkipSecrets) => {
		set({ clipboardSkipSecrets });
		if (isTauri()) {
			await setClipboardSkipSecrets(clipboardSkipSecrets).catch(() => {});
			await persistSetting("clipboardSkipSecrets", clipboardSkipSecrets);
		}
	},

	updateVoiceEngine: async (voiceEngine) => {
		set({ voiceEngine });
		await persistSetting("voiceEngine", voiceEngine);
	},

	updateVoiceLocalModel: async (voiceLocalModel) => {
		set({ voiceLocalModel });
		await persistSetting("voiceLocalModel", voiceLocalModel);
	},

	updateVoiceGroqApiKey: async (voiceGroqApiKey) => {
		const trimmed = voiceApiKeySchema.parse(voiceGroqApiKey.trim());
		const configured = await setVoiceProviderApiKey("groq", trimmed);
		if (isTauri()) {
			await Promise.all([
				tauriSettingStore.set("voiceGroqApiKeyConfigured", configured),
				tauriSettingStore.delete("voiceGroqApiKey"),
				tauriSettingStore.delete("voiceApiKey"),
			]);
			await tauriSettingStore.save();
		}
		set({ voiceGroqApiKeyConfigured: configured, voiceApiKeyMigrationError: null });
	},

	updateVoiceOpenAiApiKey: async (voiceOpenAiApiKey) => {
		const trimmed = voiceApiKeySchema.parse(voiceOpenAiApiKey.trim());
		const configured = await setVoiceProviderApiKey("openai", trimmed);
		if (isTauri()) {
			await Promise.all([
				tauriSettingStore.set("voiceOpenAiApiKeyConfigured", configured),
				tauriSettingStore.delete("voiceOpenAiApiKey"),
				tauriSettingStore.delete("voiceApiKey"),
			]);
			await tauriSettingStore.save();
		}
		set({ voiceOpenAiApiKeyConfigured: configured, voiceApiKeyMigrationError: null });
	},

	updateVoiceLanguage: async (voiceLanguage) => {
		set({ voiceLanguage });
		await persistSetting("voiceLanguage", voiceLanguage);
	},

	updateVoiceBeepEnabled: async (voiceBeepEnabled) => {
		set({ voiceBeepEnabled });
		await persistSetting("voiceBeepEnabled", voiceBeepEnabled);
	},

	updateVoiceIncludeTimestamp: async (voiceIncludeTimestamp) => {
		set({ voiceIncludeTimestamp });
		await persistSetting("voiceIncludeTimestamp", voiceIncludeTimestamp);
	},

	updateVoiceLiveStreaming: async (voiceLiveStreaming) => {
		set({ voiceLiveStreaming });
		await persistSetting("voiceLiveStreaming", voiceLiveStreaming);
	},

	updateVoiceMeetingButtonEnabled: async (voiceMeetingButtonEnabled) => {
		set({ voiceMeetingButtonEnabled });
		await persistSetting("voiceMeetingButtonEnabled", voiceMeetingButtonEnabled);
	},

	updateVoiceInputDeviceName: async (voiceInputDeviceName) => {
		const nextName = voiceInputDeviceName.trim();
		set({ voiceInputDeviceName: nextName });
		if (isTauri()) {
			await Promise.all([
				tauriSettingStore.set("voiceInputDeviceName", nextName),
				tauriSettingStore.delete("voiceInputDeviceId"),
				tauriSettingStore.delete("voiceInputDeviceLabel"),
			]);
			await tauriSettingStore.save();
		}
	},

	updateVoiceInputGain: async (gain) => {
		const clamped = Math.round(Math.max(VOICE_GAIN_MIN, Math.min(VOICE_GAIN_MAX, gain)) * 100) / 100;
		set({ voiceInputGain: clamped });
		if (isTauri()) {
			await setVoiceGain(clamped).catch(() => {});
			await persistSetting("voiceInputGain", clamped);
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
		await persistSetting("shortcuts", resolved);
		return { ok: true };
	},

	resetSettings: async () => {
		const preservedCustomThemes = get().customThemes;
		const preservedGroqKeyConfigured = get().voiceGroqApiKeyConfigured;
		const preservedOpenAiKeyConfigured = get().voiceOpenAiApiKeyConfigured;
		const preservedVoiceApiKeyMigrationError = get().voiceApiKeyMigrationError;
		const defaultShortcuts = { ...DEFAULT_SHORTCUTS };
		set({
			...defaultSettingState,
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
			await syncCloseToTray(defaultSettingState.closeToTray).catch(() => {});
			await setClipboardPaused(!defaultSettingState.clipboardCaptureEnabled).catch(() => {});
			await setClipboardSkipSecrets(defaultSettingState.clipboardSkipSecrets).catch(() => {});
			await syncGlobalShortcuts({
				toggleApp: toTauriGlobalAccelerator(defaultShortcuts.globalToggleApp),
				voiceDictation: toTauriGlobalAccelerator(defaultShortcuts.globalVoiceDictation),
				clipboardRing: toTauriGlobalAccelerator(defaultShortcuts.globalClipboardRing),
			}).catch(() => {});
			await Promise.all([
				tauriSettingStore.set("themeColorPreset", defaultSettingState.themeColorPreset),
				tauriSettingStore.set("themeMode", defaultSettingState.themeMode),
				tauriSettingStore.set("activeCustomThemeId", null),
				tauriSettingStore.set("editorFontSize", defaultSettingState.editorFontSize),
				tauriSettingStore.set("codeFontSize", defaultSettingState.codeFontSize),
				tauriSettingStore.set("editorLineHeight", defaultSettingState.editorLineHeight),
				tauriSettingStore.set("defaultCodeLanguage", defaultSettingState.defaultCodeLanguage),
				tauriSettingStore.set("spellCheck", defaultSettingState.spellCheck),
				tauriSettingStore.set("showWordCount", defaultSettingState.showWordCount),
				tauriSettingStore.set("confirmCloseUnsaved", defaultSettingState.confirmCloseUnsaved),
				tauriSettingStore.set("closeToTray", defaultSettingState.closeToTray),
				tauriSettingStore.set("clipboardCaptureEnabled", defaultSettingState.clipboardCaptureEnabled),
				tauriSettingStore.set("clipboardSkipSecrets", defaultSettingState.clipboardSkipSecrets),
				tauriSettingStore.set("voiceEngine", defaultSettingState.voiceEngine),
				tauriSettingStore.set("voiceLocalModel", defaultSettingState.voiceLocalModel),
				tauriSettingStore.set("voiceGroqApiKeyConfigured", preservedGroqKeyConfigured),
				tauriSettingStore.set("voiceOpenAiApiKeyConfigured", preservedOpenAiKeyConfigured),
				tauriSettingStore.delete("voiceApiKey"),
				tauriSettingStore.delete("voiceGroqApiKey"),
				tauriSettingStore.delete("voiceOpenAiApiKey"),
				tauriSettingStore.set("voiceLanguage", defaultSettingState.voiceLanguage),
				tauriSettingStore.set("voiceBeepEnabled", defaultSettingState.voiceBeepEnabled),
				tauriSettingStore.set("voiceIncludeTimestamp", defaultSettingState.voiceIncludeTimestamp),
				tauriSettingStore.set("voiceLiveStreaming", defaultSettingState.voiceLiveStreaming),
				tauriSettingStore.set("voiceMeetingButtonEnabled", defaultSettingState.voiceMeetingButtonEnabled),
				tauriSettingStore.set("voiceInputDeviceName", defaultSettingState.voiceInputDeviceName),
				tauriSettingStore.delete("voiceInputDeviceId"),
				tauriSettingStore.delete("voiceInputDeviceLabel"),
				tauriSettingStore.set("voiceInputGain", defaultSettingState.voiceInputGain),
				tauriSettingStore.set("shortcuts", defaultShortcuts),
			]);
			await tauriSettingStore.save();
		}
	},
}));

void hydrateSettingStore(useSettingStore);
