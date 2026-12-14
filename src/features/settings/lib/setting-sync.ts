import type { StoreApi, UseBoundStore } from "zustand";

import { isTauri } from "@tauri-apps/api/core";
import { z } from "zod";

import type { ISettingActions, ISettingState, TThemeColorPreset, TThemeMode } from "@/features/settings/types/settings.types";

import { setClipboardPaused, setClipboardSkipSecrets } from "@/features/clipboard/api/clipboard.api";
import {
	hasVoiceProviderApiKey,
	setVoiceProviderApiKey,
	syncCloseToTray,
	syncGlobalShortcuts,
} from "@/features/settings/api/settings.api";
import {
	applyColorPresetToDom,
	applyEditorTypographyToDom,
	applyResolvedThemeToDom,
	applyThemeModeToDom,
	clipboardCaptureEnabledSchema,
	clipboardSkipSecretsSchema,
	closeToTraySchema,
	CODE_FONT_DEFAULT,
	codeFontSizeSchema,
	confirmCloseUnsavedSchema,
	customThemesListSchema,
	defaultCodeLanguageSchema,
	EDITOR_FONT_DEFAULT,
	editorFontSizeSchema,
	editorLineHeightSchema,
	showWordCountSchema,
	SIDEBAR_DEFAULT_WIDTH,
	sidebarWidthSchema,
	spellCheckSchema,
	tauriSettingStore,
	themeModeSchema,
	themePresetSchema,
	VOICE_GAIN_DEFAULT,
	voiceApiKeySchema,
	voiceBeepEnabledSchema,
	voiceEngineSchema,
	voiceIncludeTimestampSchema,
	voiceInputDeviceIdSchema,
	voiceInputDeviceLabelSchema,
	voiceInputDeviceNameSchema,
	voiceInputGainSchema,
	voiceLanguageSchema,
	voiceLiveStreamingSchema,
	voiceLocalModelSchema,
	voiceMeetingButtonEnabledSchema,
} from "@/features/settings/lib/setting-schema";
import {
	DEFAULT_SHORTCUTS,
	resolveShortcuts,
	shortcutMapSchema,
	toTauriGlobalAccelerator,
} from "@/features/settings/lib/shortcuts";
import { listInputDevices, setVoiceGain } from "@/features/voice/api/voice.api";
import { matchLegacyDeviceName, normalizeVoiceLocalModel } from "@/features/voice/lib/voice-transcription";

// ----------------------------------------------------------------------

type SettingStoreHook = UseBoundStore<StoreApi<ISettingState & ISettingActions>>;

function bindSettingKeyListener<T>(
	key: string,
	schema: z.ZodType<T>,
	onValid: (value: T) => void,
) {
	void tauriSettingStore.onKeyChange<unknown>(key, (value) => {
		const parsed = schema.safeParse(value);
		if (parsed.success) {
			onValid(parsed.data);
		}
	});
}

