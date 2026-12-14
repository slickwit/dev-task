import { describe, expect, it } from "vitest";

import { extractHtmlPreviewDocument } from "@/features/editor/lib/html-preview";

describe("html-preview extraction", () => {
	it("extracts html, css, and js code blocks into a single runnable document", () => {
		const note = [
			"<p>Preview demo:</p>",
			"<pre><code class=\"language-html\">&lt;h1&gt;Hello&lt;/h1&gt;</code></pre>",
			"<pre><code class=\"language-css\">h1 { color: red; }</code></pre>",
			"<pre><code class=\"language-js\">console.log('hi');</code></pre>",
		].join("");

		const result = extractHtmlPreviewDocument(note);
		expect(result.sourceKind).toBe("code-blocks");
		expect(result.blockCount).toBe(3);
		expect(result.srcDoc).toContain("<h1>Hello</h1>");
		expect(result.srcDoc).toContain("h1 { color: red; }");
		expect(result.srcDoc).toContain("console.log('hi');");
	});

	it("preserves full doctype documents without double-wrapping", () => {
		const note = "<pre><code class=\"language-html\">&lt;!doctype html&gt;&lt;html&gt;&lt;head&gt;&lt;/head&gt;&lt;body&gt;&lt;main&gt;Ok&lt;/main&gt;&lt;/body&gt;&lt;/html&gt;</code></pre>";
		const result = extractHtmlPreviewDocument(note);
		expect(result.sourceKind).toBe("code-blocks");
		expect(result.srcDoc.match(/<!doctype html>/gi)).toHaveLength(1);
		expect(result.srcDoc).toContain("<main>Ok</main>");
	});

	it("falls back to raw HTML pasted in paragraphs when no code block exists", () => {
		const note = "<p>&lt;section&gt;&lt;p&gt;Raw snippet&lt;/p&gt;&lt;/section&gt;</p>";
		const result = extractHtmlPreviewDocument(note);
		expect(result.sourceKind).toBe("raw-html");
		expect(result.srcDoc).toContain("<section><p>Raw snippet</p></section>");
	});

	it("returns empty when note contains only regular prose", () => {
		const result = extractHtmlPreviewDocument("<p>Just a regular note without markup.</p>");
		expect(result.sourceKind).toBe("empty");
		expect(result.srcDoc).toBe("");
	});
});
