import { z } from "zod";

import { formatShortcut, isMacPlatform } from "@/shared/lib/tauri";

// ----------------------------------------------------------------------

export type ShortcutCategory = "global" | "files" | "editor" | "workspace";

export type ShortcutActionId
	= | "globalToggleApp"
		| "globalVoiceDictation"
		| "globalClipboardRing"
		| "newTab"
		| "closeTab"
		| "save"
		| "saveAll"
		| "importNote"
		| "exportNote"
		| "importBackup"
		| "exportSelected"
		| "exportAllBackup"
		| "find"
		| "findReplace"
		| "commandPalette"
		| "actionPalette"
		| "quickAddTodo"
		| "togglePin"
		| "editTags"
		| "toggleEncrypt"
		| "toggleSidebar"
		| "toggleSplitView"
		| "toggleHtmlPreview"
		| "openDiffTool"
		| "openSnippets"
		| "openSettings";

export interface ShortcutDefinition {
	id: ShortcutActionId;
	label: string;
	description: string;
	category: ShortcutCategory;
	defaultCombo: string;
	isGlobal?: boolean;
}

export const SHORTCUT_DEFINITIONS: ShortcutDefinition[] = [
	// Global (System-Wide)
	{
		id: "globalToggleApp",
		label: "Show / Hide DevTask~",
		description: "Summon or hide DevTask~ from anywhere on your system",
		category: "global",
		defaultCombo: "Ctrl+Shift+Space",
		isGlobal: true,
	},
	{
		id: "globalVoiceDictation",
		label: "Toggle Voice Dictation",
		description: "Start or stop live voice dictation even while unfocused",
		category: "global",
		defaultCombo: "Ctrl+Shift+M",
		isGlobal: true,
	},
	{
		id: "globalClipboardRing",
		label: "Open Clipboard History Ring",
		description: "Summon DevTask~ and open your Developer Clipboard History Ring",
		category: "global",
		defaultCombo: "Ctrl+Shift+V",
		isGlobal: true,
	},

	// Files & Tabs
	{
		id: "newTab",
		label: "New Tab",
		description: "Create and open a new blank note",
		category: "files",
		defaultCombo: "Mod+T",
	},
	{
		id: "closeTab",
		label: "Close Tab",
		description: "Close the currently active note tab",
		category: "files",
		defaultCombo: "Mod+W",
	},
	{
		id: "save",
		label: "Save Note",
		description: "Save the active note immediately",
		category: "files",
		defaultCombo: "Mod+S",
	},
	{
		id: "saveAll",
		label: "Save All Notes",
		description: "Save all open notes with unsaved edits",
		category: "files",
		defaultCombo: "Mod+Shift+S",
	},
	{
		id: "importNote",
		label: "Import Note (.md / .txt)",
		description: "Import a Markdown or text file as a new note",
		category: "files",
		defaultCombo: "Mod+O",
	},
	{
		id: "exportNote",
		label: "Export Note (.md)",
		description: "Export the active note as a Markdown file",
		category: "files",
		defaultCombo: "Mod+Shift+E",
	},
	{
		id: "importBackup",
		label: "Import Backup (.json)",
		description: "Restore notes and todos from a JSON backup",
		category: "files",
		defaultCombo: "Mod+Alt+O",
	},
	{
		id: "exportSelected",
		label: "Export Selected (.md / .json)",
		description: "Choose specific notes and todos to export",
		category: "files",
		defaultCombo: "Mod+Shift+B",
	},
	{
		id: "exportAllBackup",
		label: "Export All Backup (.json)",
		description: "Export your entire workspace as a JSON backup",
		category: "files",
		defaultCombo: "Mod+Alt+E",
	},

	// Editor & Search
	{
		id: "find",
		label: "Find in Note",
		description: "Search text inside the active note",
		category: "editor",
		defaultCombo: "Mod+F",
	},
	{
		id: "findReplace",
		label: "Find & Replace",
		description: "Find and replace text inside the active note",
		category: "editor",
		defaultCombo: "Mod+H",
	},

	// Workspace & Tools
	{
		id: "commandPalette",
		label: "Command Palette",
		description: "Search notes and run commands quickly",
		category: "workspace",
		defaultCombo: "Mod+K",
	},
	{
		id: "actionPalette",
		label: "Action Palette",
		description: "Run note and workspace actions only (copy, format, export, settings)",
		category: "workspace",
		defaultCombo: "Mod+P",
	},
	{
		id: "quickAddTodo",
		label: "Quick Add Todo",
		description: "Add a quick task to your Todo list",
		category: "workspace",
		defaultCombo: "Mod+Shift+T",
	},
	{
		id: "togglePin",
		label: "Pin / Unpin Note",
		description: "Pin the active note to the top of the sidebar",
		category: "workspace",
		defaultCombo: "Mod+Shift+P",
	},
	{
		id: "editTags",
		label: "Edit Note Tags",
		description: "Add or remove #tags on the active note",
		category: "workspace",
		defaultCombo: "Mod+Shift+G",
	},
	{
		id: "toggleEncrypt",
		label: "Encrypt / Lock Note",
		description: "Encrypt or lock the active note with a password",
		category: "workspace",
		defaultCombo: "Mod+Shift+L",
	},
	{
		id: "toggleSidebar",
		label: "Toggle Sidebar",
		description: "Show or hide the Explorer sidebar",
		category: "workspace",
		defaultCombo: "Mod+\\",
	},
	{
		id: "toggleSplitView",
		label: "Toggle Split Editor",
		description: "Open or close a side-by-side second note pane",
		category: "workspace",
		defaultCombo: "Mod+Alt+\\",
	},
	{
		id: "toggleHtmlPreview",
		label: "Toggle HTML Live Preview",
		description: "Open or close the live HTML preview split pane",
		category: "workspace",
		defaultCombo: "Mod+Alt+P",
	},
	{
		id: "openDiffTool",
		label: "Open Text / JSON Diff Tool",
		description: "Compare two payloads, configs, or notes offline",
		category: "workspace",
		defaultCombo: "Mod+Shift+D",
	},
	{
		id: "openSnippets",
		label: "Open Snippets Vault",
		description: "Browse, fill {{variables}}, and insert reusable code snippets",
		category: "workspace",
		defaultCombo: "Mod+Shift+Y",
	},
	{
		id: "openSettings",
		label: "Open Settings",
		description: "Open the DevTask~ Settings window",
		category: "workspace",
		defaultCombo: "Mod+,",
	},
];

