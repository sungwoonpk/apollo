<p align="center"><img src="apps/desktop/resources/icon.png" alt="Apollo icon" width="128"></p>

<h1 align="center">Apollo</h1>

<p align="center"><b>Your own AI Assistant. Ask anything and everything.</b></p>

Apollo is an app for your computer (macOS and Windows). Talk to it or type, and it takes care of the small things: your calendar, reminders, notes, the weather and quick questions. It stays out of the way until you call it.

## What Is Apollo?

Apollo is a personal AI assistant that lives on your desktop. Everyday tasks usually mean switching between a calendar, a notes app, your email and a browser tab for the weather. With Apollo, you just say what you need and it does it for you.

## Just Ask

No commands to learn. Talk or type the way you would to a person.

| You say | Apollo does it |
|---|---|
| "Schedule a design review tomorrow at 10am" | Puts the event on your calendar |
| "Remind me to call mom tonight" | Sets the reminder |
| "What did I write about the launch?" | Finds your note |

## Always Within Reach

Apollo waits as a small round button at the edge of your screen, out of the way until you need it.

```mermaid
flowchart LR
  A(["Call it<br/>by voice or shortcut"]) --> B(["Ask<br/>speak or type"]) --> C(["Get it done<br/>spoken answer and a card"])
```

## What It Does for You

<table>
<tr>
<td align="center" width="33%"><img src="docs/images/icons/calendar.svg" alt="" width="48"><br><b>Calendar</b><br>Add, move and cancel events just by asking. Connects to Google Calendar.</td>
<td align="center" width="33%"><img src="docs/images/icons/reminder.svg" alt="" width="48"><br><b>Reminders</b><br>Reminders and timers, plus a heads-up before meetings and rain.</td>
<td align="center" width="33%"><img src="docs/images/icons/note.svg" alt="" width="48"><br><b>Notes</b><br>Notes and checklists you can find later by describing them.</td>
</tr>
<tr>
<td align="center" width="33%"><img src="docs/images/icons/email.svg" alt="" width="48"><br><b>Email</b><br>Searches and reads your mail, and drafts replies for you.</td>
<td align="center" width="33%"><img src="docs/images/icons/day.svg" alt="" width="48"><br><b>Your Day</b><br>Your schedule, the weather and the news in one place.</td>
<td align="center" width="33%"><img src="docs/images/icons/answers.svg" alt="" width="48"><br><b>Quick Answers</b><br>Math, unit conversions, world time and web page summaries.</td>
</tr>
</table>

## You Stay in Control

- Apollo asks before it deletes anything or sends an email.
- Your notes, calendar and conversations are stored on your own computer.
- A web page or an email cannot trick Apollo into doing something on its own.

## A Look Inside

| Screen | Light | Dark |
|---|---|---|
| **Home Page** | ![Home Page, light](docs/images/home.png) | ![Home Page, dark](docs/images/home-dark.png) |
| **Chat** | ![Chat, light](docs/images/chat.png) | ![Chat, dark](docs/images/chat-dark.png) |
| **Calendar** | ![Calendar, light](docs/images/calendar.png) | ![Calendar, dark](docs/images/calendar-dark.png) |
| **Notes** | ![Notes, light](docs/images/notes.png) | ![Notes, dark](docs/images/notes-dark.png) |
| **Settings** | ![Settings, light](docs/images/settings.png) | ![Settings, dark](docs/images/settings-dark.png) |

## Try It

You need [Node.js](https://nodejs.org) 20 or later and [pnpm](https://pnpm.io) 10 or later. This opens a demo with sample data, with no account or keys:

```bash
pnpm install
APOLLO_DEMO=1 pnpm dev
```

## For Developers

Built with Electron, React and TypeScript, with a SQLite database on the device and a Fastify and PostgreSQL server for accounts.

[Setup](docs/setup.md) · [Features](docs/features.md) · [Architecture](docs/architecture.md) · [Development](docs/development.md) · [Decisions](DECISIONS.md) · [Progress](PROGRESS.md) · [Spec](SPEC.md) · [Still to do](HUMAN_TODO.md)
