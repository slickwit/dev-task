import { describe, expect, it } from "vitest";

import type { TFile } from "@/features/notes/store/file.store";

import { searchFiles } from "@/features/notes/lib/search";

function makeFile(overrides: Partial<TFile>): TFile {
	return {
		id: overrides.id ?? crypto.randomUUID(),
		fileName: overrides.fileName ?? null,
		content: overrides.content ?? "",
		saved: overrides.saved ?? true,
		createdAt: overrides.createdAt ?? 1000,
		updatedAt: overrides.updatedAt ?? null,
	};
}

describe("searchFiles", () => {
	const files: TFile[] = [
		makeFile({
			id: "1",
			fileName: "Docker Setup",
			content: "<p>Use docker compose up -d</p>",
			updatedAt: 2000,
		}),
		makeFile({
			id: "2",
			fileName: null,
			content: "<p>SQL Queries</p><pre><code>SELECT * FROM users WHERE active = true;</code></pre>",
			updatedAt: 3000,
		}),
		makeFile({
			id: "3",
			fileName: "Colors Vars",
			content: "<p>--primary: 225 79% 74%; docker theme note</p>",
			updatedAt: 1500,
		}),
	];

	it("returns all files sorted by most recently updated when query is empty", () => {
		const results = searchFiles(files, "");
		expect(results.map(r => r.file.id)).toEqual(["2", "1", "3"]);
	});

	it("ranks title matches above body-only matches", () => {
		const results = searchFiles(files, "docker");
		expect(results.map(r => r.file.id)).toEqual(["1", "3"]);
	});

	it("matches inside code block content and produces a focused snippet", () => {
		const results = searchFiles(files, "SELECT * FROM users");
		expect(results).toHaveLength(1);
		expect(results[0].file.id).toBe("2");
		expect(results[0].displayName).toBe("SQL Queries");
		expect(results[0].snippet).toContain("SELECT * FROM users");
	});
});
