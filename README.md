<div align="center">

# DevTask~

![Example image](example.png)

</div>

**DevTask~** is a desktop application built with the Tauri framework, leveraging React, Shadcn, TipTap, and Rust. It was created to help developers keep track of their notes, code snippets, and todos efficiently.

If you're tired of losing your important notes or code examples, **DevTask~** offers a simple, persistent solution. Unlike traditional note-taking apps, DevTask~ saves your content automatically and keeps it cached locally, so when you open the app again, your previous work is still there, ready for you to continue.

With **DevTask~**, you get:

- Seamless note-taking for your code snippets, ideas, and todos.
- Auto-saving with reliable local persistence across sessions.
- Syntax-highlighted code blocks and Markdown paste support.
- Separate always-on-top Todo window with live multi-window synchronization.
- Multiple themes and light/dark/system mode support.

## Roadmap & Features

- [x] **Markdown Parser:** Parse Markdown formatting when pasting text.
- [x] **Separate Todo List:** Dedicated always-on-top Todo window synced live with the main window.
- [x] **Multiple Themes:** Multiple color presets plus light/dark/system mode.
- [x] **Menu & Shortcuts:** Working File/Edit/Theme menus and OS-aware keyboard shortcuts.
- [ ] **Export/Import:** Export and import notes as Markdown or JSON files.
- [ ] **Splashscreen:** Add optional app splashscreen.

## Download

Pre-built installers for Windows and macOS are published on the [GitHub Releases](https://github.com/slickwit/dev-task/releases/latest) page.

### Run locally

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
