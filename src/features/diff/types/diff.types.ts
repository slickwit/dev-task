export type DiffLineType = "equal" | "add" | "remove";
export type DiffMode = "text" | "json";
export type DiffViewMode = "split" | "unified";

export interface DiffLine {
	type: DiffLineType;
	text: string;
	leftLine: number | null;
	rightLine: number | null;
}

export interface InlineToken {
	type: DiffLineType;
	text: string;
}

export interface SplitDiffRow {
	left: { lineNumber: number | null; text: string; type: "equal" | "remove" | "empty"; tokens?: InlineToken[] };
	right: { lineNumber: number | null; text: string; type: "equal" | "add" | "empty"; tokens?: InlineToken[] };
}

export interface DiffResult {
	lines: DiffLine[];
	rows: SplitDiffRow[];
	stats: { added: number; removed: number; unchanged: number };
}

export interface NormalizeOptions {
	mode: DiffMode;
	sortJsonKeys?: boolean;
	ignoreWhitespace?: boolean;
}

export interface NormalizedSide {
	text: string;
	jsonError?: string;
}

export interface IDiffState {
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

export interface IDiffActions {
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
