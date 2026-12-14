export type HtmlPreviewSourceKind = "code-blocks" | "raw-html" | "empty";

export interface ExtractedHtmlPreview {
	srcDoc: string;
	sourceKind: HtmlPreviewSourceKind;
	blockCount: number;
}

const HTML_TAG_REGEX = /<(?:!doctype|html|head|body|div|span|section|main|header|footer|nav|article|aside|p|h[1-6]|ul|ol|li|a|img|button|form|input|table|svg|style|script)\b[^>]*>/i;

function decodeHtmlEntitiesFallback(raw: string): string {
	return raw
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&amp;/g, "&")
		.replace(/&quot;/g, "\"")
		.replace(/&#39;/g, "'");
}

function stripTagsFallback(html: string): string {
	return decodeHtmlEntitiesFallback(
		html
			.replace(/<br\s*\/?>/gi, "\n")
			.replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
			.replace(/<[^>]+>/g, ""),
	);
}

function wrapDocument(htmlBody: string, extraCss = "", extraJs = ""): string {
	const trimmed = htmlBody.trim();
	const isFullDoc = /<!doctype\s+html/i.test(trimmed) || /<html[\s>]/i.test(trimmed);

	if (isFullDoc) {
		let doc = trimmed;
		if (extraCss.trim()) {
			const styleTag = `<style>\n${extraCss}\n</style>`;
			doc = /<\/head>/i.test(doc)
				? doc.replace(/<\/head>/i, `${styleTag}\n</head>`)
				: `${styleTag}\n${doc}`;
		}
		if (extraJs.trim()) {
			const scriptTag = `<script>\n${extraJs}\n</script>`;
			doc = /<\/body>/i.test(doc)
				? doc.replace(/<\/body>/i, `${scriptTag}\n</body>`)
				: `${doc}\n${scriptTag}`;
		}
		return doc;
	}

	const styleBlock = extraCss.trim()
		? `<style>\n${extraCss}\n</style>\n`
		: "";
	const scriptBlock = extraJs.trim()
		? `\n<script>\n${extraJs}\n</script>`
		: "";

	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  *, *::before, *::after { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 20px;
    font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    line-height: 1.5;
    color: #0f172a;
    background: #ffffff;
  }
</style>
${styleBlock}</head>
<body>
${trimmed}${scriptBlock}
</body>
</html>`;
}

export function extractHtmlPreviewDocument(noteHtml: string): ExtractedHtmlPreview {
	if (!noteHtml || !noteHtml.trim()) {
		return { srcDoc: "", sourceKind: "empty", blockCount: 0 };
	}

	const htmlParts: string[] = [];
	const cssParts: string[] = [];
	const jsParts: string[] = [];
	let plainText = "";

	if (typeof DOMParser !== "undefined") {
		const doc = new DOMParser().parseFromString(noteHtml, "text/html");
		const codeBlocks = Array.from(doc.querySelectorAll("pre > code"));

		for (const codeEl of codeBlocks) {
			const classAttr = codeEl.getAttribute("class") ?? "";
			const langMatch = classAttr.match(/language-([\w-]+)/i);
			const lang = (langMatch?.[1] ?? "").toLowerCase();
			const content = (codeEl.textContent ?? "").trim();
			if (!content) {
				continue;
			}

			if (lang === "html" || lang === "xml") {
				htmlParts.push(content);
			}
			else if (lang === "css") {
				cssParts.push(content);
			}
			else if (lang === "js" || lang === "javascript") {
				jsParts.push(content);
			}
			else if (!lang && HTML_TAG_REGEX.test(content)) {
				htmlParts.push(content);
			}
		}

		plainText = (doc.body.textContent ?? "").trim();
	}
	else {
		plainText = stripTagsFallback(noteHtml).trim();
	}

	if (htmlParts.length > 0) {
		return {
			srcDoc: wrapDocument(htmlParts.join("\n\n"), cssParts.join("\n\n"), jsParts.join("\n\n")),
			sourceKind: "code-blocks",
			blockCount: htmlParts.length + cssParts.length + jsParts.length,
		};
	}

	if (plainText && HTML_TAG_REGEX.test(plainText)) {
		return {
			srcDoc: wrapDocument(plainText),
			sourceKind: "raw-html",
			blockCount: 1,
		};
	}

	return { srcDoc: "", sourceKind: "empty", blockCount: 0 };
}