function attachCrossWindowListeners(store: SettingStoreHook) {
	void tauriSettingStore.onKeyChange<unknown>("themeColorPreset", (value) => {
		const parsed = themePresetSchema.safeParse(value);
		if (parsed.success && parsed.data !== store.getState().themeColorPreset) {
			store.setState({ themeColorPreset: parsed.data });
			applyResolvedThemeToDom(store.getState());
		}
	});

	void tauriSettingStore.onKeyChange<unknown>("themeMode", (value) => {
		const parsed = themeModeSchema.safeParse(value);
		if (parsed.success && parsed.data !== store.getState().themeMode) {
			store.setState({ themeMode: parsed.data });
			applyResolvedThemeToDom(store.getState());
		}
	});

	void tauriSettingStore.onKeyChange<unknown>("customThemes", (value) => {
		const parsed = customThemesListSchema.safeParse(value);
		if (parsed.success) {
			store.setState({ customThemes: parsed.data });
			applyResolvedThemeToDom(store.getState());
		}
	});

	void tauriSettingStore.onKeyChange<unknown>("activeCustomThemeId", (value) => {
		const nextId = typeof value === "string"
			? value
			: null;
		if (nextId !== store.getState().activeCustomThemeId) {
			store.setState({ activeCustomThemeId: nextId });
			applyResolvedThemeToDom(store.getState());
		}
	});

	bindSettingKeyListener("editorFontSize", editorFontSizeSchema, (editorFontSize) => {
		store.setState({ editorFontSize });
		applyEditorTypographyToDom(store.getState());
	});
	bindSettingKeyListener("codeFontSize", codeFontSizeSchema, (codeFontSize) => {
		store.setState({ codeFontSize });
		applyEditorTypographyToDom(store.getState());
	});
	bindSettingKeyListener("editorLineHeight", editorLineHeightSchema, (editorLineHeight) => {
		store.setState({ editorLineHeight });
		applyEditorTypographyToDom(store.getState());
	});
	bindSettingKeyListener("defaultCodeLanguage", defaultCodeLanguageSchema, (defaultCodeLanguage) => {
		store.setState({ defaultCodeLanguage });
	});
	bindSettingKeyListener("spellCheck", spellCheckSchema, (spellCheck) => {
		store.setState({ spellCheck });
	});
	bindSettingKeyListener("showWordCount", showWordCountSchema, (showWordCount) => {
		store.setState({ showWordCount });
	});
	bindSettingKeyListener("confirmCloseUnsaved", confirmCloseUnsavedSchema, (confirmCloseUnsaved) => {
		store.setState({ confirmCloseUnsaved });
	});
	bindSettingKeyListener("closeToTray", closeToTraySchema, (closeToTray) => {
		store.setState({ closeToTray });
	});
	bindSettingKeyListener("clipboardCaptureEnabled", clipboardCaptureEnabledSchema, (clipboardCaptureEnabled) => {
		store.setState({ clipboardCaptureEnabled });
		void setClipboardPaused(!clipboardCaptureEnabled).catch(() => {});
	});
	bindSettingKeyListener("clipboardSkipSecrets", clipboardSkipSecretsSchema, (clipboardSkipSecrets) => {
		store.setState({ clipboardSkipSecrets });
		void setClipboardSkipSecrets(clipboardSkipSecrets).catch(() => {});
	});
	bindSettingKeyListener("voiceEngine", voiceEngineSchema, (voiceEngine) => {
		store.setState({ voiceEngine });
	});
	bindSettingKeyListener("voiceLocalModel", voiceLocalModelSchema, (voiceLocalModel) => {
		store.setState({ voiceLocalModel });
	});
	bindSettingKeyListener("voiceGroqApiKeyConfigured", z.boolean(), (voiceGroqApiKeyConfigured) => {
		store.setState({ voiceGroqApiKeyConfigured });
	});
	bindSettingKeyListener("voiceOpenAiApiKeyConfigured", z.boolean(), (voiceOpenAiApiKeyConfigured) => {
		store.setState({ voiceOpenAiApiKeyConfigured });
	});
	bindSettingKeyListener("voiceLanguage", voiceLanguageSchema, (voiceLanguage) => {
		store.setState({ voiceLanguage });
	});
	bindSettingKeyListener("voiceBeepEnabled", voiceBeepEnabledSchema, (voiceBeepEnabled) => {
		store.setState({ voiceBeepEnabled });
	});
	bindSettingKeyListener("voiceIncludeTimestamp", voiceIncludeTimestampSchema, (voiceIncludeTimestamp) => {
		store.setState({ voiceIncludeTimestamp });
	});
	bindSettingKeyListener("voiceLiveStreaming", voiceLiveStreamingSchema, (voiceLiveStreaming) => {
		store.setState({ voiceLiveStreaming });
	});
	bindSettingKeyListener("voiceMeetingButtonEnabled", voiceMeetingButtonEnabledSchema, (voiceMeetingButtonEnabled) => {
		store.setState({ voiceMeetingButtonEnabled });
	});
	bindSettingKeyListener("voiceInputDeviceName", voiceInputDeviceNameSchema, (voiceInputDeviceName) => {
		store.setState({ voiceInputDeviceName });
	});
	bindSettingKeyListener("voiceInputGain", voiceInputGainSchema, (voiceInputGain) => {
		store.setState({ voiceInputGain });
		void setVoiceGain(voiceInputGain).catch(() => {});
	});
	bindSettingKeyListener("shortcuts", shortcutMapSchema, (rawShortcuts) => {
		store.setState({
			shortcuts: resolveShortcuts(rawShortcuts),
		});
	});
}

