# Apollo

Apollo is a small AI assistant for your desktop. It shows up as a little orb at the edge of your screen. Say "Hey Apollo", hold a key and talk, or open the Workspace and type. Voice and typing share the same conversation, so you can start one way and finish the other.

![Apollo demo](docs/images/demo.gif?v=2)

## What you can do with it

- **Ask for things out loud or in text.** "Remind me to call mom at 6", "what's on my calendar tomorrow?", "start a 10 minute timer".
- **Plan your day.** A calendar with month, week and agenda views, repeating events, reminders, timers and alarms. It can sync with Google Calendar if you want.
- **Take notes.** Search them, let them save as you type, or jot something down from anywhere in two seconds.
- **See your day at a glance.** The Today view shows your schedule, the weather and the headlines.
- **Have it remember.** Apollo can find things in your old notes and chats by meaning, not just exact words. This happens on your computer, and nothing is uploaded to make it work.

## Your data stays yours

Everything is stored in a file on your own machine. Apollo asks before it does anything that matters, like sending an email or deleting something. It only connects to the websites listed in Settings, under Privacy, and you can read that list.

## Screenshots

| Light | Dark |
|---|---|
| ![Home, light](docs/images/home.png) | ![Home, dark](docs/images/home-dark.png) |
| ![Chat, light](docs/images/chat.png) | ![Chat, dark](docs/images/chat-dark.png) |
| ![Calendar](docs/images/calendar.png) | ![Notes](docs/images/notes.png) |

## Try it

There is no installer to download yet, so for now you run it from the source. You need Node 20 or newer, pnpm 10 or newer, and a Mac or a Windows PC.

```bash
pnpm install
APOLLO_DEMO=1 pnpm dev
```

That starts Apollo in demo mode. It needs no account, no keys and no internet, and it only uses made-up data, so you can click around safely. The assistant in demo mode understands a handful of everyday requests, such as adding an event, setting a reminder, saving a note or asking about tomorrow's calendar.

To run the real app, use `pnpm dev` instead. Without any keys it still works for timers, notes, the calendar and reminders, using simple built-in logic in place of an AI model. If the app does not open and your terminal sets `ELECTRON_RUN_AS_NODE`, start it with `env -u ELECTRON_RUN_AS_NODE pnpm dev`.

## Where things stand

Apollo is a work in progress. The app itself is built and tested, but a few things need a person and are not done yet: accounts, code-signing certificates, a test on real microphones and on Windows hardware. The hosted account service is not deployed, so signing in with an account does not work yet. The full list is in [HUMAN_TODO.md](HUMAN_TODO.md).

## Learn more

| | |
|---|---|
| [Setup](docs/setup.md) | Accounts, API keys, permissions |
| [Features](docs/features.md) | Voice, the Workspace, nudges, quick capture, calendars, memory |
| [How it works](docs/architecture.md) | Code layout, how a request flows, security |
| [Development](docs/development.md) | Scripts, tests and the native module setup |
| [Decisions](DECISIONS.md) | Why things were built the way they were |
| [Progress](PROGRESS.md), [Backlog](BACKLOG.md), [Spec](SPEC.md) | What is done, what is left, what the plan was |

## For contributors

```bash
pnpm lint && pnpm typecheck && pnpm test
```

CI runs the same checks, plus a dependency audit, on macOS and Windows.
