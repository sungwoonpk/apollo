<h1 align="center">Apollo</h1>

<p align="center"><b>Your own AI Assistant. Ask anything.</b></p>

<p align="center"><a href="https://github.com/sungwoonpk/apollo/actions/workflows/ci.yml"><img src="https://github.com/sungwoonpk/apollo/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a></p>

Apollo is a personal project, made it to make my everyday tasks easier: it is an AI assistant for the desktop that I can talk to or type to, and it helps with my calendar, reminders, notes, the weather and any quick questions.

## What Is Apollo?

On a normal day you open your calendar, then your notes, then your email, then another tab just to check the weather. Apollo puts those in one place, so you can just ask for what you want.

## How You Use It

Just say **"Hey Apollo"** and ask. You can also press a keyboard shortcut to start talking, or type if you'd rather stay quiet. There are no commands to memorize, so say it however you'd normally say it.

| You say | Apollo |
|---|---|
| "Schedule a design review tomorrow at 10am" | adds it to your calendar |
| "Remind me to call mom tonight" | sets a reminder |
| "What did I write about the launch?" | finds that note |

## Features

<table>
<tr>
<td align="center" width="33%"><img src="docs/images/icons/calendar.svg" alt="" width="48"><br><b>Calendar</b><br>Add, move or cancel events by asking. It works with Google Calendar, and any calendar link (.ics) can be added to read.</td>
<td align="center" width="33%"><img src="docs/images/icons/reminder.svg" alt="" width="48"><br><b>Reminders</b><br>Set reminders and timers. It'll also tell you when a meeting is coming up or rain is on the way.</td>
<td align="center" width="33%"><img src="docs/images/icons/note.svg" alt="" width="48"><br><b>Notes and To Do</b><br>Write notes in folders and keep To Do lists with priorities and due dates. Find them later even if you don't remember the exact words.</td>
</tr>
<tr>
<td align="center" width="33%"><img src="docs/images/icons/email.svg" alt="" width="48"><br><b>Email</b><br>Search and read your email, or have it write a first draft of your reply.</td>
<td align="center" width="33%"><img src="docs/images/icons/day.svg" alt="" width="48"><br><b>Your Day</b><br>Your schedule, urgent to-dos, the weather and the news on one screen. You choose what Home shows and in what order.</td>
<td align="center" width="33%"><img src="docs/images/icons/answers.svg" alt="" width="48"><br><b>Quick Answers</b><br>Do some math, convert units, check the time in another city or get the gist of a web page.</td>
</tr>
</table>

## Privacy

Your notes, calendar and chats are saved on your own computer. Apollo checks with you before it deletes something or sends an email, so nothing happens behind your back.

## A Look Inside

| Screen | Light | Dark |
|---|---|---|
| **Home Page** | ![Home Page, light](docs/images/home.png) | ![Home Page, dark](docs/images/home-dark.png) |
| **Chat** | ![Chat, light](docs/images/chat.png) | ![Chat, dark](docs/images/chat-dark.png) |
| **Calendar** | ![Calendar, light](docs/images/calendar.png) | ![Calendar, dark](docs/images/calendar-dark.png) |
| **Notes** | ![Notes, light](docs/images/notes.png) | ![Notes, dark](docs/images/notes-dark.png) |
| **To Do** | ![To Do, light](docs/images/todo.png) | ![To Do, dark](docs/images/todo-dark.png) |
| **Settings** | ![Settings, light](docs/images/settings.png) | ![Settings, dark](docs/images/settings-dark.png) |

## Try It

You'll need [Node.js](https://nodejs.org) 20 or later and [pnpm](https://pnpm.io) 10 or later. The demo comes with sample data, so you don't need an account or any API keys.

```bash
pnpm install
APOLLO_DEMO=1 pnpm dev
```

Chat answers everyday requests (events, reminders, notes, quick math) on its own. To have it answer anything else, still for free and without anything leaving your computer, install [Ollama](https://ollama.com) and get the model once:

```bash
ollama pull qwen2.5:7b   # about 4.7 GB
```

Apollo finds it whenever Ollama is running. The Ollama app starts by itself at login; if you installed it with Homebrew, run `ollama serve` (or `brew services start ollama` to start it at login).

## For Developers

It's written in TypeScript with Electron and React. Your data lives in a SQLite database on your computer, and there's a small Fastify and PostgreSQL backend for accounts.

[Setup](docs/setup.md) · [Features](docs/features.md) · [Architecture](docs/architecture.md) · [Development](docs/development.md) · [Decisions](DECISIONS.md) · [Progress](PROGRESS.md) · [Spec](SPEC.md) · [Still to do](HUMAN_TODO.md)
