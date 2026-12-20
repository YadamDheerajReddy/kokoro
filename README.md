# Kokoro

A cheeky, respectful desk buddy that quietly turns your day into a work log. Runs 100% locally:
Electron + SQLite, optional local AI via Ollama. No accounts, no cloud, ₹0.

Specs live in [`DOCS/`](DOCS/) (PRD, TRD, UI/UX Brief, Backend Schema, App Flow, Implementation Plan).
Decisions that change the docs are logged in [`DOCS/DECISIONS.md`](DOCS/DECISIONS.md).

## Develop

```powershell
npm install        # also rebuilds better-sqlite3 for Electron
npm run dev        # avatar + panel windows with hot reload
npm test           # Vitest (runs inside Electron-as-Node)
npm run lint
npm run typecheck
```

Data: `%APPDATA%\Kokoro\kokoro.db` · Logs: `%APPDATA%\Kokoro\logs\main.log`

## Status

- [x] Phase 0 — Foundations (scaffold, DB + migrations, typed IPC, clock, event bus, logging, tests)
- [x] Phase 1 — v0.1 Alive (sprite idle + blink, click-through, drag + saved position, panel, menus, tray)
- [x] Phase 2 — v0.2 Talks (scheduler + gates, pulse & mood check-ins, speech bubble, snooze, back-off, timeline)
