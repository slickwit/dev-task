import { describe, expect, it } from "vitest";

import {
	computeInlineWordDiff,
	computeLineDiff,
	normalizeForDiff,
} from "@/features/diff/lib/diff-engine";

describe("diff-engine", () => {
	it("computes line-by-line additions, removals, and side-by-side rows", () => {
		const left = "const a = 1;\nconst b = 2;\nconst c = 3;";
		const right = "const a = 1;\nconst b = 20;\nconst c = 3;\nconst d = 4;";

		const result = computeLineDiff(left, right);
		expect(result.stats).toEqual({
			added: 2,
			removed: 1,
			unchanged: 2,
		});
		expect(result.rows).toHaveLength(4);
		expect(result.rows[1].left.type).toBe("remove");
		expect(result.rows[1].right.type).toBe("add");
		expect(result.rows[3].left.type).toBe("empty");
		expect(result.rows[3].right.type).toBe("add");
	});

	it("normalizes and sorts JSON keys cleanly in json mode", () => {
		const raw = "{\"b\": 1, \"a\": {\"y\": 2, \"x\": 1}}";
		const normalized = normalizeForDiff(raw, { mode: "json", sortJsonKeys: true });
		expect(normalized.jsonError).toBeUndefined();
		expect(normalized.text).toBe(
			"{\n  \"a\": {\n    \"x\": 1,\n    \"y\": 2\n  },\n  \"b\": 1\n}",
		);
	});

	it("reports jsonError gracefully on malformed JSON without throwing", () => {
		const normalized = normalizeForDiff("{bad json", { mode: "json" });
		expect(normalized.jsonError).toBeTruthy();
		expect(normalized.text).toBe("{bad json");
	});

	it("highlights changed tokens inside a modified line", () => {
		const { leftTokens, rightTokens } = computeInlineWordDiff(
			"port: 3000,",
			"port: 8080,",
		);
		expect(leftTokens.some(t => t.type === "remove" && t.text === "3000")).toBe(true);
		expect(rightTokens.some(t => t.type === "add" && t.text === "8080")).toBe(true);
	});
});
