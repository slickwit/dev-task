import {
	AlertCircle,
	AlertTriangle,
	Check,
	CheckCircle2,
	Eye,
	EyeOff,
	Keyboard,
	Loader2,
	Mic,
	Minus,
	Palette,
	Plus,
	RefreshCw,
	RotateCcw,
	Settings,
	Sliders,
	Square,
	Type,
	Volume2,
	X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import type { ExportImportFeedback } from "@/features/notes/lib/export-import";
import type { TEditorLineHeight, TThemeMode } from "@/features/settings/store/setting.store";
import type { TVoiceEngine, TVoiceLocalModel } from "@/features/voice/lib/voice-transcription";

import ShortcutsPanel from "@/features/settings/components/shortcuts-panel";
import { displayShortcut } from "@/features/settings/lib/shortcuts";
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
	VOICE_GAIN_MAX,
	VOICE_GAIN_MIN,
} from "@/features/settings/store/setting.store";
import { MicrophoneRecorder } from "@/features/voice/lib/audio-recorder";
import { LOCAL_WHISPER_MODELS } from "@/features/voice/lib/voice-transcription";
import { getAppWindow } from "@/shared/lib/tauri";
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

type SettingsSection = "editor" | "appearance" | "voice" | "shortcuts" | "behavior";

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

