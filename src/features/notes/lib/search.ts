import type { TFile } from "@/features/notes/store/file.store";
import type { FileSearchResult } from "@/features/notes/types/notes.types";

import { extractPlainTextFromHtml, getFileDisplayName } from "@/features/notes/lib/file-display";

const MAX_SNIPPET_LENGTH = 84;
const MAX_CACHE_ENTRIES = 500;

interface CachedSearchText {
	content: string;
	plainText: string;
	textLower: string;
}

const plainTextCache = new Map<string, CachedSearchText>();

function getCachedSearchText(file: TFile): { plainText: string; textLower: string } {
	if (file.encrypted) {
		return { plainText: "", textLower: "" };
	}
	const existing = plainTextCache.get(file.id);
	if (existing && existing.content === file.content) {
		return existing;
	}
	const plainText = extractPlainTextFromHtml(file.content);
	const entry: CachedSearchText = {
		content: file.content,
		plainText,
		textLower: plainText.toLowerCase(),
	};
	if (plainTextCache.size >= MAX_CACHE_ENTRIES) {
		plainTextCache.clear();
	}
	plainTextCache.set(file.id, entry);
	return entry;
}

function buildSnippet(plainText: string, queryLower: string): string {
	const collapsed = plainText.replace(/\s+/g, " ").trim();
	if (!collapsed) {
		return "";
	}
	if (!queryLower) {
		return collapsed.length <= MAX_SNIPPET_LENGTH
			? collapsed
			: `${collapsed.slice(0, MAX_SNIPPET_LENGTH - 1).trimEnd()}…`;
	}

	const matchIndex = collapsed.toLowerCase().indexOf(queryLower);
	if (matchIndex === -1) {
		return collapsed.length <= MAX_SNIPPET_LENGTH
			? collapsed
			: `${collapsed.slice(0, MAX_SNIPPET_LENGTH - 1).trimEnd()}…`;
	}

	const start = Math.max(0, matchIndex - 24);
	const end = Math.min(collapsed.length, start + MAX_SNIPPET_LENGTH);
	const prefix = start > 0
		? "…"
		: "";
	const suffix = end < collapsed.length
		? "…"
		: "";
	return `${prefix}${collapsed.slice(start, end).trim()}${suffix}`;
}

export function searchFiles(files: TFile[], rawQuery: string): FileSearchResult[] {
	const query = rawQuery.trim().toLowerCase();

	const results: FileSearchResult[] = [];

	for (const file of files) {
		const displayName = getFileDisplayName(file);
		const isEncrypted = Boolean(file.encrypted);
		const { plainText, textLower } = getCachedSearchText(file);

		if (!query) {
			results.push({
				file,
				displayName,
				snippet: isEncrypted
					? "Encrypted note"
					: buildSnippet(plainText, ""),
				score: (file.pinned ? 1e15 : 0) + (file.updatedAt ?? file.createdAt),
			});
			continue;
		}

		const titleLower = displayName.toLowerCase();
		const tagQuery = query.replace(/^#/, "");
		const tags = file.tags ?? [];

		let score = 0;
		if (titleLower === query) {
			score = 1000;
		}
		else if (titleLower.startsWith(query)) {
			score = 700;
		}
		else if (titleLower.includes(query)) {
			score = 500;
		}

		if (tagQuery && tags.includes(tagQuery)) {
			score += 600;
		}
		else if (tagQuery && tags.some(t => t.includes(tagQuery))) {
			score += 350;
		}

		if (!isEncrypted && textLower.includes(query)) {
			score += 200;
		}

		if (score > 0) {
			results.push({
				file,
				displayName,
				snippet: isEncrypted
					? "Encrypted note"
					: buildSnippet(plainText, query),
				score,
			});
		}
	}

	return results.sort((a, b) => b.score - a.score);
}
