import { create } from "zustand";

import type { IClipboardActions, IClipboardState } from "@/features/clipboard/types/clipboard.types";

import {
	clearClipboardHistory,
	copyClipboardItem,
	getClipboardHistory,
	removeClipboardItem,
	setClipboardPaused,
} from "@/features/clipboard/api/clipboard.api";

// ----------------------------------------------------------------------

export const useClipboardStore = create<IClipboardState & IClipboardActions>()((set, get) => ({
	open: false,
	items: [],
	paused: false,

	openRing: () => {
		set({ open: true });
		void get().refresh();
	},

	closeRing: () => set({ open: false }),

	toggleRing: () => {
		const next = !get().open;
		set({ open: next });
		if (next) {
			void get().refresh();
		}
	},

	refresh: async () => {
		try {
			const { entries, paused } = await getClipboardHistory();
			set({ items: entries, paused });
		}
		catch (err) {
			console.error("Failed to fetch clipboard history:", err);
		}
	},

	setItems: items => set({ items }),

	togglePaused: async () => {
		const next = !get().paused;
		set({ paused: next });
		await setClipboardPaused(next);
	},

	clearAll: async () => {
		set({ items: [] });
		await clearClipboardHistory();
	},

	removeItem: async (id) => {
		set({
			items: get().items.filter(item => item.id !== id),
		});
		await removeClipboardItem(id);
	},

	copyItem: async (text) => {
		await copyClipboardItem(text);
	},
}));
