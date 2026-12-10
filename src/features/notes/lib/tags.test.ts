import { describe, expect, it } from "vitest";

import { getTagBadgeClass, normalizeTag, normalizeTagList } from "@/features/notes/lib/tags";

describe("tags helpers", () => {
	it("normalizes raw tag strings cleanly", () => {
		expect(normalizeTag("  #Work  ")).toBe("work");
		expect(normalizeTag("API Snippets!!")).toBe("api-snippets");
		expect(normalizeTag("###")).toBe("");
	});

	it("deduplicates and caps tag lists", () => {
		expect(normalizeTagList(["#Work", "work", "Snippets", ""])).toEqual(["work", "snippets"]);
		const many = Array.from({ length: 12 }, (_, i) => `tag-${i}`);
		expect(normalizeTagList(many)).toHaveLength(8);
	});

	it("returns consistent deterministic badge classes for a tag", () => {
		expect(getTagBadgeClass("work")).toBe(getTagBadgeClass("work"));
		expect(getTagBadgeClass("snippets")).toContain("border-");
	});
});
