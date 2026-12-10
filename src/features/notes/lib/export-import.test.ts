import { beforeEach, describe, expect, it } from "vitest";

import type { TFile } from "@/features/notes/store/file.store";

import {
	extractNoteNameFromPath,
	htmlToMarkdown,
	markdownToHtml,
	parseWorkspaceBackup,
	sanitizeFilename,
	serializeSelectedMarkdown,
	serializeWorkspaceBackup,
} from "@/features/notes/lib/export-import";
import { useFileStore } from "@/features/notes/store/file.store";
import { useTodoStore } from "@/features/todos/store/todo.store";

describe("export/import helpers", () => {
	it("sanitizes filenames across Windows and macOS restricted characters", () => {
		expect(sanitizeFilename("API: Auth / Login?")).toBe("API- Auth - Login-");
		expect(sanitizeFilename("   ...")).toBe("untitled");
	});

	it("extracts note names cleanly from Windows and POSIX paths", () => {
		expect(extractNoteNameFromPath("C:\\Users\\dev\\notes\\deploy-guide.md")).toBe("deploy-guide");
		expect(extractNoteNameFromPath("/Users/dev/todo.txt")).toBe("todo");
	});

	it("converts markdown headings, code blocks, checklists, and inline formatting to HTML", () => {
		const md = [
			"# Release Notes",
			"",
			"Check **bold** and `code` with [docs](https://example.com).",
			"",
			"- [x] Shipped",
			"- [ ] Pending",
			"",
			"```ts",
			"const x = a < b;",
			"```",
		].join("\n");

		const html = markdownToHtml(md);
		expect(html).toContain("<h1>Release Notes</h1>");
		expect(html).toContain("<strong>bold</strong>");
		expect(html).toContain("<code>code</code>");
		expect(html).toContain("<a href=\"https://example.com\">docs</a>");
		expect(html).toContain("<li data-type=\"taskItem\" data-checked=\"true\"><p>Shipped</p></li>");
		expect(html).toContain("<pre><code class=\"language-ts\">const x = a &lt; b;</code></pre>");
	});

	it("round-trips workspace backups and rejects malformed JSON safely", () => {
		const files: TFile[] = [
			{
				id: "1",
				fileName: "Snippet",
				content: "<p>hello</p>",
				saved: true,
				createdAt: 1000,
				updatedAt: 2000,
			},
		];
		const todos = [
			{ todo: "Verify export", completed: false },
		];

		const raw = serializeWorkspaceBackup(files, todos);
		const parsed = parseWorkspaceBackup(raw);
		expect(parsed.ok).toBe(true);
		if (parsed.ok) {
			expect(parsed.data.files).toEqual(files);
			expect(parsed.data.todos).toEqual(todos);
		}

		expect(parseWorkspaceBackup("{not json").ok).toBe(false);
		expect(parseWorkspaceBackup(JSON.stringify({ app: "other" })).ok).toBe(false);
	});

	it("converts TipTap HTML back into Markdown and combines selected notes and todos", () => {
		const html = [
			"<h2>Deploy Steps</h2>",
			"<p>Run <strong>pnpm build</strong> with <code>tsc</code>.</p>",
			"<pre><code class=\"language-bash\">pnpm test</code></pre>",
			"<ul data-type=\"taskList\"><li data-type=\"taskItem\" data-checked=\"true\"><p>Shipped</p></li></ul>",
		].join("");

		const md = htmlToMarkdown(html);
		expect(md).toContain("## Deploy Steps");
		expect(md).toContain("**pnpm build**");
		expect(md).toContain("`tsc`");
		expect(md).toContain("```bash\npnpm test\n```");
		expect(md).toContain("- [x] Shipped");

		const combined = serializeSelectedMarkdown(
			[
				{
					id: "1",
					fileName: "Guide",
					content: "<p>Hello</p>",
					saved: true,
					createdAt: 1,
					updatedAt: null,
				},
				{
					id: "2",
					fileName: "Notes",
					content: "<p>World</p>",
					saved: true,
					createdAt: 2,
					updatedAt: null,
				},
			],
			[
				{ todo: "Tag release", completed: false },
			],
		);
		expect(combined).toContain("# Guide\n\nHello");
		expect(combined).toContain("---");
		expect(combined).toContain("# Notes\n\nWorld");
		expect(combined).toContain("# Todo List\n\n- [ ] Tag release");
	});
});

describe("store import & merge actions", () => {
	beforeEach(() => {
		useFileStore.setState({
			files: [],
			openedTabIds: [],
			activeTabId: null,
			_hasHydrated: true,
		});
		useTodoStore.setState({
			todos: [],
			externalRevision: 0,
			_hasHydrated: true,
		});
	});

	it("importFiles deduplicates colliding filenames and activates the first imported note", async () => {
		await useFileStore.getState().addFile("Notes");
		const created = await useFileStore.getState().importFiles([
			{ fileName: "Notes", content: "<p>Imported 1</p>" },
			{ fileName: "Notes", content: "<p>Imported 2</p>" },
		]);

		expect(created.map(f => f.fileName)).toEqual(["Notes (2)", "Notes (3)"]);
		expect(useFileStore.getState().activeTabId).toBe(created[0].id);
	});

	it("mergeTodos adds only non-duplicate todo items", async () => {
		await useTodoStore.getState().quickAdd("Existing task", false);
		const added = await useTodoStore.getState().mergeTodos([
			{ todo: "Existing task", completed: false },
			{ todo: "New imported task", completed: true },
		]);

		expect(added).toBe(1);
		expect(useTodoStore.getState().todos).toHaveLength(2);
	});
});
