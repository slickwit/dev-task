import { beforeEach, describe, expect, it } from "vitest";

import { getSavedTabScroll, pruneSavedTabScrolls, saveTabScroll } from "@/features/notes/lib/scroll-cache";

describe("scroll-cache", () => {
	const storage = new Map<string, string>();

	beforeEach(() => {
		storage.clear();
		Object.defineProperty(globalThis, "localStorage", {
			configurable: true,
			value: {
				getItem: (key: string) => storage.get(key) ?? null,
				setItem: (key: string, value: string) => {
					storage.set(key, value);
				},
				removeItem: (key: string) => {
					storage.delete(key);
				},
				clear: () => {
					storage.clear();
				},
			},
		});
	});

	it("returns 0 when no scroll offset has been saved", () => {
		expect(getSavedTabScroll("missing-id")).toBe(0);
	});

	it("persists rounded non-negative scroll offsets per tab id", () => {
		saveTabScroll("tab-1", 420.6);
		saveTabScroll("tab-2", -30);

		expect(getSavedTabScroll("tab-1")).toBe(421);
		expect(getSavedTabScroll("tab-2")).toBe(0);
	});

	it("prunes scroll entries for deleted files while keeping active ones", () => {
		saveTabScroll("keep-1", 150);
		saveTabScroll("keep-2", 300);
		saveTabScroll("deleted-1", 900);

		pruneSavedTabScrolls(new Set(["keep-1", "keep-2"]));

		expect(getSavedTabScroll("keep-1")).toBe(150);
		expect(getSavedTabScroll("keep-2")).toBe(300);
		expect(getSavedTabScroll("deleted-1")).toBe(0);
	});
});
