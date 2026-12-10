import { isTauri } from "@tauri-apps/api/core";
import { LazyStore } from "@tauri-apps/plugin-store";
import { z } from "zod";
import { create } from "zustand";

import { normalizeTagList } from "@/features/notes/lib/tags";
import { STARTER_SNIPPETS, STARTER_SNIPPETS_VERSION } from "@/features/snippets/lib/snippet-variables";

// ----------------------------------------------------------------------

const tauriSnippetStore = new LazyStore(".snippets.dat", { autoSave: 400 });

export const snippetSchema = z.object({
	id: z.string().min(1),
	title: z.string().min(1).max(80),
	description: z.string().max(200).optional().default(""),
	language: z.string().min(1).max(24).default("ts"),
	code: z.string(),
	tags: z.array(z.string().min(1).max(24)).max(8).optional().default([]),
	pinned: z.boolean().optional().default(false),
	usageCount: z.number().int().min(0).optional().default(0),
	createdAt: z.number(),
	updatedAt: z.number(),
});

export type TSnippet = z.infer<typeof snippetSchema>;

export interface SnippetDraftInput {
	title?: string;
	description?: string;
	language?: string;
	code: string;
	tags?: string[];
}

interface ISnippetState {
	snippets: TSnippet[];
	dialogOpen: boolean;
	pendingDraft: SnippetDraftInput | null;
	selectedSnippetId: string | null;
	_hasHydrated: boolean;
}

