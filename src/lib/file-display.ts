import type { TFile } from "@/store/file.store";

const MAX_AUTO_TITLE_LENGTH = 40;

const HTML_ENTITY_MAP: Record<string, string> = {
	"&amp;": "&",
	"&lt;": "<",
	"&gt;": ">",
	"&quot;": "\"",
	"&#39;": "'",
	"&apos;": "'",
	"&nbsp;": " ",
};

function decodeHtmlEntities(input: string): string {
	return input.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, match => HTML_ENTITY_MAP[match] ?? match);
}

/**
 * Extracts plain text from stored TipTap HTML content, preserving line breaks
 * between block elements so search snippets and auto-titles read cleanly.
 */
export function extractPlainTextFromHtml(html: string): string {
	if (!html) {
		return "";
	}
	const withNewlines = html
		.replace(/<br\s*\/?>/gi, "\n")
		.replace(/<\/(p|div|h[1-6]|li|pre|blockquote|tr)>/gi, "\n");
	const stripped = withNewlines.replace(/<[^>]+>/g, "");
	return decodeHtmlEntities(stripped)
		.replace(/\r\n/g, "\n")
		.trim();
}

/**
 * Returns the explicit filename when set, otherwise derives a short title
 * from the first non-empty line of the note's content, falling back to "New Tab".
 */
export function getFileDisplayName(file: Pick<TFile, "fileName" | "content">): string {
	const explicit = file.fileName?.trim();
	if (explicit) {
		return explicit;
	}

	const plainText = extractPlainTextFromHtml(file.content);
	if (!plainText) {
		return "New Tab";
	}

	const firstLine = plainText
		.split("\n")
		.map(line => line.trim())
		.find(line => line.length > 0);

	if (!firstLine) {
		return "New Tab";
	}

	const collapsed = firstLine.replace(/\s+/g, " ");
	if (collapsed.length <= MAX_AUTO_TITLE_LENGTH) {
		return collapsed;
	}
	return `${collapsed.slice(0, MAX_AUTO_TITLE_LENGTH - 1).trimEnd()}…`;
}
