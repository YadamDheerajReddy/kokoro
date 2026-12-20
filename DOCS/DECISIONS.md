# Kokoro — decisions log

One line per decision that changes or interprets the docs (Implementation Plan §1.5).

## Phase 0 — Foundations (2026-12-20)

- Project lives at the repo root (next to `DOCS/`) instead of a `kokoro/` sub-folder; `DOCS/` plays the role of `/docs`.
- Scaffolded by hand instead of `npm create @quick-start/electron` (the generator is interactive); same stack: electron-vite 6, Vite 8, React 19, Tailwind 4, Electron 45.
- TypeScript pinned to `~6.0` because typescript-eslint supports `<6.1`; TS 7 can come later.
- Tests run inside Electron-as-Node (`scripts/run-tests.mjs`, `ELECTRON_RUN_AS_NODE=1`) so `better-sqlite3`, rebuilt for Electron's ABI, loads in Vitest without a second build.
- Migration SQL is inlined at build time with Vite `?raw` (works inside asar, no file reads at runtime).
- Migration backup uses a WAL checkpoint + file copy to `kokoro.db.bak-v<N>`; a migration failure never deletes data (only an unreadable file is moved to `kokoro.db.corrupt-<date>`).
- CSP is injected by a small Vite plugin: strict policy from TRD §8 in builds; dev allows inline scripts + localhost websocket for HMR only.
- `settings:get` returns all settings when called without a key, or `{ [key]: value }` with one.
- Added two diagnostics channels not in Backend Schema §5: `app:info` (version, DB path, user_version, tables) and `app:quit` (no tray until Phase 1).
- Phase 0 panel is a diagnostics page shown on start; closing it quits the app. Both are replaced in Phase 1.
- Hotkey default for "Leave me alone" (cut off in the Backend Schema PDF) is `CommandOrControl+Alt+L`, matching TRD §4.3.
- Inter / Pixelify Sans are not bundled yet; the system font is used until the UI phases (never a network font).
- Dev and packaged builds share `%APPDATA%\Kokoro\kokoro.db`.

## Phase 1 (v0.1 Alive)

- **Placeholder sprites are generated in code** (`scripts/gen-sprites.mjs`, no dependencies): an original lavender blob with a sprout, made from the UI/UX palette. You can redraw them in LibreSprite/Piskel at any time; keep the file names, frame counts (idle 4, blink 3, 32×32) and the feet on the bottom rows.
- **The avatar window is `focusable: false`**, so clicking or dragging Kokoro never takes the keyboard from the app you are typing in. Phase 2 will make it focusable only while the bubble text box is in use.
- **Only the sprite has to stay on screen.** The transparent part of the window may hang off an edge. Position maths lives in pure functions (`src/main/windows/position.ts`) and is unit-tested.
- **Tray icons are drawn in code** (`src/main/system/trayIcon.ts`), so there are no binary icon files to keep in sync.
- **Menu items for later phases are shown disabled**, labelled with the version that adds them, so the menu layout is final from v0.1.
- **The panel window is created hidden at start-up**, so the first open is instant. It is destroyed after 10 minutes hidden, to save RAM (TRD §9).
