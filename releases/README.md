# DevTask~ Releases

Pre-built installers are hosted on [GitHub Releases](https://github.com/slickwit/dev-task/releases) and built automatically by [.github/workflows/release.yml](../.github/workflows/release.yml) when a `v*` tag is pushed.

## v3.7.1

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_3.7.1_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v3.7.1/dev-task_3.7.1_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_3.7.1_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v3.7.1/dev-task_3.7.1_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_3.7.1_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.7.1/dev-task_3.7.1_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_3.7.1_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.7.1/dev-task_3.7.1_x64.dmg) |

### Highlights

- **macOS CI Fix:** Resolved `coreaudio-sys` / `bindgen` `libclang.dylib` discovery failure on `macos-latest` runners by setting `LIBCLANG_PATH` per platform in `release.yml` instead of passing an empty string on macOS.
- **Documentation:** Added **Project Structure** and **Contributing** guides to `README.md`.

## v3.7.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_3.7.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v3.7.0/dev-task_3.7.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_3.7.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v3.7.0/dev-task_3.7.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_3.7.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.7.0/dev-task_3.7.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_3.7.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.7.0/dev-task_3.7.0_x64.dmg) |

### Highlights

- **HTML Live Preview Split Pane (`Mod+Alt+P`):** Preview `html` / `css` / `js` code blocks (or raw HTML) live side-by-side inside a sandboxed `<iframe>` with responsive width presets (`Full`, `Tablet`, `Mobile`), an opt-in sandboxed `JS` toggle, a `Preview` button on HTML code blocks, and menu / context-menu / Command Palette entries.

## v3.6.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_3.6.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v3.6.0/dev-task_3.6.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_3.6.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v3.6.0/dev-task_3.6.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_3.6.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.6.0/dev-task_3.6.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_3.6.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.6.0/dev-task_3.6.0_x64.dmg) |

### Highlights

- **Clipboard Privacy Hardening:** Clipboard watcher no longer captures pre-launch clipboard contents at startup, skips common API keys/private keys/Bearer tokens automatically, and adds Behavior settings toggles (`Record Clipboard History in Background` and `Skip Likely API Keys & Secrets`).
- **Faster Note Search:** Cached normalized plain text per note in `search.ts` and deferred query updates in `CommandPalette` for smooth `Ctrl+K` typing across large workspaces.
- **Release CI Gates:** Added `verify-frontend` (`types`, `lint`, `vitest`) and `verify-rust` (`cargo test`) prerequisite jobs in `.github/workflows/release.yml` before bundling installers.
- **Settings Store Refactor:** Split `setting.store.ts` into `setting-schema.ts` (schemas/DOM helpers), `setting-sync.ts` (hydration, migrations, cross-window listeners), and `setting.store.ts` (~360 lines).

## v3.5.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_3.5.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v3.5.0/dev-task_3.5.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_3.5.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v3.5.0/dev-task_3.5.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_3.5.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.5.0/dev-task_3.5.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_3.5.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.5.0/dev-task_3.5.0_x64.dmg) |

### Highlights

- **Real-Time Native Voice Engine:** Replaced in-browser ONNX WASM Whisper with native Rust `cpal` lock-free audio capture + `whisper-rs` (`whisper.cpp` GGML `q5_1`), featuring sub-second live draft previews (ProseMirror decorations outside undo history/cache) and automatic 700ms pause commits.
- **Native Capture & Model Manager:** Added Rust-side mic device selection, real-time input gain, native Meeting Audio pipeline, and GGML model download/delete controls in Settings (`Tiny.en`, `Base.en`, `Small.en`, `Base` multilingual) with SHA-256 verification.
- **Rust-Side Cloud Requests & Cleaner Modules:** Groq/OpenAI calls now run in Rust reading API keys straight from the OS keyring, while voice dictation and Voice Settings were extracted into `use-voice-dictation.ts` and `VoiceSettingsPanel`.

