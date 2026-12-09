import { Check } from "lucide-react";

import type { TThemeMode } from "@/store/setting.store";

import {
	MenubarContent,
	MenubarItem,
	MenubarLabel,
	MenubarMenu,
	MenubarRadioGroup,
	MenubarRadioItem,
	MenubarSeparator,
	MenubarTrigger,
} from "@/components/ui/menubar";
import { cn } from "@/lib/utils";
import { PRESET_OPTIONS, useSettingStore } from "@/store/setting.store";

// ----------------------------------------------------------------------

export default function ThemeToggle() {
	const themeMode = useSettingStore(state => state.themeMode);
	const updateThemeMode = useSettingStore(state => state.updateThemeMode);

	return (
		<MenubarMenu>
			<MenubarTrigger className="rounded-none">Theme</MenubarTrigger>
			<MenubarContent forceMount sideOffset={0} className="rounded-sm">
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
				<ThemeColorPreset />
			</MenubarContent>
		</MenubarMenu>
	);
}

function ThemeColorPreset() {
	const colorPreset = useSettingStore(state => state.themeColorPreset);
	const updateColorPreset = useSettingStore(state => state.updateColorPreset);

	return (
		<>
			<MenubarLabel className="text-xs">
				Color Preset
			</MenubarLabel>
			<MenubarRadioGroup value={colorPreset}>
				{PRESET_OPTIONS.map(([key, value]) => (
					<MenubarItem
						key={key}
						className="flex items-center gap-x-2 rounded-sm text-xs"
						onClick={() => void updateColorPreset(key)}
					>
						<span style={{ backgroundColor: value }} className={cn("size-2.5 rounded-full")} />
						<span className="capitalize">{key}</span>
						{key === colorPreset && (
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
