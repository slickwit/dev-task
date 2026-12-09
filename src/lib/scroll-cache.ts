const SCROLL_STORAGE_KEY = "dev-task:tab-scroll-positions";

function readScrollMap(): Record<string, number> {
	if (typeof localStorage === "undefined") {
		return {};
	}
	try {
		const raw = localStorage.getItem(SCROLL_STORAGE_KEY);
		if (!raw) {
			return {};
		}
		const parsed: unknown = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			return {};
		}
		const result: Record<string, number> = {};
		for (const [key, val] of Object.entries(parsed)) {
			if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
				result[key] = val;
			}
		}
		return result;
	}
	catch {
		return {};
	}
}

function writeScrollMap(map: Record<string, number>) {
	if (typeof localStorage === "undefined") {
		return;
	}
	try {
		localStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify(map));
	}
	catch {
		// Ignore storage quota errors for scroll cache
	}
}

export function getSavedTabScroll(fileId: string): number {
	return readScrollMap()[fileId] ?? 0;
}

export function saveTabScroll(fileId: string, scrollTop: number) {
	const map = readScrollMap();
	const rounded = Math.max(0, Math.round(scrollTop));
	if (map[fileId] === rounded) {
		return;
	}
	map[fileId] = rounded;
	writeScrollMap(map);
}

export function pruneSavedTabScrolls(validFileIds: Set<string>) {
	const map = readScrollMap();
	let changed = false;
	for (const key of Object.keys(map)) {
		if (!validFileIds.has(key)) {
			delete map[key];
			changed = true;
		}
	}
	if (changed) {
		writeScrollMap(map);
	}
}
