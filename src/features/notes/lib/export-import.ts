import type { MarkdownStorage } from "tiptap-markdown";

import { isTauri } from "@tauri-apps/api/core";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { z } from "zod";

import type { TFile, TWorkspaceBackup } from "@/features/notes/types/notes.types";
import type { TSnippet } from "@/features/snippets/types/snippets.types";
import type { TTodoItem } from "@/features/todos/types/todos.types";
import type { VaultExportBundle } from "@/features/vault/types/vault.types";
import type { ExportImportFeedback } from "@/shared/types/shared.types";

import { useEditorStore } from "@/features/editor/store/editor.store";
import { extractPlainTextFromHtml, getFileDisplayName, MAX_FILE_NAME_LENGTH, truncateTitle } from "@/features/notes/lib/file-display";
import { fileSchema, prepareFilesForDisk, selectActiveTab, useFileStore } from "@/features/notes/store/file.store";
import { snippetSchema, useSnippetStore } from "@/features/snippets/store/snippet.store";
import { todoItemSchema, useTodoStore } from "@/features/todos/store/todo.store";
import {
	getVaultStatus,
	importVaultEncryptedBundle,
	importWorkspaceBackupNative,
	writeWorkspaceBackupStreaming,
} from "@/features/vault/api/vault.api";
import { vaultExportBundleSchema } from "@/features/vault/types/vault.types";

// ----------------------------------------------------------------------

export const workspaceBackupSchema = z.object({
	app: z.literal("dev-task"),
	version: z.literal(1),
	exportedAt: z.number(),
	files: z.array(fileSchema),
	todos: z.array(todoItemSchema),
	snippets: z.array(snippetSchema).optional(),
	keyVault: vaultExportBundleSchema.nullable().optional(),
});

