import { create } from "zustand";

// ----------------------------------------------------------------------

export type DiffMode = "text" | "json";
export type DiffViewMode = "split" | "unified";

interface IDiffState {
	open: boolean;
	leftText: string;
	rightText: string;
	leftLabel: string;
	rightLabel: string;
	mode: DiffMode;
	viewMode: DiffViewMode;
	sortJsonKeys: boolean;
	ignoreWhitespace: boolean;
}

interface IDiffActions {
	openDiff: (initial?: Partial<Pick<IDiffState, "leftText" | "rightText" | "leftLabel" | "rightLabel" | "mode">>) => void;
	closeDiff: () => void;
	setLeftText: (text: string) => void;
	setRightText: (text: string) => void;
	setLeftLabel: (label: string) => void;
	setRightLabel: (label: string) => void;
	setMode: (mode: DiffMode) => void;
	setViewMode: (viewMode: DiffViewMode) => void;
	setSortJsonKeys: (sort: boolean) => void;
	setIgnoreWhitespace: (ignore: boolean) => void;
	swapSides: () => void;
	clearSides: () => void;
}

function looksLikeJson(raw: string): boolean {
	const t = raw.trim();
	return (t.startsWith("{") && t.endsWith("}")) || (t.startsWith("[") && t.endsWith("]"));
}

export const useDiffStore = create<IDiffState & IDiffActions>()((set, get) => ({
	open: false,
	leftText: "",
	rightText: "",
	leftLabel: "Original (Left)",
	rightLabel: "Modified (Right)",
	mode: "text",
	viewMode: "split",
	sortJsonKeys: true,
	ignoreWhitespace: false,

	openDiff: (initial) => {
		const nextLeft = initial?.leftText ?? get().leftText;
		const nextRight = initial?.rightText ?? get().rightText;
		const autoMode: DiffMode = initial?.mode
			?? (looksLikeJson(nextLeft) || looksLikeJson(nextRight)
				? "json"
				: get().mode);
		set({
			open: true,
			leftText: nextLeft,
			rightText: nextRight,
			leftLabel: initial?.leftLabel ?? "Original (Left)",
			rightLabel: initial?.rightLabel ?? "Modified (Right)",
			mode: autoMode,
		});
	},

	closeDiff: () => set({ open: false }),
	setLeftText: leftText => set({ leftText }),
	setRightText: rightText => set({ rightText }),
	setLeftLabel: leftLabel => set({ leftLabel }),
	setRightLabel: rightLabel => set({ rightLabel }),
	setMode: mode => set({ mode }),
	setViewMode: viewMode => set({ viewMode }),
	setSortJsonKeys: sortJsonKeys => set({ sortJsonKeys }),
	setIgnoreWhitespace: ignoreWhitespace => set({ ignoreWhitespace }),

	swapSides: () => {
		const { leftText, rightText, leftLabel, rightLabel } = get();
		set({
			leftText: rightText,
			rightText: leftText,
			leftLabel: rightLabel,
			rightLabel: leftLabel,
		});
	},

	clearSides: () => set({
		leftText: "",
		rightText: "",
		leftLabel: "Original (Left)",
		rightLabel: "Modified (Right)",
	}),
}));
