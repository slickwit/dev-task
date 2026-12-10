import { describe, expect, it } from "vitest";

import type { ClipboardEntry } from "@/features/clipboard/api/clipboard.api";

import {
	filterClipboardEntries,
	formatRelativeTime,
	transformClipboardItem,
} from "@/features/clipboard/lib/clipboard-detect";

const SAMPLE_ENTRIES: ClipboardEntry[] = [
	{
		id: "1",
		kind: "json",
		text: "{\"ok\":true,\"port\":3000}",
		preview: "{\"ok\":true,\"port\":3000}",
		charCount: 23,
		copiedAt: 1000,
	},
	{
		id: "2",
		kind: "jwt",
		text: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0In0.sig",
		preview: "eyJhbGci...",
		charCount: 60,
		copiedAt: 2000,
	},
	{
		id: "3",
		kind: "url",
		text: "https://github.com/tauri-apps/tauri",
		preview: "https://github.com/tauri-apps/tauri",
		charCount: 35,
		copiedAt: 3000,
	},
];

describe("clipboard-detect helpers", () => {
	it("filters by kind and search query", () => {
		expect(filterClipboardEntries(SAMPLE_ENTRIES, "", "all")).toHaveLength(3);
		expect(filterClipboardEntries(SAMPLE_ENTRIES, "", "json")).toHaveLength(1);
		expect(filterClipboardEntries(SAMPLE_ENTRIES, "tauri", "all")).toHaveLength(1);
	});

	it("prettifies JSON and decodes JWT items cleanly", () => {
		const jsonResult = transformClipboardItem(SAMPLE_ENTRIES[0]);
		expect(jsonResult?.label).toBe("Prettified JSON");
		expect(jsonResult?.output).toContain("\n  \"ok\": true");

		const jwtResult = transformClipboardItem(SAMPLE_ENTRIES[1]);
		expect(jwtResult?.label).toBe("Decoded JWT");
		expect(jwtResult?.output).toContain("\"sub\": \"1234\"");

		expect(transformClipboardItem(SAMPLE_ENTRIES[2])).toBeNull();
	});

	it("formats relative timestamps concisely", () => {
		const now = 1_000_000;
		expect(formatRelativeTime(now - 3_000, now)).toBe("just now");
		expect(formatRelativeTime(now - 25_000, now)).toBe("25s ago");
		expect(formatRelativeTime(now - 120_000, now)).toBe("2m ago");
		expect(formatRelativeTime(now - 7_200_000, now)).toBe("2h ago");
	});
});
