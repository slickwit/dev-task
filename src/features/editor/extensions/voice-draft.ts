import type { Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import type { VoiceDraftMeta, VoiceDraftState } from "@/features/editor/types/editor.types";

// ----------------------------------------------------------------------

export const voiceDraftPluginKey = new PluginKey<VoiceDraftState>("voiceDraft");

function emptyDraftState(): VoiceDraftState {
	return {
		text: "",
		pos: 0,
		decorations: DecorationSet.empty,
	};
}

function buildDraftDecorations(
	doc: ProseMirrorNode,
	text: string,
	pos: number,
): DecorationSet {
	if (!text) {
		return DecorationSet.empty;
	}

	const clampedPos = Math.max(0, Math.min(pos, doc.content.size));
	const charBefore = clampedPos > 1
		? doc.textBetween(clampedPos - 1, clampedPos, "")
		: "";
	const displayText = charBefore && !/\s/.test(charBefore)
		? ` ${text}`
		: text;

	const widget = Decoration.widget(
		clampedPos,
		() => {
			const span = document.createElement("span");
			span.className = "voice-draft-widget";
			span.setAttribute("aria-live", "polite");
			span.textContent = displayText;
			return span;
		},
		{ side: 1, key: "voice-draft-active" },
	);

	return DecorationSet.create(doc, [widget]);
}

export const VoiceDraft = Extension.create({
	name: "voiceDraft",

	addProseMirrorPlugins() {
		return [
			new Plugin<VoiceDraftState>({
				key: voiceDraftPluginKey,
				state: {
					init(): VoiceDraftState {
						return emptyDraftState();
					},
					apply(tr, prev, _oldState, newState): VoiceDraftState {
						const meta = tr.getMeta(voiceDraftPluginKey) as VoiceDraftMeta | undefined;
						if (meta && "clear" in meta) {
							return emptyDraftState();
						}
						if (meta && "text" in meta) {
							if (!meta.text) {
								return emptyDraftState();
							}
							const rawPos = meta.pos ?? newState.selection.to;
							const pos = Math.max(0, Math.min(rawPos, newState.doc.content.size));
							return {
								text: meta.text,
								pos,
								decorations: buildDraftDecorations(newState.doc, meta.text, pos),
							};
						}
						if (prev.text && tr.docChanged) {
							const mappedPos = Math.max(
								0,
								Math.min(tr.mapping.map(prev.pos), newState.doc.content.size),
							);
							return {
								text: prev.text,
								pos: mappedPos,
								decorations: buildDraftDecorations(newState.doc, prev.text, mappedPos),
							};
						}
						return prev;
					},
				},
				props: {
					decorations(state) {
						return voiceDraftPluginKey.getState(state)?.decorations ?? DecorationSet.empty;
					},
				},
			}),
		];
	},
});

export function setVoiceDraft(editor: Editor, text: string, pos?: number): void {
	if (editor.isDestroyed) {
		return;
	}
	const tr = editor.state.tr
		.setMeta("addToHistory", false)
		.setMeta(voiceDraftPluginKey, { text, pos });
	editor.view.dispatch(tr);
}

export function clearVoiceDraft(editor: Editor): void {
	if (editor.isDestroyed) {
		return;
	}
	const current = voiceDraftPluginKey.getState(editor.state);
	if (!current?.text) {
		return;
	}
	const tr = editor.state.tr
		.setMeta("addToHistory", false)
		.setMeta(voiceDraftPluginKey, { clear: true });
	editor.view.dispatch(tr);
}
