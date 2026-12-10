import type { TFile } from "@/features/notes/store/file.store";

export const MAX_FILE_NAME_LENGTH = 50;
export const MAX_AUTO_TITLE_LENGTH = 28;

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

export function truncateTitle(text: string, maxLength: number = MAX_AUTO_TITLE_LENGTH): string {
	const collapsed = text.replace(/\s+/g, " ").trim();
	if (collapsed.length <= maxLength) {
		return collapsed;
	}
	return `${collapsed.slice(0, maxLength - 1).trimEnd()}…`;
}

/**
 * Returns the explicit filename when set (truncated if oversized), otherwise derives
 * a short title from the first meaningful line of the note's content.
 */
export function getFileDisplayName(
	file: Pick<TFile, "fileName" | "content" | "encrypted">,
	maxLength: number = MAX_AUTO_TITLE_LENGTH,
): string {
	const explicit = file.fileName?.trim();
	if (explicit) {
		return truncateTitle(explicit, MAX_FILE_NAME_LENGTH);
	}

	if (file.encrypted) {
		return "Locked Note";
	}

	const plainText = extractPlainTextFromHtml(file.content);
	if (!plainText) {
		return "New Tab";
	}

	const lines = plainText
		.split("\n")
		.map(line => line.replace(/^[#>*\-\s│|┌┐└┘─═+]+/, "").replace(/[*_`]+$/g, "").trim())
		.filter(line => line.length > 0);

	// Prefer the first line that actually contains letters or numbers (skips ASCII art borders)
	const meaningfulLine = lines.find(line => /[\p{L}\p{N}]/u.test(line)) ?? lines[0];

	if (!meaningfulLine) {
		return "New Tab";
	}

	return truncateTitle(meaningfulLine, maxLength);
}
