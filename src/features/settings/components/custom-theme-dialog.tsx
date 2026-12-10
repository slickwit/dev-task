import { Check, Download, Palette, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import type { ExportImportFeedback } from "@/features/notes/lib/export-import";
import type { TCustomTheme } from "@/features/settings/lib/custom-theme";

import {
	exportCustomThemesToFile,
	generateCustomThemeVars,
	hexColorSchema,
	pickAndParseCustomThemesFile,
} from "@/features/settings/lib/custom-theme";
import { useSettingStore } from "@/features/settings/store/setting.store";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";

// ----------------------------------------------------------------------

interface CustomThemeDialogProps {
	open: boolean;
	onClose: () => void;
	onNotify: (feedback: ExportImportFeedback) => void;
}

const DEFAULT_DRAFT = {
	name: "",
	primary: "#3b82f6",
	lightBackground: "#f8fafc",
	darkBackground: "#141720",
};

export default function CustomThemeDialog({
	open,
	onClose,
	onNotify,
}: CustomThemeDialogProps) {
	const customThemes = useSettingStore(state => state.customThemes);
	const activeCustomThemeId = useSettingStore(state => state.activeCustomThemeId);
	const saveCustomTheme = useSettingStore(state => state.saveCustomTheme);
	const selectCustomTheme = useSettingStore(state => state.selectCustomTheme);
	const deleteCustomTheme = useSettingStore(state => state.deleteCustomTheme);
	const importCustomThemes = useSettingStore(state => state.importCustomThemes);

	const [editingId, setEditingId] = useState<string | null>(null);
	const [name, setName] = useState(DEFAULT_DRAFT.name);
	const [primary, setPrimary] = useState(DEFAULT_DRAFT.primary);
	const [lightBackground, setLightBackground] = useState(DEFAULT_DRAFT.lightBackground);
	const [darkBackground, setDarkBackground] = useState(DEFAULT_DRAFT.darkBackground);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!open) {
			return;
		}
		setEditingId(null);
		setName(DEFAULT_DRAFT.name);
		setPrimary(DEFAULT_DRAFT.primary);
		setLightBackground(DEFAULT_DRAFT.lightBackground);
		setDarkBackground(DEFAULT_DRAFT.darkBackground);
		setError(null);
	}, [open]);

	const previewTheme = useMemo<TCustomTheme>(() => ({
		id: editingId ?? "preview",
		name: name.trim() || "Preview",
		primary: hexColorSchema.safeParse(primary).success
			? primary
			: DEFAULT_DRAFT.primary,
		lightBackground: hexColorSchema.safeParse(lightBackground).success
			? lightBackground
			: DEFAULT_DRAFT.lightBackground,
		darkBackground: hexColorSchema.safeParse(darkBackground).success
			? darkBackground
			: DEFAULT_DRAFT.darkBackground,
	}), [
		editingId,
		name,
		primary,
		lightBackground,
		darkBackground,
	]);

	const lightPreviewVars = useMemo(() => generateCustomThemeVars(previewTheme, false), [previewTheme]);
	const darkPreviewVars = useMemo(() => generateCustomThemeVars(previewTheme, true), [previewTheme]);

	const resetDraft = () => {
		setEditingId(null);
		setName(DEFAULT_DRAFT.name);
		setPrimary(DEFAULT_DRAFT.primary);
		setLightBackground(DEFAULT_DRAFT.lightBackground);
		setDarkBackground(DEFAULT_DRAFT.darkBackground);
		setError(null);
	};

	const startEditing = (theme: TCustomTheme) => {
		setEditingId(theme.id);
		setName(theme.name);
		setPrimary(theme.primary);
		setLightBackground(theme.lightBackground);
		setDarkBackground(theme.darkBackground);
		setError(null);
	};

	const handleSubmit = async (event: React.FormEvent) => {
		event.preventDefault();
		const trimmedName = name.trim();
		if (!trimmedName) {
			setError("Please enter a theme name.");
			return;
		}
		if (!hexColorSchema.safeParse(primary).success
			|| !hexColorSchema.safeParse(lightBackground).success
			|| !hexColorSchema.safeParse(darkBackground).success) {
			setError("All colors must be valid 6-digit hex values (e.g. #3b82f6).");
			return;
		}

		setError(null);
		const saved = await saveCustomTheme({
			id: editingId ?? undefined,
			name: trimmedName,
			primary,
			lightBackground,
			darkBackground,
		}, true);

		onNotify({
			ok: true,
			message: editingId
				? `Updated theme "${saved.name}"`
				: `Created & applied theme "${saved.name}"`,
		});
		resetDraft();
	};

	const handleImport = async () => {
		const res = await pickAndParseCustomThemesFile();
		if (!res.ok) {
			onNotify(res);
			return;
		}
		const added = await importCustomThemes(res.themes, true);
		onNotify({
			ok: true,
			message: added.length === 1
				? `Imported theme "${added[0].name}"`
				: `Imported ${added.length} custom themes`,
		});
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(isOpen) => {
				if (!isOpen) {
					onClose();
				}
			}}
		>
			<DialogContent className="overflow-hidden sm:max-w-[520px]">
				<DialogHeader>
					<div className="flex items-center gap-2.5">
						<div className="flex size-9 flex-shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
							<Palette className="size-4" />
						</div>
						<div className="min-w-0">
							<DialogTitle className="text-base">Custom Themes</DialogTitle>
							<DialogDescription className="text-xs">
								Pick 3 colors — contrast, elevation, and light/dark surfaces are generated automatically.
							</DialogDescription>
						</div>
					</div>
				</DialogHeader>

				<form onSubmit={e => void handleSubmit(e)} className="space-y-3">
					<div className="space-y-1.5">
						<label className="text-xs font-medium text-foreground">
							{editingId ? "Edit Theme Name" : "New Theme Name"}
						</label>
						<Input
							value={name}
							onChange={(e) => {
								setName(e.target.value);
								if (error) {
									setError(null);
								}
							}}
							maxLength={32}
							placeholder="e.g. Nord Frost, Gruvbox Warm, Cyber Mint"
							className="h-8 text-xs"
						/>
					</div>

					<div className="grid grid-cols-3 gap-2">
						<ColorField
							label="Primary Accent"
							value={primary}
							onChange={setPrimary}
						/>
						<ColorField
							label="Light Surface"
							value={lightBackground}
							onChange={setLightBackground}
						/>
						<ColorField
							label="Dark Surface"
							value={darkBackground}
							onChange={setDarkBackground}
						/>
					</div>

					{/* Live Light & Dark Preview */}
					<div className="grid grid-cols-2 gap-2">
						<ThemeMiniPreview label="Light Preview" vars={lightPreviewVars} />
						<ThemeMiniPreview label="Dark Preview" vars={darkPreviewVars} />
					</div>

					{error && (
						<p className="text-xs font-medium text-destructive">{error}</p>
					)}

					<div className="flex items-center justify-end gap-2">
						{editingId && (
							<Button type="button" variant="ghost" size="sm" onClick={resetDraft}>
								Cancel Edit
							</Button>
						)}
						<Button type="submit" size="sm">
							<Plus className="size-3.5" />
							{editingId ? "Update & Apply" : "Save & Apply"}
						</Button>
					</div>
				</form>

				{/* Saved Custom Themes */}
				<div className="space-y-2 border-t pt-3">
					<div className="flex items-center justify-between gap-2">
						<span className="text-xs font-semibold text-foreground">
							Your Themes ({customThemes.length})
						</span>
						<div className="flex items-center gap-1.5">
							<Button
								type="button"
								variant="outline"
								size="sm"
								className="h-7 px-2 text-xs"
								onClick={() => void handleImport()}
							>
								<Upload className="size-3" />
								Import .json
							</Button>
							{customThemes.length > 0 && (
								<Button
									type="button"
									variant="outline"
									size="sm"
									className="h-7 px-2 text-xs"
									onClick={async () => {
										onNotify(await exportCustomThemesToFile(customThemes));
									}}
								>
									<Download className="size-3" />
									Export All
								</Button>
							)}
						</div>
					</div>

					{customThemes.length === 0
						? (
								<p className="rounded-md border border-dashed py-4 text-center text-xs text-muted-foreground">
									No custom themes yet. Create one above or import a `.json` theme file.
								</p>
							)
						: (
								<div className="max-h-36 space-y-1 overflow-y-auto pr-0.5">
									{customThemes.map((theme) => {
										const isActive = activeCustomThemeId === theme.id;
										return (
											<div
												key={theme.id}
												className={cn(
													"flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs",
													isActive ? "border-primary/60 bg-primary/5" : "bg-muted/15",
												)}
											>
												<button
													type="button"
													onClick={() => void selectCustomTheme(theme.id)}
													className="flex min-w-0 flex-1 items-center gap-2 text-left"
												>
													<span
														className="size-3 flex-shrink-0 rounded-full border border-black/15"
														style={{ backgroundColor: theme.primary }}
													/>
													<span className="truncate font-medium text-foreground">
														{theme.name}
													</span>
													{isActive && (
														<span className="inline-flex flex-shrink-0 items-center gap-0.5 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">
															<Check className="size-2.5" />
															Active
														</span>
													)}
												</button>
												<div className="flex flex-shrink-0 items-center gap-0.5">
													<Button
														type="button"
														variant="ghost"
														size="icon"
														className="size-6 [&_svg]:size-3.5"
														title="Edit theme"
														aria-label={`Edit ${theme.name}`}
														onClick={() => startEditing(theme)}
													>
														<Pencil />
													</Button>
													<Button
														type="button"
														variant="ghost"
														size="icon"
														className="size-6 [&_svg]:size-3.5"
														title="Export theme (.json)"
														aria-label={`Export ${theme.name}`}
														onClick={async () => {
															onNotify(await exportCustomThemesToFile([theme]));
														}}
													>
														<Download />
													</Button>
													<Button
														type="button"
														variant="ghost"
														size="icon"
														className="size-6 text-muted-foreground hover:text-destructive [&_svg]:size-3.5"
														title="Delete theme"
														aria-label={`Delete ${theme.name}`}
														onClick={async () => {
															await deleteCustomTheme(theme.id);
															if (editingId === theme.id) {
																resetDraft();
															}
															onNotify({ ok: true, message: `Deleted theme "${theme.name}"` });
														}}
													>
														<Trash2 />
													</Button>
												</div>
											</div>
										);
									})}
								</div>
							)}
				</div>
			</DialogContent>
		</Dialog>
	);
}

