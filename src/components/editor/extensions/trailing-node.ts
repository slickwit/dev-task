import type { Node, NodeType } from "@tiptap/pm/model";

import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";

function nodeEqualsType({ types, node }: { types: NodeType | NodeType[]; node: Node | null }): boolean {
	if (!node) {
		return false;
	}
	return (Array.isArray(types) && types.includes(node.type)) || node.type === types;
}

/**
 * Extension based on:
 * - https://github.com/ueberdosis/tiptap/blob/v1/packages/tiptap-extensions/src/extensions/TrailingNode.js
 * - https://github.com/remirror/remirror/blob/e0f1bec4a1e8073ce8f5500d62193e52321155b9/packages/prosemirror-trailing-node/src/trailing-node-plugin.ts
 */

export interface TrailingNodeOptions {
	node: string;
	notAfter: string[];
}

export const TrailingNode = Extension.create<TrailingNodeOptions>({
	name: "trailingNode",

	addOptions() {
		return {
			node: "paragraph",
			notAfter: ["paragraph"],
		};
	},

	addProseMirrorPlugins() {
		const plugin = new PluginKey<boolean>(this.name);
		const disabledNodes = Object.values(this.editor.schema.nodes)
			.filter(node => this.options.notAfter.includes(node.name));

		return [
			new Plugin<boolean>({
				key: plugin,
				appendTransaction: (_, __, state) => {
					const { doc, tr, schema } = state;
					const shouldInsertNodeAtEnd = plugin.getState(state);
					const endPosition = doc.content.size;
					const type = schema.nodes[this.options.node];

					if (!shouldInsertNodeAtEnd || !type) {
						return;
					}

					return tr.insert(endPosition, type.create());
				},
				state: {
					init: (_, state) => {
						const lastNode = state.tr.doc.lastChild;
						return !nodeEqualsType({ node: lastNode, types: disabledNodes });
					},
					apply: (tr, value) => {
						if (!tr.docChanged) {
							return value;
						}

						const lastNode = tr.doc.lastChild;
						return !nodeEqualsType({ node: lastNode, types: disabledNodes });
					},
				},
			}),
		];
	},
});
