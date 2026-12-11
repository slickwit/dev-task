# DevTask~ Architecture & Navigation Map

DevTask~ is a multi-window Tauri v2 desktop application (React 19 + TypeScript + Tailwind v4 on the frontend, Rust on the backend). Both codebases are organized **by feature/domain** so related UI, state, helpers, and Tauri IPC calls live together.

---

## 1. Directory Tree

### Window HTML Entrypoints
```text
index.html                  # Main workspace window
todo/index.html             # Always-on-top Todo window
settings/index.html         # Dedicated frameless Settings window
splashscreen/index.html     # Native startup splashscreen
public/theme-init.js        # Pre-paint theme initializer (prevents white flash)
```

### Frontend (`src/`)
```text
src/
├── main.tsx                # Main window React bootstrap
├── app.tsx                 # Main window root component
├── layout.tsx              # Main window shell (Titlebar Menu + Sidebar + Editor)
├── globals.css             # Tailwind v4 + built-in theme CSS tokens
├── windows/                # Secondary Tauri window bootstraps
│   ├── settings/main.tsx
│   └── todo/main.tsx
│
├── shared/                 # Domain-agnostic UI primitives, hooks, types, and utilities
│   ├── components/         # Generic React boundaries (error-boundary.tsx)
│   ├── hooks/              # Generic hooks (use-boolean, use-event-listener, use-mobile)
│   ├── lib/                # Pure helpers (utils, debounce, tauri window/platform helpers)
│   ├── types/              # Shared cross-feature TypeScript types (shared.types.ts)
│   └── ui/                 # Reusable Radix/Shadcn primitives (button, dialog, sidebar, etc.)
│
└── features/               # Vertical feature slices
    ├── notes/              # Note CRUD, tabs, pinning, #tags, trash, AES-256-GCM encryption, search, import/export
    │   ├── api/            # crypto.api.ts (encrypt_note / decrypt_note IPC + WebCrypto fallback)
    │   ├── components/     # app-sidebar, command-palette, encrypt/tags/trash/export/unsaved dialogs
    │   ├── lib/            # file-display, search, tags, scroll-cache, export-import
    │   ├── providers/      # file-provider.tsx (workspace shortcuts, dialogs, dictation target routing)
    │   ├── store/          # file.store.ts (.files.dat persistence)
    │   └── types/          # notes.types.ts
    │
    ├── editor/             # TipTap rich-text editor, split pane, formatting toolbar, slash commands, find/replace, dev text tools
    │   ├── components/     # editor, split-editor-pane, editor-context-menu-content, find-replace-bar, menu-bar, slash-command-menu
    │   ├── extensions/     # TipTap extensions, lowlight code blocks, ProseMirror SearchReplace plugin
    │   ├── lib/            # dev-utils (JWT, Base64, JSON, UUID, timestamps), slash-commands & templates
    │   ├── store/          # editor.store.ts (active TipTap instance ref)
    │   └── types/          # editor.types.ts
    │
    ├── voice/              # Live streaming voice dictation, mic capture, beep cues, local Whisper & Groq/OpenAI APIs
    │   ├── api/            # voice.api.ts (voice-toggle-recording, meeting audio IPC)
    │   ├── components/     # voice-mic-button.tsx, voice-init-dialog.tsx
    │   ├── lib/            # audio-recorder (16 kHz resampling + VAD), sound (Web Audio beeps), voice-transcription
    │   ├── store/          # voice.store.ts
    │   ├── types/          # voice.types.ts
    │   └── workers/        # whisper.worker.ts (@huggingface/transformers WASM worker)
    │
    ├── todos/              # Quick-add Todo modal, Todo checklist window, .todos.dat persistence
    │   ├── api/            # todos.api.ts (openTodoWindow)
    │   ├── components/     # quick-add-todo, todo-window-app
    │   ├── store/          # todo.store.ts
    │   └── types/          # todos.types.ts
    │
    ├── snippets/           # Reusable Code Snippets Vault with {{variable}} interpolation & .snippets.dat store
    │   ├── components/     # snippets-dialog.tsx
    │   ├── lib/            # snippet-variables.ts ({{var:default}} parser & starter seeds)
    │   ├── store/          # snippet.store.ts
    │   └── types/          # snippets.types.ts
    │
    ├── diff/               # Offline Text & JSON Diff Tool (split/unified view, key sorting, inline token diff)
    │   ├── components/     # diff-dialog.tsx
    │   ├── lib/            # diff-engine.ts
    │   ├── store/          # diff.store.ts
    │   └── types/          # diff.types.ts
    │
    ├── clipboard/          # Developer Clipboard History Ring (Ctrl+Shift+V, 50-item watcher, JSON/JWT auto-detect)
    │   ├── api/            # clipboard.api.ts
    │   ├── components/     # clipboard-ring-dialog.tsx
    │   ├── lib/            # clipboard-detect.ts
    │   ├── store/          # clipboard.store.ts
    │   └── types/          # clipboard.types.ts
    │
    ├── settings/           # Dedicated Settings window, themes (built-in & custom), customizable keyboard shortcuts
    │   ├── api/            # settings.api.ts (openSettingsWindow, syncCloseToTray, syncGlobalShortcuts, voice API key keyring IPC)
    │   ├── components/     # settings-app, shortcuts-panel, custom-theme-dialog, menu-theme, settings-dialog, voice-api-key-field
    │   ├── lib/            # shortcuts (registry, overlap Zod schema, OS warnings), custom-theme
    │   ├── providers/      # theme-provider.tsx
    │   ├── store/          # setting.store.ts (.settings.dat + cross-window onKeyChange sync)
    │   └── types/          # settings.types.ts, settings-api.types.ts, shortcuts.types.ts
    │
    └── shell/              # Titlebar menubar, window controls, splashscreen/tray lifecycle, About dialog
        ├── api/            # shell.api.ts (hideMainWindow, quitApplication, closeSplashscreen)
        ├── components/     # menu, windows-controls, about-dialog
        ├── providers/      # layout-provider.tsx
        └── types/          # shell.types.ts
```