export default function SettingsApp() {
	const [activeSection, setActiveSection] = useState<SettingsSection>("editor");
	const [showApiKey, setShowApiKey] = useState(false);
	const [micDevices, setMicDevices] = useState<Array<{ deviceId: string; label: string }>>([]);
	const [testingMic, setTestingMic] = useState(false);
	const [testMicLevel, setTestMicLevel] = useState(0);
	const testRecorderRef = useRef<MicrophoneRecorder | null>(null);
	const [hasUnsavedShortcuts, setHasUnsavedShortcuts] = useState(false);
	const [isRecordingShortcut, setIsRecordingShortcut] = useState(false);
	const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);
	const [toast, setToast] = useState<{ ok: boolean; message: string } | null>(null);
	const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const shortcutsSaveRef = useRef<(() => Promise<boolean>) | null>(null);

	const hydrated = useSettingStore(state => state._hasHydrated);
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
	const voiceMeetingButtonEnabled = useSettingStore(state => state.voiceMeetingButtonEnabled);
	const voiceInputDeviceId = useSettingStore(state => state.voiceInputDeviceId);
	const voiceInputGain = useSettingStore(state => state.voiceInputGain);
	const shortcuts = useSettingStore(state => state.shortcuts);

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
	const updateVoiceMeetingButtonEnabled = useSettingStore(state => state.updateVoiceMeetingButtonEnabled);
	const updateVoiceInputDevice = useSettingStore(state => state.updateVoiceInputDevice);
	const updateVoiceInputGain = useSettingStore(state => state.updateVoiceInputGain);
	const resetSettings = useSettingStore(state => state.resetSettings);

	const notify = useCallback((feedback: ExportImportFeedback) => {
		if (feedback.cancelled || !feedback.message) {
			return;
		}
		setToast({ ok: feedback.ok, message: feedback.message });
		if (toastTimerRef.current) {
			clearTimeout(toastTimerRef.current);
		}
		toastTimerRef.current = setTimeout(setToast, 3000, null);
	}, []);

	const refreshMicDevices = useCallback(async (requestPermission = false) => {
		if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) {
			return;
		}
		try {
			if (requestPermission && navigator.mediaDevices.getUserMedia) {
				const temp = await navigator.mediaDevices.getUserMedia({ audio: true });
				temp.getTracks().forEach(t => t.stop());
			}
			const devices = await navigator.mediaDevices.enumerateDevices();
			const inputs = devices
				.filter(d => d.kind === "audioinput" && d.deviceId !== "default" && d.deviceId !== "communications")
				.map((d, idx) => ({
					deviceId: d.deviceId,
					label: d.label || `Microphone ${idx + 1}`,
				}));
			setMicDevices(inputs);
		}
		catch {
			// Ignore permission errors until user explicitly clicks Test/Refresh
		}
	}, []);

	useEffect(() => {
		if (activeSection === "voice") {
			void refreshMicDevices(false);
		}
		else if (testingMic) {
			void testRecorderRef.current?.cancel();
			setTestingMic(false);
			setTestMicLevel(0);
		}
	}, [activeSection, refreshMicDevices, testingMic]);

	useEffect(() => {
		return () => {
			if (toastTimerRef.current) {
				clearTimeout(toastTimerRef.current);
			}
			void testRecorderRef.current?.cancel();
		};
	}, []);

	const toggleTestMic = useCallback(async () => {
		if (testingMic) {
			await testRecorderRef.current?.cancel();
			setTestingMic(false);
			setTestMicLevel(0);
			return;
		}
		if (!testRecorderRef.current) {
			testRecorderRef.current = new MicrophoneRecorder();
		}
		try {
			await testRecorderRef.current.start({
				deviceId: voiceInputDeviceId,
				gain: voiceInputGain,
				onLevel: level => setTestMicLevel(level),
			});
			setTestingMic(true);
			void refreshMicDevices(false);
		}
		catch (err) {
			notify({
				ok: false,
				message: err instanceof Error
					? err.message
					: "Could not access microphone.",
			});
		}
	}, [
		testingMic,
		voiceInputDeviceId,
		voiceInputGain,
		refreshMicDevices,
		notify,
	]);

	const requestCloseWindow = useCallback(() => {
		if (hasUnsavedShortcuts) {
			setShowUnsavedDialog(true);
			return;
		}
		void getAppWindow()?.close();
	}, [hasUnsavedShortcuts]);

	// Close Settings window on Escape (or warn if shortcuts have unsaved changes)
	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape") {
				return;
			}
			// Let shortcut recorder, open Select poppers, or the unsaved dialog handle Escape first
			if (isRecordingShortcut || showUnsavedDialog) {
				return;
			}
			if (document.querySelector("[data-radix-popper-content-wrapper]")) {
				return;
			}
			event.preventDefault();
			requestCloseWindow();
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [isRecordingShortcut, showUnsavedDialog, requestCloseWindow]);

	const navItems: Array<{ id: SettingsSection; label: string; icon: React.ReactNode }> = [
		{ id: "editor", label: "Editor", icon: <Type className="size-3.5" /> },
		{ id: "appearance", label: "Appearance", icon: <Palette className="size-3.5" /> },
		{ id: "voice", label: "Voice", icon: <Mic className="size-3.5" /> },
		{ id: "shortcuts", label: "Shortcuts", icon: <Keyboard className="size-3.5" /> },
		{ id: "behavior", label: "Behavior", icon: <Sliders className="size-3.5" /> },
	];

	if (!hydrated) {
		return (
			<div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-background text-foreground select-none" data-tauri-drag-region>
				<Loader2 className="size-6 animate-spin text-primary" />
				<span className="text-xs text-muted-foreground">Loading Settings…</span>
			</div>
		);
	}

	return (
		<div className="flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground select-none">
			{/* Custom Frameless Titlebar */}
			<header
				className="flex h-9 flex-shrink-0 items-center justify-between border-b bg-sidebar pl-3"
				data-tauri-drag-region
			>
				<div className="flex items-center gap-2 text-xs font-semibold text-foreground" data-tauri-drag-region>
					<Settings className="size-3.5 text-primary" />
					<span data-tauri-drag-region>DevTask~ Settings</span>
				</div>
				<div className="flex h-full items-center">
					<button
						type="button"
						onClick={() => void getAppWindow()?.minimize()}
						className="inline-flex h-full w-10 items-center justify-center text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
						title="Minimize"
						aria-label="Minimize Settings window"
					>
						<Minus className="size-3.5" />
					</button>
					<button
						type="button"
						onClick={requestCloseWindow}
						className="inline-flex h-full w-10 items-center justify-center text-muted-foreground transition-colors hover:bg-destructive hover:text-destructive-foreground"
						title="Close (Esc)"
						aria-label="Close Settings window"
					>
						<X className="size-3.5" />
					</button>
				</div>
			</header>

			{/* Main Two-Column Body */}
			<div className="flex min-h-0 flex-1">
				{/* Left Sidebar Nav */}
				<aside className="flex w-44 flex-shrink-0 flex-col justify-between border-r bg-sidebar/60 p-2.5">
					<nav className="space-y-1">
						{navItems.map(item => (
							<button
								key={item.id}
								type="button"
								onClick={() => setActiveSection(item.id)}
								className={cn(
									"flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
									activeSection === item.id
										? "bg-primary/15 text-primary"
										: "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
								)}
							>
								{item.icon}
								<span>{item.label}</span>
							</button>
						))}
					</nav>

					<Button
						type="button"
						variant="ghost"
						size="sm"
						className="w-full justify-start gap-2 text-xs text-muted-foreground hover:text-foreground"
						onClick={async () => {
							await resetSettings();
							notify({ ok: true, message: "All settings reset to defaults." });
						}}
					>
						<RotateCcw className="size-3.5" />
						Reset All
					</Button>
				</aside>

				{/* Right Content Pane */}
				<main className="flex min-h-0 flex-1 flex-col overflow-hidden p-5">
					{activeSection === "editor" && (
						<div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
							<div>
								<h2 className="text-sm font-semibold text-foreground">Editor</h2>
								<p className="text-xs text-muted-foreground">
									Adjust typography, code blocks, and writing helpers. Changes apply live.
								</p>
							</div>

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
														? "bg-primary font-medium text-primary-foreground"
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
										<SelectTrigger className="h-7 font-mono text-xs">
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

							<div className="rounded-md border bg-card p-3">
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

							<div className="space-y-2.5 border-t pt-3">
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

					{activeSection === "appearance" && (
						<div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
							<div>
								<h2 className="text-sm font-semibold text-foreground">Appearance</h2>
								<p className="text-xs text-muted-foreground">
									Switch light/dark mode and choose built-in or custom themes.
								</p>
							</div>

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

					{activeSection === "voice" && (
						<div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
							<div>
								<h2 className="text-sm font-semibold text-foreground">Voice Dictation</h2>
								<p className="text-xs text-muted-foreground">
									Configure local offline Whisper or cloud Whisper APIs for live dictation.
								</p>
							</div>

							<div className="flex items-center justify-between rounded-md border bg-muted/20 px-3 py-2 text-xs">
								<div>
									<p className="font-medium text-foreground">Global Dictation Shortcut</p>
									<p className="text-[11px] text-muted-foreground">
										Customize this binding in the Shortcuts tab
									</p>
								</div>
								<button
									type="button"
									onClick={() => setActiveSection("shortcuts")}
									className="rounded border bg-background px-2 py-0.5 font-mono text-[11px] text-foreground transition-colors hover:border-primary"
								>
									{displayShortcut(shortcuts.globalVoiceDictation) || "Disabled"}
								</button>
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

							{/* Microphone Device & Input Volume */}
							<div className="space-y-3 rounded-md border bg-muted/15 p-3">
								<div className="space-y-1.5">
									<div className="flex items-center justify-between">
										<span className="text-xs font-medium text-foreground">Microphone Input</span>
										<div className="flex items-center gap-1">
											<Button
												type="button"
												variant="ghost"
												size="sm"
												className="h-6 px-2 text-[11px]"
												onClick={() => void toggleTestMic()}
											>
												{testingMic
													? <Square className="size-3 fill-current text-destructive" />
													: <Volume2 className="size-3" />}
												{testingMic ? "Stop Test" : "Test Mic"}
											</Button>
											<Button
												type="button"
												variant="ghost"
												size="icon"
												className="size-6 [&_svg]:size-3"
												onClick={() => void refreshMicDevices(true)}
												title="Refresh microphone list"
												aria-label="Refresh microphone list"
											>
												<RefreshCw />
											</Button>
										</div>
									</div>
									<Select
										value={voiceInputDeviceId}
										onValueChange={(val) => {
											const match = micDevices.find(d => d.deviceId === val);
											void updateVoiceInputDevice(val, match?.label ?? "");
										}}
									>
										<SelectTrigger className="h-8 text-xs">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											<SelectItem value="default" className="text-xs">
												System Default Microphone
											</SelectItem>
											{micDevices.map(dev => (
												<SelectItem key={dev.deviceId} value={dev.deviceId} className="text-xs">
													{dev.label}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
									{testingMic && (
										<div className="flex items-center gap-2 pt-1">
											<span className="text-[10px] text-muted-foreground">Level</span>
											<div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
												<div
													className="h-full rounded-full bg-primary transition-all duration-75"
													style={{ width: `${Math.round(testMicLevel * 100)}%` }}
												/>
											</div>
										</div>
									)}
								</div>

								<div className="space-y-1.5">
									<div className="flex items-center justify-between text-xs">
										<span className="font-medium text-foreground">Input Volume / Gain</span>
										<span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-foreground">
											{Math.round(voiceInputGain * 100)}%
										</span>
									</div>
									<div className="flex items-center gap-2">
										<Button
											type="button"
											variant="outline"
											size="icon"
											className="size-6 [&_svg]:size-3"
											disabled={voiceInputGain <= VOICE_GAIN_MIN}
											onClick={() => {
												const next = Math.max(VOICE_GAIN_MIN, voiceInputGain - 0.15);
												testRecorderRef.current?.setGain(next);
												void updateVoiceInputGain(next);
											}}
											aria-label="Decrease microphone gain"
										>
											<Minus />
										</Button>
										<input
											type="range"
											min={VOICE_GAIN_MIN}
											max={VOICE_GAIN_MAX}
											step={0.05}
											value={voiceInputGain}
											onChange={(e) => {
												const next = Number(e.target.value);
												testRecorderRef.current?.setGain(next);
												void updateVoiceInputGain(next);
											}}
											className="h-1.5 flex-1 cursor-pointer accent-primary"
											aria-label="Microphone input gain"
										/>
										<Button
											type="button"
											variant="outline"
											size="icon"
											className="size-6 [&_svg]:size-3"
											disabled={voiceInputGain >= VOICE_GAIN_MAX}
											onClick={() => {
												const next = Math.min(VOICE_GAIN_MAX, voiceInputGain + 0.15);
												testRecorderRef.current?.setGain(next);
												void updateVoiceInputGain(next);
											}}
											aria-label="Increase microphone gain"
										>
											<Plus />
										</Button>
									</div>
								</div>
							</div>

							<div className="space-y-2.5 border-t pt-3">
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
								<label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
									<div>
										<p className="font-medium text-foreground">Show Meeting Audio Button (Mic + System)</p>
										<p className="text-[11px] text-muted-foreground">
											Show optional Meeting capture button beside Dictate to record call audio on headphones
										</p>
									</div>
									<Checkbox
										checked={voiceMeetingButtonEnabled}
										onCheckedChange={checked => void updateVoiceMeetingButtonEnabled(Boolean(checked))}
									/>
								</label>
							</div>
						</div>
					)}

					<div className={cn("min-h-0 flex-1 flex-col", activeSection === "shortcuts"
						? "flex"
						: "hidden")}
					>
						<div className="mb-3 flex-shrink-0">
							<h2 className="text-sm font-semibold text-foreground">Keyboard Shortcuts</h2>
							<p className="text-xs text-muted-foreground">
								Customize app and system-wide global shortcuts. Overlapping bindings are blocked before saving.
							</p>
						</div>
						<div className="min-h-0 flex-1">
							<ShortcutsPanel
								onNotify={notify}
								onDirtyChange={setHasUnsavedShortcuts}
								onRecordingChange={setIsRecordingShortcut}
								saveHandlerRef={shortcutsSaveRef}
							/>
						</div>
					</div>

					{activeSection === "behavior" && (
						<div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
							<div>
								<h2 className="text-sm font-semibold text-foreground">Behavior</h2>
								<p className="text-xs text-muted-foreground">
									Control desktop tray integration and tab closing reminders.
								</p>
							</div>

							<label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border bg-muted/15 px-3 py-2.5 text-xs">
								<div>
									<p className="font-medium text-foreground">Close to System Tray</p>
									<p className="text-[11px] text-muted-foreground">
										Hide DevTask~ to the system tray on close; summon anytime with {displayShortcut(shortcuts.globalToggleApp) || "your global shortcut"}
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
				</main>
			</div>

			<Dialog open={showUnsavedDialog} onOpenChange={setShowUnsavedDialog}>
				<DialogContent className="sm:max-w-[400px]">
					<DialogHeader>
						<div className="flex items-center gap-2.5">
							<div className="flex size-9 flex-shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500">
								<AlertTriangle className="size-4" />
							</div>
							<div className="min-w-0">
								<DialogTitle className="text-sm">Unsaved Shortcut Changes</DialogTitle>
								<DialogDescription className="text-xs">
									You have modified keyboard shortcuts that haven&apos;t been saved yet.
								</DialogDescription>
							</div>
						</div>
					</DialogHeader>
					<DialogFooter className="flex-row items-center justify-end gap-2 pt-2">
						<Button
							type="button"
							variant="ghost"
							size="sm"
							className="text-xs"
							onClick={() => setShowUnsavedDialog(false)}
						>
							Cancel
						</Button>
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="text-xs"
							onClick={() => {
								setShowUnsavedDialog(false);
								void getAppWindow()?.close();
							}}
						>
							Discard &amp; Close
						</Button>
						<Button
							type="button"
							size="sm"
							className="text-xs"
							onClick={async () => {
								setShowUnsavedDialog(false);
								const ok = await shortcutsSaveRef.current?.();
								if (ok) {
									void getAppWindow()?.close();
								}
								else {
									setActiveSection("shortcuts");
								}
							}}
						>
							Save &amp; Close
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			{toast && (
				<div
					role="status"
					aria-live="polite"
					className={cn(
						"fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-md border px-3 py-2 text-xs shadow-lg animate-in fade-in-0 slide-in-from-bottom-2",
						toast.ok
							? "bg-popover text-popover-foreground"
							: "border-destructive bg-destructive text-destructive-foreground",
					)}
				>
					{toast.ok
						? <CheckCircle2 className="size-3.5 text-emerald-500" />
						: <AlertCircle className="size-3.5" />}
					<span>{toast.message}</span>
				</div>
			)}
		</div>
	);
}