interface ISnippetActions {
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

function generateId(): string {
	return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
		? crypto.randomUUID()
		: `snip-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function buildStarterSnippets(): TSnippet[] {
	const now = Date.now();
	return STARTER_SNIPPETS.map((seed, idx) => ({
		id: generateId(),
		title: seed.title,
		description: seed.description,
		language: seed.language,
		code: seed.code,
		tags: normalizeTagList(seed.tags),
		pinned: idx === 0,
		usageCount: 0,
		createdAt: now + idx,
		updatedAt: now + idx,
	}));
}

async function persistSnippets(snippets: TSnippet[]) {
	if (!isTauri()) {
		if (typeof localStorage !== "undefined") {
			localStorage.setItem("devtask:snippets", JSON.stringify(snippets));
			localStorage.setItem("devtask:snippets:seedVersion", String(STARTER_SNIPPETS_VERSION));
		}
		return;
	}
	await tauriSnippetStore.set("snippets", snippets);
	await tauriSnippetStore.set("seeded", true);
	await tauriSnippetStore.set("seedVersion", STARTER_SNIPPETS_VERSION);
	await tauriSnippetStore.save();
}

function mergeMissingStarterSnippets(existing: TSnippet[]): { list: TSnippet[]; added: boolean } {
	const existingTitles = new Set(existing.map(s => s.title.toLowerCase()));
	const missingSeeds = STARTER_SNIPPETS.filter(seed => !existingTitles.has(seed.title.toLowerCase()));
	if (missingSeeds.length === 0) {
		return { list: existing, added: false };
	}
	const now = Date.now();
	const additions: TSnippet[] = missingSeeds.map((seed, idx) => ({
		id: generateId(),
		title: seed.title,
		description: seed.description,
		language: seed.language,
		code: seed.code,
		tags: normalizeTagList(seed.tags),
		pinned: false,
		usageCount: 0,
		createdAt: now + idx,
		updatedAt: now + idx,
	}));
	return {
		list: [
			...additions,
			...existing,
		],
		added: true,
	};
}

export function sortSnippets(list: TSnippet[]): TSnippet[] {
	return [...list].sort((a, b) => {
		if (Boolean(a.pinned) !== Boolean(b.pinned)) {
			return a.pinned
				? -1
				: 1;
		}
		return b.updatedAt - a.updatedAt;
	});
}

export const useSnippetStore = create<ISnippetState & ISnippetActions>()((set, get) => ({
	snippets: [],
	dialogOpen: false,
	pendingDraft: null,
	selectedSnippetId: null,
	_hasHydrated: false,

	openSnippetsDialog: (options) => {
		const { snippets, selectedSnippetId } = get();
		const nextSelected = options?.snippetId
			?? selectedSnippetId
			?? sortSnippets(snippets)[0]?.id
			?? null;
		set({
			dialogOpen: true,
			pendingDraft: options?.draft ?? null,
			selectedSnippetId: nextSelected,
		});
	},

	closeSnippetsDialog: () => {
		set({ dialogOpen: false, pendingDraft: null });
	},

	clearPendingDraft: () => {
		set({ pendingDraft: null });
	},

	selectSnippet: (id) => {
		set({ selectedSnippetId: id });
	},

	addSnippet: async (input) => {
		const now = Date.now();
		const created: TSnippet = {
			id: generateId(),
			title: input.title.trim().slice(0, 80) || "Untitled Snippet",
			description: (input.description ?? "").trim().slice(0, 200),
			language: (input.language || "ts").trim(),
			code: input.code,
			tags: normalizeTagList(input.tags ?? []),
			pinned: false,
			usageCount: 0,
			createdAt: now,
			updatedAt: now,
		};
		const next = [
			created,
			...get().snippets,
		];
		set({
			snippets: next,
			selectedSnippetId: created.id,
			pendingDraft: null,
		});
		await persistSnippets(next);
		return created;
	},

	updateSnippet: async (id, patch) => {
		const existing = get().snippets.find(s => s.id === id);
		if (!existing) {
			return false;
		}
		const now = Date.now();
		const updated: TSnippet = {
			...existing,
			...(patch.title !== undefined
				? { title: patch.title.trim().slice(0, 80) || existing.title }
				: {}),
			...(patch.description !== undefined
				? {
						description: patch.description.trim().slice(0, 200),
					}
				: {}),
			...(patch.language !== undefined
				? { language: patch.language.trim() || existing.language }
				: {}),
			...(patch.code !== undefined
				? { code: patch.code }
				: {}),
			...(patch.tags !== undefined
				? {
						tags: normalizeTagList(patch.tags),
					}
				: {}),
			...(patch.pinned !== undefined
				? { pinned: patch.pinned }
				: {}),
			updatedAt: now,
		};
		const next = get().snippets.map(s => (s.id === id
			? updated
			: s));
		set({ snippets: next });
		await persistSnippets(next);
		return true;
	},

	deleteSnippet: async (id) => {
		const next = get().snippets.filter(s => s.id !== id);
		const currentSelected = get().selectedSnippetId;
		set({
			snippets: next,
			selectedSnippetId: currentSelected === id
				? (sortSnippets(next)[0]?.id ?? null)
				: currentSelected,
		});
		await persistSnippets(next);
	},

	togglePinSnippet: async (id) => {
		const target = get().snippets.find(s => s.id === id);
		if (!target) {
			return;
		}
		await get().updateSnippet(id, { pinned: !target.pinned });
	},

	recordSnippetUse: async (id) => {
		const next = get().snippets.map(s =>
			s.id === id
				? { ...s, usageCount: (s.usageCount ?? 0) + 1 }
				: s,
		);
		set({ snippets: next });
		await persistSnippets(next);
	},

	importSnippets: async (incoming) => {
		const parsed = z.array(snippetSchema).safeParse(incoming);
		if (!parsed.success || parsed.data.length === 0) {
			return 0;
		}
		const existingById = new Map(get().snippets.map(s => [s.id, s]));
		let addedOrUpdated = 0;
		for (const item of parsed.data) {
			existingById.set(item.id, {
				...item,
				tags: normalizeTagList(item.tags ?? []),
			});
			addedOrUpdated += 1;
		}
		const next = [
			...existingById.values(),
		];
		set({ snippets: next });
		await persistSnippets(next);
		return addedOrUpdated;
	},
}));

async function hydrateSnippetStore() {
	try {
		if (!isTauri()) {
			const rawLocal = typeof localStorage !== "undefined"
				? localStorage.getItem("devtask:snippets")
				: null;
			const localSeedVer = Number(
				(typeof localStorage !== "undefined"
					? localStorage.getItem("devtask:snippets:seedVersion")
					: null) ?? "0",
			);
			if (rawLocal) {
				const parsed = z.array(snippetSchema).safeParse(JSON.parse(rawLocal));
				if (parsed.success) {
					const merged = localSeedVer < STARTER_SNIPPETS_VERSION
						? mergeMissingStarterSnippets(parsed.data)
						: { list: parsed.data, added: false };
					if (merged.added) {
						await persistSnippets(merged.list);
					}
					const sorted = sortSnippets(merged.list);
					useSnippetStore.setState({
						snippets: merged.list,
						selectedSnippetId: sorted[0]?.id ?? null,
					});
					return;
				}
			}
			const starters = buildStarterSnippets();
			useSnippetStore.setState({
				snippets: starters,
				selectedSnippetId: starters[0]?.id ?? null,
			});
			return;
		}

		const [rawSnippets, rawSeeded, rawSeedVersion] = await Promise.all([
			tauriSnippetStore.get("snippets"),
			tauriSnippetStore.get("seeded"),
			tauriSnippetStore.get("seedVersion"),
		]);

		const parsed = z.array(snippetSchema).safeParse(rawSnippets);
		if (parsed.success && (parsed.data.length > 0 || rawSeeded === true)) {
			const currentSeedVer = typeof rawSeedVersion === "number"
				? rawSeedVersion
				: 1;
			const merged = currentSeedVer < STARTER_SNIPPETS_VERSION
				? mergeMissingStarterSnippets(parsed.data)
				: { list: parsed.data, added: false };
			if (merged.added || currentSeedVer < STARTER_SNIPPETS_VERSION) {
				await persistSnippets(merged.list);
			}
			const sorted = sortSnippets(merged.list);
			useSnippetStore.setState({
				snippets: merged.list,
				selectedSnippetId: sorted[0]?.id ?? null,
			});
			return;
		}

		const starters = buildStarterSnippets();
		useSnippetStore.setState({
			snippets: starters,
			selectedSnippetId: starters[0]?.id ?? null,
		});
		await persistSnippets(starters);
	}
	catch (error) {
		console.error("Failed to hydrate snippet store:", error);
	}
	finally {
		useSnippetStore.setState({ _hasHydrated: true });
	}
}

void hydrateSnippetStore();
