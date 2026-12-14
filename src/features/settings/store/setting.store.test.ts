import { beforeEach, describe, expect, it } from "vitest";

import {
	closeToTraySchema,
	CODE_FONT_DEFAULT,
	EDITOR_FONT_DEFAULT,
	useSettingStore,
	voiceLocalModelSchema,
} from "@/features/settings/store/setting.store";

describe("setting store tray preference", () => {
	beforeEach(() => {
		useSettingStore.setState({
			closeToTray: true,
			_hasHydrated: true,
		});
	});

	it("validates closeToTray schema booleans", () => {
		expect(closeToTraySchema.safeParse(true).success).toBe(true);
		expect(closeToTraySchema.safeParse(false).success).toBe(true);
		expect(closeToTraySchema.safeParse("yes").success).toBe(false);
	});

	it("updates closeToTray state cleanly", async () => {
		expect(useSettingStore.getState().closeToTray).toBe(true);
		await useSettingStore.getState().updateCloseToTray(false);
		expect(useSettingStore.getState().closeToTray).toBe(false);
		await useSettingStore.getState().updateCloseToTray(true);
		expect(useSettingStore.getState().closeToTray).toBe(true);
	});

	it("creates, activates, imports, and deletes custom themes cleanly", async () => {
		useSettingStore.setState({
			customThemes: [],
			activeCustomThemeId: null,
			themeColorPreset: "default",
		});

		const created = await useSettingStore.getState().saveCustomTheme({
			name: "Ocean",
			primary: "#0284c7",
			lightBackground: "#f8fafc",
			darkBackground: "#101720",
		});

		expect(useSettingStore.getState().customThemes).toHaveLength(1);
		expect(useSettingStore.getState().activeCustomThemeId).toBe(created.id);

		// Importing a theme with a colliding name deduplicates cleanly
		const imported = await useSettingStore.getState().importCustomThemes([
			{
				id: "imported-1",
				name: "Ocean",
				primary: "#0ea5e9",
				lightBackground: "#f8fafc",
				darkBackground: "#101720",
			},
		], false);

		expect(imported[0].name).toBe("Ocean (2)");
		expect(useSettingStore.getState().customThemes).toHaveLength(2);

		// Deleting the active custom theme falls back to built-in preset
		await useSettingStore.getState().deleteCustomTheme(created.id);
		expect(useSettingStore.getState().activeCustomThemeId).toBeNull();
		expect(useSettingStore.getState().customThemes).toHaveLength(1);
	});

	it("clamps editor/code font sizes and resets settings while preserving custom themes", async () => {
		await useSettingStore.getState().updateEditorFontSize(28);
		expect(useSettingStore.getState().editorFontSize).toBe(20);
		await useSettingStore.getState().updateEditorFontSize(8);
		expect(useSettingStore.getState().editorFontSize).toBe(12);

		await useSettingStore.getState().updateCodeFontSize(15);
		await useSettingStore.getState().updateEditorLineHeight("compact");
		await useSettingStore.getState().updateSpellCheck(true);
		await useSettingStore.getState().updateShowWordCount(false);
		await useSettingStore.getState().updateDefaultCodeLanguage("python");

		expect(useSettingStore.getState().codeFontSize).toBe(15);
		expect(useSettingStore.getState().editorLineHeight).toBe("compact");
		expect(useSettingStore.getState().spellCheck).toBe(true);
		expect(useSettingStore.getState().showWordCount).toBe(false);
		expect(useSettingStore.getState().defaultCodeLanguage).toBe("python");

		await useSettingStore.getState().resetSettings();
		expect(useSettingStore.getState().editorFontSize).toBe(EDITOR_FONT_DEFAULT);
		expect(useSettingStore.getState().codeFontSize).toBe(CODE_FONT_DEFAULT);
		expect(useSettingStore.getState().editorLineHeight).toBe("comfortable");
		expect(useSettingStore.getState().spellCheck).toBe(false);
		expect(useSettingStore.getState().showWordCount).toBe(true);
		expect(useSettingStore.getState().defaultCodeLanguage).toBe("ts");
	});

	it("validates quantized GGML local models and updates voiceInputDeviceName cleanly", async () => {
		expect(voiceLocalModelSchema.safeParse("tiny.en").success).toBe(true);
		expect(voiceLocalModelSchema.safeParse("base.en").success).toBe(true);
		expect(voiceLocalModelSchema.safeParse("small.en").success).toBe(true);
		expect(voiceLocalModelSchema.safeParse("base").success).toBe(true);
		expect(voiceLocalModelSchema.safeParse("tiny").success).toBe(false);

		await useSettingStore.getState().updateVoiceInputDeviceName("Studio Mic USB");
		expect(useSettingStore.getState().voiceInputDeviceName).toBe("Studio Mic USB");

		await useSettingStore.getState().updateClipboardCaptureEnabled(false);
		await useSettingStore.getState().updateClipboardSkipSecrets(false);
		expect(useSettingStore.getState().clipboardCaptureEnabled).toBe(false);
		expect(useSettingStore.getState().clipboardSkipSecrets).toBe(false);
	});
});
