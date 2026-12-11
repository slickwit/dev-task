import CharacterCount from "@tiptap/extension-character-count";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import { ReactNodeViewRenderer } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import bash from "highlight.js/lib/languages/bash";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import css from "highlight.js/lib/languages/css";
import diff from "highlight.js/lib/languages/diff";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import go from "highlight.js/lib/languages/go";
import ini from "highlight.js/lib/languages/ini";
import java from "highlight.js/lib/languages/java";
import js from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import markdown from "highlight.js/lib/languages/markdown";
import pgsql from "highlight.js/lib/languages/pgsql";
import php from "highlight.js/lib/languages/php";
import powershell from "highlight.js/lib/languages/powershell";
import python from "highlight.js/lib/languages/python";
import ruby from "highlight.js/lib/languages/ruby";
import rs from "highlight.js/lib/languages/rust";
import shell from "highlight.js/lib/languages/shell";
import sql from "highlight.js/lib/languages/sql";
import ts from "highlight.js/lib/languages/typescript";
import html from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import { createLowlight } from "lowlight";
import { Markdown } from "tiptap-markdown";

import CodeBlockComponent from "./code-block-component";
import { SearchReplace } from "./search-replace";
import { VoiceDraft } from "./voice-draft";

// ----------------------------------------------------------------------

const lowlight = createLowlight();
lowlight.register("bash", bash);
lowlight.register("cpp", cpp);
lowlight.register("csharp", csharp);
lowlight.register("css", css);
lowlight.register("diff", diff);
lowlight.register("dockerfile", dockerfile);
lowlight.register("go", go);
lowlight.register("html", html);
lowlight.register("ini", ini);
lowlight.register("java", java);
lowlight.register("js", js);
lowlight.register("json", json);
lowlight.register("markdown", markdown);
lowlight.register("php", php);
lowlight.register("postgres", pgsql);
lowlight.register("powershell", powershell);
lowlight.register("python", python);
lowlight.register("rs", rs);
lowlight.register("ruby", ruby);
lowlight.register("shell", shell);
lowlight.register("sql", sql);
lowlight.register("toml", ini);
lowlight.register("ts", ts);
lowlight.register("yaml", yaml);

export const extensions = [
	CodeBlockLowlight.extend({
		addNodeView() {
			return ReactNodeViewRenderer(CodeBlockComponent);
		},
	}).configure({
		lowlight,
		defaultLanguage: "ts",
	}),
	StarterKit.configure({
		heading: {
			levels: [1, 2, 3],
			HTMLAttributes: {
				class: "font-bold tracking-tight",
			},
		},
		paragraph: {
			HTMLAttributes: {
				class: "leading-7",
			},
		},
		blockquote: {
			HTMLAttributes: {
				class: "my-6 pl-4 border-l-4 border-solid border-border",
			},
		},
		bulletList: {
			HTMLAttributes: {
				class: "p-0.5 my-5 mx-4",
			},
		},
		orderedList: {
			HTMLAttributes: {
				class: "p-0.5 my-5 mx-4",
			},
		},
		link: {
			openOnClick: false,
			autolink: true,
			linkOnPaste: true,
			HTMLAttributes: {
				class: "text-primary underline underline-offset-2 cursor-pointer",
				rel: "noopener noreferrer",
			},
		},
		codeBlock: false,
	}),
	TaskList.configure({
		HTMLAttributes: {
			class: "my-3 space-y-1.5",
		},
	}),
	TaskItem.configure({
		nested: true,
	}),
	CharacterCount,
	SearchReplace,
	VoiceDraft,
	Markdown.configure({
		transformPastedText: true,
	}),
];
