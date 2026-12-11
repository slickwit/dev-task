import type { infer as ZodInfer } from "zod";

import type { snippetSchema } from "@/features/snippets/store/snippet.store";
import type { ExportImportFeedback } from "@/shared/types/shared.types";

export type TSnippet = ZodInfer<typeof snippetSchema>;

export interface SnippetDraftInput {
	title?: string;
	description?: string;
	language?: string;
	code: string;
	tags?: string[];
}

export interface ISnippetState {
	snippets: TSnippet[];
	dialogOpen: boolean;
	pendingDraft: SnippetDraftInput | null;
	selectedSnippetId: string | null;
	_hasHydrated: boolean;
}

export interface ISnippetActions {
	openSnippetsDialog: (options?: { draft?: SnippetDraftInput; snippetId?: string }) => void;
	closeSnippetsDialog: () => void;
	clearPendingDraft: () => void;
	selectSnippet: (id: string | null) => void;
	addSnippet: (input: {
		title: string;
		description?: string;
		language: string;
		code: string;
		tags?: string[];
	}) => Promise<TSnippet>;
	updateSnippet: (
		id: string,
		patch: Partial<Pick<TSnippet, "title" | "description" | "language" | "code" | "tags" | "pinned">>,
	) => Promise<boolean>;
	deleteSnippet: (id: string) => Promise<void>;
	togglePinSnippet: (id: string) => Promise<void>;
	recordSnippetUse: (id: string) => Promise<void>;
	importSnippets: (incoming: TSnippet[]) => Promise<number>;
}

export interface SnippetVariable {
	name: string;
	defaultValue: string;
}

export interface StarterSnippetSeed {
	title: string;
	description: string;
	language: string;
	tags: string[];
	code: string;
}

export interface SnippetsDialogProps {
	onNotify: (feedback: ExportImportFeedback) => void;
}

export interface EditorFormState {
	mode: "create" | "edit";
	editId?: string;
	title: string;
	description: string;
	language: string;
	tagsText: string;
	code: string;
}
