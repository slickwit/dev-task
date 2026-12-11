import type * as React from "react";

import type { ExportImportFeedback } from "@/shared/types/shared.types";

export interface LayoutProviderProps {
	children?: React.ReactNode;
}

export interface MenuProps {
	sidebarOpen?: boolean;
	onToggleSidebar?: () => void;
}

export interface AboutDialogProps {
	open: boolean;
	onClose: () => void;
}

export interface UpdateToast {
	ok: boolean;
	message: string;
}

export type NotifyExportImport = (feedback: ExportImportFeedback) => void;
