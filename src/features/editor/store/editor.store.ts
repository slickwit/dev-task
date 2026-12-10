import type { Editor } from "@tiptap/core";

import { create } from "zustand";

interface IEditorStore {
	editor: Editor | null;
	splitTabId: string | null;
	setEditor: (editor: Editor | null) => void;
	openSplit: (fileId: string) => void;
	closeSplit: () => void;
	toggleSplit: (activeTabId: string | null, allOpenTabIds: string[], allFileIds: string[]) => void;
}

export const useEditorStore = create<IEditorStore>()((set, get) => ({
	editor: null,
	splitTabId: null,
	setEditor: editor => set({ editor }),
	openSplit: fileId => set({ splitTabId: fileId }),
	closeSplit: () => set({ splitTabId: null }),
	toggleSplit: (activeTabId, allOpenTabIds, allFileIds) => {
		if (get().splitTabId) {
			set({ splitTabId: null });
			return;
		}
		// Pick another open tab first, then another workspace file, or fall back to activeTabId
		const candidate = allOpenTabIds.find(id => id !== activeTabId)
			?? allFileIds.find(id => id !== activeTabId)
			?? activeTabId;
		if (candidate) {
			set({ splitTabId: candidate });
		}
	},
}));
