import { describe, expect, it } from "vitest";

import { filterSlashCommands, matchSlashQuery, NOTE_TEMPLATES } from "@/features/editor/lib/slash-commands";

describe("slash-commands", () => {
	it("detects slash triggers at start of line or after whitespace, ignoring mid-word slashes", () => {
		expect(matchSlashQuery("/")).toEqual({ slashIndex: 0, query: "" });
		expect(matchSlashQuery("/code")).toEqual({ slashIndex: 0, query: "code" });
		expect(matchSlashQuery("hello /bug")).toEqual({ slashIndex: 6, query: "bug" });

		// URLs or paths without leading whitespace must NOT trigger
		expect(matchSlashQuery("https://example.com/test")).toBeNull();
		expect(matchSlashQuery("src/components")).toBeNull();
		expect(matchSlashQuery("/code with space")).toBeNull();
	});

	it("filters slash commands across titles, descriptions, and keywords", () => {
		const codeMatches = filterSlashCommands("snippet");
		expect(codeMatches.some(c => c.id === "code")).toBe(true);

		const bugMatches = filterSlashCommands("bug");
		expect(bugMatches.some(c => c.id === "tpl-bug")).toBe(true);

		expect(filterSlashCommands("zzzz-none")).toEqual([]);
	});

	it("builds non-empty HTML for every note template", () => {
		for (const tpl of NOTE_TEMPLATES) {
			const html = tpl.buildHtml();
			expect(html.length).toBeGreaterThan(20);
			expect(html).toContain("<h2>");
		}
	});
});
