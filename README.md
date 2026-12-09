<div align="center">

# DevTask~

![Version](https://img.shields.io/badge/version-0.6.0-blue)
![Tauri](https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)

![Example image](example.png)

</div>

**DevTask~** is a desktop application built with the Tauri framework, leveraging React, Shadcn, TipTap, and Rust. It was created to help developers keep track of their notes, code snippets, and todos efficiently.

If you're tired of losing your important notes or code examples, **DevTask~** offers a simple, persistent solution. Unlike traditional note-taking apps, DevTask~ saves your content automatically and keeps it cached locally, so when you open the app again, your previous work is still there, ready for you to continue.

With **DevTask~**, you get:

- Seamless note-taking for your code snippets, ideas, and todos.
- Auto-saving with reliable local persistence across sessions.
- Syntax-highlighted code blocks, Markdown paste, and copy-as-Markdown support.
- Separate always-on-top Todo window with live multi-window synchronization.
- Resizable sidebar, multiple color themes, and light/dark/system mode support.

## Download

Latest version: **`v0.6.0`** — see all builds and release notes on the [GitHub Releases](https://github.com/slickwit/dev-task/releases) page (or [releases/README.md](./releases/README.md)).

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_0.6.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v0.6.0/dev-task_0.6.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_0.6.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v0.6.0/dev-task_0.6.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_0.6.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v0.6.0/dev-task_0.6.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_0.6.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v0.6.0/dev-task_0.6.0_x64.dmg) |

## Roadmap & Features

- [x] **Markdown Parser:** Parse Markdown formatting when pasting text and copy notes as Markdown.
- [x] **Separate Todo List:** Dedicated always-on-top Todo window synced live with the main window.
- [x] **Multiple Themes:** Multiple color presets plus light/dark/system mode synced across windows.
- [x] **Menu, Context Menu & Shortcuts:** Working File/Edit/Theme menus, rich editor context menu, and OS-aware shortcuts.
- [x] **Resizable Sidebar:** Drag-to-resize sidebar with automatic max-width clamping and persistence.
- [ ] **Export/Import:** Export and import notes as Markdown or JSON files.
- [ ] **Splashscreen:** Add optional app splashscreen.

## Run Locally

1. **Clone the Repository:**

```bash
git clone https://github.com/slickwit/dev-task.git
cd dev-task
```

2. **Install Rust (if not already installed):**

```bash
rustup --version
```

If `rustup` is not installed, install it from [rustup.rs](https://rustup.rs/).

3. **Run the App in Development Mode:**

```bash
pnpm install
pnpm tauri dev
```

4. **Run Checks & Tests:**

```bash
pnpm lint
pnpm test
pnpm build
```

## Publishing a Release

Installers for Windows and macOS are built automatically via GitHub Actions ([.github/workflows/release.yml](./.github/workflows/release.yml)) whenever a version tag is pushed:

```bash
git tag v0.6.0
git push origin v0.6.0
```

This creates a draft GitHub Release with all `.exe`, `.msi`, and `.dmg` installers attached for review before publishing.
