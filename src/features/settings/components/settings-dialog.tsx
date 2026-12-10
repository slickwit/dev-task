import { Check, Eye, EyeOff, Mic, Minus, Palette, Plus, RotateCcw, Settings, Sliders, Type } from "lucide-react";
import { useState } from "react";

import type { ExportImportFeedback } from "@/features/notes/lib/export-import";
import type { TEditorLineHeight, TThemeMode } from "@/features/settings/store/setting.store";
import type { TVoiceEngine, TVoiceLocalModel } from "@/features/voice/lib/voice-transcription";

import {
	CODE_FONT_MAX,
	CODE_FONT_MIN,
	CODE_LANGUAGE_OPTIONS,
	EDITOR_FONT_MAX,
	EDITOR_FONT_MIN,
	LINE_HEIGHT_OPTIONS,
	LINE_HEIGHT_VALUES,
	PRESET_OPTIONS,
	THEME_MODES,
	useSettingStore,
} from "@/features/settings/store/setting.store";
import { LOCAL_WHISPER_MODELS } from "@/features/voice/lib/voice-transcription";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";

// ----------------------------------------------------------------------

type SettingsTab = "editor" | "appearance" | "voice" | "behavior";

const VOICE_LANGUAGES = [
	{ code: "en", label: "English" },
	{ code: "auto", label: "Auto-detect" },
	{ code: "tl", label: "Filipino / Tagalog" },
	{ code: "es", label: "Spanish" },
	{ code: "fr", label: "French" },
	{ code: "de", label: "German" },
	{ code: "ja", label: "Japanese" },
	{ code: "ko", label: "Korean" },
	{ code: "zh", label: "Chinese" },
] as const;

interface SettingsDialogProps {
	open: boolean;
	onClose: () => void;
	onNotify: (feedback: ExportImportFeedback) => void;
}

