import { Schema } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";

import { findMatchesInDoc } from "@/components/editor/extensions/search-replace";

const testSchema = new Schema({
	nodes: {
		doc: { content: "block+" },
		paragraph: { content: "inline*", group: "block" },
		codeBlock: { content: "text*", group: "block", code: true },
		text: { group: "inline" },
	},
	marks: {
		bold: {},
	},
});

describe("findMatchesInDoc", () => {
	it("finds case-insensitive and case-sensitive matches across marks and code blocks", () => {
		const doc = testSchema.node("doc", null, [
			testSchema.node("paragraph", null, [
				testSchema.text("Hello "),
				testSchema.text("React", [
					testSchema.marks.bold.create(),
				]),
				testSchema.text(".js and react.js"),
			]),
			testSchema.node("codeBlock", null, [
				testSchema.text("const framework = 'React.js';"),
			]),
		]);

		const insensitive = findMatchesInDoc(doc, "react.js", false);
		expect(insensitive).toHaveLength(3);

		const sensitive = findMatchesInDoc(doc, "React.js", true);
		expect(sensitive).toHaveLength(2);

		// Verify exact text sliced from each match range
		for (const match of sensitive) {
			expect(doc.textBetween(match.from, match.to)).toBe("React.js");
		}
	});

	it("returns empty array for empty search terms or non-matching queries", () => {
		const doc = testSchema.node("doc", null, [
			testSchema.node("paragraph", null, [
				testSchema.text("Some developer note"),
			]),
		]);

		expect(findMatchesInDoc(doc, "", false)).toEqual([]);
		expect(findMatchesInDoc(doc, "nonexistent", false)).toEqual([]);
	});
});
