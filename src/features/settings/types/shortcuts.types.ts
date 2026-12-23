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

export type TShortcutMap = Record<ShortcutActionId, string>;
