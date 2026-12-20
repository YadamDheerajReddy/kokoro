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

## Phase 2 (v0.2 Talks)

- **Gate order follows App Flow §5**: stale body → paused → focus → snooze → work hours → 20-minute gap → back-off (50% deferred 20 min) → user away → full-screen. Full-screen is checked last, so `fullscreen_skip` is logged only when it is the real reason, once per request.
- **"User away" (idle ≥ 10 min) defers bubbles.** Not spelled out in the docs; showing a 45 s bubble to an empty chair would only add an `ignore` and push towards back-off.
- **Back-off turns off only after at least 3 new outcomes** since it turned on (with a ≥ 60% answer rate), so it can't flicker on and off. It resets every new day. The window keeps the last 10 outcomes; an ignored bubble counts as half a dismissal.
- **Mood times are stable across restarts**: the minute inside each window comes from a hash of the date, not `Math.random`. Windows shift with your work start (relative to 09:30).
- **There is no `answered` event kind** (Backend Schema allow-list). Answers live in `checkins`; dismiss/ignore also get events, because back-off reads them.
- **A pulse dropped by the gates is rescheduled**, so Kokoro never goes quiet for the rest of the day by accident.
- **"Leave me alone" closes an open bubble as dismissed, without counting it towards back-off.** You asked for quiet; that's not a signal of annoyance.
- **The bubble's 45 s timer runs in the renderer** (it pauses on hover and stops once you type). Main keeps a 10-minute safety timer in case the renderer dies.
- **Keyboard focus**: the window becomes focusable only when you click "Something else…" or the text box, and gives focus back as soon as the bubble closes.
- **The window grows upward** to fit the bubble, keeping Kokoro's feet in place. Near the left edge of the screen the layout flips (bubble anchored left), so the bubble never goes off screen.
- **Pulse replies**: up to two open top-3 tasks, then your last answer, then "Something else…". Typed answers are matched to a project by keyword (fallback: Unsorted).
- **Developer menu** (tray, dev builds only): time travel +30 min / +2 h, force a pulse or mood, reset back-off. Time travel uses the same `OffsetClock` the scheduler reads.