export type TShortcutMap = Record<ShortcutActionId, string>;

export const DEFAULT_SHORTCUTS: TShortcutMap = SHORTCUT_DEFINITIONS.reduce((acc, def) => {
	acc[def.id] = def.defaultCombo;
	return acc;
}, {} as TShortcutMap);

export const shortcutMapSchema = z.record(z.string(), z.string().max(64));

export function resolveShortcuts(overrides?: Partial<Record<string, string>> | null): TShortcutMap {
	const merged: TShortcutMap = { ...DEFAULT_SHORTCUTS };
	if (!overrides) {
		return merged;
	}
	for (const def of SHORTCUT_DEFINITIONS) {
		const raw = overrides[def.id];
		if (typeof raw === "string") {
			merged[def.id] = raw.trim();
		}
	}
	return merged;
}

const MODIFIER_ORDER = ["Ctrl", "Meta", "Alt", "Shift"] as const;

const KEY_DISPLAY_MAP: Record<string, string> = {
	" ": "Space",
	"Spacebar": "Space",
	"ArrowUp": "Up",
	"ArrowDown": "Down",
	"ArrowLeft": "Left",
	"ArrowRight": "Right",
	"Escape": "Esc",
	"Delete": "Delete",
	"Backspace": "Backspace",
	"Enter": "Enter",
	"Tab": "Tab",
};

const MODIFIER_ONLY_KEYS = new Set([
	"Control",
	"Shift",
	"Alt",
	"Meta",
	"OS",
]);

/**
 * Normalize a combo string like "ctrl+shift+space" or "Mod+K" into a canonical form
 * so overlap checks and matching are consistent.
 */
