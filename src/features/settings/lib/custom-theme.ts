import { isTauri } from "@tauri-apps/api/core";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { z } from "zod";

// ----------------------------------------------------------------------

function sanitizeThemeFileName(name: string): string {
	const cleaned = name
		.replace(/[<>:"/\\|?*]/g, "-")
		.replace(/\s+/g, "-")
		.trim()
		.replace(/^\.+|\.+$/g, "")
		.toLowerCase();
	return cleaned || "custom";
}

export const hexColorSchema = z
	.string()
	.trim()
	.regex(/^#[\da-f]{6}$/i, "Must be a 6-digit hex color (e.g. #3b82f6)")
	.transform(val => val.toLowerCase());

export const customThemeSchema = z.object({
	id: z.string().min(1),
	name: z.string().trim().min(1, "Theme name is required").max(32),
	primary: hexColorSchema,
	lightBackground: hexColorSchema,
	darkBackground: hexColorSchema,
});

export type TCustomTheme = z.infer<typeof customThemeSchema>;

export const customThemeExportSchema = z.object({
	app: z.literal("dev-task-theme"),
	version: z.literal(1),
	exportedAt: z.number().optional(),
	themes: z.array(customThemeSchema).min(1),
});

export type TCustomThemeExport = z.infer<typeof customThemeExportSchema>;

const CUSTOM_CSS_VAR_KEYS = [
	"--background",
	"--foreground",
	"--card",
	"--card-foreground",
	"--popover",
	"--popover-foreground",
	"--primary",
	"--primary-foreground",
	"--secondary",
	"--secondary-foreground",
	"--muted",
	"--muted-foreground",
	"--accent",
	"--accent-foreground",
	"--destructive",
	"--destructive-foreground",
	"--border",
	"--input",
	"--ring",
	"--sidebar-background",
	"--sidebar-foreground",
	"--sidebar-primary",
	"--sidebar-primary-foreground",
	"--sidebar-accent",
	"--sidebar-accent-foreground",
	"--sidebar-border",
	"--sidebar-ring",
] as const;

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
	const clean = hex.replace("#", "");
	return {
		r: Number.parseInt(clean.slice(0, 2), 16),
		g: Number.parseInt(clean.slice(2, 4), 16),
		b: Number.parseInt(clean.slice(4, 6), 16),
	};
}

export function hexToHsl(hex: string): { h: number; s: number; l: number } {
	const { r, g, b } = hexToRgb(hex);
	const rn = r / 255;
	const gn = g / 255;
	const bn = b / 255;

	const max = Math.max(rn, gn, bn);
	const min = Math.min(rn, gn, bn);
	const l = (max + min) / 2;

	if (max === min) {
		return { h: 0, s: 0, l: Math.round(l * 1000) / 10 };
	}

	const d = max - min;
	const s = l > 0.5
		? d / (2 - max - min)
		: d / (max + min);

	let h = 0;
	switch (max) {
		case rn:
			h = ((gn - bn) / d + (gn < bn
				? 6
				: 0)) / 6;
			break;
		case gn:
			h = ((bn - rn) / d + 2) / 6;
			break;
		default:
			h = ((rn - gn) / d + 4) / 6;
			break;
	}

	return {
		h: Math.round(h * 3600) / 10,
		s: Math.round(s * 1000) / 10,
		l: Math.round(l * 1000) / 10,
	};
}

export function getRelativeLuminance(hex: string): number {
	const { r, g, b } = hexToRgb(hex);
	const toLinear = (c: number) => {
		const s = c / 255;
		return s <= 0.03928
			? s / 12.92
			: ((s + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function hsl(h: number, s: number, l: number): string {
	return `${Math.round(h * 10) / 10} ${Math.round(clamp(s, 0, 100) * 10) / 10}% ${Math.round(clamp(l, 0, 100) * 10) / 10}%`;
}

/**
 * Generates a full, contrast-checked set of shadcn/Tailwind CSS variables
 * from a user's 3 hex color picks (primary, lightBackground, darkBackground).
 */
export function generateCustomThemeVars(theme: TCustomTheme, isDark: boolean): Record<string, string> {
	const primary = hexToHsl(theme.primary);
	const base = hexToHsl(isDark ? theme.darkBackground : theme.lightBackground);
	const primaryLuminance = getRelativeLuminance(theme.primary);

	// Automatically choose crisp high-contrast foreground for primary buttons/pills
	const primaryForeground = primaryLuminance > 0.38
		? hsl(primary.h, Math.min(primary.s, 30), 10)
		: "0 0% 100%";

	if (isDark) {
		const bgL = clamp(base.l, 6, 18);
		const bgS = Math.min(base.s, 28);
		const surfaceH = bgS > 2
			? base.h
			: primary.h;
		const primaryDarkL = clamp(primary.l, 52, 74);
		const primaryDarkFg = primaryDarkL > 62
			? hsl(primary.h, Math.min(primary.s, 35), 10)
			: "0 0% 100%";

		return {
			"--background": hsl(surfaceH, bgS, bgL),
			"--foreground": hsl(surfaceH, Math.min(bgS, 16), 94),
			"--card": hsl(surfaceH, bgS, bgL + 3),
			"--card-foreground": hsl(surfaceH, Math.min(bgS, 16), 94),
			"--popover": hsl(surfaceH, bgS, bgL + 4),
			"--popover-foreground": hsl(surfaceH, Math.min(bgS, 16), 94),
			"--primary": hsl(primary.h, primary.s, primaryDarkL),
			"--primary-foreground": primaryDarkFg,
			"--secondary": hsl(surfaceH, Math.min(bgS, 18), bgL + 7.5),
			"--secondary-foreground": hsl(surfaceH, Math.min(bgS, 16), 92),
			"--muted": hsl(surfaceH, Math.min(bgS, 18), bgL + 6),
			"--muted-foreground": hsl(surfaceH, Math.min(bgS, 12), 63),
			"--accent": hsl(surfaceH, Math.min(bgS, 20), bgL + 9.5),
			"--accent-foreground": hsl(surfaceH, Math.min(bgS, 16), 96),
			"--destructive": "0 72% 58%",
			"--destructive-foreground": "0 0% 100%",
			"--border": hsl(surfaceH, Math.min(bgS, 18), bgL + 10),
			"--input": hsl(surfaceH, Math.min(bgS, 18), bgL + 12),
			"--ring": hsl(primary.h, primary.s, primaryDarkL),
			"--sidebar-background": hsl(surfaceH, Math.min(bgS + 2, 30), Math.max(5, bgL - 2)),
			"--sidebar-foreground": hsl(surfaceH, Math.min(bgS, 14), 84),
			"--sidebar-primary": hsl(primary.h, primary.s, primaryDarkL),
			"--sidebar-primary-foreground": primaryDarkFg,
			"--sidebar-accent": hsl(surfaceH, Math.min(bgS, 20), bgL + 5.5),
			"--sidebar-accent-foreground": hsl(surfaceH, Math.min(bgS, 16), 96),
			"--sidebar-border": hsl(surfaceH, Math.min(bgS, 18), bgL + 7),
			"--sidebar-ring": hsl(primary.h, primary.s, primaryDarkL),
		};
	}

	const bgL = clamp(base.l, 94, 100);
	const bgS = Math.min(base.s, 28);
	const surfaceH = bgS > 2
		? base.h
		: primary.h;
	const primaryLightL = clamp(primary.l, 32, 54);

	return {
		"--background": hsl(surfaceH, bgS, bgL),
		"--foreground": hsl(surfaceH, Math.min(bgS + 8, 28), 12),
		"--card": hsl(surfaceH, Math.min(bgS, 18), Math.min(100, bgL + 1)),
		"--card-foreground": hsl(surfaceH, Math.min(bgS + 8, 28), 12),
		"--popover": hsl(surfaceH, Math.min(bgS, 18), Math.min(100, bgL + 1)),
		"--popover-foreground": hsl(surfaceH, Math.min(bgS + 8, 28), 12),
		"--primary": hsl(primary.h, primary.s, primaryLightL),
		"--primary-foreground": primaryForeground,
		"--secondary": hsl(surfaceH, Math.min(bgS + 4, 20), Math.max(88, bgL - 6)),
		"--secondary-foreground": hsl(surfaceH, Math.min(bgS + 6, 24), 18),
		"--muted": hsl(surfaceH, Math.min(bgS + 2, 18), Math.max(89, bgL - 5)),
		"--muted-foreground": hsl(surfaceH, Math.min(bgS, 12), 44),
		"--accent": hsl(surfaceH, Math.min(bgS + 6, 22), Math.max(86, bgL - 7.5)),
		"--accent-foreground": hsl(surfaceH, Math.min(bgS + 8, 28), 12),
		"--destructive": "0 72% 51%",
		"--destructive-foreground": "0 0% 100%",
		"--border": hsl(surfaceH, Math.min(bgS + 2, 18), Math.max(82, bgL - 10)),
		"--input": hsl(surfaceH, Math.min(bgS + 2, 18), Math.max(80, bgL - 12)),
		"--ring": hsl(primary.h, primary.s, primaryLightL),
		"--sidebar-background": hsl(surfaceH, Math.min(bgS + 4, 24), Math.max(91, bgL - 3)),
		"--sidebar-foreground": hsl(surfaceH, Math.min(bgS + 6, 22), 22),
		"--sidebar-primary": hsl(primary.h, primary.s, primaryLightL),
		"--sidebar-primary-foreground": primaryForeground,
		"--sidebar-accent": hsl(surfaceH, Math.min(bgS + 6, 24), Math.max(86, bgL - 8)),
		"--sidebar-accent-foreground": hsl(surfaceH, Math.min(bgS + 8, 28), 12),
		"--sidebar-border": hsl(surfaceH, Math.min(bgS + 2, 18), Math.max(81, bgL - 11)),
		"--sidebar-ring": hsl(primary.h, primary.s, primaryLightL),
	};
}

export function clearCustomThemeVarsFromDom() {
	if (typeof document === "undefined") {
		return;
	}
	const root = document.documentElement;
	for (const key of CUSTOM_CSS_VAR_KEYS) {
		root.style.removeProperty(key);
	}
}

export function applyCustomThemeVarsToDom(theme: TCustomTheme | null, isDark: boolean) {
	if (typeof document === "undefined") {
		return;
	}
	if (!theme) {
		clearCustomThemeVarsFromDom();
		return;
	}
	const root = document.documentElement;
	root.setAttribute("data-theme", "custom");
	const vars = generateCustomThemeVars(theme, isDark);
	for (const [key, value] of Object.entries(vars)) {
		root.style.setProperty(key, value);
	}
}

export function serializeCustomThemes(themes: TCustomTheme[]): string {
	const payload: TCustomThemeExport = {
		app: "dev-task-theme",
		version: 1,
		exportedAt: Date.now(),
		themes,
	};
	return JSON.stringify(payload, null, 2);
}

export function parseCustomThemesJson(rawJson: string): { ok: true; themes: TCustomTheme[] } | { ok: false; error: string } {
	let parsed: unknown;
	try {
		parsed = JSON.parse(rawJson);
	}
	catch {
		return { ok: false, error: "Selected file is not valid JSON." };
	}

	const bundle = customThemeExportSchema.safeParse(parsed);
	if (bundle.success) {
		return { ok: true, themes: bundle.data.themes };
	}

	// Also accept a bare single custom theme object for convenience
	const single = customThemeSchema.safeParse(parsed);
	if (single.success) {
		return {
			ok: true,
			themes: [single.data],
		};
	}

	return { ok: false, error: "File does not match the DevTask~ custom theme JSON format." };
}

export async function exportCustomThemesToFile(
	themes: TCustomTheme[],
): Promise<{ ok: boolean; message: string; cancelled?: boolean }> {
	if (themes.length === 0) {
		return { ok: false, message: "No custom themes to export." };
	}

	const json = serializeCustomThemes(themes);
	const defaultName = themes.length === 1
		? `dev-task-theme-${sanitizeThemeFileName(themes[0].name)}.json`
		: "dev-task-custom-themes.json";

	try {
		if (isTauri()) {
			const targetPath = await saveDialog({
				title: "Export Custom Theme (.json)",
				defaultPath: defaultName,
				filters: [
					{
						name: "JSON Theme",
						extensions: ["json"],
					},
				],
			});
			if (!targetPath) {
				return { ok: false, message: "", cancelled: true };
			}
			await writeTextFile(targetPath, json);
			return {
				ok: true,
				message: themes.length === 1
					? `Exported theme "${themes[0].name}"`
					: `Exported ${themes.length} custom themes`,
			};
		}

		const blob = new Blob([json], { type: "application/json;charset=utf-8" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = defaultName;
		a.click();
		URL.revokeObjectURL(url);
		return { ok: true, message: `Exported ${defaultName}` };
	}
	catch (error) {
		console.error("Failed to export custom theme:", error);
		return { ok: false, message: "Failed to export custom theme." };
	}
}

export async function pickAndParseCustomThemesFile(): Promise<
	{ ok: true; themes: TCustomTheme[] } | { ok: false; message: string; cancelled?: boolean }
> {
	try {
		let rawJson: string | null = null;

		if (isTauri()) {
			const selected = await openDialog({
				title: "Import Custom Theme (.json)",
				multiple: false,
				filters: [
					{
						name: "JSON Theme",
						extensions: ["json"],
					},
				],
			});
			if (!selected || Array.isArray(selected)) {
				return { ok: false, message: "", cancelled: true };
			}
			rawJson = await readTextFile(selected);
		}
		else {
			rawJson = await new Promise<string | null>((resolve) => {
				const input = document.createElement("input");
				input.type = "file";
				input.accept = ".json";
				input.onchange = async () => {
					const file = input.files?.[0];
					resolve(file
						? await file.text()
						: null);
				};
				input.oncancel = () => resolve(null);
				input.click();
			});
			if (!rawJson) {
				return { ok: false, message: "", cancelled: true };
			}
		}

		const parsed = parseCustomThemesJson(rawJson);
		if (!parsed.ok) {
			return { ok: false, message: parsed.error };
		}
		return { ok: true, themes: parsed.themes };
	}
	catch (error) {
		console.error("Failed to import custom theme:", error);
		return { ok: false, message: "Failed to import custom theme." };
	}
}