export async function hydrateSettingStore(store: SettingStoreHook): Promise<void> {
	try {
		if (!isTauri()) {
			const storedLocalMode = typeof localStorage !== "undefined"
				? localStorage.getItem("theme")
				: null;
			const parsedLocalMode = themeModeSchema.safeParse(storedLocalMode);
			const mode = parsedLocalMode.success ? parsedLocalMode.data : "system";
			store.setState({ themeMode: mode });
			applyResolvedThemeToDom(store.getState());
			applyEditorTypographyToDom(store.getState());
			return;
		}

		const [
			rawPreset,
			rawMode,
			rawSidebarWidth,
			rawConfirmClose,
			rawCloseToTray,
			rawClipboardCapture,
			rawClipboardSkipSecrets,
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
			rawVoiceInputDeviceName,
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
			tauriSettingStore.get("clipboardCaptureEnabled"),
			tauriSettingStore.get("clipboardSkipSecrets"),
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
			tauriSettingStore.get("voiceInputDeviceName"),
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
		const sidebarWidth = parsedWidth.success ? parsedWidth.data : SIDEBAR_DEFAULT_WIDTH;

		const parsedConfirmClose = confirmCloseUnsavedSchema.safeParse(rawConfirmClose);
		const confirmCloseUnsaved = parsedConfirmClose.success ? parsedConfirmClose.data : true;

		const parsedCloseToTray = closeToTraySchema.safeParse(rawCloseToTray);
		const closeToTray = parsedCloseToTray.success ? parsedCloseToTray.data : true;

		const parsedClipboardCapture = clipboardCaptureEnabledSchema.safeParse(rawClipboardCapture);
		const clipboardCaptureEnabled = parsedClipboardCapture.success
			? parsedClipboardCapture.data
			: true;

		const parsedClipboardSkipSecrets = clipboardSkipSecretsSchema.safeParse(rawClipboardSkipSecrets);
		const clipboardSkipSecrets = parsedClipboardSkipSecrets.success
			? parsedClipboardSkipSecrets.data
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
		const editorFontSize = parsedEditorFontSize.success ? parsedEditorFontSize.data : EDITOR_FONT_DEFAULT;

		const parsedCodeFontSize = codeFontSizeSchema.safeParse(rawCodeFontSize);
		const codeFontSize = parsedCodeFontSize.success ? parsedCodeFontSize.data : CODE_FONT_DEFAULT;

		const parsedLineHeight = editorLineHeightSchema.safeParse(rawLineHeight);
		const editorLineHeight = parsedLineHeight.success ? parsedLineHeight.data : "comfortable";

		const parsedDefaultCodeLang = defaultCodeLanguageSchema.safeParse(rawDefaultCodeLang);
		const defaultCodeLanguage = parsedDefaultCodeLang.success ? parsedDefaultCodeLang.data : "ts";

		const parsedSpellCheck = spellCheckSchema.safeParse(rawSpellCheck);
		const spellCheck = parsedSpellCheck.success ? parsedSpellCheck.data : false;

		const parsedShowWordCount = showWordCountSchema.safeParse(rawShowWordCount);
		const showWordCount = parsedShowWordCount.success ? parsedShowWordCount.data : true;

		const parsedVoiceEngine = voiceEngineSchema.safeParse(rawVoiceEngine);
		const voiceEngine = parsedVoiceEngine.success ? parsedVoiceEngine.data : "local";

		const parsedVoiceLocalModel = voiceLocalModelSchema.safeParse(rawVoiceLocalModel);
		const voiceLocalModel = parsedVoiceLocalModel.success
			? parsedVoiceLocalModel.data
			: normalizeVoiceLocalModel(rawVoiceLocalModel);
		if (rawVoiceLocalModel === "tiny") {
			void tauriSettingStore.set("voiceLocalModel", voiceLocalModel)
				.then(() => tauriSettingStore.save())
				.catch(() => {});
		}

		// Migrate legacy plaintext voice API keys into the OS credential store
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
				else {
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
		const voiceLanguage = parsedVoiceLanguage.success ? parsedVoiceLanguage.data : "en";

		const parsedVoiceBeep = voiceBeepEnabledSchema.safeParse(rawVoiceBeepEnabled);
		const voiceBeepEnabled = parsedVoiceBeep.success ? parsedVoiceBeep.data : true;

		const parsedVoiceTimestamp = voiceIncludeTimestampSchema.safeParse(rawVoiceIncludeTimestamp);
		const voiceIncludeTimestamp = parsedVoiceTimestamp.success ? parsedVoiceTimestamp.data : false;

		const parsedVoiceLiveStreaming = voiceLiveStreamingSchema.safeParse(rawVoiceLiveStreaming);
		const voiceLiveStreaming = parsedVoiceLiveStreaming.success ? parsedVoiceLiveStreaming.data : true;

		const parsedVoiceMeetingButton = voiceMeetingButtonEnabledSchema.safeParse(rawVoiceMeetingButtonEnabled);
		const voiceMeetingButtonEnabled = parsedVoiceMeetingButton.success ? parsedVoiceMeetingButton.data : true;

		const parsedDeviceName = voiceInputDeviceNameSchema.safeParse(rawVoiceInputDeviceName);
		let voiceInputDeviceName = parsedDeviceName.success ? parsedDeviceName.data : "";
		if (!parsedDeviceName.success) {
			const parsedLegacyDeviceId = voiceInputDeviceIdSchema.safeParse(rawVoiceInputDeviceId);
			const parsedLegacyLabel = voiceInputDeviceLabelSchema.safeParse(rawVoiceInputDeviceLabel);
			const legacyId = parsedLegacyDeviceId.success ? parsedLegacyDeviceId.data : "default";
			const legacyLabel = parsedLegacyLabel.success ? parsedLegacyLabel.data : "";

			if (legacyId && legacyId !== "default" && legacyLabel) {
				try {
					const nativeDevices = await listInputDevices();
					voiceInputDeviceName = matchLegacyDeviceName(legacyLabel, nativeDevices);
				}
				catch {
					voiceInputDeviceName = "";
				}
			}
			await Promise.all([
				tauriSettingStore.set("voiceInputDeviceName", voiceInputDeviceName),
				tauriSettingStore.delete("voiceInputDeviceId"),
				tauriSettingStore.delete("voiceInputDeviceLabel"),
			]);
			await tauriSettingStore.save();
		}

		const parsedInputGain = voiceInputGainSchema.safeParse(rawVoiceInputGain);
		const voiceInputGain = parsedInputGain.success ? parsedInputGain.data : VOICE_GAIN_DEFAULT;

		const parsedShortcuts = shortcutMapSchema.safeParse(rawShortcuts);
		const shortcuts = resolveShortcuts(parsedShortcuts.success ? parsedShortcuts.data : undefined);

		store.setState({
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
			clipboardCaptureEnabled,
			clipboardSkipSecrets,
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
			voiceInputDeviceName,
			voiceInputGain,
			shortcuts,
		});
		applyResolvedThemeToDom(store.getState());
		applyEditorTypographyToDom(store.getState());

		void syncCloseToTray(closeToTray).catch((error) => {
			console.error("Failed to sync initial closeToTray setting:", error);
		});
		void setClipboardPaused(!clipboardCaptureEnabled).catch(() => {});
		void setClipboardSkipSecrets(clipboardSkipSecrets).catch(() => {});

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

		attachCrossWindowListeners(store);
	}
	catch (error) {
		console.error("Failed to hydrate setting store:", error);
		applyColorPresetToDom("default");
		applyThemeModeToDom("system");
	}
	finally {
		store.setState({ _hasHydrated: true });
	}
}