## v3.3.5

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_3.3.5_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v3.3.5/dev-task_3.3.5_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_3.3.5_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v3.3.5/dev-task_3.3.5_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_3.3.5_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.3.5/dev-task_3.3.5_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_3.3.5_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.3.5/dev-task_3.3.5_x64.dmg) |

### Highlights

- **Voice API Key Storage:** Groq and OpenAI API keys are stored in the operating system credential manager, with existing saved keys migrated on startup.

## v3.3.4

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_3.3.4_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v3.3.4/dev-task_3.3.4_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_3.3.4_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v3.3.4/dev-task_3.3.4_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_3.3.4_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.3.4/dev-task_3.3.4_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_3.3.4_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.3.4/dev-task_3.3.4_x64.dmg) |

### Highlights

- **Todo Conflict Handling:** Normal changes from the other window sync immediately; only overlapping unsaved edits prompt for a choice, and the prompt can be dismissed.

## v3.3.3

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_3.3.3_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v3.3.3/dev-task_3.3.3_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_3.3.3_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v3.3.3/dev-task_3.3.3_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_3.3.3_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.3.3/dev-task_3.3.3_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_3.3.3_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.3.3/dev-task_3.3.3_x64.dmg) |

### Highlights

- **Encrypted Note Compatibility:** Browser and native builds now share Argon2id AES-GCM payloads, and both keep decrypting the earlier native and browser formats.

## v3.3.2

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_3.3.2_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v3.3.2/dev-task_3.3.2_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_3.3.2_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v3.3.2/dev-task_3.3.2_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_3.3.2_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.3.2/dev-task_3.3.2_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_3.3.2_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.3.2/dev-task_3.3.2_x64.dmg) |

### Highlights

- **Todo Conflict Handling:** Conflicting changes from the other window are surfaced without replacing local edits; choose which list to keep.

## v3.3.1

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_3.3.1_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v3.3.1/dev-task_3.3.1_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_3.3.1_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v3.3.1/dev-task_3.3.1_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_3.3.1_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.3.1/dev-task_3.3.1_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_3.3.1_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.3.1/dev-task_3.3.1_x64.dmg) |

### Highlights

- **Todo Startup Safety:** The main window waits for todo-store hydration before exposing actions that can update todos.

## v3.3.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_3.3.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v3.3.0/dev-task_3.3.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_3.3.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v3.3.0/dev-task_3.3.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_3.3.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.3.0/dev-task_3.3.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_3.3.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v3.3.0/dev-task_3.3.0_x64.dmg) |

### Highlights

- **Clean Empty-Note Close:** Closing an untitled note whose text was cleared (including TipTap's empty `<p></p>` state) now deletes it cleanly without caching it in the sidebar or prompting to save.

## v1.13.2

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.13.2_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.13.2/dev-task_1.13.2_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.13.2_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.13.2/dev-task_1.13.2_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.13.2_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.13.2/dev-task_1.13.2_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.13.2_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.13.2/dev-task_1.13.2_x64.dmg) |

### Highlights

- **Context Menu Sizing & Layout Fix:** Switched context menus to compact `text-xs` single-line rows (`whitespace-nowrap`), added `pl-4` spacing before shortcuts so labels never collide with shortcuts (e.g. `Strikethrough` + `Ctrl+Shift+X`), widened submenus, and added `max-h-[85vh] overflow-y-auto` so tall menus never clip off screen.

## v1.13.1

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.13.1_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.13.1/dev-task_1.13.1_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.13.1_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.13.1/dev-task_1.13.1_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.13.1_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.13.1/dev-task_1.13.1_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.13.1_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.13.1/dev-task_1.13.1_x64.dmg) |

### Highlights

- **Cleaner Menu Labels:** Removed trailing ellipses (`…`) from menu and context menu items for a cleaner, less cluttered look.

