import type { ClipboardEntry, ClipboardItemKind } from "@/features/clipboard/api/clipboard.api";

import { decodeJwt, formatJsonText } from "@/features/editor/lib/dev-utils";

// ----------------------------------------------------------------------

export function formatRelativeTime(timestampMs: number, now = Date.now()): string {
	const diffSec = Math.max(0, Math.floor((now - timestampMs) / 1000));
	if (diffSec < 10) {
		return "just now";
	}
	if (diffSec < 60) {
		return `${diffSec}s ago`;
	}
	const diffMin = Math.floor(diffSec / 60);
	if (diffMin < 60) {
		return `${diffMin}m ago`;
	}
	const diffHr = Math.floor(diffMin / 60);
	if (diffHr < 24) {
		return `${diffHr}h ago`;
	}
	return new Date(timestampMs).toLocaleDateString();
}

export function transformClipboardItem(entry: ClipboardEntry): {
	ok: boolean;
	label: string;
	output: string;
	language: string;
} | null {
	if (entry.kind === "json") {
		const res = formatJsonText(entry.text);
		if (res.ok) {
			return {
				ok: true,
				label: "Prettified JSON",
				output: res.value,
				language: "json",
			};
		}
		return null;
	}

	if (entry.kind === "jwt") {
		const res = decodeJwt(entry.text);
		if (res.ok) {
			return {
				ok: true,
				label: "Decoded JWT",
				output: res.value,
				language: "json",
			};
		}
		return null;
	}

	return null;
}

export function filterClipboardEntries(
	entries: ClipboardEntry[],
	query: string,
	kindFilter: ClipboardItemKind | "all",
): ClipboardEntry[] {
	const q = query.trim().toLowerCase();
	return entries.filter((entry) => {
		if (kindFilter !== "all" && entry.kind !== kindFilter) {
			return false;
		}
		if (!q) {
			return true;
		}
		return entry.text.toLowerCase().includes(q) || entry.kind.toLowerCase().includes(q);
	});
}
