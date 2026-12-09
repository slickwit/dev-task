import { describe, expect, it } from "vitest";

import { extractPlainTextFromHtml, getFileDisplayName } from "@/lib/file-display";

describe("file display helpers", () => {
	it("prefers explicit fileName over content", () => {
		expect(
			getFileDisplayName({
				fileName: "API Notes",
				content: "<h1>Ignored Heading</h1>",
			}),
		).toBe("API Notes");
	});

	it("derives title from first non-empty line of HTML content", () => {
		expect(
			getFileDisplayName({
				fileName: null,
				content: "<p></p><h1>Deploy Checklist</h1><p>Second line</p>",
			}),
		).toBe("Deploy Checklist");
	});

	it("decodes HTML entities and truncates long first lines", () => {
		expect(
			getFileDisplayName({
				fileName: null,
				content: "<p>Fix &lt;Button /&gt; prop when width &gt; 400px in dark mode layout</p>",
			}),
		).toBe("Fix <Button /> prop when width > 400px…");
	});

	it("falls back to New Tab when untitled and empty", () => {
		expect(getFileDisplayName({ fileName: null, content: "<p></p>" })).toBe("New Tab");
		expect(getFileDisplayName({ fileName: "", content: "" })).toBe("New Tab");
	});

	it("extracts plain text with block line breaks for search", () => {
		expect(extractPlainTextFromHtml("<h2>Title</h2><p>Line 1<br />Line 2</p>")).toBe("Title\nLine 1\nLine 2");
	});
});
