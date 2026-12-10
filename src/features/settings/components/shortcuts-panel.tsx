import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Check, Keyboard, RotateCcw, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";

import type { ExportImportFeedback } from "@/features/notes/lib/export-import";
import type { ShortcutActionId, ShortcutCategory, TShortcutMap } from "@/features/settings/lib/shortcuts";

import {
	createShortcutFormSchema,
	DEFAULT_SHORTCUTS,
	displayShortcut,
	getPlatformGlobalWarning,
	SHORTCUT_DEFINITIONS,
	shortcutFromKeyboardEvent,
} from "@/features/settings/lib/shortcuts";
import { useSettingStore } from "@/features/settings/store/setting.store";
import { isMacPlatform } from "@/shared/lib/tauri";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

// ----------------------------------------------------------------------

const CATEGORY_META: Array<{ id: ShortcutCategory; title: string; description: string }> = [
	{
		id: "global",
		title: "Global (System-Wide)",
		description: "Work anywhere on your desktop, even when DevTask~ is unfocused or minimized.",
	},
	{
		id: "files",
		title: "Files & Tabs",
		description: "Create, save, close, import, and export notes.",
	},
	{
		id: "editor",
		title: "Editor & Search",
		description: "Search and replace text inside the active note.",
	},
	{
		id: "workspace",
		title: "Workspace & Tools",
		description: "Quick navigation, pinning, tags, encryption, and sidebar.",
	},
];

interface ShortcutsPanelProps {
	onNotify: (feedback: ExportImportFeedback) => void;
	onDirtyChange?: (dirty: boolean) => void;
	onRecordingChange?: (recording: boolean) => void;
	saveHandlerRef?: React.MutableRefObject<(() => Promise<boolean>) | null>;
}

