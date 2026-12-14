import { ShieldCheck } from "lucide-react";

import type { ExportImportFeedback } from "@/shared/types/shared.types";

import KeyVaultWorkspace from "@/features/vault/components/key-vault-workspace";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/shared/ui/dialog";

interface KeyVaultDialogProps {
	open: boolean;
	onClose: () => void;
	onNotify?: (feedback: ExportImportFeedback) => void;
}

export default function KeyVaultDialog({ open, onClose, onNotify }: KeyVaultDialogProps) {
	return (
		<Dialog open={open} onOpenChange={isOpen => !isOpen && onClose()}>
			<DialogContent className="flex max-h-[86vh] w-[92vw] max-w-4xl flex-col gap-3 overflow-hidden p-5">
				<DialogHeader className="shrink-0">
					<div className="flex items-center gap-2">
						<ShieldCheck className="h-5 w-5 text-emerald-500" />
						<DialogTitle>Key Vault</DialogTitle>
					</div>
					<DialogDescription>
						Encrypted storage (Argon2id + AES-256-GCM) for `.pem`, SSH keys, recovery files, and secrets.
					</DialogDescription>
				</DialogHeader>
				<KeyVaultWorkspace active={open} onNotify={onNotify} />
			</DialogContent>
		</Dialog>
	);
}
