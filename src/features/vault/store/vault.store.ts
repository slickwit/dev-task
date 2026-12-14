import { isTauri } from "@tauri-apps/api/core";
import { create } from "zustand";

import { openKeyVaultWindow } from "@/features/vault/api/vault.api";

interface VaultUiState {
	keyVaultOpen: boolean;
	openKeyVault: () => void;
	closeKeyVault: () => void;
}

export const useVaultUiStore = create<VaultUiState>(set => ({
	keyVaultOpen: false,
	openKeyVault: () => {
		if (isTauri()) {
			void openKeyVaultWindow();
			return;
		}
		set({ keyVaultOpen: true });
	},
	closeKeyVault: () => set({ keyVaultOpen: false }),
}));
