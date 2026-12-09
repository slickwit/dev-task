import { beforeEach, describe, expect, it } from "vitest";

import type { TFile } from "@/store/file.store";

import { migrateFileStoreData, selectActiveTab, selectOpenedTabs, useFileStore } from "@/store/file.store";

function makeFile(overrides: Partial<TFile> = {}): TFile {
	return {
		id: overrides.id ?? crypto.randomUUID(),
		fileName: overrides.fileName ?? "note.md",
		content: overrides.content ?? "<p>hello</p>",
		saved: overrides.saved ?? true,
		createdAt: overrides.createdAt ?? 1000,
		updatedAt: overrides.updatedAt ?? null,
	};
}

describe("migrateFileStoreData", () => {
	it("migrates legacy openedTab and activeTab objects into normalized IDs", () => {
		const fileA = makeFile({
			id: "a",
			fileName: "A",
			content: "<p>old</p>",
			saved: true,
		});
		const fileAEdited = { ...fileA, content: "<p>edited</p>", saved: false };
		const fileB = makeFile({ id: "b", fileName: "B" });

		const result = migrateFileStoreData({
			files: [fileA, fileB],
			openedTab: [fileAEdited],
			activeTab: fileAEdited,
		});

		expect(result).not.toBeNull();
		expect(result?.migrated).toBe(true);
		expect(result?.data.openedTabIds).toEqual(["a"]);
		expect(result?.data.activeTabId).toBe("a");
		expect(result?.data.files.find(f => f.id === "a")?.content).toBe("<p>edited</p>");
	});

	it("handles missing/undefined activeTab safely without throwing", () => {
		const fileA = makeFile({ id: "a" });
		const result = migrateFileStoreData({
			files: [fileA],
			openedTabIds: ["a"],
			activeTabId: undefined,
			activeTab: undefined,
		});

		expect(result).not.toBeNull();
		expect(result?.data.activeTabId).toBeNull();
		expect(result?.data.openedTabIds).toEqual(["a"]);
	});
});

describe("useFileStore actions", () => {
	beforeEach(() => {
		useFileStore.setState({
			files: [],
			openedTabIds: [],
			activeTabId: null,
			_hasHydrated: true,
		});
	});

	it("does not crash when closeTab is called with no open tabs", async () => {
		await expect(useFileStore.getState().closeTab()).resolves.toBeUndefined();
		expect(useFileStore.getState().activeTabId).toBeNull();
	});

	it("saveFile preserves file order, activeTabId, and does not delete closed files", async () => {
		const f1 = makeFile({ id: "1", fileName: "first", saved: false });
		const f2 = makeFile({ id: "2", fileName: "second", saved: false });
		useFileStore.setState({
			files: [f1, f2],
			openedTabIds: ["2"],
			activeTabId: "2",
		});

		// Saving closed file "1" must not delete it, reorder files, or clear activeTabId
		await useFileStore.getState().saveFile("1");

		const state = useFileStore.getState();
		expect(state.files.map(f => f.id)).toEqual(["1", "2"]);
		expect(state.files[0].saved).toBe(true);
		expect(state.activeTabId).toBe("2");

		// Calling saveFile() with no argument saves activeTabId ("2")
		await useFileStore.getState().saveFile();
		expect(useFileStore.getState().files[1].saved).toBe(true);
	});

	it("deleteFile with no argument clears activeTabId and falls back to adjacent tab", async () => {
		const f1 = makeFile({ id: "1", fileName: "one" });
		const f2 = makeFile({ id: "2", fileName: "two" });
		useFileStore.setState({
			files: [f1, f2],
			openedTabIds: ["1", "2"],
			activeTabId: "1",
		});

		await useFileStore.getState().deleteFile();

		const state = useFileStore.getState();
		expect(state.files.map(f => f.id)).toEqual(["2"]);
		expect(state.openedTabIds).toEqual(["2"]);
		expect(state.activeTabId).toBe("2");
		expect(selectActiveTab(state)?.id).toBe("2");
		expect(selectOpenedTabs(state).map(f => f.id)).toEqual(["2"]);
	});

	it("updateFileName allows saving the same name for the same file and blocks duplicates", async () => {
		const f1 = makeFile({ id: "1", fileName: "alpha" });
		const f2 = makeFile({ id: "2", fileName: "beta" });
		useFileStore.setState({
			files: [f1, f2],
			openedTabIds: ["1"],
			activeTabId: "1",
		});

		await expect(useFileStore.getState().updateFileName("alpha", "1")).resolves.toBe(true);
		await expect(useFileStore.getState().updateFileName("beta", "1")).resolves.toBe(false);
		await expect(useFileStore.getState().updateFileName("  gamma  ", "1")).resolves.toBe(true);
		expect(useFileStore.getState().files[0].fileName).toBe("gamma");
	});

	it("togglePinFile toggles pinned status on specified or active file", async () => {
		const f1 = makeFile({ id: "1", fileName: "alpha" });
		const f2 = makeFile({ id: "2", fileName: "beta" });
		useFileStore.setState({
			files: [f1, f2],
			openedTabIds: ["1", "2"],
			activeTabId: "1",
		});

		await useFileStore.getState().togglePinFile();
		expect(useFileStore.getState().files[0].pinned).toBe(true);
		expect(useFileStore.getState().files[1].pinned).toBeFalsy();

		await useFileStore.getState().togglePinFile("2");
		expect(useFileStore.getState().files[1].pinned).toBe(true);

		await useFileStore.getState().togglePinFile("1");
		expect(useFileStore.getState().files[0].pinned).toBe(false);
	});

	it("cycleTab wraps forward and backward across opened tabs", async () => {
		const f1 = makeFile({ id: "1", fileName: "one" });
		const f2 = makeFile({ id: "2", fileName: "two" });
		const f3 = makeFile({ id: "3", fileName: "three" });
		useFileStore.setState({
			files: [f1, f2, f3],
			openedTabIds: ["1", "2", "3"],
			activeTabId: "1",
		});

		await useFileStore.getState().cycleTab(1);
		expect(useFileStore.getState().activeTabId).toBe("2");

		await useFileStore.getState().cycleTab(1);
		expect(useFileStore.getState().activeTabId).toBe("3");

		await useFileStore.getState().cycleTab(1);
		expect(useFileStore.getState().activeTabId).toBe("1");

		await useFileStore.getState().cycleTab(-1);
		expect(useFileStore.getState().activeTabId).toBe("3");
	});
});
