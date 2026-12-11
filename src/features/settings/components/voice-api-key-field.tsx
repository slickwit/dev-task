import { Eye, EyeOff } from "lucide-react";
import { useEffect, useState } from "react";

import { getVoiceProviderApiKeyHint } from "@/features/settings/api/settings.api";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

interface VoiceApiKeyFieldProps {
	provider: "groq" | "openai";
	configured: boolean;
	migrationError: string | null;
	onSave: (apiKey: string) => Promise<void>;
}

export function VoiceApiKeyField({ provider, configured, migrationError, onSave }: VoiceApiKeyFieldProps) {
	const [apiKey, setApiKey] = useState("");
	const [showApiKey, setShowApiKey] = useState(false);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [apiKeyHint, setApiKeyHint] = useState<string | null>(null);
	const providerLabel = provider === "groq"
		? "Groq"
		: "OpenAI";

	useEffect(() => {
		let active = true;
		setApiKeyHint(null);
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

	async function saveKey(nextKey: string) {
		setSaving(true);
		setError(null);
		try {
			await onSave(nextKey);
			setApiKey("");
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

	return (
		<div className="space-y-1.5">
			<label className="block text-xs font-medium text-foreground" htmlFor={`voice-${provider}-api-key`}>
				{providerLabel} API Key
			</label>
			{configured && (
				<p className="text-[11px] text-muted-foreground">
					Current key: <span className="font-mono">{apiKeyHint ?? "Loading key hint…"}</span>
				</p>
			)}
			<div className="flex gap-2">
				<div className="relative flex min-w-0 flex-1 items-center">
					<Input
						id={`voice-${provider}-api-key`}
						type={showApiKey ? "text" : "password"}
						value={apiKey}
						onChange={event => setApiKey(event.target.value)}
						maxLength={512}
						placeholder={configured
							? "Enter a new key to replace the saved key"
							: provider === "groq"
								? "gsk_..."
								: "sk-..."}
						autoComplete="off"
						className="h-8 pr-8 font-mono text-xs"
					/>
					<button
						type="button"
						onClick={() => setShowApiKey(previous => !previous)}
						className="absolute right-2 text-muted-foreground hover:text-foreground"
						aria-label={showApiKey ? "Hide API key" : "Show API key"}
					>
						{showApiKey
							? <EyeOff className="size-3.5" />
							: <Eye className="size-3.5" />}
					</button>
				</div>
				<Button type="button" size="sm" className="h-8" disabled={saving || !apiKey.trim()} onClick={() => void saveKey(apiKey)}>
					{saving ? "Saving…" : "Save"}
				</Button>
				{configured && (
					<Button type="button" size="sm" variant="outline" className="h-8" disabled={saving} onClick={() => void saveKey("")}>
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