export function sanitizeFilename(name: string, fallback = "untitled"): string {
	const cleaned = name
		.replace(/[<>:"/\\|?*]/g, "-")
		.replace(/\s+/g, " ")
		.trim()
		.replace(/^\.+|\.+$/g, "");
	return cleaned || fallback;
}

export function extractNoteNameFromPath(filePath: string): string {
	const normalized = filePath.replace(/\\/g, "/");
	const base = normalized.split("/").pop() ?? "";
	const withoutExt = base.replace(/\.(md|markdown|txt)$/i, "").trim();
	return withoutExt
		? truncateTitle(withoutExt, MAX_FILE_NAME_LENGTH)
		: "Imported Note";
}

function escapeHtml(text: string): string {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}

function formatInlineMarkdown(line: string): string {
	let result = escapeHtml(line);
	// Inline code first so markers inside backticks are not formatted
	const codeTokens: string[] = [];
	result = result.replace(/`([^`]+)`/g, (_, code: string) => {
		const index = codeTokens.length;
		codeTokens.push(`<code>${code}</code>`);
		return `\x00CODE${index}\x00`;
	});

	result = result.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "<a href=\"$2\">$1</a>");
	result = result.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
	result = result.replace(/~~([^~]+)~~/g, "<s>$1</s>");
	result = result.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, "<em>$1</em>");

	result = result.replace(/\0CODE(\d+)\0/g, (_, idx: string) => codeTokens[Number(idx)] ?? "");
	return result;
}

/**
 * Converts Markdown text into TipTap-compatible HTML without relying on
 * an already-mounted editor instance.
 */
export function markdownToHtml(markdown: string): string {
	const lines = markdown.replace(/\r\n/g, "\n").split("\n");
	const htmlParts: string[] = [];

	let inCodeBlock = false;
	let codeLang = "";
	let codeLines: string[] = [];
	let listMode: "ul" | "ol" | "task" | null = null;

	const closeList = () => {
		if (!listMode) {
			return;
		}
		htmlParts.push(listMode === "ol"
			? "</ol>"
			: "</ul>");
		listMode = null;
	};

	for (const line of lines) {
		const fenceMatch = line.match(/^```(\S*)\s*$/);
		if (fenceMatch) {
			if (!inCodeBlock) {
				closeList();
				inCodeBlock = true;
				codeLang = fenceMatch[1] || "";
				codeLines = [];
			}
			else {
				const langAttr = codeLang
					? ` class="language-${escapeHtml(codeLang)}"`
					: "";
				htmlParts.push(`<pre><code${langAttr}>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
				inCodeBlock = false;
				codeLang = "";
				codeLines = [];
			}
			continue;
		}

		if (inCodeBlock) {
			codeLines.push(line);
			continue;
		}

		if (!line.trim()) {
			closeList();
			continue;
		}

		if (/^-{3,}$|^\*{3,}$/.test(line.trim())) {
			closeList();
			htmlParts.push("<hr>");
			continue;
		}

		const trimmedStart = line.trimStart();

		const headingMatch = trimmedStart.match(/^(#{1,3})[ \t]+(\S.*)$/);
		if (headingMatch) {
			closeList();
			const level = headingMatch[1].length;
			htmlParts.push(`<h${level}>${formatInlineMarkdown(headingMatch[2])}</h${level}>`);
			continue;
		}

		const taskMatch = trimmedStart.match(/^[-*][ \t]+\[([ x])\](?:[ \t]+(\S.*))?$/i);
		if (taskMatch) {
			if (listMode !== "task") {
				closeList();
				htmlParts.push("<ul data-type=\"taskList\">");
				listMode = "task";
			}
			const checked = taskMatch[1].toLowerCase() === "x";
			htmlParts.push(`<li data-type="taskItem" data-checked="${checked}"><p>${formatInlineMarkdown(taskMatch[2] ?? "")}</p></li>`);
			continue;
		}

		const bulletMatch = trimmedStart.match(/^[-*][ \t]+(\S.*)$/);
		if (bulletMatch) {
			if (listMode !== "ul") {
				closeList();
				htmlParts.push("<ul>");
				listMode = "ul";
			}
			htmlParts.push(`<li><p>${formatInlineMarkdown(bulletMatch[1])}</p></li>`);
			continue;
		}

		const orderedMatch = trimmedStart.match(/^\d+\.[ \t]+(\S.*)$/);
		if (orderedMatch) {
			if (listMode !== "ol") {
				closeList();
				htmlParts.push("<ol>");
				listMode = "ol";
			}
			htmlParts.push(`<li><p>${formatInlineMarkdown(orderedMatch[1])}</p></li>`);
			continue;
		}

		const quoteMatch = line.match(/^>\s?(.*)$/);
		if (quoteMatch) {
			closeList();
			htmlParts.push(`<blockquote><p>${formatInlineMarkdown(quoteMatch[1])}</p></blockquote>`);
			continue;
		}

		closeList();
		htmlParts.push(`<p>${formatInlineMarkdown(line)}</p>`);
	}

	if (inCodeBlock) {
		const langAttr = codeLang
			? ` class="language-${escapeHtml(codeLang)}"`
			: "";
		htmlParts.push(`<pre><code${langAttr}>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
	}
	closeList();

	return htmlParts.join("");
}

function serializeInlineNodes(node: Node): string {
	if (node.nodeType === Node.TEXT_NODE) {
		return node.textContent ?? "";
	}
	if (node.nodeType !== Node.ELEMENT_NODE) {
		return "";
	}
	const el = node as HTMLElement;
	const tag = el.tagName.toLowerCase();
	if (tag === "br") {
		return "\n";
	}
	const inner = Array.from(el.childNodes).map(serializeInlineNodes).join("");
	switch (tag) {
		case "strong":
		case "b":
			return inner
				? `**${inner}**`
				: "";
		case "em":
		case "i":
			return inner
				? `*${inner}*`
				: "";
		case "s":
		case "del":
		case "strike":
			return inner
				? `~~${inner}~~`
				: "";
		case "code":
			return inner
				? `\`${inner}\``
				: "";
		case "a": {
			const href = el.getAttribute("href");
			return href
				? `[${inner || href}](${href})`
				: inner;
		}
		default:
			return inner;
	}
}

function serializeBlockNodes(nodes: NodeListOf<ChildNode> | ChildNode[], listDepth = 0): string {
	const blocks: string[] = [];
	const indent = "  ".repeat(listDepth);

	for (const node of Array.from(nodes)) {
		if (node.nodeType === Node.TEXT_NODE) {
			const text = (node.textContent ?? "").trim();
			if (text) {
				blocks.push(text);
			}
			continue;
		}
		if (node.nodeType !== Node.ELEMENT_NODE) {
			continue;
		}

		const el = node as HTMLElement;
		const tag = el.tagName.toLowerCase();

		if (/^h[1-6]$/.test(tag)) {
			const level = Number(tag[1]);
			const text = Array.from(el.childNodes).map(serializeInlineNodes).join("").trim();
			if (text) {
				blocks.push(`${"#".repeat(level)} ${text}`);
			}
			continue;
		}

		if (tag === "p") {
			const text = Array.from(el.childNodes).map(serializeInlineNodes).join("").trim();
			if (text) {
				blocks.push(text);
			}
			continue;
		}

		if (tag === "hr") {
			blocks.push("---");
			continue;
		}

		if (tag === "pre") {
			const codeEl = el.querySelector("code");
			const className = codeEl?.getAttribute("class") ?? "";
			const langMatch = className.match(/language-([\w+-]+)/i);
			const lang = langMatch?.[1] ?? "";
			const codeText = (codeEl?.textContent ?? el.textContent ?? "").replace(/\n$/, "");
			blocks.push(`\`\`\`${lang}\n${codeText}\n\`\`\``);
			continue;
		}

		if (tag === "blockquote") {
			const inner = serializeBlockNodes(el.childNodes, listDepth);
			if (inner) {
				blocks.push(inner.split("\n").map(line => `> ${line}`).join("\n"));
			}
			continue;
		}

		if (tag === "ul" || tag === "ol") {
			const isTaskList = el.getAttribute("data-type") === "taskList";
			const items: string[] = [];
			let index = 1;
			for (const child of Array.from(el.children)) {
				if (child.tagName.toLowerCase() !== "li") {
					continue;
				}
				const li = child as HTMLElement;
				const checked = li.getAttribute("data-checked") === "true";
				const prefix = isTaskList || li.getAttribute("data-type") === "taskItem"
					? `${indent}- [${checked ? "x" : " "}] `
					: tag === "ol"
						? `${indent}${index}. `
						: `${indent}- `;
				index += 1;

				const nestedLists: ChildNode[] = [];
				const inlineChildren: ChildNode[] = [];
				for (const liChild of Array.from(li.childNodes)) {
					if (liChild.nodeType === Node.ELEMENT_NODE) {
						const childTag = (liChild as HTMLElement).tagName.toLowerCase();
						if (childTag === "ul" || childTag === "ol") {
							nestedLists.push(liChild);
							continue;
						}
						if (childTag === "label") {
							continue;
						}
					}
					inlineChildren.push(liChild);
				}

				const lineText = inlineChildren.map(serializeInlineNodes).join("").trim();
				const nestedText = nestedLists.length > 0
					? serializeBlockNodes(nestedLists, listDepth + 1)
					: "";
				items.push(nestedText
					? `${prefix}${lineText}\n${nestedText}`
					: `${prefix}${lineText}`);
			}
			if (items.length > 0) {
				blocks.push(items.join("\n"));
			}
			continue;
		}

		const fallback = serializeBlockNodes(el.childNodes, listDepth);
		if (fallback) {
			blocks.push(fallback);
		}
	}

	return blocks.join("\n\n");
}

/**
 * Converts TipTap HTML content to clean Markdown without requiring the note to be active.
 */
export function htmlToMarkdown(html: string): string {
	if (!html.trim()) {
		return "";
	}
	if (typeof DOMParser === "undefined") {
		return extractPlainTextFromHtml(html);
	}
	const doc = new DOMParser().parseFromString(html, "text/html");
	return serializeBlockNodes(doc.body.childNodes).trim();
}

/**
 * Builds a single Markdown export from selected notes and/or todos.
 */
export function serializeSelectedMarkdown(files: TFile[], todos: TTodoItem[]): string {
	const sections: string[] = [];

	if (files.length === 1 && todos.length === 0) {
		return htmlToMarkdown(files[0].content);
	}

	for (const file of files) {
		const title = getFileDisplayName(file, MAX_FILE_NAME_LENGTH);
		const body = htmlToMarkdown(file.content);
		sections.push(body
			? `# ${title}\n\n${body}`
			: `# ${title}`);
	}

	const validTodos = todos.filter(item => item.todo.trim().length > 0);
	if (validTodos.length > 0) {
		const checklist = validTodos
			.map(item => `- [${item.completed ? "x" : " "}] ${item.todo.trim()}`)
			.join("\n");
		sections.push(`# Todo List\n\n${checklist}`);
	}

	return sections.join("\n\n---\n\n");
}

export function serializeWorkspaceBackup(
	files: TFile[],
	todos: TTodoItem[],
	snippets: TSnippet[] = useSnippetStore.getState().snippets,
	keyVault: VaultExportBundle | null = null,
): string {
	const payload: TWorkspaceBackup = {
		app: "dev-task",
		version: 1,
		exportedAt: Date.now(),
		files: prepareFilesForDisk(files),
		todos,
		snippets,
		...(keyVault
			? { keyVault }
			: {}),
	};
	return JSON.stringify(payload, null, 2);
}

export function parseWorkspaceBackup(rawJson: string): { ok: true; data: TWorkspaceBackup } | { ok: false; error: string } {
	let parsedJson: unknown;
	try {
		parsedJson = JSON.parse(rawJson);
	}
	catch {
		return { ok: false, error: "Selected file is not valid JSON." };
	}

	const result = workspaceBackupSchema.safeParse(parsedJson);
	if (!result.success) {
		return { ok: false, error: "File does not match the DevTask~ backup format." };
	}

	return { ok: true, data: result.data };
}

function downloadInBrowser(fileName: string, content: string, mimeType: string) {
	const blob = new Blob([content], { type: mimeType });
	const url = URL.createObjectURL(blob);
	const anchor = document.createElement("a");
	anchor.href = url;
	anchor.download = fileName;
	anchor.click();
	URL.revokeObjectURL(url);
}

function pickFilesInBrowser(accept: string, multiple: boolean): Promise<Array<{ name: string; content: string }>> {
	return new Promise((resolve) => {
		const input = document.createElement("input");
		input.type = "file";
		input.accept = accept;
		input.multiple = multiple;
		input.onchange = async () => {
			const selected = Array.from(input.files ?? []);
			const loaded = await Promise.all(
				selected.map(async file => ({
					name: file.name,
					content: await file.text(),
				})),
			);
			resolve(loaded);
		};
		input.oncancel = () => resolve([]);
		input.click();
	});
}

export async function exportActiveNoteAsMarkdown(): Promise<ExportImportFeedback> {
	const fileState = useFileStore.getState();
	const activeFile = selectActiveTab(fileState);
	if (!activeFile) {
		return { ok: false, message: "No active note to export." };
	}
	if (activeFile.encrypted && !fileState.unlockedFileIds.includes(activeFile.id)) {
		return { ok: false, message: "Unlock this note before exporting to Markdown." };
	}

	const editor = useEditorStore.getState().editor;
	const storage = editor?.storage as unknown as { markdown?: MarkdownStorage } | undefined;
	const markdown = storage?.markdown?.getMarkdown?.() ?? extractPlainTextFromHtml(activeFile.content);
	const defaultName = `${sanitizeFilename(getFileDisplayName(activeFile))}.md`;

	try {
		if (isTauri()) {
			const targetPath = await saveDialog({
				title: "Export Note as Markdown",
				defaultPath: defaultName,
				filters: [
					{
						name: "Markdown",
						extensions: ["md"],
					},
				],
			});
			if (!targetPath) {
				return { ok: false, message: "", cancelled: true };
			}
			await writeTextFile(targetPath, markdown);
			return { ok: true, message: `Exported ${extractNoteNameFromPath(targetPath)}.md` };
		}

		downloadInBrowser(defaultName, markdown, "text/markdown;charset=utf-8");
		return { ok: true, message: `Exported ${defaultName}` };
	}
	catch (error) {
		console.error("Failed to export note:", error);
		return { ok: false, message: "Failed to export note." };
	}
}

export async function importMarkdownNotes(): Promise<ExportImportFeedback> {
	try {
		const importedEntries: Array<{ fileName: string; content: string }> = [];

		if (isTauri()) {
			const selected = await openDialog({
				title: "Import Markdown / Text Notes",
				multiple: true,
				filters: [
					{
						name: "Markdown / Text",
						extensions: ["md", "markdown", "txt"],
					},
				],
			});
			if (!selected) {
				return { ok: false, message: "", cancelled: true };
			}
			const paths = Array.isArray(selected)
				? selected
				: [selected];
			for (const filePath of paths) {
				const rawText = await readTextFile(filePath);
				importedEntries.push({
					fileName: extractNoteNameFromPath(filePath),
					content: markdownToHtml(rawText),
				});
			}
		}
		else {
			const picked = await pickFilesInBrowser(".md,.markdown,.txt", true);
			if (picked.length === 0) {
				return { ok: false, message: "", cancelled: true };
			}
			for (const entry of picked) {
				importedEntries.push({
					fileName: extractNoteNameFromPath(entry.name),
					content: markdownToHtml(entry.content),
				});
			}
		}

		const created = await useFileStore.getState().importFiles(importedEntries);
		return {
			ok: true,
			message: created.length === 1
				? `Imported "${created[0].fileName ?? "Note"}"`
				: `Imported ${created.length} notes`,
		};
	}
	catch (error) {
		console.error("Failed to import notes:", error);
		return { ok: false, message: "Failed to import note file." };
	}
}

export async function exportWorkspaceBackup(): Promise<ExportImportFeedback> {
	await useFileStore.getState().flushPendingSave();
	const files = useFileStore.getState().files;
	const todos = useTodoStore.getState().todos;
	return exportSelectedAsJson(files, todos);
}

export async function exportSelectedAsJson(
	selectedFiles: TFile[],
	selectedTodos: TTodoItem[],
	includeKeyVault = true,
): Promise<ExportImportFeedback> {
	const vaultStatus = includeKeyVault && isTauri()
		? await getVaultStatus().catch(() => null)
		: null;
	const hasVaultFiles = Boolean(vaultStatus && vaultStatus.fileCount > 0);

	if (selectedFiles.length === 0 && selectedTodos.length === 0 && !hasVaultFiles) {
		return { ok: false, message: "Select at least one note, todo, or Key Vault to export." };
	}

	await useFileStore.getState().flushPendingSave();
	const latestById = new Map(useFileStore.getState().files.map(f => [f.id, f]));
	const freshFiles = selectedFiles
		.map(f => latestById.get(f.id) ?? f);

	const json = serializeWorkspaceBackup(
		freshFiles,
		selectedTodos,
		useSnippetStore.getState().snippets,
		null,
	);
	const dateStamp = new Date().toISOString().slice(0, 10);
	const defaultName = `dev-task-backup-${dateStamp}.json`;

	try {
		if (isTauri()) {
			const targetPath = await saveDialog({
				title: "Export Selected DevTask~ Backup (.json)",
				defaultPath: defaultName,
				filters: [
					{
						name: "JSON Backup",
						extensions: ["json"],
					},
				],
			});
			if (!targetPath) {
				return { ok: false, message: "", cancelled: true };
			}
			const exportedVaultCount = await writeWorkspaceBackupStreaming(
				targetPath,
				json,
				includeKeyVault && hasVaultFiles,
			);
			return {
				ok: true,
				message: `Exported backup (${freshFiles.length} note${freshFiles.length === 1
					? ""
					: "s"}, ${selectedTodos.length} todo${selectedTodos.length === 1
					? ""
					: "s"}${exportedVaultCount > 0
					? `, ${exportedVaultCount} Key Vault file${exportedVaultCount === 1
						? ""
						: "s"}`
					: ""})`,
			};
		}

		downloadInBrowser(defaultName, json, "application/json;charset=utf-8");
		return { ok: true, message: `Exported ${defaultName}` };
	}
	catch (error) {
		console.error("Failed to export selected backup:", error);
		return { ok: false, message: "Failed to export backup." };
	}
}

export async function exportSelectedAsMarkdown(
	selectedFiles: TFile[],
	selectedTodos: TTodoItem[],
): Promise<ExportImportFeedback> {
	const unlockedIds = new Set(useFileStore.getState().unlockedFileIds);
	const exportableFiles = selectedFiles.filter(f => !f.encrypted || unlockedIds.has(f.id));
	const validTodos = selectedTodos.filter(t => t.todo.trim().length > 0);

	if (exportableFiles.length === 0 && validTodos.length === 0) {
		return { ok: false, message: "Select at least one unlocked note or todo to export." };
	}

	const markdown = serializeSelectedMarkdown(exportableFiles, validTodos);
	const dateStamp = new Date().toISOString().slice(0, 10);
	const defaultName = exportableFiles.length === 1 && validTodos.length === 0
		? `${sanitizeFilename(getFileDisplayName(exportableFiles[0]))}.md`
		: `dev-task-export-${dateStamp}.md`;

	try {
		if (isTauri()) {
			const targetPath = await saveDialog({
				title: "Export Selected as Markdown (.md)",
				defaultPath: defaultName,
				filters: [
					{
						name: "Markdown",
						extensions: ["md"],
					},
				],
			});
			if (!targetPath) {
				return { ok: false, message: "", cancelled: true };
			}
			await writeTextFile(targetPath, markdown);
			return {
				ok: true,
				message: `Exported Markdown (${exportableFiles.length} note${exportableFiles.length === 1
					? ""
					: "s"}${validTodos.length > 0
					? `, ${validTodos.length} todo${validTodos.length === 1
						? ""
						: "s"}`
					: ""})`,
			};
		}

		downloadInBrowser(defaultName, markdown, "text/markdown;charset=utf-8");
		return { ok: true, message: `Exported ${defaultName}` };
	}
	catch (error) {
		console.error("Failed to export selected markdown:", error);
		return { ok: false, message: "Failed to export Markdown." };
	}
}

export async function importWorkspaceBackup(): Promise<ExportImportFeedback> {
	try {
		let rawJson: string | null = null;
		let importedVaultFiles = 0;

		if (isTauri()) {
			const selected = await openDialog({
				title: "Import DevTask~ Workspace Backup",
				multiple: false,
				filters: [
					{
						name: "JSON Backup",
						extensions: ["json"],
					},
				],
			});
			if (!selected || Array.isArray(selected)) {
				return { ok: false, message: "", cancelled: true };
			}
			const nativeRes = await importWorkspaceBackupNative(selected);
			rawJson = nativeRes.workspaceJson;
			importedVaultFiles = nativeRes.importedVaultFiles;
		}
		else {
			const picked = await pickFilesInBrowser(".json", false);
			if (picked.length === 0) {
				return { ok: false, message: "", cancelled: true };
			}
			rawJson = picked[0].content;
		}

		const parsed = parseWorkspaceBackup(rawJson);
		if (!parsed.ok) {
			return { ok: false, message: parsed.error };
		}

		const createdFiles = await useFileStore.getState().importFiles(
			parsed.data.files.map(f => ({
				fileName: f.fileName,
				content: f.content,
				pinned: f.pinned,
				tags: f.tags,
				encrypted: f.encrypted,
				encryptedContent: f.encryptedContent,
				createdAt: f.createdAt,
				updatedAt: f.updatedAt,
			})),
		);
		const addedTodos = await useTodoStore.getState().mergeTodos(parsed.data.todos);
		const importedSnippets = parsed.data.snippets?.length
			? await useSnippetStore.getState().importSnippets(parsed.data.snippets)
			: 0;
		if (importedVaultFiles === 0 && parsed.data.keyVault && isTauri()) {
			importedVaultFiles = (await importVaultEncryptedBundle(parsed.data.keyVault)).fileCount;
		}

		return {
			ok: true,
			message: `Imported ${createdFiles.length} note${createdFiles.length === 1
				? ""
				: "s"}, ${addedTodos} todo${addedTodos === 1
				? ""
				: "s"}${importedSnippets > 0
				? `, ${importedSnippets} snippet${importedSnippets === 1
					? ""
					: "s"}`
				: ""}${importedVaultFiles > 0
				? `, and ${importedVaultFiles} Key Vault file${importedVaultFiles === 1
					? ""
					: "s"}`
				: ""}`,
		};
	}
	catch (error) {
		console.error("Failed to import backup:", error);
		return { ok: false, message: "Failed to import backup." };
	}
}
