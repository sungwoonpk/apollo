# Apollo

Apollo is a voice-first assistant for macOS and Windows. Say its name, and a small sphere appears at the edge of the screen, listens, answers aloud and shows the result in floating boxes. There is no window behind them: the app you were using stays visible and clickable. A Workspace window adds the same conversation as text, a calendar, notes and a daily overview.

![Apollo answering by voice](docs/images/orb.png)

## Contents

1. [Talking to Apollo](#talking-to-apollo)
2. [What you can ask](#what-you-can-ask)
3. [The Workspace](#the-workspace)
4. [Calendars](#calendars)
5. [Privacy and safety](#privacy-and-safety)
6. [Installation](#installation)
7. [Troubleshooting](#troubleshooting)
8. [Development](#development)

## Talking to Apollo

Apollo sits at the right edge of the screen as a small sphere that is almost invisible until you need it. There are three ways to start a request.

| Method | How | Notes |
|---|---|---|
| Wake word | Say "Hey Apollo" | Needs a Picovoice access key. Sensitivity is adjustable in Settings. |
| Push to talk | Press **Alt+Space** | Works without any key. The shortcut can be changed in Settings. |
| Click | Click the sphere | Starts a request when Apollo is idle. |

The sphere shows what Apollo is doing.

| Listening | Thinking | Speaking |
|---|---|---|
| ![Listening](docs/images/voice-listening.png) | ![Thinking](docs/images/voice-thinking.png) | ![Speaking](docs/images/voice-speaking.png) |
| A ring pulses with your voice, and your words appear as you speak. | A Cancel button stops the request. | Stop, Skip and Replay control the spoken answer. |

Answers appear as boxes beside the sphere. Hover a box for **Copy**, **Open in chat** and **Pin**. A new question clears boxes you have not pinned. Right-click the sphere for **Open chat** and **Open Apollo**.

![A spoken answer](docs/images/voice-answer.png)

Apollo speaks with the Edge neural voice. If that voice does not answer within six seconds, or you are offline, the system voice speaks instead, so every answer is heard.

## What you can ask

| Area | Examples |
|---|---|
| Calendar | "Schedule design review tomorrow at 10am", "What's on my calendar today?" |
| Reminders and timers | "Remind me to call mom tonight", "Set a timer for 5 minutes" |
| Notes and lists | "Note: plan the launch", "Add oat milk to my shopping list" |
| Weather and news | "What's the weather?", "What's in the news?" |
| Quick helpers | "What's 15% of 240?", "Convert 5 miles to km", "What time is it in Tokyo?" |
| Clipboard | "Read my clipboard", "Copy that to the clipboard" |
| Memory | "What did I write about the launch?" Apollo searches your notes and past chats by meaning. |

Anything with a side effect, such as deleting data, sending an email or writing to the clipboard, asks for confirmation first.

## The Workspace

Open the Workspace from the tray icon or the sphere's menu. The rail on the left switches views, with **Mod+1** to **Mod+4** as shortcuts.

| View | What it does |
|---|---|
| Home | The day's schedule, weather and headlines. |
| Chat | The same conversation as voice, typed. Dictation, message actions and a searchable history. |
| Calendar | Month, week and agenda views. Recurring events, reminders and optional Google Calendar sync. |
| Notes | A block editor with headings, lists, checklists and tables. Search, autosave and pinning. |

| Light | Dark |
|---|---|
| ![Home, light](docs/images/home.png) | ![Home, dark](docs/images/home-dark.png) |
| ![Chat, light](docs/images/chat.png) | ![Chat, dark](docs/images/chat-dark.png) |

**Quick Capture** (Cmd or Ctrl+Shift+N) opens a small window to save a note, to-do or reminder from anywhere.

## Calendars

Choose **New event** at the top of the Calendar view. The full event form opens at once, with the title, all-day switch, start and end, calendar, time zone, repeat, location, notes and reminder.

![The event form](docs/images/event.png)

Next to the calendar choice, select the colored dot to change that calendar's color, or **New calendar** to create one with a name and a color. Calendars can also be renamed, recolored, made the default and deleted under Settings, Capabilities, Calendars.

![Calendar view](docs/images/calendar.png)

## Privacy and safety

- Your notes, calendar and chat history are stored on the device in SQLite.
- Memory search runs locally. The embedding model works offline.
- Outgoing requests are limited to a list of hosts that you can read in Settings, Privacy.
- Content that comes from outside, such as web pages and email, cannot trigger actions on its own.
- Provider keys are kept in the operating system's keychain and cannot be read back by the interface.

## Installation

No installer is published yet, so Apollo runs from source. You need Node.js 20 or later, pnpm 10 or later, and macOS or Windows.

```bash
pnpm install
pnpm dev
```

On first launch a short guide covers sign-in, permissions and the wake word. Without keys, timers, notes, the calendar and reminders still work. If your shell sets `ELECTRON_RUN_AS_NODE`, start it with `env -u ELECTRON_RUN_AS_NODE pnpm dev`. Accounts, keys and permissions are described in [docs/setup.md](docs/setup.md).

**Try it without an account.** `APOLLO_DEMO=1 pnpm dev` runs on sample data with a scripted assistant, needs no keys and no network, and speaks with the system voice. It repeats a few spoken requests on its own so the voice screens can be seen without a microphone. It is available in development builds only.

![Settings](docs/images/settings.png)

## Troubleshooting

| Problem | What to check |
|---|---|
| Apollo does not hear "Hey Apollo" | The wake word needs a Picovoice access key. Push to talk (Alt+Space) works without one. |
| Nothing happens when I speak | Check the microphone in Settings, Capabilities, and allow microphone access in system settings. |
| The answer is spoken in a different voice | The cloud voice did not answer in time, so the system voice was used. |
| "The assistant isn't set up yet" | Timers, notes and the calendar work without it. Sign in or add a provider key to enable the assistant. |
| The app does not start from a terminal | Run `env -u ELECTRON_RUN_AS_NODE pnpm dev`. |

## Development

| Area | Stack |
|---|---|
| Desktop | Electron, React, TypeScript, electron-vite |
| Storage | SQLite (better-sqlite3) with sqlite-vec for vector search |
| Voice | Deepgram (speech to text), Edge TTS and the system voice, Picovoice Porcupine (wake word), Silero VAD |
| Memory | MiniLM sentence embeddings, run locally with ONNX Runtime |
| Backend | Fastify and PostgreSQL, for accounts and managed inference |
| Testing | Vitest, an agent eval set and a prompt-injection suite |

The repository is a pnpm monorepo: `apps/desktop`, `apps/backend`, `apps/web`, `apps/chrome-extension` and `packages/shared`.

```bash
pnpm lint && pnpm typecheck && pnpm test
```

CI runs these checks and a dependency audit on macOS and Windows.

Real API keys, code signing and testing on Windows and with physical microphones are tracked in [HUMAN_TODO.md](HUMAN_TODO.md). The hosted backend is not deployed, so account sign-in is unavailable for now.

More documentation: [Setup](docs/setup.md), [Features](docs/features.md), [Architecture](docs/architecture.md), [Development](docs/development.md), [Decisions](DECISIONS.md), [Progress](PROGRESS.md), [Spec](SPEC.md).
