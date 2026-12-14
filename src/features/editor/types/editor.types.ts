import type { Editor } from "@tiptap/core";
import type { EditorState } from "@tiptap/pm/state";
import type { DecorationSet } from "@tiptap/pm/view";

export type SlashCategory = "Blocks" | "Quick Insert" | "Templates";

export type SlashIconName
	= | "code"
		| "check"
		| "h1"
		| "h2"
		| "h3"
		| "ul"
		| "ol"
		| "quote"
		| "hr"
		| "date"
		| "uuid"
		| "standup"
		| "bug"
		| "pr"
		| "meeting"
		| "api";

export interface SlashCommandItem {
	id: string;
	title: string;
	description: string;
	category: SlashCategory;
	icon: SlashIconName;
	keywords: string[];
	run: (editor: Editor, range: { from: number; to: number }) => void;
}

export interface NoteTemplate {
	id: string;
	name: string;
	description: string;
	icon: SlashIconName;
	keywords: string[];
	buildHtml: () => string;
}

export interface SlashTriggerMatch {
	from: number;
	to: number;
	query: string;
}

export interface SearchMatch {
	from: number;
	to: number;
}

export interface SearchPluginState {
	searchTerm: string;
	caseSensitive: boolean;
	currentIndex: number;
	matches: SearchMatch[];
	decorations: DecorationSet;
}

export interface SearchMeta {
	searchTerm?: string;
	caseSensitive?: boolean;
	currentIndex?: number;
	clear?: boolean;
}

export interface VoiceDraftState {
	text: string;
	pos: number;
	decorations: DecorationSet;
}

export type VoiceDraftMeta
	= | { text: string; pos?: number }
		| { clear: true };

export interface TargetBlockRange {
	from: number;
	to: number;
	label: string;
}

export interface FindReplaceBarProps {
	editor: Editor;
	open: boolean;
	showReplace: boolean;
	activeTabId: string | null;
	onToggleReplace: () => void;
	onClose: () => void;
}

export interface EditorContextMenuContentProps {
	editor: Editor;
	targetBlock?: TargetBlockRange | null;
}

export interface IEditorStore {
	editor: Editor | null;
	splitTabId: string | null;
	htmlPreviewOpen: boolean;
	setEditor: (editor: Editor | null) => void;
	openSplit: (fileId: string) => void;
	closeSplit: () => void;
	toggleSplit: (activeTabId: string | null, allOpenTabIds: string[], allFileIds: string[]) => void;
	openHtmlPreview: () => void;
	closeHtmlPreview: () => void;
	toggleHtmlPreview: () => void;
}

export interface CachedTabState {
	state: EditorState;
	scrollTop: number;
}

export type TransformResult = { ok: true; value: string } | { ok: false; error: string };
