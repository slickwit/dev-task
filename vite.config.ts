import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vite";

// eslint-disable-next-line node/prefer-global/process
const host = process.env.TAURI_DEV_HOST;

// https://vitejs.dev/config/
export default defineConfig(async () => ({
	plugins: [
		tailwindcss(),
		react(),
	],

	worker: {
		format: "es",
	},

	build: {
		rollupOptions: {
			input: {
				main: path.resolve(import.meta.dirname, "index.html"),
				todo: path.resolve(import.meta.dirname, "todo/index.html"),
				settings: path.resolve(import.meta.dirname, "settings/index.html"),
				vault: path.resolve(import.meta.dirname, "vault/index.html"),
				splashscreen: path.resolve(import.meta.dirname, "splashscreen/index.html"),
			},
			output: {
				manualChunks(id: string) {
					if (id.includes("node_modules")) {
						if (id.includes("highlight.js") || id.includes("lowlight")) {
							return "vendor-highlight";
						}
						if (id.includes("prosemirror")) {
							return "vendor-prosemirror";
						}
						if (id.includes("@tiptap") || id.includes("tiptap-markdown")) {
							return "vendor-tiptap";
						}
						if (id.includes("@radix-ui") || id.includes("lucide-react")) {
							return "vendor-ui";
						}
					}
				},
			},
		},
	},

	resolve: {
		alias: {
			"@": path.resolve(import.meta.dirname, "src"),
		},
	},

	// Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
	//
	// 1. prevent vite from obscuring rust errors
	clearScreen: false,
	// 2. tauri expects a fixed port, fail if that port is not available
	server: {
		port: 1420,
		strictPort: true,
		host: host || false,
		hmr: host
			? {
					protocol: "ws",
					host,
					port: 1421,
				}
			: undefined,
		watch: {
			// 3. tell vite to ignore watching `src-tauri`
			ignored: ["**/src-tauri/**"],
		},
	},
}));
