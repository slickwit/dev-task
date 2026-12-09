import { beforeEach, describe, expect, it } from "vitest";

import { closeToTraySchema, useSettingStore } from "@/store/setting.store";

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
});
