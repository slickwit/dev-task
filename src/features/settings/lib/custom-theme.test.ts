import { describe, expect, it } from "vitest";

import {
	generateCustomThemeVars,
	hexToHsl,
	parseCustomThemesJson,
	serializeCustomThemes,
} from "@/features/settings/lib/custom-theme";

describe("custom-theme helpers", () => {
	it("converts hex colors to HSL accurately", () => {
		expect(hexToHsl("#ffffff")).toEqual({ h: 0, s: 0, l: 100 });
		expect(hexToHsl("#000000")).toEqual({ h: 0, s: 0, l: 0 });
		const blue = hexToHsl("#3b82f6");
		expect(blue.h).toBeGreaterThan(210);
		expect(blue.h).toBeLessThan(225);
		expect(blue.s).toBeGreaterThan(80);
	});

	it("generates distinct elevated surfaces and readable foregrounds in light and dark mode", () => {
		const theme = {
			id: "nord-1",
			name: "Nord Frost",
			primary: "#5e81ac",
			lightBackground: "#f8fafc",
			darkBackground: "#1b202b",
		};

		const lightVars = generateCustomThemeVars(theme, false);
		expect(lightVars["--background"]).not.toBe(lightVars["--sidebar-background"]);
		expect(lightVars["--primary-foreground"]).toBe("0 0% 100%");

		const darkVars = generateCustomThemeVars(theme, true);
		expect(darkVars["--background"]).not.toBe(darkVars["--card"]);
		expect(darkVars["--background"]).not.toBe(darkVars["--sidebar-background"]);
	});

	it("round-trips custom theme JSON bundles and rejects malformed payloads", () => {
		const theme = {
			id: "t1",
			name: "Cyber Mint",
			primary: "#10b981",
			lightBackground: "#f7fdfb",
			darkBackground: "#111917",
		};

		const json = serializeCustomThemes([theme]);
		const parsed = parseCustomThemesJson(json);
		expect(parsed.ok).toBe(true);
		if (parsed.ok) {
			expect(parsed.themes).toEqual([theme]);
		}

		expect(parseCustomThemesJson("{broken").ok).toBe(false);
		expect(parseCustomThemesJson(JSON.stringify({ app: "other" })).ok).toBe(false);
	});
});
