import type { NodeViewProps } from "@tiptap/react";

import { NodeViewContent, NodeViewWrapper } from "@tiptap/react";
import { BookmarkPlus, Braces, Check, Copy, Eye, FileDiff } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { useDiffStore } from "@/features/diff/store/diff.store";
import { useEditorStore } from "@/features/editor/store/editor.store";
import { useSnippetStore } from "@/features/snippets/store/snippet.store";

// ----------------------------------------------------------------------

export default function CodeBlockComponent({
	node,
	updateAttributes,
	extension,
	editor,
	getPos,
}: NodeViewProps) {
	const [copied, setCopied] = useState(false);
	const [formatError, setFormatError] = useState(false);
	const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		return () => {
			if (copyTimerRef.current) {
				clearTimeout(copyTimerRef.current);
			}
		};
	}, []);

	const currentLanguage = typeof node.attrs.language === "string" && node.attrs.language !== "null"
		? node.attrs.language
		: "";

	const languages = useMemo<string[]>(
		() => [
			...(extension.options.lowlight.listLanguages() as string[]),
		].sort(),
		[extension],
	);

	const canFormatJson = useMemo(() => {
		if (currentLanguage === "json") {
			return true;
		}
		const trimmed = node.textContent.trim();
		return (trimmed.startsWith("{") && trimmed.endsWith("}"))
			|| (trimmed.startsWith("[") && trimmed.endsWith("]"));
	}, [currentLanguage, node.textContent]);

	const handleCopy = async () => {
		try {
			await navigator.clipboard.writeText(node.textContent);
			setCopied(true);
			if (copyTimerRef.current) {
				clearTimeout(copyTimerRef.current);
			}
			copyTimerRef.current = setTimeout(setCopied, 1500, false);
		}
		catch (error) {
			console.error("Failed to copy code block:", error);
		}
	};

	const handleFormatJson = () => {
		try {
			const parsed = JSON.parse(node.textContent);
			const formatted = JSON.stringify(parsed, null, 2);
			const pos = typeof getPos === "function"
				? getPos()
				: undefined;
			if (typeof pos !== "number") {
				return;
			}
			const from = pos + 1;
			const to = pos + node.nodeSize - 1;
			editor.view.dispatch(editor.state.tr.insertText(formatted, from, to));
			if (currentLanguage !== "json") {
				updateAttributes({ language: "json" });
			}
			setFormatError(false);
		}
		catch {
			setFormatError(true);
			setTimeout(setFormatError, 1500, false);
		}
	};

	return (
		<NodeViewWrapper className="code-block my-4 overflow-hidden rounded-lg border border-border bg-[#131722] shadow-xs dark:bg-sidebar">
			<div
				contentEditable={false}
				className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-slate-400 select-none dark:border-border dark:bg-muted/30 dark:text-muted-foreground"
			>
				<select
					aria-label="Code language"
					value={currentLanguage}
					onChange={event => updateAttributes({ language: event.target.value || null })}
					className="cursor-pointer rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[11px] text-slate-200 outline-none hover:border-white/20 focus:border-primary dark:border-border dark:bg-background/60 dark:text-foreground"
				>
					<option value="" className="bg-popover text-popover-foreground">auto</option>
					<option disabled className="bg-popover text-popover-foreground">—</option>
					{languages.map(lang => (
						<option key={lang} value={lang} className="bg-popover text-popover-foreground">
							{lang}
						</option>
					))}
				</select>

				<div className="flex items-center gap-1">
					{(currentLanguage === "html" || currentLanguage === "xml") && (
						<button
							type="button"
							onClick={() => useEditorStore.getState().openHtmlPreview()}
							title="Open Live HTML Preview"
							className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-slate-300 transition-colors hover:bg-white/10 hover:text-white dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground"
						>
							<Eye className="size-3" />
							<span>Preview</span>
						</button>
					)}
					{canFormatJson && (
						<button
							type="button"
							onClick={handleFormatJson}
							title={formatError ? "Invalid JSON" : "Format JSON"}
							className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] transition-colors ${
								formatError
									? "bg-red-900/60 text-red-200"
									: "text-slate-300 hover:bg-white/10 hover:text-white dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground"
							}`}
						>
							<Braces className="size-3" />
							<span>{formatError ? "Invalid JSON" : "Format"}</span>
						</button>
					)}
					<button
						type="button"
						onClick={() =>
							useDiffStore.getState().openDiff({
								leftText: node.textContent,
								leftLabel: currentLanguage
									? `Code Block (${currentLanguage})`
									: "Code Block",
								mode: currentLanguage === "json"
									? "json"
									: undefined,
							})}
						title="Compare code block in Offline Diff Tool"
						className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-slate-300 transition-colors hover:bg-white/10 hover:text-white dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground"
					>
						<FileDiff className="size-3" />
						<span>Diff</span>
					</button>
					<button
						type="button"
						onClick={() =>
							useSnippetStore.getState().openSnippetsDialog({
								draft: {
									code: node.textContent,
									language: currentLanguage || "ts",
								},
							})}
						title="Save code block to Snippets Vault"
						className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-slate-300 transition-colors hover:bg-white/10 hover:text-white dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground"
					>
						<BookmarkPlus className="size-3" />
						<span>Snippet</span>
					</button>
					<button
						type="button"
						onClick={() => void handleCopy()}
						title="Copy code"
						className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-slate-300 transition-colors hover:bg-white/10 hover:text-white dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground"
					>
						{copied
							? (
									<>
										<Check className="size-3 text-emerald-400" />
										<span className="text-emerald-400">Copied</span>
									</>
								)
							: (
									<>
										<Copy className="size-3" />
										<span>Copy</span>
									</>
								)}
					</button>
				</div>
			</div>
			<pre className="m-0! rounded-none! bg-transparent!">
				<code className="block">
					<NodeViewContent />
				</code>
			</pre>
		</NodeViewWrapper>
	);
}
