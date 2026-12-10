import type { Editor } from "@tiptap/core";

import { generateUuid } from "@/features/editor/lib/dev-utils";
import { useSettingStore } from "@/features/settings/store/setting.store";

// ----------------------------------------------------------------------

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

function getTodayDateString(): string {
	return new Date().toISOString().slice(0, 10);
}

function getReadableDateTime(): string {
	const now = new Date();
	const date = now.toISOString().slice(0, 10);
	const hours = String(now.getHours()).padStart(2, "0");
	const mins = String(now.getMinutes()).padStart(2, "0");
	return `${date} ${hours}:${mins}`;
}

export const NOTE_TEMPLATES: NoteTemplate[] = [
	{
		id: "tpl-standup",
		name: "Daily Standup",
		description: "Yesterday, today, and blockers checklist",
		icon: "standup",
		keywords: ["standup", "daily", "scrum", "update"],
		buildHtml: () => `<h2>Daily Standup — ${getTodayDateString()}</h2>`
			+ "<h3>Yesterday</h3><ul><li><p></p></li></ul>"
			+ "<h3>Today</h3><ul data-type=\"taskList\"><li data-type=\"taskItem\" data-checked=\"false\"><p></p></li></ul>"
			+ "<h3>Blockers</h3><ul><li><p>None</p></li></ul>",
	},
	{
		id: "tpl-bug",
		name: "Bug Report",
		description: "Repro steps, expected vs actual, and logs block",
		icon: "bug",
		keywords: ["bug", "issue", "debug", "error"],
		buildHtml: () => "<h2>Bug Report</h2>"
			+ "<p><strong>Summary:</strong> </p>"
			+ "<h3>Steps to Reproduce</h3><ol><li><p></p></li></ol>"
			+ "<h3>Expected vs Actual</h3><ul><li><p><strong>Expected:</strong> </p></li><li><p><strong>Actual:</strong> </p></li></ul>"
			+ "<h3>Logs / Stack Trace</h3><pre><code class=\"language-bash\"></code></pre>",
	},
	{
		id: "tpl-pr",
		name: "PR / Release Checklist",
		description: "Pre-merge and shipping verification tasks",
		icon: "pr",
		keywords: [
			"pr",
			"review",
			"release",
			"checklist",
			"deploy",
		],
		buildHtml: () => "<h2>PR / Release Checklist</h2>"
			+ "<ul data-type=\"taskList\">"
			+ "<li data-type=\"taskItem\" data-checked=\"false\"><p>Lint, typecheck, and unit tests pass</p></li>"
			+ "<li data-type=\"taskItem\" data-checked=\"false\"><p>Edge cases and error states verified</p></li>"
			+ "<li data-type=\"taskItem\" data-checked=\"false\"><p>No leftover debug logs or secrets</p></li>"
			+ "<li data-type=\"taskItem\" data-checked=\"false\"><p>Version &amp; changelog updated</p></li>"
			+ "</ul>",
	},
	{
		id: "tpl-meeting",
		name: "Meeting Notes",
		description: "Date, attendees, discussion notes, and action items",
		icon: "meeting",
		keywords: ["meeting", "notes", "sync", "call"],
		buildHtml: () => `<h2>Meeting Notes — ${getTodayDateString()}</h2>`
			+ "<p><strong>Attendees:</strong> </p>"
			+ "<h3>Agenda &amp; Notes</h3><ul><li><p></p></li></ul>"
			+ "<h3>Action Items</h3><ul data-type=\"taskList\"><li data-type=\"taskItem\" data-checked=\"false\"><p></p></li></ul>",
	},
	{
		id: "tpl-api",
		name: "API Endpoint Spec",
		description: "Endpoint URL, headers, and request/response JSON blocks",
		icon: "api",
		keywords: [
			"api",
			"endpoint",
			"rest",
			"http",
			"spec",
		],
		buildHtml: () => "<h2>API Endpoint</h2>"
			+ "<p><code>POST /api/v1/resource</code></p>"
			+ "<h3>Request Body</h3><pre><code class=\"language-json\">{\n  \n}</code></pre>"
			+ "<h3>Response (200 OK)</h3><pre><code class=\"language-json\">{\n  \"ok\": true\n}</code></pre>",
	},
];