export function normalizeShortcutCombo(combo: string, isGlobal = false): string {
	const trimmed = combo.trim();
	if (!trimmed) {
		return "";
	}

	const parts = trimmed.split("+").map(p => p.trim()).filter(Boolean);
	if (parts.length === 0) {
		return "";
	}

	const mods = new Set<string>();
	let key = "";

	for (const part of parts) {
		const lower = part.toLowerCase();
		if (lower === "mod" || lower === "cmdorctrl") {
			mods.add(isGlobal
				? (isMacPlatform()
						? "Meta"
						: "Ctrl")
				: "Mod");
		}
		else if (lower === "ctrl" || lower === "control") {
			mods.add("Ctrl");
		}
		else if (lower === "alt" || lower === "option") {
			mods.add("Alt");
		}
		else if (lower === "shift") {
			mods.add("Shift");
		}
		else if (lower === "meta" || lower === "cmd" || lower === "command" || lower === "super" || lower === "win") {
			mods.add("Meta");
		}
		else {
			key = normalizeKeyToken(part);
		}
	}

	if (!key) {
		return "";
	}

	const orderedMods: string[] = [];
	if (mods.has("Mod")) {
		orderedMods.push("Mod");
	}
	for (const mod of MODIFIER_ORDER) {
		if (mods.has(mod)) {
			orderedMods.push(mod);
		}
	}

	return [...orderedMods, key].join("+");
}

function normalizeKeyToken(rawKey: string): string {
	if (KEY_DISPLAY_MAP[rawKey]) {
		return KEY_DISPLAY_MAP[rawKey];
	}
	if (rawKey.length === 1) {
		return rawKey.toUpperCase();
	}
	if (/^f\d{1,2}$/i.test(rawKey)) {
		return rawKey.toUpperCase();
	}
	return rawKey.charAt(0).toUpperCase() + rawKey.slice(1);
}

/**
 * Convert a KeyboardEvent into a normalized shortcut string (or null if only modifiers were pressed).
 */
export function shortcutFromKeyboardEvent(event: KeyboardEvent, isGlobal = false): string | null {
	if (MODIFIER_ONLY_KEYS.has(event.key)) {
		return null;
	}

	const mods: string[] = [];
	const mac = isMacPlatform();

	if (!isGlobal && ((mac && event.metaKey && !event.ctrlKey) || (!mac && event.ctrlKey && !event.metaKey))) {
		mods.push("Mod");
	}
	else {
		if (event.ctrlKey) {
			mods.push("Ctrl");
		}
		if (event.metaKey) {
			mods.push("Meta");
		}
	}

	if (event.altKey) {
		mods.push("Alt");
	}
	if (event.shiftKey) {
		mods.push("Shift");
	}

	// Prefer physical code for letters/digits/Space so Shift+1 doesn't become "!"
	let keyToken = "";
	if (event.code.startsWith("Key") && event.code.length === 4) {
		keyToken = event.code.slice(3).toUpperCase();
	}
	else if (event.code.startsWith("Digit") && event.code.length === 6) {
		keyToken = event.code.slice(5);
	}
	else if (event.code === "Space") {
		keyToken = "Space";
	}
	else if (event.code === "Backslash") {
		keyToken = "\\";
	}
	else if (event.code === "Comma") {
		keyToken = ",";
	}
	else if (event.code === "Period") {
		keyToken = ".";
	}
	else if (event.code === "Slash") {
		keyToken = "/";
	}
	else if (event.code === "Minus") {
		keyToken = "-";
	}
	else if (event.code === "Equal") {
		keyToken = "=";
	}
	else {
		keyToken = normalizeKeyToken(event.key);
	}

	if (!keyToken) {
		return null;
	}

	return normalizeShortcutCombo([...mods, keyToken].join("+"), isGlobal);
}

/**
 * Produce a platform-resolved comparison key (resolves "Mod" to Ctrl on Windows/Linux or Meta on macOS)
 * so "Mod+S" and "Ctrl+S" are detected as overlapping on Windows.
 */
