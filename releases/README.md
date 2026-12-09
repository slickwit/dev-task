# DevTask~ Releases

Pre-built installers are hosted on [GitHub Releases](https://github.com/slickwit/dev-task/releases) and built automatically by [.github/workflows/release.yml](../.github/workflows/release.yml) when a `v*` tag is pushed.

## v0.6.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_0.6.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v0.6.0/dev-task_0.6.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_0.6.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v0.6.0/dev-task_0.6.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_0.6.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v0.6.0/dev-task_0.6.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_0.6.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v0.6.0/dev-task_0.6.0_x64.dmg) |

### Highlights

- **Data Safety & Persistence:** Normalized file store with automatic legacy migration, fixed `quickAdd` todo persistence and legacy recovery, queued async debounced saves with flush-on-close, and safe ProseMirror JSON rendering in the Todo window.
- **Editor & UX:** Single-instance TipTap v3 editor preserving per-tab undo/redo history and scroll position, live-reactive formatting toolbar and character/word counts, expanded right-click context menu (including Copy as Markdown and Add Selection as Todo), and resizable sidebar with dynamic clamping.
- **Multi-Window Sync:** Live synchronization of todos, light/dark/system mode, and color presets between the Main and Todo windows.
- **Security & Stack Modernization:** Migrated external links to `tauri-plugin-opener`, tightened Tauri capabilities and CSP, updated Tauri `2.13.0`, React `19`, Vite `8`, Tailwind CSS `v4`, TipTap `v3`, and Zod `v4`.