export default function ShortcutsPanel({
	onNotify,
	onDirtyChange,
	onRecordingChange,
	saveHandlerRef,
}: ShortcutsPanelProps) {
	const storedShortcuts = useSettingStore(state => state.shortcuts);
	const updateShortcuts = useSettingStore(state => state.updateShortcuts);

	const [searchQuery, setSearchQuery] = useState("");
	const [recordingId, setRecordingId] = useState<ShortcutActionId | null>(null);
	const [wiggleNonce, setWiggleNonce] = useState(0);
	const [saving, setSaving] = useState(false);

	const fieldRefs = useRef<Partial<Record<ShortcutActionId, HTMLButtonElement | null>>>({});

	const mac = isMacPlatform();
	const schema = useMemo(() => createShortcutFormSchema(mac), [mac]);

	const {
		watch,
		setValue,
		reset,
		setError,
		clearErrors,
		handleSubmit,
		formState: { errors, isDirty },
	} = useForm<TShortcutMap>({
		resolver: zodResolver(schema),
		defaultValues: storedShortcuts,
		mode: "onChange",
	});

	// Sync form when store hydrates or changes externally
	useEffect(() => {
		reset(storedShortcuts);
	}, [storedShortcuts, reset]);

	useEffect(() => {
		onDirtyChange?.(isDirty);
	}, [isDirty, onDirtyChange]);

	useEffect(() => {
		onRecordingChange?.(recordingId !== null);
	}, [recordingId, onRecordingChange]);

	const values = watch();

	// Listen for keystrokes while recording a shortcut
	useEffect(() => {
		if (!recordingId) {
			return;
		}
		const targetDef = SHORTCUT_DEFINITIONS.find(d => d.id === recordingId);
		const isGlobal = Boolean(targetDef?.isGlobal);

		const handleKeyDown = (event: KeyboardEvent) => {
			event.preventDefault();
			event.stopPropagation();

			if (event.key === "Escape") {
				setRecordingId(null);
				return;
			}

			if (event.key === "Backspace" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
				setValue(recordingId, "", { shouldDirty: true, shouldValidate: true });
				setRecordingId(null);
				return;
			}

			const combo = shortcutFromKeyboardEvent(event, isGlobal);
			if (!combo) {
				return;
			}

			setValue(recordingId, combo, { shouldDirty: true, shouldValidate: true });
			setRecordingId(null);
		};

		window.addEventListener("keydown", handleKeyDown, true);
		return () => window.removeEventListener("keydown", handleKeyDown, true);
	}, [recordingId, setValue]);

	const filteredCategories = useMemo(() => {
		const q = searchQuery.trim().toLowerCase();
		return CATEGORY_META.map(cat => ({
			...cat,
			items: SHORTCUT_DEFINITIONS.filter((def) => {
				if (def.category !== cat.id) {
					return false;
				}
				if (!q) {
					return true;
				}
				const currentVal = displayShortcut(values[def.id] ?? "").toLowerCase();
				return (
					def.label.toLowerCase().includes(q)
					|| def.description.toLowerCase().includes(q)
					|| currentVal.includes(q)
				);
			}),
		})).filter(cat => cat.items.length > 0);
	}, [searchQuery, values]);

	const focusTopErrorField = (errorMap: Partial<Record<ShortcutActionId, unknown>>) => {
		setWiggleNonce(n => n + 1);
		// Clear search filter if the top error is currently hidden so the user can see and fix it
		const firstInvalid = SHORTCUT_DEFINITIONS.find(def => Boolean(errorMap[def.id]));
		if (!firstInvalid) {
			return;
		}
		if (searchQuery.trim()) {
			setSearchQuery("");
		}
		requestAnimationFrame(() => {
			const el = fieldRefs.current[firstInvalid.id];
			if (el) {
				el.scrollIntoView({ behavior: "smooth", block: "center" });
				el.focus();
			}
		});
	};

	const onValidSubmit = async (data: TShortcutMap): Promise<boolean> => {
		setSaving(true);
		const result = await updateShortcuts(data);
		setSaving(false);

		if (!result.ok) {
			const msg = result.error ?? "Failed to register global shortcut.";
			const targetField: ShortcutActionId = msg.toLowerCase().includes("voice")
				? "globalVoiceDictation"
				: "globalToggleApp";
			setError(targetField, { type: "manual", message: msg });
			focusTopErrorField({ [targetField]: true });
			onNotify({ ok: false, message: msg });
			return false;
		}

		clearErrors();
		reset(data);
		onNotify({ ok: true, message: "Shortcuts saved and applied." });
		return true;
	};

	const onInvalidSubmit = (formErrors: Partial<Record<ShortcutActionId, unknown>>) => {
		focusTopErrorField(formErrors);
	};

	useEffect(() => {
		if (!saveHandlerRef) {
			return;
		}
		saveHandlerRef.current = async () => {
			let saved = false;
			await handleSubmit(
				async (data) => {
					saved = await onValidSubmit(data);
				},
				(formErrors) => {
					saved = false;
					onInvalidSubmit(formErrors);
				},
			)();
			return saved;
		};
		return () => {
			saveHandlerRef.current = null;
		};
	});

	const handleResetAllDefaults = () => {
		setRecordingId(null);
		for (const def of SHORTCUT_DEFINITIONS) {
			setValue(def.id, DEFAULT_SHORTCUTS[def.id], { shouldDirty: true, shouldValidate: true });
		}
	};

	const errorCount = Object.keys(errors).length;

	return (
		<form
			onSubmit={e => void handleSubmit(onValidSubmit, onInvalidSubmit)(e)}
			className="flex h-full min-h-0 flex-col"
		>
			{/* Search Bar */}
			<div className="mb-3 flex flex-shrink-0 items-center gap-2">
				<div className="relative flex-1">
					<Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
					<Input
						value={searchQuery}
						onChange={e => setSearchQuery(e.target.value)}
						placeholder="Search shortcuts by action or key..."
						className="h-8 pl-8 text-xs"
					/>
					{searchQuery && (
						<button
							type="button"
							onClick={() => setSearchQuery("")}
							className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
							aria-label="Clear search"
						>
							<X className="size-3.5" />
						</button>
					)}
				</div>
				<Button
					type="button"
					variant="outline"
					size="sm"
					className="h-8 text-xs"
					onClick={handleResetAllDefaults}
				>
					<RotateCcw className="size-3" />
					Reset Defaults
				</Button>
			</div>

			{/* Scrollable Shortcut Groups */}
			<div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1 pb-2">
				{filteredCategories.length === 0 && (
					<div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-muted-foreground">
						<Keyboard className="size-7 opacity-40" />
						<p className="text-xs">No shortcuts match &ldquo;{searchQuery}&rdquo;.</p>
					</div>
				)}

				{filteredCategories.map(category => (
					<section key={category.id} className="space-y-2">
						<div>
							<h3 className="text-xs font-semibold text-foreground">{category.title}</h3>
							<p className="text-[11px] text-muted-foreground">{category.description}</p>
						</div>

						<div className="space-y-1.5">
							{category.items.map((def) => {
								const rawVal = values[def.id] ?? "";
								const isRecording = recordingId === def.id;
								const fieldError = errors[def.id]?.message;
								const globalWarning = !fieldError && def.isGlobal
									? getPlatformGlobalWarning(rawVal, mac)
									: null;
								const isCustom = rawVal !== def.defaultCombo;

								return (
									<div
										key={def.id}
										className={cn(
											"rounded-md border px-3 py-2 transition-colors",
											fieldError
												? "border-destructive/60 bg-destructive/5"
												: globalWarning
													? "border-amber-500/40 bg-amber-500/5"
													: "bg-muted/15 hover:bg-muted/25",
										)}
									>
										<div className="flex items-center justify-between gap-3">
											<div className="min-w-0">
												<p className="truncate text-xs font-medium text-foreground">
													{def.label}
												</p>
												<p className="truncate text-[11px] text-muted-foreground">
													{def.description}
												</p>
											</div>

											<div className="flex flex-shrink-0 items-center gap-1">
												<button
													key={fieldError
														? `${def.id}-${wiggleNonce}`
														: def.id}
													ref={(el) => {
														fieldRefs.current[def.id] = el;
													}}
													type="button"
													onClick={() => setRecordingId(isRecording ? null : def.id)}
													className={cn(
														"min-w-[126px] rounded-md border px-2.5 py-1 text-center font-mono text-[11px] transition-all focus:outline-none focus:ring-2",
														isRecording
															? "border-primary bg-primary/15 text-primary ring-2 ring-primary/30"
															: fieldError
																? "animate-shortcut-wiggle border-destructive bg-destructive/10 text-destructive ring-destructive/30 focus:ring-destructive/40"
																: rawVal
																	? "border-border bg-background text-foreground hover:border-primary/60 focus:ring-primary/30"
																	: "border-dashed border-border/80 bg-transparent text-muted-foreground hover:border-primary/50",
													)}
													title={isRecording ? "Press keys to bind (Esc to cancel)" : "Click to record a new shortcut"}
												>
													{isRecording
														? "Press keys..."
														: rawVal
															? displayShortcut(rawVal)
															: "Disabled"}
												</button>

												{rawVal && (
													<button
														type="button"
														onClick={() => {
															if (isRecording) {
																setRecordingId(null);
															}
															setValue(def.id, "", { shouldDirty: true, shouldValidate: true });
														}}
														className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
														title="Clear / disable shortcut"
														aria-label={`Disable ${def.label} shortcut`}
													>
														<X className="size-3" />
													</button>
												)}

												{isCustom && (
													<button
														type="button"
														onClick={() => {
															if (isRecording) {
																setRecordingId(null);
															}
															setValue(def.id, def.defaultCombo, { shouldDirty: true, shouldValidate: true });
														}}
														className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
														title={`Reset to default (${displayShortcut(def.defaultCombo)})`}
														aria-label={`Reset ${def.label} to default`}
													>
														<RotateCcw className="size-3" />
													</button>
												)}
											</div>
										</div>

										{fieldError && (
											<p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-destructive">
												<AlertTriangle className="size-3 flex-shrink-0" />
												<span>{fieldError}</span>
											</p>
										)}

										{globalWarning && (
											<p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
												<AlertTriangle className="size-3 flex-shrink-0" />
												<span>{globalWarning}</span>
											</p>
										)}
									</div>
								);
							})}
						</div>
					</section>
				))}
			</div>

			{/* Sticky Save Bar */}
			<div className="mt-2 flex flex-shrink-0 items-center justify-between gap-2 border-t pt-3">
				<div className="text-[11px]">
					{errorCount > 0
						? (
								<span className="font-medium text-destructive">
									{errorCount} shortcut {errorCount === 1
										? "conflict"
										: "conflicts"} — fix before saving
								</span>
							)
						: isDirty
							? <span className="text-muted-foreground">You have unsaved shortcut changes.</span>
							: <span className="text-muted-foreground">Click any shortcut to record a new key combo.</span>}
				</div>
				<div className="flex items-center gap-2">
					{isDirty && (
						<Button
							type="button"
							variant="ghost"
							size="sm"
							className="h-7 text-xs"
							onClick={() => {
								setRecordingId(null);
								reset(storedShortcuts);
							}}
						>
							Discard
						</Button>
					)}
					<Button
						type="submit"
						size="sm"
						className="h-7 text-xs"
						disabled={!isDirty || saving}
					>
						<Check className="size-3.5" />
						{saving ? "Saving..." : "Save Shortcuts"}
					</Button>
				</div>
			</div>
		</form>
	);
}
