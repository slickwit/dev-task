export const MAX_TAG_LENGTH = 20;
export const MAX_TAGS_PER_NOTE = 8;

export const SUGGESTED_TAGS = [
	"work",
	"snippets",
	"secrets",
	"ideas",
	"bugs",
	"personal",
] as const;

const TAG_COLOR_CLASSES = [
	"bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/25",
	"bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
	"bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/25",
	"bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/25",
	"bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/25",
	"bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/25",
] as const;

const TAG_DOT_CLASSES = [
	"bg-blue-500",
	"bg-emerald-500",
	"bg-amber-500",
	"bg-purple-500",
	"bg-rose-500",
	"bg-cyan-500",
] as const;

export function normalizeTag(raw: string): string {
	return raw
		.trim()
		.replace(/^#+/, "")
		.toLowerCase()
		.replace(/[^a-z0-9_-]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, MAX_TAG_LENGTH);
}

export function normalizeTagList(tags: string[]): string[] {
	const seen = new Set<string>();
	const result: string[] = [];
	for (const raw of tags) {
		const cleaned = normalizeTag(raw);
		if (!cleaned || seen.has(cleaned)) {
			continue;
		}
		seen.add(cleaned);
		result.push(cleaned);
		if (result.length >= MAX_TAGS_PER_NOTE) {
			break;
		}
	}
	return result;
}

function hashTagIndex(tag: string): number {
	let hash = 0;
	for (let i = 0; i < tag.length; i++) {
		hash = (hash * 31 + tag.charCodeAt(i)) >>> 0;
	}
	return hash % TAG_COLOR_CLASSES.length;
}

export function getTagBadgeClass(tag: string): string {
	return TAG_COLOR_CLASSES[hashTagIndex(tag)];
}

export function getTagDotClass(tag: string): string {
	return TAG_DOT_CLASSES[hashTagIndex(tag)];
}
