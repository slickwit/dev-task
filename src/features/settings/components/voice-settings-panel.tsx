import { isTauri } from "@tauri-apps/api/core";
import { Check, Download, Loader2, Minus, Plus, RefreshCw, Square, Trash2, Volume2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import type { VoiceSettingsPanelProps } from "@/features/settings/types/settings.types";
import type { TVoiceEngine, TVoiceLocalModel, VoiceModelProgressEvent, VoiceModelStatus } from "@/features/voice/types/voice.types";

import { VoiceApiKeyField } from "@/features/settings/components/voice-api-key-field";
import { displayShortcut } from "@/features/settings/lib/shortcuts";
import {
	useSettingStore,
	VOICE_GAIN_MAX,
	VOICE_GAIN_MIN,
} from "@/features/settings/store/setting.store";
import {
	cancelModelDownload,
	deleteModel,
	downloadModel,
	getModelStatus,
	listInputDevices,
	onModelDownloadProgress,
	onVoiceLevel,
	startMicTest,
	stopMicTest,
} from "@/features/voice/api/voice.api";
import { formatBytes, LOCAL_WHISPER_MODELS } from "@/features/voice/lib/voice-transcription";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";

// ----------------------------------------------------------------------

const SYSTEM_DEFAULT_DEVICE_VALUE = "__default__";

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

export function VoiceSettingsPanel({ onOpenShortcuts, onNotify }: VoiceSettingsPanelProps) {
	const [micDevices, setMicDevices] = useState<string[]>([]);
	const [testingMic, setTestingMic] = useState(false);
	const [testMicLevel, setTestMicLevel] = useState(0);
	const [modelStatuses, setModelStatuses] = useState<VoiceModelStatus[]>([]);
	const [downloadProgress, setDownloadProgress] = useState<Record<string, VoiceModelProgressEvent>>({});

	const voiceEngine = useSettingStore(state => state.voiceEngine);
	const voiceLocalModel = useSettingStore(state => state.voiceLocalModel);
	const voiceGroqApiKeyConfigured = useSettingStore(state => state.voiceGroqApiKeyConfigured);
	const voiceOpenAiApiKeyConfigured = useSettingStore(state => state.voiceOpenAiApiKeyConfigured);
	const voiceApiKeyMigrationError = useSettingStore(state => state.voiceApiKeyMigrationError);
	const voiceLanguage = useSettingStore(state => state.voiceLanguage);
	const voiceBeepEnabled = useSettingStore(state => state.voiceBeepEnabled);
	const voiceIncludeTimestamp = useSettingStore(state => state.voiceIncludeTimestamp);
	const voiceLiveStreaming = useSettingStore(state => state.voiceLiveStreaming);
	const voiceMeetingButtonEnabled = useSettingStore(state => state.voiceMeetingButtonEnabled);
	const voiceInputDeviceName = useSettingStore(state => state.voiceInputDeviceName);
	const voiceInputGain = useSettingStore(state => state.voiceInputGain);
	const shortcuts = useSettingStore(state => state.shortcuts);

	const updateVoiceEngine = useSettingStore(state => state.updateVoiceEngine);
	const updateVoiceLocalModel = useSettingStore(state => state.updateVoiceLocalModel);
	const updateVoiceGroqApiKey = useSettingStore(state => state.updateVoiceGroqApiKey);
	const updateVoiceOpenAiApiKey = useSettingStore(state => state.updateVoiceOpenAiApiKey);
	const updateVoiceLanguage = useSettingStore(state => state.updateVoiceLanguage);
	const updateVoiceBeepEnabled = useSettingStore(state => state.updateVoiceBeepEnabled);
	const updateVoiceIncludeTimestamp = useSettingStore(state => state.updateVoiceIncludeTimestamp);
	const updateVoiceLiveStreaming = useSettingStore(state => state.updateVoiceLiveStreaming);
	const updateVoiceMeetingButtonEnabled = useSettingStore(state => state.updateVoiceMeetingButtonEnabled);
	const updateVoiceInputDeviceName = useSettingStore(state => state.updateVoiceInputDeviceName);
	const updateVoiceInputGain = useSettingStore(state => state.updateVoiceInputGain);

	const refreshMicDevices = useCallback(async () => {
		try {
			const names = await listInputDevices();
			setMicDevices(names);
		}
		catch {
			// Ignore if running outside desktop runtime
		}
	}, []);

	const refreshModelStatuses = useCallback(async () => {
		try {
			const list = await getModelStatus();
			setModelStatuses(list);
		}
		catch {
			// Ignore if running outside desktop runtime
		}
	}, []);

	useEffect(() => {
		void refreshMicDevices();
		void refreshModelStatuses();
	}, [refreshMicDevices, refreshModelStatuses]);

	// Listen for real-time audio levels during mic test & cleanup on unmount
	useEffect(() => {
		if (!testingMic) {
			return;
		}
		let active = true;
		let unlisten: (() => void) | null = null;
		void onVoiceLevel((payload) => {
			if (active) {
				setTestMicLevel(payload.level);
			}
		}).then((fn) => {
			if (active) {
				unlisten = fn;
			}
			else {
				fn();
			}
		});
		return () => {
			active = false;
			unlisten?.();
		};
	}, [testingMic]);

	useEffect(() => {
		let active = true;
		let unlisten: (() => void) | null = null;
		void onModelDownloadProgress((payload) => {
			if (!active) {
				return;
			}
			setDownloadProgress(prev => ({ ...prev, [payload.modelKey]: payload }));
			if (payload.stage === "ready") {
				setDownloadProgress((prev) => {
					const next = { ...prev };
					delete next[payload.modelKey];
					return next;
				});
				void refreshModelStatuses();
			}
		}).then((fn) => {
			if (active) {
				unlisten = fn;
			}
			else {
				fn();
			}
		});
		return () => {
			active = false;
			unlisten?.();
		};
	}, [refreshModelStatuses]);

	useEffect(() => {
		return () => {
			void stopMicTest().catch(() => {});
		};
	}, []);

	const toggleTestMic = async () => {
		if (testingMic) {
			await stopMicTest().catch(() => {});
			setTestingMic(false);
			setTestMicLevel(0);
			return;
		}
		try {
			await startMicTest(voiceInputDeviceName || null, voiceInputGain);
			setTestingMic(true);
			void refreshMicDevices();
		}
		catch (err) {
			onNotify?.({
				ok: false,
				message: err instanceof Error
					? err.message
					: typeof err === "string"
						? err
						: "Could not access microphone.",
			});
		}
	};

	const handleDownloadModel = async (key: TVoiceLocalModel) => {
		try {
			setDownloadProgress(prev => ({
				...prev,
				[key]: {
					modelKey: key,
					downloadedBytes: 0,
					totalBytes: LOCAL_WHISPER_MODELS[key].sizeBytes,
					percent: 0,
					stage: "downloading",
				},
			}));
			await downloadModel(key);
			await refreshModelStatuses();
			onNotify?.({ ok: true, message: `${LOCAL_WHISPER_MODELS[key].label} downloaded.` });
		}
		catch (err) {
			setDownloadProgress((prev) => {
				const next = { ...prev };
				delete next[key];
				return next;
			});
			await refreshModelStatuses();
			const msg = err instanceof Error
				? err.message
				: typeof err === "string"
					? err
					: "Failed to download model.";
			if (!msg.toLowerCase().includes("cancel")) {
				onNotify?.({ ok: false, message: msg });
			}
		}
	};

	const handleDeleteModel = async (key: TVoiceLocalModel) => {
		try {
			await deleteModel(key);
			await refreshModelStatuses();
			onNotify?.({ ok: true, message: `Removed ${LOCAL_WHISPER_MODELS[key].label} from disk.` });
		}
		catch (err) {
			onNotify?.({
				ok: false,
				message: err instanceof Error
					? err.message
					: typeof err === "string"
						? err
						: "Could not delete model.",
			});
		}
	};

	const selectedModelMeta = LOCAL_WHISPER_MODELS[voiceLocalModel] ?? LOCAL_WHISPER_MODELS["base.en"];
	const showEnglishOnlyHint = voiceEngine === "local"
		&& !selectedModelMeta.multilingual
		&& voiceLanguage !== "en";

	return (
		<div className="space-y-4">
			<div>
				<h2 className="text-sm font-semibold text-foreground">Voice Dictation</h2>
				<p className="text-xs text-muted-foreground">
					Configure native offline Whisper or cloud Whisper APIs for real-time dictation.
				</p>
			</div>

			{onOpenShortcuts && (
				<div className="flex items-center justify-between rounded-md border bg-muted/20 px-3 py-2 text-xs">
					<div>
						<p className="font-medium text-foreground">Global Dictation Shortcut</p>
						<p className="text-[11px] text-muted-foreground">
							Customize this binding in the Shortcuts tab
						</p>
					</div>
					<button
						type="button"
						onClick={onOpenShortcuts}
						className="rounded border bg-background px-2 py-0.5 font-mono text-[11px] text-foreground transition-colors hover:border-primary"
					>
						{displayShortcut(shortcuts.globalVoiceDictation) || "Disabled"}
					</button>
				</div>
			)}

			<div className="space-y-1.5">
				<span className="block text-xs font-medium text-foreground">Transcription Engine</span>
				<div className="grid grid-cols-3 gap-1.5">
					{(
						[
							{ id: "local", label: "Local Offline", sub: "Native · Live drafts" },
							{ id: "groq", label: "Groq Whisper", sub: "Cloud · Per phrase" },
							{ id: "openai", label: "OpenAI", sub: "Cloud · Per phrase" },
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
				<div className="space-y-2">
					<div className="flex items-center justify-between">
						<span className="text-xs font-medium text-foreground">Offline Whisper Models (GGML)</span>
						<span className="text-[10px] text-muted-foreground">
							Downloaded once to AppData
						</span>
					</div>
					<div className="space-y-1.5">
						{(Object.keys(LOCAL_WHISPER_MODELS) as TVoiceLocalModel[]).map((key) => {
							const meta = LOCAL_WHISPER_MODELS[key];
							const status = modelStatuses.find(m => m.key === key);
							const progress = downloadProgress[key];
							const isSelected = voiceLocalModel === key;
							const isDownloading = Boolean(progress || status?.downloading);
							const isDownloaded = Boolean(status?.downloaded);

							return (
								<div
									key={key}
									className={cn(
										"rounded-md border px-2.5 py-2 transition-colors",
										isSelected
											? "border-primary bg-primary/10"
											: "bg-muted/15 hover:bg-muted/30",
									)}
								>
									<div className="flex items-center justify-between gap-2">
										<button
											type="button"
											onClick={() => void updateVoiceLocalModel(key)}
											className="flex min-w-0 flex-1 items-center gap-2 text-left"
										>
											<span
												className={cn(
													"flex size-3.5 flex-shrink-0 items-center justify-center rounded-full border",
													isSelected
														? "border-primary bg-primary text-primary-foreground"
														: "border-muted-foreground/40",
												)}
											>
												{isSelected && <Check className="size-2.5" />}
											</span>
											<div className="min-w-0">
												<div className="flex items-center gap-1.5">
													<span className="text-xs font-medium text-foreground">{meta.label}</span>
													{isDownloaded && (
														<span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-500">
															Downloaded
														</span>
													)}
												</div>
												<p className="text-[10px] text-muted-foreground">
													{meta.sizeHint} · {formatBytes(meta.sizeBytes)}
												</p>
											</div>
										</button>

										{isTauri() && (
											<div className="flex flex-shrink-0 items-center gap-1">
												{isDownloading
													? (
															<Button
																type="button"
																variant="ghost"
																size="sm"
																className="h-6 px-2 text-[11px]"
																onClick={() => void cancelModelDownload(key)}
															>
																<X className="size-3" />
																Cancel
															</Button>
														)
													: isDownloaded
														? (
																<Button
																	type="button"
																	variant="ghost"
																	size="icon"
																	className="size-6 text-muted-foreground hover:text-destructive [&_svg]:size-3"
																	onClick={() => void handleDeleteModel(key)}
																	title={`Delete ${meta.label} from disk`}
																	aria-label={`Delete ${meta.label}`}
																>
																	<Trash2 />
																</Button>
															)
														: (
																<Button
																	type="button"
																	variant="outline"
																	size="sm"
																	className="h-6 px-2 text-[11px]"
																	onClick={() => void handleDownloadModel(key)}
																>
																	<Download className="size-3" />
																	Download
																</Button>
															)}
											</div>
										)}
									</div>

									{isDownloading && (
										<div className="mt-2 space-y-1">
											<div className="flex items-center justify-between text-[10px] text-muted-foreground">
												<span className="flex items-center gap-1">
													<Loader2 className="size-2.5 animate-spin text-primary" />
													{progress?.stage === "verifying"
														? "Verifying SHA-256…"
														: "Downloading…"}
												</span>
												<span className="font-mono tabular-nums">{progress?.percent ?? 0}%</span>
											</div>
											<div className="h-1 w-full overflow-hidden rounded-full bg-muted">
												<div
													className="h-full rounded-full bg-primary transition-all duration-150"
													style={{ width: `${Math.max(4, progress?.percent ?? 0)}%` }}
												/>
											</div>
										</div>
									)}
								</div>
							);
						})}
					</div>
				</div>
			)}

			{(voiceEngine === "groq" || voiceEngine === "openai") && (
				<VoiceApiKeyField
					provider={voiceEngine}
					configured={voiceEngine === "groq"
						? voiceGroqApiKeyConfigured
						: voiceOpenAiApiKeyConfigured}
					migrationError={voiceApiKeyMigrationError}
					onSave={voiceEngine === "groq"
						? updateVoiceGroqApiKey
						: updateVoiceOpenAiApiKey}
				/>
			)}
			{voiceEngine === "local" && voiceApiKeyMigrationError && (
				<p role="alert" className="text-[11px] text-destructive">{voiceApiKeyMigrationError}</p>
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
				{showEnglishOnlyHint && (
					<p className="text-[11px] text-amber-500">
						The selected offline model is English-only. Switch to Base (Multilingual) for other languages.
					</p>
				)}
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
								onClick={() => void refreshMicDevices()}
								title="Refresh microphone list"
								aria-label="Refresh microphone list"
							>
								<RefreshCw />
							</Button>
						</div>
					</div>
					<Select
						value={voiceInputDeviceName || SYSTEM_DEFAULT_DEVICE_VALUE}
						onValueChange={(val) => {
							const nextName = val === SYSTEM_DEFAULT_DEVICE_VALUE
								? ""
								: val;
							void updateVoiceInputDeviceName(nextName);
							if (testingMic) {
								void startMicTest(nextName || null, voiceInputGain).catch(() => {});
							}
						}}
					>
						<SelectTrigger className="h-8 text-xs">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={SYSTEM_DEFAULT_DEVICE_VALUE} className="text-xs">
								System Default Microphone
							</SelectItem>
							{micDevices.map(name => (
								<SelectItem key={name} value={name} className="text-xs">
									{name}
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
						<p className="font-medium text-foreground">Live Drafts While Speaking</p>
						<p className="text-[11px] text-muted-foreground">
							Show faded draft text every ~0.8s while speaking offline before committing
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
	);
}
