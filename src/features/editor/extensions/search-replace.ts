import type { Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

// ----------------------------------------------------------------------

export interface SearchMatch {
	from: number;
	to: number;
}

export interface SearchPluginState {
	searchTerm: string;
	caseSensitive: boolean;
	currentIndex: number;
	matches: SearchMatch[];
	decorations: DecorationSet;
}

interface SearchMeta {
	searchTerm?: string;
	caseSensitive?: boolean;
	currentIndex?: number;
	clear?: boolean;
}

export const searchReplacePluginKey = new PluginKey<SearchPluginState>("searchReplace");

/**
 * Finds all non-overlapping occurrences of `searchTerm` across every textblock
 * in a ProseMirror document (even across bold/italic/code inline mark boundaries).
 */
export function findMatchesInDoc(
	doc: ProseMirrorNode,
	searchTerm: string,
	caseSensitive: boolean,
): SearchMatch[] {
	if (!searchTerm) {
		return [];
	}

	const needle = caseSensitive
		? searchTerm
		: searchTerm.toLowerCase();
	const matches: SearchMatch[] = [];

	doc.descendants((node, pos) => {
		if (!node.isTextblock) {
			return true;
		}

		// Map each character index inside the textblock to its ProseMirror document position
		let text = "";
		const charPositions: number[] = [];

		node.forEach((child, offset) => {
			if (child.isText && child.text) {
				const base = pos + 1 + offset;
				for (let i = 0; i < child.text.length; i++) {
					text += child.text[i];
					charPositions.push(base + i);
				}
			}
			else if (child.isLeaf) {
				// Treat inline leaf nodes (e.g. hardBreak) as a break character
				text += "\n";
				charPositions.push(pos + 1 + offset);
			}
		});

		if (!text) {
			return false;
		}

		const haystack = caseSensitive
			? text
			: text.toLowerCase();
		let index = haystack.indexOf(needle);
		while (index !== -1) {
			const startPos = charPositions[index];
			const endPos = charPositions[index + needle.length - 1] + 1;
			matches.push({ from: startPos, to: endPos });
			index = haystack.indexOf(needle, index + needle.length);
		}

		return false;
	});

	return matches;
}

function buildDecorations(
	doc: ProseMirrorNode,
	matches: SearchMatch[],
	currentIndex: number,
): DecorationSet {
	if (matches.length === 0) {
		return DecorationSet.empty;
	}
	const decorations = matches.map((match, idx) =>
		Decoration.inline(match.from, match.to, {
			class: idx === currentIndex
				? "search-match search-match-active"
				: "search-match",
		}),
	);
	return DecorationSet.create(doc, decorations);
}

function computeState(
	doc: ProseMirrorNode,
	searchTerm: string,
	caseSensitive: boolean,
	requestedIndex: number,
): SearchPluginState {
	const matches = findMatchesInDoc(doc, searchTerm, caseSensitive);
	const currentIndex = matches.length === 0
		? 0
		: ((requestedIndex % matches.length) + matches.length) % matches.length;
	return {
		searchTerm,
		caseSensitive,
		currentIndex,
		matches,
		decorations: buildDecorations(doc, matches, currentIndex),
	};
}

export const SearchReplace = Extension.create({
	name: "searchReplace",

	addProseMirrorPlugins() {
		return [
			new Plugin<SearchPluginState>({
				key: searchReplacePluginKey,
				state: {
					init(): SearchPluginState {
						return {
							searchTerm: "",
							caseSensitive: false,
							currentIndex: 0,
							matches: [],
							decorations: DecorationSet.empty,
						};
					},
					apply(tr, prev, _oldState, newState): SearchPluginState {
						const meta = tr.getMeta(searchReplacePluginKey) as SearchMeta | undefined;
						if (meta?.clear) {
							return {
								searchTerm: "",
								caseSensitive: prev.caseSensitive,
								currentIndex: 0,
								matches: [],
								decorations: DecorationSet.empty,
							};
						}
						if (meta || (tr.docChanged && prev.searchTerm)) {
							const nextTerm = meta?.searchTerm ?? prev.searchTerm;
							const nextCase = meta?.caseSensitive ?? prev.caseSensitive;
							const nextIndex = meta?.currentIndex ?? prev.currentIndex;
							return computeState(newState.doc, nextTerm, nextCase, nextIndex);
						}
						return prev;
					},
				},
				props: {
					decorations(state) {
						return searchReplacePluginKey.getState(state)?.decorations ?? DecorationSet.empty;
					},
				},
			}),
		];
	},
});

export function getSearchState(editor: Editor): SearchPluginState {
	return searchReplacePluginKey.getState(editor.state) ?? {
		searchTerm: "",
		caseSensitive: false,
		currentIndex: 0,
		matches: [],
		decorations: DecorationSet.empty,
	};
}

export function scrollActiveMatchIntoView(editor: Editor) {
	const state = getSearchState(editor);
	const match = state.matches[state.currentIndex];
	if (!match) {
		return;
	}
	requestAnimationFrame(() => {
		try {
			const domInfo = editor.view.domAtPos(match.from);
			const node = domInfo.node;
			const el = node instanceof HTMLElement
				? node
				: node.parentElement;
			el?.scrollIntoView({ behavior: "smooth", block: "center" });
		}
		catch {
			// Ignore if view unmounted mid-frame
		}
	});
}

export function updateSearch(
	editor: Editor,
	params: { searchTerm?: string; caseSensitive?: boolean; currentIndex?: number },
) {
	const tr = editor.state.tr
		.setMeta("addToHistory", false)
		.setMeta(searchReplacePluginKey, params);
	editor.view.dispatch(tr);
	scrollActiveMatchIntoView(editor);
}

export function clearSearch(editor: Editor) {
	const tr = editor.state.tr
		.setMeta("addToHistory", false)
		.setMeta(searchReplacePluginKey, { clear: true });
	editor.view.dispatch(tr);
}

export function stepSearchMatch(editor: Editor, delta: 1 | -1) {
	const state = getSearchState(editor);
	if (state.matches.length === 0) {
		return;
	}
	updateSearch(editor, { currentIndex: state.currentIndex + delta });
}

export function replaceCurrentMatch(editor: Editor, replaceTerm: string): boolean {
	const state = getSearchState(editor);
	const match = state.matches[state.currentIndex];
	if (!match) {
		return false;
	}
	const tr = editor.state.tr.insertText(replaceTerm, match.from, match.to);
	editor.view.dispatch(tr);
	scrollActiveMatchIntoView(editor);
	return true;
}

export function replaceAllMatches(editor: Editor, replaceTerm: string): number {
	const state = getSearchState(editor);
	if (state.matches.length === 0) {
		return 0;
	}
	// Replace in reverse document order so earlier positions stay valid in one undoable transaction
	let tr = editor.state.tr;
	for (let i = state.matches.length - 1; i >= 0; i--) {
		const { from, to } = state.matches[i];
		tr = tr.insertText(replaceTerm, from, to);
	}
	editor.view.dispatch(tr);
	return state.matches.length;
}