export default function SettingsDialog({ open, onClose, onNotify }: SettingsDialogProps) {
	const [activeTab, setActiveTab] = useState<SettingsTab>("editor");
	const [showApiKey, setShowApiKey] = useState(false);

	const editorFontSize = useSettingStore(state => state.editorFontSize);
	const codeFontSize = useSettingStore(state => state.codeFontSize);
	const editorLineHeight = useSettingStore(state => state.editorLineHeight);
	const defaultCodeLanguage = useSettingStore(state => state.defaultCodeLanguage);
	const spellCheck = useSettingStore(state => state.spellCheck);
	const showWordCount = useSettingStore(state => state.showWordCount);
	const themeMode = useSettingStore(state => state.themeMode);
	const themeColorPreset = useSettingStore(state => state.themeColorPreset);
	const customThemes = useSettingStore(state => state.customThemes);
	const activeCustomThemeId = useSettingStore(state => state.activeCustomThemeId);
	const closeToTray = useSettingStore(state => state.closeToTray);
	const confirmCloseUnsaved = useSettingStore(state => state.confirmCloseUnsaved);
	const voiceEngine = useSettingStore(state => state.voiceEngine);
	const voiceLocalModel = useSettingStore(state => state.voiceLocalModel);
	const voiceGroqApiKey = useSettingStore(state => state.voiceGroqApiKey);
	const voiceOpenAiApiKey = useSettingStore(state => state.voiceOpenAiApiKey);
	const voiceLanguage = useSettingStore(state => state.voiceLanguage);
	const voiceBeepEnabled = useSettingStore(state => state.voiceBeepEnabled);
	const voiceIncludeTimestamp = useSettingStore(state => state.voiceIncludeTimestamp);
	const voiceLiveStreaming = useSettingStore(state => state.voiceLiveStreaming);

	const updateEditorFontSize = useSettingStore(state => state.updateEditorFontSize);
	const updateCodeFontSize = useSettingStore(state => state.updateCodeFontSize);
	const updateEditorLineHeight = useSettingStore(state => state.updateEditorLineHeight);
	const updateDefaultCodeLanguage = useSettingStore(state => state.updateDefaultCodeLanguage);
	const updateSpellCheck = useSettingStore(state => state.updateSpellCheck);
	const updateShowWordCount = useSettingStore(state => state.updateShowWordCount);
	const updateThemeMode = useSettingStore(state => state.updateThemeMode);
	const updateColorPreset = useSettingStore(state => state.updateColorPreset);
	const selectCustomTheme = useSettingStore(state => state.selectCustomTheme);
	const updateCloseToTray = useSettingStore(state => state.updateCloseToTray);
	const updateConfirmCloseUnsaved = useSettingStore(state => state.updateConfirmCloseUnsaved);
	const updateVoiceEngine = useSettingStore(state => state.updateVoiceEngine);
	const updateVoiceLocalModel = useSettingStore(state => state.updateVoiceLocalModel);
	const updateVoiceGroqApiKey = useSettingStore(state => state.updateVoiceGroqApiKey);
	const updateVoiceOpenAiApiKey = useSettingStore(state => state.updateVoiceOpenAiApiKey);
	const updateVoiceLanguage = useSettingStore(state => state.updateVoiceLanguage);
	const updateVoiceBeepEnabled = useSettingStore(state => state.updateVoiceBeepEnabled);
	const updateVoiceIncludeTimestamp = useSettingStore(state => state.updateVoiceIncludeTimestamp);
	const updateVoiceLiveStreaming = useSettingStore(state => state.updateVoiceLiveStreaming);
	const resetSettings = useSettingStore(state => state.resetSettings);

	const tabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
		{ id: "editor", label: "Editor", icon: <Type className="size-3.5" /> },
		{ id: "appearance", label: "Appearance", icon: <Palette className="size-3.5" /> },
		{ id: "voice", label: "Voice", icon: <Mic className="size-3.5" /> },
		{ id: "behavior", label: "Behavior", icon: <Sliders className="size-3.5" /> },
	];

	return (
		<Dialog
			open={open}
			onOpenChange={(isOpen) => {
				if (!isOpen) {
					onClose();
				}
			}}
		>
			<DialogContent className="flex max-h-[calc(100vh-2rem)] flex-col overflow-hidden p-5 sm:max-w-[520px]">
				<DialogHeader className="flex-shrink-0">
					<div className="flex items-center gap-2.5">
						<div className="flex size-9 flex-shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
							<Settings className="size-4" />
						</div>
						<div className="min-w-0">
							<DialogTitle className="text-base">Settings</DialogTitle>
							<DialogDescription className="text-xs">
								Customize editor typography, theme appearance, voice dictation, and desktop behavior.
							</DialogDescription>
						</div>
					</div>
				</DialogHeader>

				{/* Section Tabs */}
				<div className="grid flex-shrink-0 grid-cols-4 gap-1 rounded-lg border bg-muted/30 p-1">
					{tabs.map(tab => (
						<button
							key={tab.id}
							type="button"
							onClick={() => setActiveTab(tab.id)}
							className={cn(
								"flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
								activeTab === tab.id
									? "bg-background text-foreground shadow-xs"
									: "text-muted-foreground hover:text-foreground",
							)}
						>
							{tab.icon}
							<span>{tab.label}</span>
						</button>
					))}
				</div>

				{/* Scrollable Tab Body */}
				<div className="min-h-0 flex-1 overflow-y-auto pr-1">

					{/* Editor Tab */}
					{activeTab === "editor" && (
						<div className="space-y-4 py-1">
							{/* Editor Font Size */}
							<div className="space-y-1.5">
								<div className="flex items-center justify-between text-xs">
									<span className="font-medium text-foreground">Editor Font Size</span>
									<span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-foreground">
										{editorFontSize}px
									</span>
								</div>
								<div className="flex items-center gap-2">
									<Button
										type="button"
										variant="outline"
										size="icon"
										className="size-6 [&_svg]:size-3"
										disabled={editorFontSize <= EDITOR_FONT_MIN}
										onClick={() => void updateEditorFontSize(editorFontSize - 1)}
										aria-label="Decrease editor font size"
									>
										<Minus />
									</Button>
									<input
										type="range"
										min={EDITOR_FONT_MIN}
										max={EDITOR_FONT_MAX}
										step={1}
										value={editorFontSize}
										onChange={e => void updateEditorFontSize(Number(e.target.value))}
										className="h-1.5 flex-1 cursor-pointer accent-primary"
										aria-label="Editor font size"
									/>
									<Button
										type="button"
										variant="outline"
										size="icon"
										className="size-6 [&_svg]:size-3"
										disabled={editorFontSize >= EDITOR_FONT_MAX}
										onClick={() => void updateEditorFontSize(editorFontSize + 1)}
										aria-label="Increase editor font size"
									>
										<Plus />
									</Button>
								</div>
							</div>

							{/* Code Block Font Size */}
							<div className="space-y-1.5">
								<div className="flex items-center justify-between text-xs">
									<span className="font-medium text-foreground">Code Block Font Size</span>
									<span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-foreground">
										{codeFontSize}px
									</span>
								</div>
								<div className="flex items-center gap-2">
									<Button
										type="button"
										variant="outline"
										size="icon"
										className="size-6 [&_svg]:size-3"
										disabled={codeFontSize <= CODE_FONT_MIN}
										onClick={() => void updateCodeFontSize(codeFontSize - 1)}
										aria-label="Decrease code font size"
									>
										<Minus />
									</Button>
									<input
										type="range"
										min={CODE_FONT_MIN}
										max={CODE_FONT_MAX}
										step={1}
										value={codeFontSize}
										onChange={e => void updateCodeFontSize(Number(e.target.value))}
										className="h-1.5 flex-1 cursor-pointer accent-primary"
										aria-label="Code block font size"
									/>
									<Button
										type="button"
										variant="outline"
										size="icon"
										className="size-6 [&_svg]:size-3"
										disabled={codeFontSize >= CODE_FONT_MAX}
										onClick={() => void updateCodeFontSize(codeFontSize + 1)}
										aria-label="Increase code font size"
									>
										<Plus />
									</Button>
								</div>
							</div>

							{/* Line Height & Default Code Language */}
							<div className="grid grid-cols-2 gap-3">
								<div className="space-y-1.5">
									<span className="block text-xs font-medium text-foreground">Line Height</span>
									<div className="grid grid-cols-3 gap-1 rounded-md border bg-muted/20 p-0.5">
										{LINE_HEIGHT_OPTIONS.map(option => (
											<button
												key={option}
												type="button"
												onClick={() => void updateEditorLineHeight(option as TEditorLineHeight)}
												className={cn(
													"rounded px-1.5 py-1 text-[11px] capitalize transition-colors",
													editorLineHeight === option
														? "bg-primary text-primary-foreground font-medium"
														: "text-muted-foreground hover:text-foreground",
												)}
											>
												{option}
											</button>
										))}
									</div>
								</div>

								<div className="space-y-1.5">
									<span className="block text-xs font-medium text-foreground">Default Code Language</span>
									<Select
										value={defaultCodeLanguage}
										onValueChange={val => void updateDefaultCodeLanguage(val)}
									>
										<SelectTrigger className="h-7 text-xs font-mono">
											<SelectValue />
										</SelectTrigger>
										<SelectContent className="max-h-52">
											{CODE_LANGUAGE_OPTIONS.map(lang => (
												<SelectItem key={lang} value={lang} className="font-mono text-xs">
													{lang}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</div>
							</div>

							{/* Live Typography Preview */}
							<div className="rounded-md border bg-background p-3">
								<p
									className="text-foreground"
									style={{
										fontSize: `${editorFontSize}px`,
										lineHeight: LINE_HEIGHT_VALUES[editorLineHeight],
									}}
								>
									Quick preview of your note body text size and line spacing.
								</p>
								<pre
									className="mt-2 rounded bg-sidebar px-2.5 py-1.5 font-mono text-slate-200"
									style={{ fontSize: `${codeFontSize}px` }}
								>
									<code>const ready = true; // {defaultCodeLanguage}</code>
								</pre>
							</div>

							{/* Editor Checkboxes */}
							<div className="space-y-2 border-t pt-3">
								<label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
									<div>
										<p className="font-medium text-foreground">Spell Check</p>
										<p className="text-[11px] text-muted-foreground">
											Highlight spelling errors in prose paragraphs
										</p>
									</div>
									<Checkbox
										checked={spellCheck}
										onCheckedChange={checked => void updateSpellCheck(Boolean(checked))}
									/>
								</label>
								<label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
									<div>
										<p className="font-medium text-foreground">Show Word &amp; Character Count</p>
										<p className="text-[11px] text-muted-foreground">
											Display the live counter in the bottom-right of the editor
										</p>
									</div>
									<Checkbox
										checked={showWordCount}
										onCheckedChange={checked => void updateShowWordCount(Boolean(checked))}
									/>
								</label>
							</div>
						</div>
					)}

					{/* Appearance Tab */}
					{activeTab === "appearance" && (
						<div className="space-y-4 py-1">
							<div className="space-y-1.5">
								<span className="block text-xs font-medium text-foreground">Theme Mode</span>
								<div className="grid grid-cols-3 gap-1.5">
									{THEME_MODES.map(mode => (
										<button
											key={mode}
											type="button"
											onClick={() => void updateThemeMode(mode as TThemeMode)}
											className={cn(
												"rounded-md border px-3 py-1.5 text-xs font-medium capitalize transition-colors",
												themeMode === mode
													? "border-primary bg-primary/15 text-primary"
													: "bg-muted/20 text-muted-foreground hover:bg-muted/40 hover:text-foreground",
											)}
										>
											{mode}
										</button>
									))}
								</div>
							</div>

							<div className="space-y-1.5">
								<span className="block text-xs font-medium text-foreground">Built-in Color Presets</span>
								<div className="grid grid-cols-4 gap-1.5">
									{PRESET_OPTIONS.map(([key, color]) => {
										const isActive = !activeCustomThemeId && themeColorPreset === key;
										return (
											<button
												key={key}
												type="button"
												onClick={() => void updateColorPreset(key)}
												className={cn(
													"flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs transition-colors",
													isActive
														? "border-primary bg-primary/10 font-medium text-foreground"
														: "bg-muted/15 text-muted-foreground hover:bg-muted/40 hover:text-foreground",
												)}
											>
												<span
													className="size-3 flex-shrink-0 rounded-full border border-black/15"
													style={{ backgroundColor: color }}
												/>
												<span className="truncate capitalize">{key}</span>
												{isActive && <Check className="ml-auto size-3 flex-shrink-0 text-primary" />}
											</button>
										);
									})}
								</div>
							</div>

							{customThemes.length > 0 && (
								<div className="space-y-1.5 border-t pt-3">
									<span className="block text-xs font-medium text-foreground">Your Custom Themes</span>
									<div className="grid grid-cols-2 gap-1.5">
										{customThemes.map((theme) => {
											const isActive = activeCustomThemeId === theme.id;
											return (
												<button
													key={theme.id}
													type="button"
													onClick={() => void selectCustomTheme(theme.id)}
													className={cn(
														"flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors",
														isActive
															? "border-primary bg-primary/10 font-medium text-foreground"
															: "bg-muted/15 text-muted-foreground hover:bg-muted/40 hover:text-foreground",
													)}
												>
													<span
														className="size-3 flex-shrink-0 rounded-full border border-black/15"
														style={{ backgroundColor: theme.primary }}
													/>
													<span className="truncate">{theme.name}</span>
													{isActive && <Check className="ml-auto size-3 flex-shrink-0 text-primary" />}
												</button>
											);
										})}
									</div>
								</div>
							)}
						</div>
					)}

					{/* Voice Tab */}
					{activeTab === "voice" && (
						<div className="space-y-3.5 py-1">
							<div className="flex items-center justify-between rounded-md border bg-muted/20 px-3 py-2 text-xs">
								<div>
									<p className="font-medium text-foreground">Global Dictation Shortcut</p>
									<p className="text-[11px] text-muted-foreground">
										Toggle recording anytime, even while unfocused in a meeting
									</p>
								</div>
								<kbd className="rounded border bg-background px-2 py-0.5 font-mono text-[11px] text-foreground">
									Ctrl+Shift+M
								</kbd>
							</div>

							<div className="space-y-1.5">
								<span className="block text-xs font-medium text-foreground">Transcription Engine</span>
								<div className="grid grid-cols-3 gap-1.5">
									{(
										[
											{ id: "local", label: "Local Offline", sub: "Free · Private" },
											{ id: "groq", label: "Groq Whisper", sub: "Fast · Free tier" },
											{ id: "openai", label: "OpenAI", sub: "Whisper API" },
										] as Array<{ id: TVoiceEngine; label: string; sub: string }>
									).map(engine => (
										<button
											key={engine.id}
											type="button"
											onClick={() => void updateVoiceEngine(engine.id)}
											className={cn(
												"flex flex-col items-start rounded-md border px-2.5 py-2 text-left transition-colors",
												voiceEngine === engine.id
													? "border-primary bg-primary/15 text-primary"
													: "bg-muted/20 text-muted-foreground hover:bg-muted/40 hover:text-foreground",
											)}
										>
											<span className="text-xs font-medium">{engine.label}</span>
											<span className="text-[10px] opacity-80">{engine.sub}</span>
										</button>
									))}
								</div>
							</div>

							{voiceEngine === "local" && (
								<div className="space-y-1.5">
									<span className="block text-xs font-medium text-foreground">Offline Whisper Model</span>
									<Select
										value={voiceLocalModel}
										onValueChange={val => void updateVoiceLocalModel(val as TVoiceLocalModel)}
									>
										<SelectTrigger className="h-8 text-xs">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{(Object.entries(LOCAL_WHISPER_MODELS) as Array<[TVoiceLocalModel, { label: string; sizeHint: string }]>).map(([key, meta]) => (
												<SelectItem key={key} value={key} className="text-xs">
													<span>{meta.label}</span>
													<span className="ml-2 text-[11px] text-muted-foreground">{meta.sizeHint}</span>
												</SelectItem>
											))}
										</SelectContent>
									</Select>
									<p className="text-[11px] text-muted-foreground">
										Downloaded once on first dictation and cached locally for offline use.
									</p>
								</div>
							)}

							{(voiceEngine === "groq" || voiceEngine === "openai") && (
								<div className="space-y-1.5">
									<span className="block text-xs font-medium text-foreground">
										{voiceEngine === "groq"
											? "Groq API Key"
											: "OpenAI API Key"}
									</span>
									<div className="relative flex items-center">
										<Input
											key={voiceEngine}
											type={showApiKey ? "text" : "password"}
											value={voiceEngine === "groq"
												? voiceGroqApiKey
												: voiceOpenAiApiKey}
											onChange={e =>
												void (voiceEngine === "groq"
													? updateVoiceGroqApiKey(e.target.value)
													: updateVoiceOpenAiApiKey(e.target.value))}
											placeholder={voiceEngine === "groq"
												? "gsk_..."
												: "sk-..."}
											className="h-8 pr-8 font-mono text-xs"
										/>
										<button
											type="button"
											onClick={() => setShowApiKey(prev => !prev)}
											className="absolute right-2 text-muted-foreground hover:text-foreground"
											aria-label={showApiKey ? "Hide API key" : "Show API key"}
										>
											{showApiKey
												? <EyeOff className="size-3.5" />
												: <Eye className="size-3.5" />}
										</button>
									</div>
									<p className="text-[11px] text-muted-foreground">
										Stored locally on your device. Audio is sent directly to {voiceEngine === "groq"
											? "Groq"
											: "OpenAI"} for transcription.
									</p>
								</div>
							)}

							<div className="space-y-1.5">
								<span className="block text-xs font-medium text-foreground">Spoken Language</span>
								<Select
									value={voiceLanguage}
									onValueChange={val => void updateVoiceLanguage(val)}
								>
									<SelectTrigger className="h-8 text-xs">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{VOICE_LANGUAGES.map(lang => (
											<SelectItem key={lang.code} value={lang.code} className="text-xs">
												{lang.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>

							<div className="space-y-2 border-t pt-3">
								<label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
									<div>
										<p className="font-medium text-foreground">Live Write &amp; Correct As You Speak</p>
										<p className="text-[11px] text-muted-foreground">
											Stream and refine text into your note in real time while recording
										</p>
									</div>
									<Checkbox
										checked={voiceLiveStreaming}
										onCheckedChange={checked => void updateVoiceLiveStreaming(Boolean(checked))}
									/>
								</label>
								<label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
									<div>
										<p className="font-medium text-foreground">Play Start &amp; Stop Beep</p>
										<p className="text-[11px] text-muted-foreground">
											Audible chime when microphone recording turns on or off
										</p>
									</div>
									<Checkbox
										checked={voiceBeepEnabled}
										onCheckedChange={checked => void updateVoiceBeepEnabled(Boolean(checked))}
									/>
								</label>
								<label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
									<div>
										<p className="font-medium text-foreground">Prefix with Meeting Timestamp</p>
										<p className="text-[11px] text-muted-foreground">
											Prepend [HH:MM] before each dictated note segment
										</p>
									</div>
									<Checkbox
										checked={voiceIncludeTimestamp}
										onCheckedChange={checked => void updateVoiceIncludeTimestamp(Boolean(checked))}
									/>
								</label>
							</div>
						</div>
					)}

					{/* Behavior Tab */}
					{activeTab === "behavior" && (
						<div className="space-y-3 py-1">
							<label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border bg-muted/15 px-3 py-2.5 text-xs">
								<div>
									<p className="font-medium text-foreground">Close to System Tray</p>
									<p className="text-[11px] text-muted-foreground">
										Hide DevTask~ to the system tray on close; summon anytime with Ctrl+Shift+Space
									</p>
								</div>
								<Checkbox
									checked={closeToTray}
									onCheckedChange={checked => void updateCloseToTray(Boolean(checked))}
								/>
							</label>

							<label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border bg-muted/15 px-3 py-2.5 text-xs">
								<div>
									<p className="font-medium text-foreground">Confirm Closing Unsaved Tabs</p>
									<p className="text-[11px] text-muted-foreground">
										Show the save reminder dialog when closing tabs with unsaved edits
									</p>
								</div>
								<Checkbox
									checked={confirmCloseUnsaved}
									onCheckedChange={checked => void updateConfirmCloseUnsaved(Boolean(checked))}
								/>
							</label>
						</div>
					)}

				</div>

				<DialogFooter className="flex-shrink-0 flex-row items-center justify-between gap-2 border-t pt-3 sm:justify-between">
					<Button
						type="button"
						variant="ghost"
						size="sm"
						className="text-xs text-muted-foreground hover:text-foreground"
						onClick={async () => {
							await resetSettings();
							onNotify({ ok: true, message: "Settings reset to defaults." });
						}}
					>
						<RotateCcw className="size-3.5" />
						Reset Defaults
					</Button>
					<Button type="button" size="sm" onClick={onClose}>
						Done
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
