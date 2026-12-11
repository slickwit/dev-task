import type { Editor } from "@tiptap/core";

import type { TransformResult } from "@/features/editor/types/editor.types";
import type { ExportImportFeedback } from "@/shared/types/shared.types";

// ----------------------------------------------------------------------

export type { TransformResult } from "@/features/editor/types/editor.types";

export function encodeBase64(input: string): string {
	const bytes = new TextEncoder().encode(input);
	let binary = "";
	for (const byte of bytes) {
		binary += String.fromCharCode(byte);
	}
	return btoa(binary);
}

export function decodeBase64(input: string): TransformResult {
	const cleaned = input.trim().replace(/-/g, "+").replace(/_/g, "/");
	if (!cleaned) {
		return { ok: false, error: "Selection is empty." };
	}
	const padded = cleaned.length % 4 === 0
		? cleaned
		: cleaned + "=".repeat(4 - (cleaned.length % 4));
	try {
		const binary = atob(padded);
		const bytes = new Uint8Array(binary.length);
		for (let i = 0; i < binary.length; i++) {
			bytes[i] = binary.charCodeAt(i);
		}
		return {
			ok: true,
			value: new TextDecoder().decode(bytes),
		};
	}
	catch {
		return { ok: false, error: "Selected text is not valid Base64." };
	}
}

export function encodeUrl(input: string): string {
	return encodeURIComponent(input);
}

export function decodeUrl(input: string): TransformResult {
	try {
		return {
			ok: true,
			value: decodeURIComponent(input.trim()),
		};
	}
	catch {
		return { ok: false, error: "Selected text is not valid URL-encoded text." };
	}
}

export function decodeJwt(input: string): TransformResult {
	const trimmed = input.trim().replace(/^Bearer\s+/i, "");
	const parts = trimmed.split(".");
	if (parts.length < 2 || parts.length > 3) {
		return { ok: false, error: "Selected text does not look like a JWT (expected 3 dot-separated parts)." };
	}

	const headerRes = decodeBase64(parts[0]);
	const payloadRes = decodeBase64(parts[1]);
	if (!headerRes.ok || !payloadRes.ok) {
		return { ok: false, error: "Could not decode JWT Base64URL segments." };
	}

	try {
		const header: unknown = JSON.parse(headerRes.value);
		const payload: unknown = JSON.parse(payloadRes.value);

		const result: Record<string, unknown> = { header, payload };
		if (payload && typeof payload === "object" && !Array.isArray(payload)) {
			const record = payload as Record<string, unknown>;
			const meta: Record<string, unknown> = {};
			if (typeof record.iat === "number") {
				meta.issuedAt = new Date(record.iat * 1000).toISOString();
			}
			if (typeof record.exp === "number") {
				meta.expiresAt = new Date(record.exp * 1000).toISOString();
				meta.expired = record.exp * 1000 < Date.now();
			}
			if (Object.keys(meta).length > 0) {
				result._timestamps = meta;
			}
		}

		return {
			ok: true,
			value: JSON.stringify(result, null, 2),
		};
	}
	catch {
		return { ok: false, error: "JWT header or payload is not valid JSON." };
	}
}

export function formatJsonText(input: string): TransformResult {
	try {
		return {
			ok: true,
			value: JSON.stringify(JSON.parse(input), null, 2),
		};
	}
	catch {
		return { ok: false, error: "Selected text is not valid JSON." };
	}
}

export function minifyJsonText(input: string): TransformResult {
	try {
		return {
			ok: true,
			value: JSON.stringify(JSON.parse(input)),
		};
	}
	catch {
		return { ok: false, error: "Selected text is not valid JSON." };
	}
}

export function sortLines(input: string): string {
	return input
		.split("\n")
		.sort((a, b) => a.localeCompare(b))
		.join("\n");
}

export function dedupeLines(input: string): string {
	const seen = new Set<string>();
	const result: string[] = [];
	for (const line of input.split("\n")) {
		if (!seen.has(line)) {
			seen.add(line);
			result.push(line);
		}
	}
	return result.join("\n");
}

export function convertTimestamp(input: string): TransformResult {
	const trimmed = input.trim();
	if (!trimmed) {
		return { ok: false, error: "Selection is empty." };
	}

	if (/^-?\d{10,13}$/.test(trimmed)) {
		const num = Number(trimmed);
		const ms = trimmed.length <= 10
			? num * 1000
			: num;
		const date = new Date(ms);
		if (Number.isNaN(date.getTime())) {
			return { ok: false, error: "Invalid Unix timestamp." };
		}
		return {
			ok: true,
			value: date.toISOString(),
		};
	}

	const parsedMs = Date.parse(trimmed);
	if (Number.isNaN(parsedMs)) {
		return { ok: false, error: "Not a valid Unix timestamp or ISO date string." };
	}
	return {
		ok: true,
		value: String(Math.floor(parsedMs / 1000)),
	};
}

export function generateUuid(): string {
	return crypto.randomUUID();
}

export function getCurrentIsoTimestamp(): string {
	return new Date().toISOString();
}

export function applySelectionTransform(
	editor: Editor,
	transform: (selectedText: string) => TransformResult | string,
	options: { asCodeBlockLanguage?: string; successMessage?: string } = {},
): ExportImportFeedback {
	const { from, to, empty } = editor.state.selection;
	if (empty) {
		return { ok: false, message: "Select some text first." };
	}

	const selected = editor.state.doc.textBetween(from, to, "\n");
	const rawResult = transform(selected);
	const result: TransformResult = typeof rawResult === "string"
		? { ok: true, value: rawResult }
		: rawResult;

	if (!result.ok) {
		return { ok: false, message: result.error };
	}

	if (options.asCodeBlockLanguage) {
		editor
			.chain()
			.focus()
			.insertContentAt({ from, to }, {
				type: "codeBlock",
				attrs: { language: options.asCodeBlockLanguage },
				content: [
					{ type: "text", text: result.value },
				],
			})
			.run();
	}
	else {
		editor.view.dispatch(editor.state.tr.insertText(result.value, from, to));
		editor.commands.focus();
	}

	return {
		ok: true,
		message: options.successMessage ?? "Transformed selection.",
	};
}

export function insertTextAtCursor(editor: Editor, text: string, successMessage: string): ExportImportFeedback {
	editor.chain().focus().insertContent(text).run();
	return { ok: true, message: successMessage };
}