## v1.13.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.13.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.13.0/dev-task_1.13.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.13.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.13.0/dev-task_1.13.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.13.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.13.0/dev-task_1.13.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.13.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.13.0/dev-task_1.13.0_x64.dmg) |

### Highlights

- **Global Settings (`Ctrl+,`):** Added a 3-tab **Settings** modal (**Editor**, **Appearance**, **Behavior**) accessible via `Ctrl+,`, **DevTask~ → Settings…**, and `Ctrl+K` — featuring live **Editor Font Size (`12px–20px`)**, **Code Block Font Size (`11px–16px`)**, **Line Height**, **Default Code Block Language**, **Spell Check**, **Show Word & Character Count**, theme mode/presets, **Close to System Tray**, **Confirm Closing Unsaved Tabs**, and **Reset Defaults**.

## v1.12.1

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.12.1_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.12.1/dev-task_1.12.1_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.12.1_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.12.1/dev-task_1.12.1_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.12.1_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.12.1/dev-task_1.12.1_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.12.1_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.12.1/dev-task_1.12.1_x64.dmg) |

### Highlights

- **Cleaner Sidebar & View Menu:** Moved **Trash / Recently Deleted** from the sidebar footer into the **View** menu (keeping it accessible via **View → Trash / Recently Deleted…** and `Ctrl+K`).

## v1.12.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.12.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.12.0/dev-task_1.12.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.12.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.12.0/dev-task_1.12.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.12.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.12.0/dev-task_1.12.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.12.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.12.0/dev-task_1.12.0_x64.dmg) |

### Highlights

- **Trash / Recently Deleted:** Deleting a note now moves it safely to **Trash** instead of permanently erasing it (flushing and stripping plaintext for encrypted notes). Includes 30-day automatic expiration, 1-click **Restore** (with filename deduplication), individual permanent delete, and a 2-step **Empty Trash** guard — accessible from the Sidebar footer, **File → Trash / Recently Deleted…**, and `Ctrl+K`.

## v1.11.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.11.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.11.0/dev-task_1.11.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.11.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.11.0/dev-task_1.11.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.11.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.11.0/dev-task_1.11.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.11.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.11.0/dev-task_1.11.0_x64.dmg) |

### Highlights

- **Sidebar Filter & Lightweight Tags (`#work`, `#snippets`, `#env`):** Added an instant filter input and clickable `#tag` filter pills to the Explorer sidebar, color-coded tag dots on tagged notes, a **Manage Tags** dialog (`Ctrl+Shift+G`, File menu, sidebar/tab right-click menus, and `Ctrl+K`), `#tag` search in Quick Search, and tag persistence in `.json` workspace backups.

## v1.10.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.10.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.10.0/dev-task_1.10.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.10.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.10.0/dev-task_1.10.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.10.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.10.0/dev-task_1.10.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.10.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.10.0/dev-task_1.10.0_x64.dmg) |

### Highlights

- **Slash Commands (`/`):** Type `/` anywhere outside a code block to open a floating keyboard-navigable menu to insert **Code Blocks**, **Task Checklists**, **Headings**, **Lists**, **Blockquotes**, **Dividers**, **Date & Time**, **UUID v4**, or full developer templates.
- **Quick Note Templates:** Added 5 built-in dev templates (**Daily Standup**, **Bug Report**, **PR / Release Checklist**, **Meeting Notes**, **API Endpoint Spec**) accessible via `/`, **File → New from Template**, Editor Right-Click → **Insert Template**, and `Ctrl+K`.

## v1.9.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.9.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.9.0/dev-task_1.9.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.9.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.9.0/dev-task_1.9.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.9.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.9.0/dev-task_1.9.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.9.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.9.0/dev-task_1.9.0_x64.dmg) |

### Highlights

