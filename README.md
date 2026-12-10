# Apollo

A voice-first desktop assistant for macOS and Windows. Say its name or hold the talk key, and a small sphere appears at the edge of the screen. It answers aloud and shows the result in floating boxes with no window behind them, so the app underneath stays visible and clickable. A Workspace window offers the same conversation as text, alongside a calendar, notes and a daily overview.

![Apollo answering by voice](docs/images/orb.png)

## Features

- Voice and text share one conversation thread. Spoken answers use the system voice when no cloud voice is configured, so voice works offline.
- Quick helpers: calculator, unit conversion, world clock and clipboard read and write.
- Calendar with month, week and agenda views, recurring events, reminders, timers and alarms. Optional two-way Google Calendar sync.
- Notes with full-text search, autosave and a quick-capture shortcut.
- Today view with the day's schedule, weather and news headlines.
- On-device semantic memory over notes and chats. Embeddings are computed locally.
- Actions with side effects, such as sending an email or deleting data, require explicit confirmation. Outgoing requests are limited to an allowlist that is visible in Settings, Privacy.

## Screenshots

| Light | Dark |
|---|---|
| ![Home, light](docs/images/home.png) | ![Home, dark](docs/images/home-dark.png) |
| ![Chat, light](docs/images/chat.png) | ![Chat, dark](docs/images/chat-dark.png) |
| ![Calendar](docs/images/calendar.png) | ![Notes](docs/images/notes.png) |

## Getting started

Requirements: Node.js 20 or later, pnpm 10 or later, macOS or Windows. No installer is published yet, so the app runs from source.

```bash
pnpm install
APOLLO_DEMO=1 pnpm dev
```

Demo mode runs on sample data and a scripted assistant. It needs no account and no API keys, and it is available in development builds only. It also speaks with the system voice and loops through a few spoken requests, so the voice path can be seen without a microphone. Example requests:

- "Schedule design review today at 2pm"
- "Remind me to call the dentist tomorrow at 9am"
- "Note: plan the launch"
- "What's on my calendar tomorrow?"
- "Set a timer for 5 minutes"
- "What's 15% of 240?"
- "Convert 5 miles to km"
- "What time is it in Tokyo?"

Run `pnpm dev` without `APOLLO_DEMO` to start the regular app. Without provider keys it uses local adapters, so timers, notes, the calendar and reminders still work. If your shell sets `ELECTRON_RUN_AS_NODE`, start it with `env -u ELECTRON_RUN_AS_NODE pnpm dev`. Account setup, API keys and permissions are described in [docs/setup.md](docs/setup.md).

## Technology

| Area | Stack |
|---|---|
| Desktop | Electron, React, TypeScript, electron-vite |
| Storage | SQLite (better-sqlite3) with sqlite-vec for vector search |
| Voice | Deepgram (speech to text), Edge TTS, Picovoice Porcupine (wake word), Silero VAD |
| Memory | MiniLM sentence embeddings, run locally with ONNX Runtime |
| Backend | Fastify and PostgreSQL, for accounts and managed inference |
| Web client | React and Vite |
| Testing | Vitest, with an agent eval set and a prompt-injection suite |

The repository is a pnpm monorepo: `apps/desktop`, `apps/backend`, `apps/web`, `apps/chrome-extension` and `packages/shared`.

## Development

```bash
pnpm lint && pnpm typecheck && pnpm test
```

CI runs these checks and a dependency audit on macOS and Windows. Scripts and native-module notes are in [docs/development.md](docs/development.md).

## Status

The desktop app and its tests are complete for the planned scope. The hosted backend is not deployed, so account sign-in is unavailable for now. Remaining work that depends on external accounts or hardware (code signing, real API keys, testing on Windows and with physical microphones) is tracked in [HUMAN_TODO.md](HUMAN_TODO.md).

## Documentation

- [Setup](docs/setup.md): modes, accounts, keys, permissions
- [Features](docs/features.md): voice, Workspace, nudges, quick capture, calendars, memory
- [Architecture](docs/architecture.md): code layout, request flow, security
- [Development](docs/development.md): scripts and native module setup
- [Decisions](DECISIONS.md), [Progress](PROGRESS.md), [Backlog](BACKLOG.md), [Spec](SPEC.md)