export function canonicalCompareKey(combo: string, isMac = isMacPlatform()): string {
	const norm = normalizeShortcutCombo(combo, false);
	if (!norm) {
		return "";
	}
	const parts = norm.split("+");
	const key = parts[parts.length - 1];
	const mods = new Set(parts.slice(0, -1).map(m => (m === "Mod"
		? (isMac ? "Meta" : "Ctrl")
		: m)));
	const ordered = MODIFIER_ORDER.filter(m => mods.has(m));
	return [...ordered, key].join("+").toLowerCase();
}

/** Check if a KeyboardEvent matches a stored shortcut string. */
export function matchesShortcut(event: KeyboardEvent, combo: string): boolean {
	if (!combo.trim()) {
		return false;
	}
	const mac = isMacPlatform();
	const target = canonicalCompareKey(combo, mac);
	if (!target) {
		return false;
	}
	const actual = shortcutFromKeyboardEvent(event, true);
	if (!actual) {
		return false;
	}
	return canonicalCompareKey(actual, mac) === target;
}

/** Format a shortcut string for UI menus/tooltips (returns "" when disabled). */
export function displayShortcut(combo: string): string {
	if (!combo.trim()) {
		return "";
	}
	return formatShortcut(combo);
}

/**
 * Convert a frontend shortcut string to a Tauri GlobalShortcut-compatible accelerator string
 * (e.g. "Ctrl+Shift+Space" -> "Control+Shift+Space", "Meta+Shift+M" -> "Super+Shift+M").
 */
export function toTauriGlobalAccelerator(combo: string): string {
	const norm = normalizeShortcutCombo(combo, true);
	if (!norm) {
		return "";
	}
	return norm
		.split("+")
		.map((token) => {
			if (token === "Ctrl") {
				return "Control";
			}
			if (token === "Meta") {
				return "Super";
			}
			return token;
		})
		.join("+");
}

// ----------------------------------------------------------------------
// Platform-Aware Global Shortcut Warnings & Hard-Blocked Critical Combos
// ----------------------------------------------------------------------

const WINDOWS_CRITICAL_GLOBALS: Record<string, string> = {
	"alt+f4": "Closes the active window on Windows",
	"ctrl+alt+delete": "Reserved by Windows security screen",
	"ctrl+shift+esc": "Opens Windows Task Manager",
	"alt+tab": "Switches windows on Windows",
	"meta+l": "Locks Windows session",
};

const MAC_CRITICAL_GLOBALS: Record<string, string> = {
	"meta+q": "Quits the active app on macOS",
	"meta+tab": "Switches apps on macOS",
	"ctrl+meta+q": "Locks screen on macOS",
};

const WINDOWS_COMMON_GLOBAL_WARNINGS: Record<string, string> = {
	"ctrl+c": "Common Windows Copy shortcut — binding globally will hijack Copy everywhere.",
	"ctrl+v": "Common Windows Paste shortcut — binding globally will hijack Paste everywhere.",
	"ctrl+x": "Common Windows Cut shortcut — binding globally will hijack Cut everywhere.",
	"ctrl+z": "Common Windows Undo shortcut — binding globally will hijack Undo everywhere.",
	"ctrl+a": "Common Windows Select All shortcut — binding globally will hijack Select All everywhere.",
	"ctrl+s": "Common Windows Save shortcut — binding globally will hijack Save in other apps.",
	"ctrl+f": "Common Windows Find shortcut — conflicts with browsers & editors.",
	"ctrl+w": "Common Close Tab shortcut in browsers and editors.",
	"ctrl+t": "Common New Tab shortcut in browsers.",
	"ctrl+shift+t": "Reopens closed tabs in Chrome / Edge / VS Code.",
	"ctrl+shift+n": "Opens Incognito / New Window in Chrome, Edge, and Explorer.",
	"ctrl+shift+p": "Opens Command Palette in VS Code and browsers.",
	"meta+d": "Shows desktop on Windows.",
	"meta+e": "Opens File Explorer on Windows.",
	"meta+v": "Opens Windows Clipboard History.",
	"meta+shift+s": "Opens Windows Snipping Tool.",
};

