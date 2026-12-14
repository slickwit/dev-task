<div align="center">

# DevTask~

![Version](https://img.shields.io/badge/version-3.8.2-blue)
![Tauri](https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)

![Example image](example.png)

</div>

**DevTask~** is a desktop application built with the Tauri framework, leveraging React, Shadcn, TipTap, and Rust. It was created to help developers keep track of their notes, code snippets, and todos efficiently.

If you're tired of losing your important notes or code examples, **DevTask~** offers a simple, persistent solution. Unlike traditional note-taking apps, DevTask~ saves your content automatically and keeps it cached locally, so when you open the app again, your previous work is still there, ready for you to continue.

With **DevTask~**, you get:

- Seamless note-taking for your code snippets, ideas, checklists, and todos.
- Instant `Ctrl+K` / `Cmd+K` Quick Search across note titles, body text, and code blocks, plus command actions.
- Smart auto-titling for untitled notes and a resizable sidebar with persisted width.
- Syntax-highlighted code blocks (24 languages) with one-click Copy and JSON formatting.
- Auto-linked URLs (`Ctrl/Cmd+Click` to open in your default browser), Markdown paste, and copy-as-Markdown support.
- Separate Todo window with live multi-window synchronization, progress bar, clear-completed action, and always-on-top pin toggle.
- Encrypted / locked notes and a dedicated **Key Vault** window using native Rust **AES-256-GCM + Argon2id** encryption so notes, `.pem` keys, SSH keys, and recovery files stay ciphertext on disk and in backups.
- System tray integration (close-to-tray + tray menu) and global `Ctrl+Shift+Space` hotkey to summon or hide DevTask~ from any app.
- Refined light/dark color themes with 3-level surface contrast, plus custom user themes with live preview and `.json` export/import.

## Download

Latest version: **`v3.8.2`** — see all builds and release notes on the [GitHub Releases](https://github.com/slickwit/dev-task/releases) page (or [releases/README.md](./releases/README.md)).

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_3.8.2_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v3.8.2/dev-task_3.8.2_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_3.8.2_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v3.8.2/dev-task_3.8.2_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_3.8.2_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.8.2/dev-task_3.8.2_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_3.8.2_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.8.2/dev-task_3.8.2_x64.dmg) |

## Roadmap & Features

- [x] **Markdown Parser:** Parse Markdown formatting when pasting text and copy notes as Markdown.
- [x] **Separate Todo List:** Dedicated Todo window with live sync, progress bar, Clear Completed button, and Always-on-Top pin toggle.
- [x] **Multiple & Custom Themes:** 8 contrast-tuned built-in color presets plus custom user themes with live preview and `.json` import/export, synced across windows.
- [x] **Menu, Context Menu & Shortcuts:** Working File/Edit/Theme menus, rich editor context menu, and OS-aware shortcuts.
- [x] **Resizable Sidebar, Pinning & Auto-Titling:** Drag-to-resize sidebar with max-width clamping, pinned favorite notes section, and auto-titled untitled notes.
- [x] **Quick Search & Command Palette:** `Ctrl+K` / `Cmd+K` full-text search across notes and quick actions.
- [x] **Code Block Copy, JSON Formatting & In-Note Checklists/Links:** Copy button, JSON prettifier, 24 languages, nested checklists, and clickable links.
- [x] **Export/Import:** Export single notes, full workspace backups, or selectively export chosen notes & todos as Markdown (`.md`) or JSON (`.json`).
- [x] **System Tray & Global Hotkey:** Close to system tray with quick tray menu and summon/hide anytime with `Ctrl+Shift+Space`.
- [x] **Encrypted / Locked Notes:** Protect sensitive notes locally with Rust AES-256-GCM + Argon2id encryption (`Ctrl+Shift+L`).
- [x] **Encrypted Key Vault:** Dedicated Key Vault window with Machine Lock (Windows Hello / PIN) or Custom Password, drag-and-drop file & folder import, password-gated reveal & temporary **Open Location** (auto-wiped on lock/quit), and encrypted workspace backup export/import.
- [x] **Splashscreen:** Native frameless splashscreen with app logo and branding on startup.
- [x] **In-Note Find & Replace:** Floating `Ctrl+F` / `Ctrl+H` search bar with live match highlights, case sensitivity, and Replace / Replace All.
- [x] **Developer Text Utilities:** Built-in Dev Tools (Decode JWT, Base64, URL Encode/Decode, JSON Format/Minify, Sort/Dedupe Lines, Unix ↔ ISO Timestamp, Insert UUID v4) in the Edit menu, right-click menu, and `Ctrl+K`.
- [x] **Slash Commands & Dev Templates:** Type `/` in the editor to insert blocks, timestamps, UUIDs, or developer note templates (also in **File → New from Template**, right-click **Insert Template**, and `Ctrl+K`).
- [x] **Sidebar Filter & Lightweight Tags:** Filter Explorer notes instantly and organize notes with color-coded `#tags` (`Ctrl+Shift+G`, sidebar/tab context menus, File menu, and `Ctrl+K`).
- [x] **Trash / Recently Deleted:** Soft-delete notes to Trash with 30-day retention, 1-click Restore, and safe Empty Trash.
- [x] **Global Settings (`Ctrl+,`):** Centralized preferences for editor font size, code block font size, line height, default code language, spell check, word count footer, themes, and desktop behavior.

## Project Structure

DevTask~ is organized **by feature/domain** across both the React/TypeScript frontend and the Rust/Tauri backend. See [ARCHITECTURE.md](./ARCHITECTURE.md) for the complete file map and IPC boundary table.

```text
dev-task/
├── index.html, todo/, settings/, vault/, splashscreen/   # Multi-window HTML entrypoints
├── src/
│   ├── windows/                  # Dedicated React bootstraps (settings, todo, vault)
│   ├── shared/                   # Domain-agnostic UI primitives, hooks, types & helpers
│   └── features/                 # Vertical feature slices (each owns api/, components/, lib/, store/, types/)
│       ├── notes/                # Notes CRUD, tabs, search, trash, AES-256-GCM encryption, export/import
│       ├── editor/               # TipTap editor, split pane, HTML live preview, slash commands, dev tools
│       ├── voice/                # Native cpal + whisper-rs dictation, GGML model manager, cloud fallback
│       ├── todos/                # Quick-add Todo dialog & always-on-top Todo window
│       ├── snippets/             # Code Snippets Vault with {{variable}} interpolation
│       ├── vault/                # Encrypted Key Vault window (Argon2id + AES-256-GCM file/folder storage)
│       ├── diff/                 # Offline Text & JSON Diff Tool
│       ├── clipboard/            # Developer Clipboard History Ring (in-memory, secret filter)
│       ├── settings/             # Settings window, schemas/sync, built-in & custom themes, shortcuts
│       └── shell/                # Titlebar menubar, window controls, tray & splashscreen lifecycle
└── src-tauri/src/
    ├── models/                   # Managed Tauri state structs & voice model specs
    ├── services/                 # Core Rust logic + unit tests (audio capture, whisper, crypto, clipboard, tray)
    └── commands/                 # Thin #[tauri::command] IPC wrappers
```

## Contributing

Contributions, bug reports, and feature ideas are welcome!

### Prerequisites

- **Node.js 26+ (LTS)** and **pnpm** (`corepack enable` or `npm i -g pnpm@12.29.0`) — always use `pnpm`, not `npm`
- **Rust** via [rustup.rs](https://rustup.rs/)
- **CMake + LLVM (`libclang`)** — required to compile `whisper-rs` (`whisper.cpp`) from source:
  - **Windows:** `winget install Kitware.CMake LLVM.LLVM` and set `LIBCLANG_PATH=C:\Program Files\LLVM\bin`
  - **macOS:** `xcode-select --install` and `brew install cmake`

### Development Setup

```bash
git clone https://github.com/slickwit/dev-task.git
cd dev-task
pnpm install
pnpm tauri dev
```

### Guidelines & Checks

1. Follow the domain boundaries in [ARCHITECTURE.md](./ARCHITECTURE.md): keep raw `invoke()` / `listen()` calls inside `src/features/<domain>/api/*.api.ts` and exported types inside `types/*.types.ts`.
2. Add or update unit tests alongside your changes (`*.test.ts` on the frontend, `#[cfg(test)]` in `src-tauri/src/services/*.rs`).
3. Run all checks before opening a pull request:

```bash
pnpm types && pnpm lint && pnpm test
cargo test --manifest-path src-tauri/Cargo.toml
```

## Publishing a Release

Installers for Windows and macOS are built automatically via GitHub Actions ([.github/workflows/release.yml](./.github/workflows/release.yml)) whenever a version tag is pushed:

```bash
git tag v3.8.2
git push origin v3.8.2
```

This creates a draft GitHub Release with all `.exe`, `.msi`, and `.dmg` installers attached for review before publishing.