export const SLASH_COMMANDS: SlashCommandItem[] = [
	{
		id: "code",
		title: "Code Block",
		description: "Syntax-highlighted code snippet",
		category: "Blocks",
		icon: "code",
		keywords: ["code", "snippet", "pre", "fence"],
		run: (editor, range) => {
			editor
				.chain()
				.focus()
				.deleteRange(range)
				.setCodeBlock({ language: useSettingStore.getState().defaultCodeLanguage })
				.run();
		},
	},
	{
		id: "todo",
		title: "Task Checklist",
		description: "Interactive checkbox list",
		category: "Blocks",
		icon: "check",
		keywords: ["todo", "task", "check", "checklist"],
		run: (editor, range) => {
			editor.chain().focus().deleteRange(range).toggleTaskList().run();
		},
	},
	{
		id: "h1",
		title: "Heading 1",
		description: "Large section heading",
		category: "Blocks",
		icon: "h1",
		keywords: ["h1", "heading", "title"],
		run: (editor, range) => {
			editor.chain().focus().deleteRange(range).setHeading({ level: 1 }).run();
		},
	},
	{
		id: "h2",
		title: "Heading 2",
		description: "Medium section heading",
		category: "Blocks",
		icon: "h2",
		keywords: ["h2", "heading", "subtitle"],
		run: (editor, range) => {
			editor.chain().focus().deleteRange(range).setHeading({ level: 2 }).run();
		},
	},
	{
		id: "h3",
		title: "Heading 3",
		description: "Small subsection heading",
		category: "Blocks",
		icon: "h3",
		keywords: ["h3", "heading"],
		run: (editor, range) => {
			editor.chain().focus().deleteRange(range).setHeading({ level: 3 }).run();
		},
	},
	{
		id: "bullet",
		title: "Bullet List",
		description: "Unordered bullet list",
		category: "Blocks",
		icon: "ul",
		keywords: ["bullet", "list", "ul"],
		run: (editor, range) => {
			editor.chain().focus().deleteRange(range).toggleBulletList().run();
		},
	},
	{
		id: "ordered",
		title: "Numbered List",
		description: "Ordered 1, 2, 3 list",
		category: "Blocks",
		icon: "ol",
		keywords: ["ordered", "number", "ol", "steps"],
		run: (editor, range) => {
			editor.chain().focus().deleteRange(range).toggleOrderedList().run();
		},
	},
	{
		id: "quote",
		title: "Blockquote",
		description: "Callout or quoted text",
		category: "Blocks",
		icon: "quote",
		keywords: ["quote", "blockquote", "callout"],
		run: (editor, range) => {
			editor.chain().focus().deleteRange(range).toggleBlockquote().run();
		},
	},
	{
		id: "divider",
		title: "Divider",
		description: "Horizontal separator rule",
		category: "Blocks",
		icon: "hr",
		keywords: ["hr", "divider", "line", "separator"],
		run: (editor, range) => {
			editor.chain().focus().deleteRange(range).setHorizontalRule().run();
		},
	},
	{
		id: "date",
		title: "Current Date & Time",
		description: "Insert today's date and time",
		category: "Quick Insert",
		icon: "date",
		keywords: [
			"date",
			"time",
			"now",
			"today",
			"timestamp",
		],
		run: (editor, range) => {
			editor.chain().focus().deleteRange(range).insertContent(getReadableDateTime()).run();
		},
	},
	{
		id: "uuid",
		title: "UUID v4",
		description: "Insert a fresh random UUID",
		category: "Quick Insert",
		icon: "uuid",
		keywords: ["uuid", "guid", "id", "random"],
		run: (editor, range) => {
			editor.chain().focus().deleteRange(range).insertContent(generateUuid()).run();
		},
	},
	...NOTE_TEMPLATES.map<SlashCommandItem>(tpl => ({
		id: tpl.id,
		title: tpl.name,
		description: tpl.description,
		category: "Templates",
		icon: tpl.icon,
		keywords: [...tpl.keywords, "template"],
		run: (editor, range) => {
			editor.chain().focus().deleteRange(range).insertContent(tpl.buildHtml()).run();
		},
	})),
];

export interface SlashTriggerMatch {
	from: number;
	to: number;
	query: string;
}

/**
 * Pure helper to detect a `/query` slash trigger at the end of `textBeforeCursor`.
 * Returns the character offset of `/` and the extracted query, or null if not active.
 */
export function matchSlashQuery(textBeforeCursor: string): { slashIndex: number; query: string } | null {
	const match = textBeforeCursor.match(/(?:^|\s)\/(\S{0,24})$/);
	if (!match) {
		return null;
	}
	const query = match[1] ?? "";
	const slashIndex = textBeforeCursor.length - query.length - 1;
	return { slashIndex, query };
}

export function detectSlashTrigger(editor: Editor): SlashTriggerMatch | null {
	const { selection } = editor.state;
	if (!selection.empty) {
		return null;
	}
	const $from = selection.$from;
	// Never trigger slash commands inside a code block
	if ($from.parent.type.name === "codeBlock") {
		return null;
	}
	const textBefore = $from.parent.textBetween(0, $from.parentOffset, "\n", "\0");
	const matched = matchSlashQuery(textBefore);
	if (!matched) {
		return null;
	}
	const blockStart = $from.start();
	return {
		from: blockStart + matched.slashIndex,
		to: selection.from,
		query: matched.query,
	};
}

export function filterSlashCommands(rawQuery: string): SlashCommandItem[] {
	const query = rawQuery.trim().toLowerCase();
	if (!query) {
		return SLASH_COMMANDS;
	}
	return SLASH_COMMANDS.filter(item =>
		item.title.toLowerCase().includes(query)
		|| item.description.toLowerCase().includes(query)
		|| item.keywords.some(kw => kw.includes(query)),
	);
}
