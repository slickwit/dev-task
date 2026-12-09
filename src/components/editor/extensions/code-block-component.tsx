import type { NodeViewProps } from "@tiptap/react";

import { NodeViewContent, NodeViewWrapper } from "@tiptap/react";

// ----------------------------------------------------------------------

export default function CodeBlockComponent({
	node: { attrs },
	updateAttributes,
	extension,
}: NodeViewProps) {
	const currentLanguage = typeof attrs.language === "string" && attrs.language !== "null"
		? attrs.language
		: "";
	const languages: string[] = extension.options.lowlight.listLanguages();

	return (
		<NodeViewWrapper className="code-block">
			<select
				contentEditable={false}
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
			<pre>
				<code className="block">
					<NodeViewContent />
				</code>
			</pre>
		</NodeViewWrapper>
	);
}
