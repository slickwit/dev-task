import type { ExportImportFeedback } from "@/shared/types/shared.types";

export type ClipboardItemKind = "json" | "jwt" | "url" | "code" | "text";

export interface ClipboardEntry {
	id: string;
	text: string;
	kind: ClipboardItemKind;
	preview: string;
	charCount: number;
	copiedAt: number;
}

export interface IClipboardState {
	open: boolean;
	items: ClipboardEntry[];
	paused: boolean;
}

export interface IClipboardActions {
	openRing: () => void;
	closeRing: () => void;
	toggleRing: () => void;
	refresh: () => Promise<void>;
	setItems: (items: ClipboardEntry[]) => void;
	togglePaused: () => Promise<void>;
	clearAll: () => Promise<void>;
	removeItem: (id: string) => Promise<void>;
	copyItem: (text: string) => Promise<void>;
}

export interface ClipboardRingDialogProps {
	onNotify: (feedback: ExportImportFeedback) => void;
}
