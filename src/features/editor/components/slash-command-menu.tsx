import type { Editor } from "@tiptap/core";

import {
	Bug,
	Calendar,
	CodeSquare,
	Fingerprint,
	GitPullRequest,
	Globe,
	Heading1,
	Heading2,
	Heading3,
	List,
	ListOrdered,
	ListTodo,
	Quote,
	SeparatorHorizontal,
	Sparkles,
	Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { SlashCommandItem, SlashIconName, SlashTriggerMatch } from "@/features/editor/lib/slash-commands";

import { detectSlashTrigger, filterSlashCommands } from "@/features/editor/lib/slash-commands";
import { cn } from "@/shared/lib/utils";

// ----------------------------------------------------------------------

const MENU_WIDTH = 280;
const MENU_MAX_HEIGHT = 300;

function SlashIcon({ name }: { name: SlashIconName }) {
	const cls = "size-3.5 text-primary";
	switch (name) {
		case "code":
			return <CodeSquare className={cls} />;
		case "check":
			return <ListTodo className={cls} />;
		case "h1":
			return <Heading1 className={cls} />;
		case "h2":
			return <Heading2 className={cls} />;
		case "h3":
			return <Heading3 className={cls} />;
		case "ul":
			return <List className={cls} />;
		case "ol":
			return <ListOrdered className={cls} />;
		case "quote":
			return <Quote className={cls} />;
		case "hr":
			return <SeparatorHorizontal className={cls} />;
		case "date":
			return <Calendar className={cls} />;
		case "uuid":
			return <Fingerprint className={cls} />;
		case "standup":
			return <Sparkles className={cls} />;
		case "bug":
			return <Bug className={cls} />;
		case "pr":
			return <GitPullRequest className={cls} />;
		case "meeting":
			return <Users className={cls} />;
		case "api":
			return <Globe className={cls} />;
	}
}

export default function SlashCommandMenu({ editor }: { editor: Editor }) {
	const [trigger, setTrigger] = useState<SlashTriggerMatch | null>(null);
	const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
	const [selectedIndex, setSelectedIndex] = useState(0);
	const dismissedAtFromRef = useRef<number | null>(null);
	const listRef = useRef<HTMLDivElement | null>(null);

	const items = useMemo(
		() => (trigger
			? filterSlashCommands(trigger.query)
			: []),
		[trigger],
	);

	const executeItem = useCallback((item: SlashCommandItem) => {
		if (!trigger) {
			return;
		}
		item.run(editor, { from: trigger.from, to: trigger.to });
		setTrigger(null);
		setPosition(null);
		dismissedAtFromRef.current = null;
	}, [editor, trigger]);

	useEffect(() => {
		const syncTrigger = () => {
			const next = detectSlashTrigger(editor);
			if (!next) {
				setTrigger(null);
				setPosition(null);
				dismissedAtFromRef.current = null;
				return;
			}
			if (dismissedAtFromRef.current === next.from) {
				return;
			}
			try {
				const coords = editor.view.coordsAtPos(next.from);
				const viewportW = window.innerWidth;
				const viewportH = window.innerHeight;
				const left = Math.max(12, Math.min(coords.left, viewportW - MENU_WIDTH - 12));
				const fitsBelow = coords.bottom + MENU_MAX_HEIGHT + 12 < viewportH;
				const top = fitsBelow
					? coords.bottom + 6
					: Math.max(12, coords.top - MENU_MAX_HEIGHT - 6);
				setPosition({ top, left });
				setTrigger(next);
			}
			catch {
				setTrigger(null);
				setPosition(null);
			}
		};

		const handleBlur = () => {
			// Delay slightly so mouse clicks on menu items fire before blur hides the menu
			setTimeout(() => {
				if (!editor.isFocused) {
					setTrigger(null);
					setPosition(null);
				}
			}, 120);
		};

		editor.on("selectionUpdate", syncTrigger);
		editor.on("update", syncTrigger);
		editor.on("blur", handleBlur);
		return () => {
			editor.off("selectionUpdate", syncTrigger);
			editor.off("update", syncTrigger);
			editor.off("blur", handleBlur);
		};
	}, [editor]);

	useEffect(() => {
		setSelectedIndex(0);
	}, [trigger?.query]);

	useEffect(() => {
		const activeEl = listRef.current?.querySelector<HTMLElement>(`[data-slash-index="${selectedIndex}"]`);
		activeEl?.scrollIntoView({ block: "nearest" });
	}, [selectedIndex]);

	// Capture keyboard navigation while the slash menu is visible
	useEffect(() => {
		if (!trigger || items.length === 0) {
			return;
		}
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "ArrowDown") {
				event.preventDefault();
				event.stopPropagation();
				setSelectedIndex(prev => (prev + 1) % items.length);
			}
			else if (event.key === "ArrowUp") {
				event.preventDefault();
				event.stopPropagation();
				setSelectedIndex(prev => (prev - 1 + items.length) % items.length);
			}
			else if (event.key === "Enter" || event.key === "Tab") {
				event.preventDefault();
				event.stopPropagation();
				const item = items[selectedIndex];
				if (item) {
					executeItem(item);
				}
			}
			else if (event.key === "Escape") {
				event.preventDefault();
				event.stopPropagation();
				dismissedAtFromRef.current = trigger.from;
				setTrigger(null);
				setPosition(null);
			}
		};

		window.addEventListener("keydown", handleKeyDown, true);
		return () => window.removeEventListener("keydown", handleKeyDown, true);
	}, [
		trigger,
		items,
		selectedIndex,
		executeItem,
	]);

	if (!trigger || !position || items.length === 0) {
		return null;
	}

	return (
		<div
			ref={listRef}
			role="listbox"
			aria-label="Slash commands"
			style={{
				top: `${position.top}px`,
				left: `${position.left}px`,
				width: `${MENU_WIDTH}px`,
				maxHeight: `${MENU_MAX_HEIGHT}px`,
			}}
			className="fixed z-50 overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-xl animate-in fade-in-0 zoom-in-95 duration-100"
		>
			{items.map((item, idx) => {
				const showCategoryHeader = idx === 0 || items[idx - 1].category !== item.category;
				const isSelected = idx === selectedIndex;
				return (
					<div key={item.id}>
						{showCategoryHeader && (
							<div className="px-2 pt-1.5 pb-0.5 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
								{item.category}
							</div>
						)}
						<button
							type="button"
							role="option"
							aria-selected={isSelected}
							data-slash-index={idx}
							onMouseEnter={() => setSelectedIndex(idx)}
							onMouseDown={(e) => {
								// Prevent editor blur so click executes immediately
								e.preventDefault();
								executeItem(item);
							}}
							className={cn(
								"flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors",
								isSelected ? "bg-accent text-accent-foreground" : "hover:bg-accent/50",
							)}
						>
							<div className="flex size-6 flex-shrink-0 items-center justify-center rounded border bg-background/80">
								<SlashIcon name={item.icon} />
							</div>
							<div className="min-w-0 flex-1">
								<p className="truncate text-xs font-medium text-foreground">
									{item.title}
								</p>
								<p className="truncate text-[11px] text-muted-foreground">
									{item.description}
								</p>
							</div>
						</button>
					</div>
				);
			})}
		</div>
	);
}
