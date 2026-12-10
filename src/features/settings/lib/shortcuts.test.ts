import { describe, expect, it } from "vitest";

import {
	canonicalCompareKey,
	createShortcutFormSchema,
	DEFAULT_SHORTCUTS,
	getCriticalGlobalBlockReason,
	getPlatformGlobalWarning,
	normalizeShortcutCombo,
	toTauriGlobalAccelerator,
} from "@/features/settings/lib/shortcuts";

describe("shortcuts registry & validation", () => {
	it("normalizes modifier ordering and key casing", () => {
		expect(normalizeShortcutCombo("shift+ctrl+m", true)).toBe("Ctrl+Shift+M");
		expect(normalizeShortcutCombo("alt+mod+o", false)).toBe("Mod+Alt+O");
		expect(normalizeShortcutCombo("ctrl+shift+space", true)).toBe("Ctrl+Shift+Space");
	});

	it("treats Mod+S and Ctrl+S as overlapping on Windows", () => {
		expect(canonicalCompareKey("Mod+S", false)).toBe("ctrl+s");
		expect(canonicalCompareKey("Ctrl+S", false)).toBe("ctrl+s");
		expect(canonicalCompareKey("Mod+S", true)).toBe("meta+s");
	});

	it("validates default shortcuts cleanly on both Windows and macOS", () => {
		expect(createShortcutFormSchema(false).safeParse(DEFAULT_SHORTCUTS).success).toBe(true);
		expect(createShortcutFormSchema(true).safeParse(DEFAULT_SHORTCUTS).success).toBe(true);
	});

	it("flags both conflicting shortcuts when overlapping bindings are entered", () => {
		const schema = createShortcutFormSchema(false);
		const result = schema.safeParse({
			...DEFAULT_SHORTCUTS,
			save: "Mod+T", // overlaps with newTab
		});
		expect(result.success).toBe(false);
		if (!result.success) {
			const paths = result.error.issues.map(issue => issue.path[0]);
			expect(paths).toContain("save");
			expect(paths).toContain("newTab");
		}
	});

	it("allows disabling (clearing) a shortcut without failing validation", () => {
		const schema = createShortcutFormSchema(false);
		const result = schema.safeParse({
			...DEFAULT_SHORTCUTS,
			globalVoiceDictation: "",
			editTags: "",
		});
		expect(result.success).toBe(true);
	});

	it("blocks critical OS-reserved global shortcuts per platform", () => {
		expect(getCriticalGlobalBlockReason("Alt+F4", false)).toBeTruthy();
		expect(getCriticalGlobalBlockReason("Meta+Q", true)).toBeTruthy();

		const winSchema = createShortcutFormSchema(false);
		const res = winSchema.safeParse({
			...DEFAULT_SHORTCUTS,
			globalToggleApp: "Alt+F4",
		});
		expect(res.success).toBe(false);
	});

	it("warns about common platform global shortcuts", () => {
		expect(getPlatformGlobalWarning("Ctrl+C", false)).toContain("Copy");
		expect(getPlatformGlobalWarning("Meta+Space", true)).toContain("Spotlight");
		expect(getPlatformGlobalWarning("Ctrl+Shift+M", false)).toBeNull();
	});

	it("converts frontend shortcuts to Tauri global accelerator format", () => {
		expect(toTauriGlobalAccelerator("Ctrl+Shift+Space")).toBe("Control+Shift+Space");
		expect(toTauriGlobalAccelerator("Meta+Shift+M")).toBe("Super+Shift+M");
		expect(toTauriGlobalAccelerator("")).toBe("");
	});
});
