import type { NodeViewProps } from "@tiptap/react";

import { NodeViewContent, NodeViewWrapper } from "@tiptap/react";
import { Braces, Check, Copy } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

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
		<NodeViewWrapper className="code-block my-4 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900 dark:bg-zinc-900">
			<div
				contentEditable={false}
				className="flex items-center justify-between border-b border-zinc-800 bg-zinc-950/60 px-3 py-1.5 text-xs text-zinc-400 select-none"
			>
				<select
					aria-label="Code language"
					value={currentLanguage}
					onChange={event => updateAttributes({ language: event.target.value || null })}
					className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-200 outline-none focus:border-zinc-500"
				>
					<option value="">auto</option>
					<option disabled>—</option>
					{languages.map(lang => (
						<option key={lang} value={lang}>
							{lang}
						</option>
					))}
				</select>

				<div className="flex items-center gap-1.5">
					{canFormatJson && (
						<button
							type="button"
							onClick={handleFormatJson}
							title={formatError ? "Invalid JSON" : "Format JSON"}
							className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs transition-colors ${
								formatError
									? "bg-red-900/60 text-red-200"
									: "text-zinc-300 hover:bg-zinc-800 hover:text-white"
							}`}
						>
							<Braces className="size-3" />
							<span>{formatError ? "Invalid JSON" : "Format"}</span>
						</button>
					)}
					<button
						type="button"
						onClick={() => void handleCopy()}
						title="Copy code"
						className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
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
			<pre className="m-0! rounded-none!">
				<code className="block">
					<NodeViewContent />
				</code>
			</pre>
		</NodeViewWrapper>
	);
}
