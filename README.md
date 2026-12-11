# Apollo

Your own AI Assistant. Ask anything and everything.

Apollo is an app for your computer (macOS and Windows). Talk to it or type, and it takes care of the small things: your calendar, reminders, notes, the weather and quick questions. It stays out of the way until you call it.

## What Is Apollo?

Apollo is a personal AI assistant that lives on your desktop. Everyday tasks usually mean switching between a calendar, a notes app, your email and a browser tab for the weather. With Apollo, you just say what you need and it does it for you.

## Just Ask

Say "Schedule a design review tomorrow at 10am" and the event is on your calendar. Ask "What did I write about the launch?" and it finds the note. You don't have to learn any commands: talk or type the way you would to a person.

## Always Within Reach

Apollo waits as a small round button at the edge of your screen. Call it with your voice or a keyboard shortcut and it listens, answers out loud and shows a short card over whatever you are working on. When you would rather type, open the app and chat with it.

## What It Does for You

- **Manages your calendar.** Add, move and cancel events just by asking, view them by month or week, and connect Google Calendar if you use it.
- **Reminds you in time.** Set reminders and timers. Apollo also gives you a heads-up before a meeting or when rain is coming, and stays quiet when you don't want to be disturbed.
- **Keeps your notes.** Write notes and checklists, and find them later by describing what they were about.
- **Handles email.** Searches and reads your mail and drafts replies for you.
- **Briefs you on your day.** Your schedule, the weather and the news, all in one place.
- **Answers quick questions.** Math, unit conversions, the time in another city, or a summary of a web page you share.

## You Stay in Control

- Apollo asks before it deletes anything or sends an email.
- Your notes, calendar and conversations are stored on your own computer.
- A web page or an email cannot trick Apollo into doing something on its own.

## Screenshots

### Home Page

| Light | Dark |
|---|---|
| ![Home Page, light](docs/images/home.png) | ![Home Page, dark](docs/images/home-dark.png) |

### Chat

| Light | Dark |
|---|---|
| ![Chat, light](docs/images/chat.png) | ![Chat, dark](docs/images/chat-dark.png) |

### Calendar

| Light | Dark |
|---|---|
| ![Calendar, light](docs/images/calendar.png) | ![Calendar, dark](docs/images/calendar-dark.png) |

### Notes

| Light | Dark |
|---|---|
| ![Notes, light](docs/images/notes.png) | ![Notes, dark](docs/images/notes-dark.png) |

### Settings

| Light | Dark |
|---|---|
| ![Settings, light](docs/images/settings.png) | ![Settings, dark](docs/images/settings-dark.png) |

## Try It

You need [Node.js](https://nodejs.org) 20 or later and [pnpm](https://pnpm.io) 10 or later. This opens a demo with sample data, with no account or keys:

```bash
pnpm install
APOLLO_DEMO=1 pnpm dev
```

## For Developers

Built with Electron, React and TypeScript, with a SQLite database on the device and a Fastify and PostgreSQL server for accounts.

[Setup](docs/setup.md) · [Features](docs/features.md) · [Architecture](docs/architecture.md) · [Development](docs/development.md) · [Decisions](DECISIONS.md) · [Progress](PROGRESS.md) · [Spec](SPEC.md) · [Still to do](HUMAN_TODO.md)
