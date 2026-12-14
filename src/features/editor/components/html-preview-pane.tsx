import { Code2, Globe, Monitor, RefreshCw, ShieldAlert, ShieldCheck, Smartphone, Tablet, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { extractHtmlPreviewDocument } from "@/features/editor/lib/html-preview";
import { useEditorStore } from "@/features/editor/store/editor.store";
import { useFileStore } from "@/features/notes/store/file.store";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";

// ----------------------------------------------------------------------

type ViewportPreset = "full" | "tablet" | "mobile";

const STARTER_HTML_SNIPPET = `<div class="card">
  <h1>Hello DevTask~</h1>
  <p>Edit this HTML code block to see live updates.</p>
  <button>Click me</button>
</div>
<style>
  .card {
    max-width: 420px;
    padding: 20px;
    border-radius: 10px;
    border: 1px solid #e2e8f0;
    background: #f8fafc;
  }
  button {
    padding: 6px 14px;
    border-radius: 6px;
    border: 0;
    background: #2563eb;
    color: #fff;
    cursor: pointer;
  }
</style>`;

export default function HtmlPreviewPane() {
	const htmlPreviewOpen = useEditorStore(state => state.htmlPreviewOpen);
	const closeHtmlPreview = useEditorStore(state => state.closeHtmlPreview);
	const editor = useEditorStore(state => state.editor);
	const activeTabId = useFileStore(state => state.activeTabId);
	const files = useFileStore(state => state.files);
	const unlockedFileIds = useFileStore(state => state.unlockedFileIds);

	const activeFile = activeTabId
		? files.find(f => f.id === activeTabId) ?? null
		: null;
	const isLocked = Boolean(activeFile?.encrypted && !unlockedFileIds.includes(activeFile.id));
	const rawContent = activeFile && !isLocked
		? activeFile.content
		: "";

	const [debouncedContent, setDebouncedContent] = useState(rawContent);
	const [viewport, setViewport] = useState<ViewportPreset>("full");
	const [allowScripts, setAllowScripts] = useState(false);
	const [refreshKey, setRefreshKey] = useState(0);

	useEffect(() => {
		const timer = setTimeout(setDebouncedContent, 180, rawContent);
		return () => clearTimeout(timer);
	}, [rawContent]);

	const preview = useMemo(
		() => extractHtmlPreviewDocument(debouncedContent),
		[debouncedContent],
	);

	if (!htmlPreviewOpen) {
		return null;
	}

	const handleInsertStarterHtml = () => {
		if (!editor || editor.isDestroyed) {
			return;
		}
		editor
			.chain()
			.focus()
			.setCodeBlock({ language: "html" })
			.insertContent(STARTER_HTML_SNIPPET)
			.run();
	};

	const frameWidthClass = viewport === "mobile"
		? "w-[375px] max-w-full"
		: viewport === "tablet"
			? "w-[768px] max-w-full"
			: "w-full";

	return (
		<div className="flex min-w-0 flex-1 flex-col border-l border-border bg-background/70">
			<div className="flex flex-shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/30 px-2.5 py-1.5">
				<div className="flex min-w-0 items-center gap-1.5">
					<Globe className="size-3.5 flex-shrink-0 text-primary" />
					<span className="truncate text-xs font-medium text-foreground">HTML Preview</span>
					{preview.sourceKind !== "empty" && (
						<span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">
							{preview.sourceKind === "code-blocks"
								? `${preview.blockCount} block${preview.blockCount > 1
									? "s"
									: ""}`
								: "Raw HTML"}
						</span>
					)}
				</div>

				<div className="flex flex-shrink-0 items-center gap-1">
					<div className="flex items-center rounded border bg-background/70 p-0.5">
						<button
							type="button"
							onClick={() => setViewport("full")}
							className={cn(
								"rounded px-1.5 py-0.5 text-muted-foreground transition-colors hover:text-foreground",
								viewport === "full" && "bg-primary/15 text-primary",
							)}
							title="Full width"
							aria-label="Full width preview"
						>
							<Monitor className="size-3" />
						</button>
						<button
							type="button"
							onClick={() => setViewport("tablet")}
							className={cn(
								"rounded px-1.5 py-0.5 text-muted-foreground transition-colors hover:text-foreground",
								viewport === "tablet" && "bg-primary/15 text-primary",
							)}
							title="Tablet (768px)"
							aria-label="Tablet width preview"
						>
							<Tablet className="size-3" />
						</button>
						<button
							type="button"
							onClick={() => setViewport("mobile")}
							className={cn(
								"rounded px-1.5 py-0.5 text-muted-foreground transition-colors hover:text-foreground",
								viewport === "mobile" && "bg-primary/15 text-primary",
							)}
							title="Mobile (375px)"
							aria-label="Mobile width preview"
						>
							<Smartphone className="size-3" />
						</button>
					</div>

					<Button
						type="button"
						size="sm"
						variant={allowScripts ? "secondary" : "ghost"}
						className={cn(
							"h-6 gap-1 px-1.5 text-[11px]",
							allowScripts ? "text-amber-500" : "text-muted-foreground",
						)}
						onClick={() => {
							setAllowScripts(prev => !prev);
							setRefreshKey(k => k + 1);
						}}
						title={allowScripts
							? "JavaScript enabled inside sandboxed preview (click to disable)"
							: "JavaScript blocked in preview (click to allow sandboxed scripts)"}
					>
						{allowScripts
							? <ShieldAlert className="size-3" />
							: <ShieldCheck className="size-3" />}
						<span>JS</span>
					</Button>

					<Button
						type="button"
						size="icon"
						variant="ghost"
						className="size-6 [&_svg]:size-3"
						onClick={() => setRefreshKey(k => k + 1)}
						title="Reload HTML Preview"
						aria-label="Reload HTML Preview"
					>
						<RefreshCw />
					</Button>

					<Button
						type="button"
						size="icon"
						variant="ghost"
						className="size-6 [&_svg]:size-3.5"
						onClick={closeHtmlPreview}
						title="Close HTML Preview"
						aria-label="Close HTML Preview"
					>
						<X />
					</Button>
				</div>
			</div>

			<div className="flex min-h-0 flex-1 justify-center overflow-auto bg-muted/20 p-2">
				{preview.sourceKind === "empty"
					? (
							<div className="flex max-w-xs flex-col items-center justify-center gap-2.5 text-center text-muted-foreground">
								<Code2 className="size-8 opacity-40" />
								<div className="space-y-1">
									<p className="text-xs font-medium text-foreground">No HTML found in this note</p>
									<p className="text-[11px]">
										Add an <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px]">html</code> code block (and optional <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px]">css</code> / <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px]">js</code> blocks) or paste raw HTML to preview live.
									</p>
								</div>
								<Button
									type="button"
									size="sm"
									variant="outline"
									className="h-7 text-xs"
									onClick={handleInsertStarterHtml}
									disabled={!editor || isLocked}
								>
									Insert Starter HTML Block
								</Button>
							</div>
						)
					: (
							<iframe
								key={`${activeTabId ?? "none"}-${refreshKey}-${allowScripts ? "js" : "nojs"}`}
								title="HTML Live Preview"
								sandbox={allowScripts ? "allow-scripts" : ""}
								srcDoc={preview.srcDoc}
								className={cn(
									"h-full rounded-md border border-border bg-white shadow-xs transition-[width] duration-150",
									frameWidthClass,
								)}
							/>
						)}
			</div>
		</div>
	);
}