const MAC_COMMON_GLOBAL_WARNINGS: Record<string, string> = {
	"meta+c": "Standard macOS Copy shortcut — binding globally will hijack Copy everywhere.",
	"meta+v": "Standard macOS Paste shortcut — binding globally will hijack Paste everywhere.",
	"meta+x": "Standard macOS Cut shortcut — binding globally will hijack Cut everywhere.",
	"meta+z": "Standard macOS Undo shortcut — binding globally will hijack Undo everywhere.",
	"meta+s": "Standard macOS Save shortcut — conflicts with most apps.",
	"meta+w": "Standard macOS Close Window/Tab shortcut.",
	"meta+space": "Default macOS Spotlight Search shortcut.",
	"meta+h": "Hides the active application on macOS.",
	"meta+m": "Minimizes the active window on macOS.",
	"meta+shift+3": "macOS full-screen screenshot shortcut.",
	"meta+shift+4": "macOS selection screenshot shortcut.",
	"meta+shift+5": "macOS screenshot & screen recording toolbar.",
};

export function getCriticalGlobalBlockReason(combo: string, isMac = isMacPlatform()): string | null {
	const key = canonicalCompareKey(combo, isMac);
	if (!key) {
		return null;
	}
	const table = isMac ? MAC_CRITICAL_GLOBALS : WINDOWS_CRITICAL_GLOBALS;
	return table[key] ?? null;
}

export function getPlatformGlobalWarning(combo: string, isMac = isMacPlatform()): string | null {
	const key = canonicalCompareKey(combo, isMac);
	if (!key) {
		return null;
	}
	const table = isMac ? MAC_COMMON_GLOBAL_WARNINGS : WINDOWS_COMMON_GLOBAL_WARNINGS;
	return table[key] ?? null;
}

/** Validate that a non-empty shortcut includes at least one modifier (or is a Function key F1-F12). */
export function hasValidModifier(combo: string): boolean {
	const norm = normalizeShortcutCombo(combo, false);
	if (!norm) {
		return true; // empty = disabled
	}
	const parts = norm.split("+");
	if (parts.length >= 2) {
		return true;
	}
	return /^F\d{1,2}$/.test(parts[0]);
}

/**
 * Zod schema for validating the entire shortcut form in `react-hook-form`.
 * Prevents overlapping bindings, missing modifiers, and critical OS-reserved global shortcuts.
 */
export function createShortcutFormSchema(isMac = isMacPlatform()) {
	const shape = SHORTCUT_DEFINITIONS.reduce((acc, def) => {
		acc[def.id] = z.string();
		return acc;
	}, {} as Record<ShortcutActionId, z.ZodString>);

	return z.object(shape).superRefine((values, ctx) => {
		const seenByKey = new Map<string, ShortcutActionId[]>();

		for (const def of SHORTCUT_DEFINITIONS) {
			const raw = values[def.id]?.trim() ?? "";
			if (!raw) {
				continue;
			}

			if (!hasValidModifier(raw)) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: [def.id],
					message: "Must include a modifier key (Ctrl, Alt, Shift) or be a function key (F1–F12).",
				});
				continue;
			}

			if (def.isGlobal) {
				const criticalReason = getCriticalGlobalBlockReason(raw, isMac);
				if (criticalReason) {
					ctx.addIssue({
						code: z.ZodIssueCode.custom,
						path: [def.id],
						message: `Cannot use ${displayShortcut(raw)} globally: ${criticalReason}.`,
					});
					continue;
				}
			}

			const compareKey = canonicalCompareKey(raw, isMac);
			if (!compareKey) {
				continue;
			}
			const list = seenByKey.get(compareKey) ?? [];
			list.push(def.id);
			seenByKey.set(compareKey, list);
		}

		// Flag every overlapping pair/group so all conflicting fields wiggle with red border
		for (const ids of seenByKey.values()) {
			if (ids.length < 2) {
				continue;
			}
			for (const id of ids) {
				const others = ids
					.filter(otherId => otherId !== id)
					.map(otherId => SHORTCUT_DEFINITIONS.find(d => d.id === otherId)?.label ?? otherId);
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: [id],
					message: `Overlaps with "${others.join("\", \"")}". Choose a unique shortcut.`,
				});
			}
		}
	});
}