- **Developer Text Utilities (`Dev Tools`):** Added built-in inline developer transforms in the **Edit → Dev Tools** menu, the editor right-click **Dev Tools** submenu, and the `Ctrl+K` Command Palette — **Decode JWT** (pretty-prints header, payload & expiry timestamps into a JSON code block), **Base64 Encode/Decode**, **URL Encode/Decode**, **Format/Minify JSON**, **Sort/Deduplicate Lines**, **Unix ↔ ISO Timestamp**, and **Insert UUID v4 / ISO Timestamp**.

## v1.8.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.8.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.8.0/dev-task_1.8.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.8.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.8.0/dev-task_1.8.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.8.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.8.0/dev-task_1.8.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.8.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.8.0/dev-task_1.8.0_x64.dmg) |

### Highlights

- **In-Note Find & Replace (`Ctrl+F` / `Ctrl+H`):** Added a floating VS Code-style Find & Replace bar inside the editor powered by a custom ProseMirror `SearchReplace` decoration plugin — supports live match highlighting across marks and code blocks, match counter (`3 / 12`), case-sensitivity toggle, `Enter` / `Shift+Enter` navigation, and undoable **Replace** / **Replace All**.

## v1.7.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.7.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.7.0/dev-task_1.7.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.7.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.7.0/dev-task_1.7.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.7.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.7.0/dev-task_1.7.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.7.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.7.0/dev-task_1.7.0_x64.dmg) |

### Highlights

- **Native Startup Splashscreen:** Added a frameless, centered splashscreen window displaying the DevTask~ logo, brand wordmark, and loading bar (adapting to OS Light/Dark mode) while the workspace hydrates, with an automatic Rust fallback timer.
- **Full-Width Titlebar Dragging:** Added `data-tauri-drag-region` across all empty zones of the 3-column titlebar so dragging anywhere in the open menu header space moves the window smoothly.

## v1.6.1

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.6.1_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.6.1/dev-task_1.6.1_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.6.1_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.6.1/dev-task_1.6.1_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.6.1_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.6.1/dev-task_1.6.1_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.6.1_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.6.1/dev-task_1.6.1_x64.dmg) |

### Highlights

- **Tab & Header Refinements:** Added **Close All Tabs** (with multi-tab unsaved list dialog + *"Don't worry, they will be cached!"*), clickable left/right tab overflow scroll arrows, **Delete Block** in the editor context menu, sidebar-matching tab context menus, a balanced 3-zone desktop titlebar, red Delete styling in the sidebar, and updated **About DevTask~** with `Ctrl+Shift+Tab`.

## v1.6.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.6.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.6.0/dev-task_1.6.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.6.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.6.0/dev-task_1.6.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.6.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.6.0/dev-task_1.6.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.6.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.6.0/dev-task_1.6.0_x64.dmg) |

### Highlights

- **Workspace UI/UX Polish:** Aligned the `h-8` Explorer sidebar header and tab bar into a single clean top grid, upgraded sidebar items to rounded pill highlights with a subtle support link, increased active-vs-inactive tab contrast with a subtler primary unsaved indicator, harmonized code blocks and syntax colors with the active theme, refined editor typography/links/blockquotes, slimmed scrollbars to `8px`, and fixed centered modal fade/zoom animations under Tailwind v4.

## v1.5.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.5.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.5.0/dev-task_1.5.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.5.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.5.0/dev-task_1.5.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.5.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.5.0/dev-task_1.5.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.5.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.5.0/dev-task_1.5.0_x64.dmg) |

### Highlights

- **Built-In Theme Contrast Overhaul:** Rebuilt all 8 built-in themes (`default`, `orange`, `coffee`, `rose`, `zinc`, `midnight`, `purple`, `green`) with a 3-level surface hierarchy (sidebar, editor, elevated cards/menus), soft charcoal dark surfaces, neutral hover accents, mode-tuned WCAG-readable primaries, and consistent destructive reds.
- **Custom Themes (Create, Manage & JSON Export/Import):** Separated **Custom Themes** section in the Theme menu with a live Light & Dark preview creator/editor (pick 3 hex colors and contrast/surfaces are generated automatically), live multi-window sync to the Todo window, and `.json` theme export/import.

