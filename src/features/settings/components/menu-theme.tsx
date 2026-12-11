import { Check, Download, Palette, Upload } from "lucide-react";

import type { TThemeMode } from "@/features/settings/types/settings.types";

import { useFileContext } from "@/features/notes/providers/file-provider";
import CustomThemeDialog from "@/features/settings/components/custom-theme-dialog";
import {
	exportCustomThemesToFile,
	pickAndParseCustomThemesFile,
} from "@/features/settings/lib/custom-theme";
import { PRESET_OPTIONS, useSettingStore } from "@/features/settings/store/setting.store";
import { useBoolean } from "@/shared/hooks/use-boolean";
import { cn } from "@/shared/lib/utils";
import {
	MenubarContent,
	MenubarItem,
	MenubarLabel,
	MenubarMenu,
	MenubarRadioGroup,
	MenubarRadioItem,
	MenubarSeparator,
	MenubarTrigger,
} from "@/shared/ui/menubar";

// ----------------------------------------------------------------------

export default function ThemeToggle() {
	const themeMode = useSettingStore(state => state.themeMode);
	const updateThemeMode = useSettingStore(state => state.updateThemeMode);
	const customThemeDialog = useBoolean(false);
	const { notify } = useFileContext();

	return (
		<>
			<MenubarMenu>
				<MenubarTrigger className="h-6 rounded-md px-2 text-xs font-normal text-muted-foreground hover:bg-sidebar-accent hover:text-foreground data-[state=open]:bg-sidebar-accent data-[state=open]:text-foreground">
					Theme
				</MenubarTrigger>
				<MenubarContent forceMount sideOffset={0} className="w-56 rounded-sm">
					<MenubarLabel className="text-xs">
						Mode
					</MenubarLabel>
					<MenubarRadioGroup
						value={themeMode}
						onValueChange={value => void updateThemeMode(value as TThemeMode)}
					>
						<MenubarRadioItem className="rounded-sm text-xs" value="light">
							<span>Light</span>
						</MenubarRadioItem>
						<MenubarRadioItem className="rounded-sm text-xs" value="dark">
							<span>Dark</span>
						</MenubarRadioItem>
						<MenubarRadioItem className="rounded-sm text-xs" value="system">
							<span>System</span>
						</MenubarRadioItem>
					</MenubarRadioGroup>
					<MenubarSeparator />
					<BuiltInThemePresets />
					<MenubarSeparator />
					<CustomThemeSection
						onOpenManage={customThemeDialog.onTrue}
						onNotify={notify}
					/>
				</MenubarContent>
			</MenubarMenu>
			<CustomThemeDialog
				open={customThemeDialog.value}
				onClose={customThemeDialog.onFalse}
				onNotify={notify}
			/>
		</>
	);
}

function BuiltInThemePresets() {
	const colorPreset = useSettingStore(state => state.themeColorPreset);
	const activeCustomThemeId = useSettingStore(state => state.activeCustomThemeId);
	const updateColorPreset = useSettingStore(state => state.updateColorPreset);

	return (
		<>
			<MenubarLabel className="text-xs">
				Built-in Themes
			</MenubarLabel>
			<MenubarRadioGroup value={activeCustomThemeId ? "" : colorPreset}>
				{PRESET_OPTIONS.map(([key, value]) => (
					<MenubarItem
						key={key}
						className="flex items-center gap-x-2 rounded-sm text-xs"
						onClick={() => void updateColorPreset(key)}
					>
						<span
							style={{ backgroundColor: value }}
							className={cn("size-2.5 flex-shrink-0 rounded-full border border-black/15")}
						/>
						<span className="capitalize">{key}</span>
						{!activeCustomThemeId && key === colorPreset && (
							<div className="flex flex-1 justify-end">
								<Check className="size-3.5" />
							</div>
						)}
					</MenubarItem>
				))}
			</MenubarRadioGroup>
		</>
	);
}

function CustomThemeSection({
	onOpenManage,
	onNotify,
}: {
	onOpenManage: () => void;
	onNotify: (feedback: { ok: boolean; message: string; cancelled?: boolean }) => void;
}) {
	const customThemes = useSettingStore(state => state.customThemes);
	const activeCustomThemeId = useSettingStore(state => state.activeCustomThemeId);
	const selectCustomTheme = useSettingStore(state => state.selectCustomTheme);
	const importCustomThemes = useSettingStore(state => state.importCustomThemes);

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
		<>
			<MenubarLabel className="text-xs">
				Custom Themes
			</MenubarLabel>
			{customThemes.length > 0 && (
				<div className="max-h-36 overflow-y-auto">
					{customThemes.map(theme => (
						<MenubarItem
							key={theme.id}
							className="flex items-center gap-x-2 rounded-sm text-xs"
							onClick={() => void selectCustomTheme(theme.id)}
						>
							<span
								style={{ backgroundColor: theme.primary }}
								className="size-2.5 flex-shrink-0 rounded-full border border-black/15"
							/>
							<span className="min-w-0 flex-1 truncate">{theme.name}</span>
							{activeCustomThemeId === theme.id && (
								<Check className="size-3.5 flex-shrink-0" />
							)}
						</MenubarItem>
					))}
				</div>
			)}
			<MenubarItem className="flex items-center gap-x-2 rounded-sm text-xs" onClick={onOpenManage}>
				<Palette className="size-3.5 text-primary" />
				<span>Manage / New Theme</span>
			</MenubarItem>
			<MenubarItem className="flex items-center gap-x-2 rounded-sm text-xs" onClick={() => void handleImport()}>
				<Upload className="size-3.5 text-muted-foreground" />
				<span>Import Theme (.json)</span>
			</MenubarItem>
			{customThemes.length > 0 && (
				<MenubarItem
					className="flex items-center gap-x-2 rounded-sm text-xs"
					onClick={async () => {
						onNotify(await exportCustomThemesToFile(customThemes));
					}}
				>
					<Download className="size-3.5 text-muted-foreground" />
					<span>Export Custom Themes (.json)</span>
				</MenubarItem>
			)}
		</>
	);
}