### Rust Backend (`src-tauri/src/`)
```text
src-tauri/src/
├── main.rs                 # Binary entrypoint
├── lib.rs                  # Tauri Builder assembly, plugin wiring, window events, invoke_handler
├── models/
│   └── app_state.rs        # Managed state structs (AppTrayState, GlobalShortcutsState)
├── services/
│   ├── clipboard_service.rs # Background arboard clipboard watcher & classifier
│   ├── crypto_service.rs   # Pure Argon2id + AES-256-GCM encryption/decryption + unit tests
│   ├── meeting_audio_service.rs # Optional cpal mic + system loopback 16 kHz PCM capture
│   ├── tray_service.rs     # System tray menu, tray click handlers, global voice event emitter
│   └── window_service.rs   # Window creation/focus/toggle/quit helpers (main, todo, settings)
└── commands/
    ├── clipboard.rs        # get_clipboard_history, clear_clipboard_history, remove_clipboard_item, set_clipboard_paused, copy_clipboard_item
    ├── notes.rs            # encrypt_note, decrypt_note
    ├── settings.rs         # settings_create_window, set_close_to_tray, update_global_shortcuts
    ├── shell.rs            # hide_main_window, quit_app, close_splashscreen
    ├── todos.rs            # todo_create_window
    └── voice.rs            # start_meeting_audio, drain_meeting_audio_16k, stop_meeting_audio
```

---

## 2. Frontend ↔ Rust IPC Boundary Map

UI components and Zustand stores **never** call raw `invoke(...)` or `listen(...)` directly. All Tauri IPC lives inside `src/features/<domain>/api/*.api.ts`:

| Frontend API Module | Function | Rust Target |
| --- | --- | --- |
| `features/notes/api/crypto.api.ts` | `encryptNoteContent()`, `decryptNoteContent()` | `commands/notes.rs` → `encrypt_note`, `decrypt_note` |
| `features/todos/api/todos.api.ts` | `openTodoWindow()` | `commands/todos.rs` → `todo_create_window` |
| `features/settings/api/settings.api.ts` | `openSettingsWindow()`, `syncCloseToTray()`, `syncGlobalShortcuts()` | `commands/settings.rs` → `settings_create_window`, `set_close_to_tray`, `update_global_shortcuts` |
| `features/shell/api/shell.api.ts` | `hideMainWindow()`, `quitApplication()`, `closeSplashscreen()` | `commands/shell.rs` → `hide_main_window`, `quit_app`, `close_splashscreen` |
| `features/voice/api/voice.api.ts` | `onVoiceToggleShortcut()`, `startMeetingAudio()`, `drainMeetingAudio16k()`, `stopMeetingAudio()` | `services/tray_service.rs` & `commands/voice.rs` |
| `features/clipboard/api/clipboard.api.ts` | `getClipboardHistory()`, `copyClipboardItem()`, `onClipboardOpenRing()` | `commands/clipboard.rs` & `"clipboard-history-updated"` / `"clipboard-open-ring"` events |

---

## 3. Where to Put New Code

1. **Adding a brand-new user capability** (e.g., `snippets` or `git-sync`):
   - Create `src/features/<feature-name>/` with only the subfolders it needs (`api/`, `components/`, `lib/`, `store/`, `types/`).
   - If it needs native Rust work, add `src-tauri/src/commands/<feature-name>.rs` (thin `#[tauri::command]` wrappers) and put business logic + unit tests in `src-tauri/src/services/<feature-name>_service.rs`.
2. **Adding or updating TypeScript types**:
   - Place domain interfaces, prop types, store contracts, and inferred Zod types in `src/features/<domain>/types/<domain>.types.ts` (or `src/shared/types/shared.types.ts` for cross-domain types like `ExportImportFeedback`).
   - Components, stores, and libs should import types from `types/*.types.ts` rather than re-declaring exported types inline.
3. **Adding a Tauri command or event listener**:
   - Export a typed async function in `src/features/<domain>/api/<domain>.api.ts` (guarding browser dev mode with `isTauri()`). Never call `invoke()` or `listen()` directly inside `.tsx` components.
4. **Adding a reusable UI widget or utility**:
   - Only put code in `src/shared/` if it has **zero** imports from `src/features/*` and could be dropped into any unrelated React app unchanged.
   - If a helper knows about `TFile`, `TTodo`, TipTap commands, or app settings, keep it inside its owning feature's `lib/` folder.
5. **Co-locate unit tests**:
   - Place `*.test.ts` right next to the module it tests (e.g., `src/features/settings/lib/shortcuts.test.ts`), and Rust `#[cfg(test)]` blocks inside `src-tauri/src/services/*.rs`.
6. **Menu & shortcut discoverability**:
   - Register new keyboard shortcuts in `src/features/settings/lib/shortcuts.ts` (`SHORTCUT_DEFINITIONS`) and surface actions across the top menubar (`features/shell/components/menu.tsx`), context menu (`features/editor/components/editor-context-menu-content.tsx`), and Command Palette (`features/notes/components/command-palette.tsx`).