## v1.4.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.4.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.4.0/dev-task_1.4.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.4.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.4.0/dev-task_1.4.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.4.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.4.0/dev-task_1.4.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.4.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.4.0/dev-task_1.4.0_x64.dmg) |

### Highlights

- **Selective Export / Backup (`.md` & `.json`):** Added a new **Export Selected Notes & Todos** dialog (`Ctrl+Shift+B`, File menu, or `Ctrl+K`) where you can choose `.json` (re-importable backup preserving pinned & encrypted notes) or `.md` (combined Markdown document with headings and todo checklists), filter notes, select All / Pinned / None, and cherry-pick individual todos.

## v1.3.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.3.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.3.0/dev-task_1.3.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.3.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.3.0/dev-task_1.3.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.3.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.3.0/dev-task_1.3.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.3.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.3.0/dev-task_1.3.0_x64.dmg) |

### Highlights

- **Encrypted / Locked Notes (AES-256-GCM + Argon2id):** Lock sensitive notes (API keys, env vars, credentials) with a password (`Ctrl+Shift+L`, File menu, sidebar/editor context menus, or `Ctrl+K`). Plaintext is stripped before writing to `.files.dat` or `.json` backups, evicted from ProseMirror memory on lock or tab close, and excluded from Quick Search snippets and auto-titling.
- **Session Unlock & Controls:** Dedicated unlock screen for locked notes, slim unlocked-session banner with **Lock Now** and 2-step **Remove Lock**, **Lock All Unlocked Notes**, and amber/emerald lock badges across the sidebar, tabs, and Command Palette.

## v1.2.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.2.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.2.0/dev-task_1.2.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.2.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.2.0/dev-task_1.2.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.2.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.2.0/dev-task_1.2.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.2.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.2.0/dev-task_1.2.0_x64.dmg) |

### Highlights

- **System Tray Integration:** Added a native system tray icon with left-click toggle and right-click menu (**Show / Hide DevTask~**, **Open Todo List**, **Quit DevTask~**), plus a persisted **Close to System Tray** toggle in the `DevTask~` menu and a **Hide to Tray** action.
- **Global Hotkey (`Ctrl+Shift+Space`):** Summon or hide DevTask~ instantly from any application across your OS without losing your place.

## v1.1.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.1.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.1.0/dev-task_1.1.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.1.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.1.0/dev-task_1.1.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.1.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.1.0/dev-task_1.1.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.1.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.1.0/dev-task_1.1.0_x64.dmg) |

### Highlights

- **Todo Window Polish:** Added a compact live progress counter (`completed/total`) and progress bar, a one-click **Clear Completed** button, an **Always-on-Top** pin toggle (`Pin`/`PinOff`), and cleaner completed-task dimming/alignment.
- **Persistent Per-Tab Scroll Position:** Fixed tab switching jumping back to the top (by focusing with `preventScroll: true`) and cached each tab's last scroll offset in `localStorage` so it persists across tab switches, reopening tabs, and app restarts.

## v1.0.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_1.0.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v1.0.0/dev-task_1.0.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_1.0.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v1.0.0/dev-task_1.0.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_1.0.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.0.0/dev-task_1.0.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_1.0.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v1.0.0/dev-task_1.0.0_x64.dmg) |

### Highlights

- **First Stable Milestone (`v1.0.0`):** Complete modernization onto Tauri v2.13, React 19, Vite 8, Tailwind CSS v4, TipTap v3, and Zod v4 with normalized persistent storage, automated tests, and cross-platform CI/release builds.
- **Full Keyboard Workflow:** Added `Ctrl+Tab` / `Ctrl+Shift+Tab` tab cycling, `Ctrl+Shift+P` Pin/Unpin Note (with automatic sidebar scroll to the top Pinned section), and complete keyboard shortcuts across every File menu item (including Import/Export Markdown and JSON backups).
- **Polished UI:** Widened File dropdown to cleanly fit all actions and shortcuts, and redesigned the About App modal with categorized shortcuts, tech stack badges, and quick links.

