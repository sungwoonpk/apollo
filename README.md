# Apollo

Your own AI Assistant. Ask anything and everything.

Apollo is an app for your computer (macOS and Windows). Talk to it or type, and it takes care of the small things: your calendar, reminders, notes, the weather and quick questions. It stays out of the way until you call it.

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

## Try it

You need [Node.js](https://nodejs.org) 20 or later and [pnpm](https://pnpm.io) 10 or later. This opens a demo with sample data, with no account or keys:

```bash
pnpm install
APOLLO_DEMO=1 pnpm dev
```

## For developers

Built with Electron, React and TypeScript, with a SQLite database on the device and a Fastify and PostgreSQL server for accounts.

[Setup](docs/setup.md) · [Features](docs/features.md) · [Architecture](docs/architecture.md) · [Development](docs/development.md) · [Decisions](DECISIONS.md) · [Progress](PROGRESS.md) · [Spec](SPEC.md) · [Still to do](HUMAN_TODO.md)
