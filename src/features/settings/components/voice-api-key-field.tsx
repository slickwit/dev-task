import { Eye, EyeOff } from "lucide-react";
import { useEffect, useState } from "react";

import { getVoiceProviderApiKey, getVoiceProviderApiKeyHint } from "@/features/settings/api/settings.api";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

interface VoiceApiKeyFieldProps {
	provider: "groq" | "openai";
	configured: boolean;
	migrationError: string | null;
	onSave: (apiKey: string) => Promise<void>;
}

export function VoiceApiKeyField({ provider, configured, migrationError, onSave }: VoiceApiKeyFieldProps) {
	const [apiKeyDraft, setApiKeyDraft] = useState<string | null>(null);
	const [showApiKey, setShowApiKey] = useState(false);
	const [saving, setSaving] = useState(false);
	const [loadingReveal, setLoadingReveal] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [apiKeyHint, setApiKeyHint] = useState<string | null>(null);
	const [revealedKey, setRevealedKey] = useState<string | null>(null);
	const providerLabel = provider === "groq"
		? "Groq"
		: "OpenAI";

	useEffect(() => {
		let active = true;
		setApiKeyDraft(null);
		setShowApiKey(false);
		setApiKeyHint(null);
		setRevealedKey(null);
		setError(null);

		if (configured) {
			void getVoiceProviderApiKeyHint(provider).then((hint) => {
				if (active) {
					setApiKeyHint(hint);
				}
			}).catch((hintError: unknown) => {
				if (active) {
					setError(hintError instanceof Error
						? hintError.message
						: "Could not read the saved API key hint.");
				}
			});
		}
		return () => {
			active = false;
		};
	}, [configured, provider]);

	async function handleToggleShow() {
		if (showApiKey) {
			setShowApiKey(false);
			return;
		}
		setShowApiKey(true);
		if (configured && apiKeyDraft === null && revealedKey === null) {
			setLoadingReveal(true);
			setError(null);
			try {
				const fullKey = await getVoiceProviderApiKey(provider);
				setRevealedKey(fullKey);
			}
			catch (revealError) {
				setError(revealError instanceof Error
					? revealError.message
					: "Could not load saved API key.");
			}
			finally {
				setLoadingReveal(false);
			}
		}
	}

	async function saveKey(nextKey: string) {
		setSaving(true);
		setError(null);
		try {
			await onSave(nextKey);
			setApiKeyDraft(null);
			setRevealedKey(null);
			setShowApiKey(false);
		}
		catch (saveError) {
			setError(saveError instanceof Error
				? saveError.message
				: "Could not save the API key.");
		}
		finally {
			setSaving(false);
		}
	}

	const displayValue = apiKeyDraft
		?? (configured
			? (showApiKey
					? (revealedKey ?? apiKeyHint ?? "")
					: (apiKeyHint ?? ""))
			: "");

	return (
		<div className="space-y-1.5">
			<label className="block text-xs font-medium text-foreground" htmlFor={`voice-${provider}-api-key`}>
				{providerLabel} API Key
			</label>
			<div className="flex gap-2">
				<div className="relative flex min-w-0 flex-1 items-center">
					<Input
						id={`voice-${provider}-api-key`}
						type={showApiKey ? "text" : "password"}
						value={displayValue}
						onChange={event => setApiKeyDraft(event.target.value)}
						maxLength={512}
						placeholder={configured
							? "Enter replacement API key"
							: provider === "groq"
								? "gsk_..."
								: "sk-..."}
						autoComplete="off"
						className="h-8 pr-8 font-mono text-xs"
					/>
					<button
						type="button"
						disabled={loadingReveal}
						onClick={() => void handleToggleShow()}
						className="absolute right-2 text-muted-foreground hover:text-foreground disabled:opacity-50"
						aria-label={showApiKey ? "Hide API key" : "Show API key"}
					>
						{showApiKey
							? <EyeOff className="size-3.5" />
							: <Eye className="size-3.5" />}
					</button>
				</div>
				<Button
					type="button"
					size="sm"
					className="h-8"
					disabled={saving || !apiKeyDraft?.trim()}
					onClick={() => void saveKey(apiKeyDraft ?? "")}
				>
					{saving ? "Saving…" : "Save"}
				</Button>
				{configured && (
					<Button
						type="button"
						size="sm"
						variant="outline"
						className="h-8"
						disabled={saving}
						onClick={() => void saveKey("")}
					>
						Remove
					</Button>
				)}
			</div>
			<p className="text-[11px] text-muted-foreground">
				{migrationError ?? `Saved in your system credential store. Audio is sent directly to ${providerLabel} for transcription.`}
			</p>
			{error && <p role="alert" className="text-[11px] text-destructive">{error}</p>}
		</div>
	);
}