## v0.9.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_0.9.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v0.9.0/dev-task_0.9.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_0.9.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v0.9.0/dev-task_0.9.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_0.9.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v0.9.0/dev-task_0.9.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_0.9.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v0.9.0/dev-task_0.9.0_x64.dmg) |

### Highlights

- **Pin / Star Favorite Notes:** Pin notes from the sidebar right-click menu, editor context menu, or `Ctrl+K` Command Palette. Pinned notes stay grouped in a dedicated **Pinned** section at the top of the sidebar, show a pin indicator on tabs, prioritize in Quick Search, and are preserved in JSON workspace backups.

## v0.8.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_0.8.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v0.8.0/dev-task_0.8.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_0.8.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v0.8.0/dev-task_0.8.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_0.8.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v0.8.0/dev-task_0.8.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_0.8.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v0.8.0/dev-task_0.8.0_x64.dmg) |

### Highlights

- **Export & Import (`.md` & `.json`):** Export the active note as Markdown, import `.md`/`.txt` files as new notes (with automatic duplicate-name handling), and export/import full JSON workspace backups (notes + todos) with Zod validation and non-destructive merging via native OS file dialogs.
- **Unsaved Tab Close Dialog & UX Polish:** Added a reassuring close-confirmation dialog with a persisted "Don't show this again" checkbox, clamped note titles, mouse-wheel horizontal tab scrolling, auto-scroll for the active file in both the tab bar and sidebar, and preserved sidebar highlight while the right-click menu is open.

## v0.7.0

### Downloads

| Platform | Architecture | Installer | Download |
| --- | --- | --- | --- |
| Windows | x64 (64-bit) | NSIS Setup (`.exe`) | [dev-task_0.7.0_x64-setup.exe](https://github.com/slickwit/dev-task/releases/download/v0.7.0/dev-task_0.7.0_x64-setup.exe) |
| Windows | x64 (64-bit) | MSI Installer (`.msi`) | [dev-task_0.7.0_x64_en-US.msi](https://github.com/slickwit/dev-task/releases/download/v0.7.0/dev-task_0.7.0_x64_en-US.msi) |
| macOS | Apple Silicon (`aarch64`) | Disk Image (`.dmg`) | [dev-task_0.7.0_aarch64.dmg](https://github.com/slickwit/dev-task/releases/download/v0.7.0/dev-task_0.7.0_aarch64.dmg) |
| macOS | Intel (`x64`) | Disk Image (`.dmg`) | [dev-task_0.7.0_x64.dmg](https://github.com/slickwit/dev-task/releases/download/v0.7.0/dev-task_0.7.0_x64.dmg) |

### Highlights

- **Quick Search & Command Palette (`Ctrl+K` / `Cmd+K`):** Instant full-text search across note titles, body text, and code blocks with focused snippets, plus `>` command mode for rapid navigation and actions.
- **Smart Auto-Titling:** Untitled notes automatically display their first non-empty line in the sidebar and tab bar instead of repeating "New Tab".
- **Code Block Upgrades:** Added a dedicated header bar on every code block with a one-click Copy button, Format JSON button for JSON payloads, and expanded syntax highlighting to 24 developer languages (`yaml`, `toml`/`ini`, `sql`, `dockerfile`, `go`, `cpp`, `csharp`, `java`, `ruby`, `diff`, `markdown`, and more).
- **In-Note Checklists & Clickable Links:** Enabled nested interactive task checklists in the main editor and auto-linked URLs (`Ctrl/Cmd+Click` opens safely in the default system browser via `tauri-plugin-opener`).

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
