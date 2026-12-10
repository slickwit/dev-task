import { Eye, EyeOff, Lock, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";

import type { TFile } from "@/features/notes/store/file.store";

import { getFileDisplayName } from "@/features/notes/lib/file-display";
import { useFileStore } from "@/features/notes/store/file.store";
import { Button } from "@/shared/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";

// ----------------------------------------------------------------------

interface EncryptNoteDialogProps {
	file: TFile | null;
	onClose: () => void;
	onSuccess: (message: string) => void;
}

const MIN_PASSWORD_LENGTH = 4;

export default function EncryptNoteDialog({
	file,
	onClose,
	onSuccess,
}: EncryptNoteDialogProps) {
	const [password, setPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [showPassword, setShowPassword] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);
	const encryptFile = useFileStore(state => state.encryptFile);

	useEffect(() => {
		if (file) {
			setPassword("");
			setConfirmPassword("");
			setShowPassword(false);
			setError(null);
			setSubmitting(false);
		}
	}, [file]);

	if (!file) {
		return null;
	}

	const displayName = getFileDisplayName(file, 36);

	const handleSubmit = async (event: React.FormEvent) => {
		event.preventDefault();
		if (submitting) {
			return;
		}
		if (password.length < MIN_PASSWORD_LENGTH) {
			setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
			return;
		}
		if (password !== confirmPassword) {
			setError("Passwords do not match.");
			return;
		}

		setError(null);
		setSubmitting(true);
		const result = await encryptFile(file.id, password);
		setSubmitting(false);

		if (!result.ok) {
			setError(result.error ?? "Failed to encrypt note.");
			return;
		}

		onSuccess(`Encrypted & locked "${displayName}"`);
		onClose();
	};

	return (
		<Dialog
			open={Boolean(file)}
			onOpenChange={(open) => {
				if (!open && !submitting) {
					onClose();
				}
			}}
		>
			<DialogContent className="overflow-hidden sm:max-w-[420px]">
				<DialogHeader className="min-w-0">
					<div className="flex min-w-0 items-center gap-2.5">
						<div className="flex size-9 flex-shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500">
							<Lock className="size-4" />
						</div>
						<div className="min-w-0 flex-1">
							<DialogTitle className="truncate text-base">
								Encrypt &amp; Lock Note
							</DialogTitle>
							<DialogDescription className="truncate text-xs">
								{displayName}
							</DialogDescription>
						</div>
					</div>
				</DialogHeader>

				<form onSubmit={e => void handleSubmit(e)} className="space-y-3">
					<div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-muted-foreground">
						<ShieldAlert className="mt-0.5 size-3.5 flex-shrink-0 text-amber-500" />
						<p className="leading-relaxed">
							Encrypted locally using <span className="font-medium text-foreground">AES-256-GCM + Argon2id</span>.
							There is no password recovery — if you forget this password, the note cannot be decrypted.
						</p>
					</div>

					<div className="space-y-2">
						<div className="relative">
							<Input
								type={showPassword ? "text" : "password"}
								placeholder="Enter password (min. 4 characters)"
								value={password}
								onChange={(e) => {
									setPassword(e.target.value);
									if (error) {
										setError(null);
									}
								}}
								autoFocus
								disabled={submitting}
								className="pr-9 text-sm"
							/>
							<button
								type="button"
								onClick={() => setShowPassword(prev => !prev)}
								className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
								aria-label={showPassword ? "Hide password" : "Show password"}
								tabIndex={-1}
							>
								{showPassword
									? <EyeOff className="size-4" />
									: <Eye className="size-4" />}
							</button>
						</div>

						<Input
							type={showPassword ? "text" : "password"}
							placeholder="Confirm password"
							value={confirmPassword}
							onChange={(e) => {
								setConfirmPassword(e.target.value);
								if (error) {
									setError(null);
								}
							}}
							disabled={submitting}
							className="text-sm"
						/>
					</div>

					{error && (
						<p className="text-xs font-medium text-destructive">{error}</p>
					)}

					<DialogFooter className="gap-2 pt-1 sm:gap-2">
						<Button
							type="button"
							variant="ghost"
							size="sm"
							onClick={onClose}
							disabled={submitting}
						>
							Cancel
						</Button>
						<Button
							type="submit"
							size="sm"
							disabled={submitting || !password || !confirmPassword}
						>
							<Lock className="size-3.5" />
							{submitting ? "Encrypting…" : "Encrypt & Lock"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