function ColorField({
	label,
	value,
	onChange,
}: {
	label: string;
	value: string;
	onChange: (next: string) => void;
}) {
	const safeColor = hexColorSchema.safeParse(value).success
		? value
		: "#3b82f6";
	return (
		<div className="space-y-1">
			<span className="block text-[11px] font-medium text-muted-foreground">{label}</span>
			<div className="flex items-center gap-1.5 rounded-md border bg-background px-1.5 py-1">
				<input
					type="color"
					value={safeColor}
					onChange={e => onChange(e.target.value)}
					className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
					aria-label={label}
				/>
				<input
					type="text"
					value={value}
					onChange={e => onChange(e.target.value)}
					maxLength={7}
					className="w-full min-w-0 bg-transparent font-mono text-[11px] text-foreground focus:outline-none"
					aria-label={`${label} hex value`}
				/>
			</div>
		</div>
	);
}

function ThemeMiniPreview({
	label,
	vars,
}: {
	label: string;
	vars: Record<string, string>;
}) {
	return (
		<div
			className="overflow-hidden rounded-md border text-[10px]"
			style={{
				borderColor: `hsl(${vars["--border"]})`,
				backgroundColor: `hsl(${vars["--background"]})`,
				color: `hsl(${vars["--foreground"]})`,
			}}
		>
			<div
				className="flex items-center justify-between border-b px-2 py-1"
				style={{ borderColor: `hsl(${vars["--border"]})` }}
			>
				<span className="font-semibold" style={{ color: `hsl(${vars["--primary"]})` }}>
					DevTask~
				</span>
				<span style={{ color: `hsl(${vars["--muted-foreground"]})` }}>{label}</span>
			</div>
			<div className="flex h-14">
				<div
					className="w-16 space-y-1 border-r p-1.5"
					style={{
						backgroundColor: `hsl(${vars["--sidebar-background"]})`,
						borderColor: `hsl(${vars["--sidebar-border"]})`,
					}}
				>
					<div
						className="h-2 rounded-xs"
						style={{ backgroundColor: `hsl(${vars["--sidebar-accent"]})` }}
					/>
					<div
						className="h-2 w-10 rounded-xs opacity-60"
						style={{ backgroundColor: `hsl(${vars["--muted-foreground"]})` }}
					/>
				</div>
				<div className="flex flex-1 flex-col justify-between p-1.5">
					<div className="space-y-1">
						<div
							className="h-2 w-20 rounded-xs"
							style={{ backgroundColor: `hsl(${vars["--foreground"]})` }}
						/>
						<div
							className="h-1.5 w-14 rounded-xs"
							style={{ backgroundColor: `hsl(${vars["--muted-foreground"]})` }}
						/>
					</div>
					<span
						className="inline-flex w-fit items-center rounded px-1.5 py-0.5 text-[9px] font-medium"
						style={{
							backgroundColor: `hsl(${vars["--primary"]})`,
							color: `hsl(${vars["--primary-foreground"]})`,
						}}
					>
						Primary
					</span>
				</div>
			</div>
		</div>
	);
}
