export type DiffLineType = "equal" | "add" | "remove";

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
	stats: {
		added: number;
		removed: number;
		unchanged: number;
	};
}

export interface NormalizeOptions {
	mode: "text" | "json";
	sortJsonKeys?: boolean;
	ignoreWhitespace?: boolean;
}

export interface NormalizedSide {
	text: string;
	jsonError?: string;
}

function sortJsonValue(value: unknown): unknown {
	if (Array.isArray(value)) {
		return value.map(sortJsonValue);
	}
	if (value !== null && typeof value === "object") {
		const entries = Object.entries(value as Record<string, unknown>)
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([k, v]) => [
				k,
				sortJsonValue(v),
			]);
		return Object.fromEntries(entries);
	}
	return value;
}

export function normalizeForDiff(raw: string, options: NormalizeOptions): NormalizedSide {
	let text = raw.replace(/\r\n/g, "\n");
	let jsonError: string | undefined;

	if (options.mode === "json" && text.trim().length > 0) {
		try {
			const parsed = JSON.parse(text) as unknown;
			const normalized = options.sortJsonKeys
				? sortJsonValue(parsed)
				: parsed;
			text = JSON.stringify(normalized, null, 2);
		}
		catch (err) {
			jsonError = err instanceof Error
				? err.message
				: "Invalid JSON";
		}
	}

	if (options.ignoreWhitespace) {
		text = text
			.split("\n")
			.map(line => line.replace(/\s+/g, " ").trim())
			.join("\n");
	}

	return { text, jsonError };
}

function computeLcsOps<T>(
	a: T[],
	b: T[],
	equals: (x: T, y: T) => boolean = (x, y) => x === y,
): Array<{ type: DiffLineType; value: T }> {
	const m = a.length;
	const n = b.length;

	// Guard against pathological O(m*n) memory on huge inputs (> 2500 lines)
	if (m * n > 4_000_000) {
		const fallback: Array<{ type: DiffLineType; value: T }> = [];
		const maxLen = Math.max(m, n);
		for (let i = 0; i < maxLen; i++) {
			if (i < m && i < n && equals(a[i], b[i])) {
				fallback.push({ type: "equal", value: a[i] });
			}
			else {
				if (i < m) {
					fallback.push({ type: "remove", value: a[i] });
				}
				if (i < n) {
					fallback.push({ type: "add", value: b[i] });
				}
			}
		}
		return fallback;
	}

	const dp = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));
	for (let i = m - 1; i >= 0; i--) {
		for (let j = n - 1; j >= 0; j--) {
			if (equals(a[i], b[j])) {
				dp[i][j] = dp[i + 1][j + 1] + 1;
			}
			else {
				dp[i][j] = dp[i + 1][j] >= dp[i][j + 1]
					? dp[i + 1][j]
					: dp[i][j + 1];
			}
		}
	}

	const ops: Array<{ type: DiffLineType; value: T }> = [];
	let i = 0;
	let j = 0;
	while (i < m && j < n) {
		if (equals(a[i], b[j])) {
			ops.push({ type: "equal", value: a[i] });
			i++;
			j++;
		}
		else if (dp[i + 1][j] >= dp[i][j + 1]) {
			ops.push({ type: "remove", value: a[i] });
			i++;
		}
		else {
			ops.push({ type: "add", value: b[j] });
			j++;
		}
	}
	while (i < m) {
		ops.push({ type: "remove", value: a[i++] });
	}
	while (j < n) {
		ops.push({ type: "add", value: b[j++] });
	}

	return ops;
}

export function computeInlineWordDiff(
	leftLine: string,
	rightLine: string,
): { leftTokens: InlineToken[]; rightTokens: InlineToken[] } {
	const tokenize = (s: string) => s.match(/\w+|\s+|[^\w\s]/g) ?? [];
	const leftParts = tokenize(leftLine);
	const rightParts = tokenize(rightLine);

	const ops = computeLcsOps(leftParts, rightParts);
	const leftTokens: InlineToken[] = [];
	const rightTokens: InlineToken[] = [];

	for (const op of ops) {
		if (op.type === "equal") {
			leftTokens.push({ type: "equal", text: op.value });
			rightTokens.push({ type: "equal", text: op.value });
		}
		else if (op.type === "remove") {
			leftTokens.push({ type: "remove", text: op.value });
		}
		else {
			rightTokens.push({ type: "add", text: op.value });
		}
	}

	return { leftTokens, rightTokens };
}

export function computeLineDiff(leftRaw: string, rightRaw: string): DiffResult {
	const leftLines = leftRaw === ""
		? []
		: leftRaw.replace(/\r\n/g, "\n").split("\n");
	const rightLines = rightRaw === ""
		? []
		: rightRaw.replace(/\r\n/g, "\n").split("\n");

	const ops = computeLcsOps(leftLines, rightLines);
	const lines: DiffLine[] = [];
	let leftNo = 1;
	let rightNo = 1;
	let added = 0;
	let removed = 0;
	let unchanged = 0;

	for (const op of ops) {
		if (op.type === "equal") {
			lines.push({
				type: "equal",
				text: op.value,
				leftLine: leftNo++,
				rightLine: rightNo++,
			});
			unchanged++;
		}
		else if (op.type === "remove") {
			lines.push({
				type: "remove",
				text: op.value,
				leftLine: leftNo++,
				rightLine: null,
			});
			removed++;
		}
		else {
			lines.push({
				type: "add",
				text: op.value,
				leftLine: null,
				rightLine: rightNo++,
			});
			added++;
		}
	}

	// Pair consecutive remove/add runs into side-by-side rows with inline token highlights
	const rows: SplitDiffRow[] = [];
	let idx = 0;
	while (idx < lines.length) {
		const current = lines[idx];
		if (current.type === "equal") {
			rows.push({
				left: { lineNumber: current.leftLine, text: current.text, type: "equal" },
				right: { lineNumber: current.rightLine, text: current.text, type: "equal" },
			});
			idx++;
			continue;
		}

		const removes: DiffLine[] = [];
		const adds: DiffLine[] = [];
		while (idx < lines.length && lines[idx].type === "remove") {
			removes.push(lines[idx++]);
		}
		while (idx < lines.length && lines[idx].type === "add") {
			adds.push(lines[idx++]);
		}

		const pairCount = Math.max(removes.length, adds.length);
		for (let p = 0; p < pairCount; p++) {
			const rem = removes[p];
			const add = adds[p];
			if (rem && add) {
				const { leftTokens, rightTokens } = computeInlineWordDiff(rem.text, add.text);
				rows.push({
					left: {
						lineNumber: rem.leftLine,
						text: rem.text,
						type: "remove",
						tokens: leftTokens,
					},
					right: {
						lineNumber: add.rightLine,
						text: add.text,
						type: "add",
						tokens: rightTokens,
					},
				});
			}
			else if (rem) {
				rows.push({
					left: { lineNumber: rem.leftLine, text: rem.text, type: "remove" },
					right: { lineNumber: null, text: "", type: "empty" },
				});
			}
			else if (add) {
				rows.push({
					left: { lineNumber: null, text: "", type: "empty" },
					right: { lineNumber: add.rightLine, text: add.text, type: "add" },
				});
			}
		}
	}

	return {
		lines,
		rows,
		stats: { added, removed, unchanged },
	};
}
