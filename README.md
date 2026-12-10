# Apollo

Your own AI Assistant. Ask anything and everything.

Apollo is an app for your computer (macOS and Windows). Talk to it or type, and it takes care of the small things: your calendar, reminders, notes, the weather and quick questions. It stays out of the way until you call it.

![Apollo's Home screen](docs/images/home.png)

## Contents

1. [What Apollo can do](#what-apollo-can-do)
2. [How to use it](#how-to-use-it)
3. [The screens](#the-screens)
4. [Getting started](#getting-started)
5. [Your privacy](#your-privacy)
6. [If something goes wrong](#if-something-goes-wrong)
7. [For developers](#for-developers)

## What Apollo can do

| When you want to | Say or type |
|---|---|
| See your day | "What's on my calendar today?" |
| Add a meeting | "Schedule design review tomorrow at 10am" |
| Be reminded | "Remind me to call mom tonight" |
| Time something | "Set a timer for 5 minutes" |
| Write something down | "Note: plan the launch" |
| Keep a list | "Add oat milk to my shopping list" |
| Find something you wrote | "What did I write about the launch?" |
| Check the weather or news | "What's the weather?" |
| Get a quick answer | "What's 15% of 240?", "What time is it in Tokyo?" |

Apollo always asks before it deletes something, sends an email or changes your clipboard.

## How to use it

| Step | What you do | What happens |
|---|---|---|
| 1. Call Apollo | Say "Hey Apollo", press **Option+Space** (**Alt+Space** on Windows), or click the small round button at the right edge of your screen. | The button grows and starts listening. |
| 2. Ask | Speak the way you normally would. | Your words appear as you say them. |
| 3. Get the answer | Listen, or read the small card that appears. | The card floats over your work. Close it when you are done. |

If you would rather type, open Apollo and choose **Chat**. It is the same assistant and the same conversation.

Ask something often? In Chat, press **Add a quick question**, give it a short nickname such as "My day", and from then on one press asks it.

For light or dark mode, click your name at the bottom left of the window.

## The screens

| Screen | What it is for |
|---|---|
| **Home** | Today's schedule, the weather and the news. |
| **Chat** | Type your questions and look back at earlier conversations. |
| **Calendar** | Your events by month, week or list. It can also connect to Google Calendar. |
| **Notes** | Write notes, lists and checklists. They save by themselves. |

| Chat | Calendar |
|---|---|
| ![Chat](docs/images/chat.png) | ![Calendar](docs/images/calendar.png) |

To add an event, press **New event** at the top of the Calendar screen. You can give each calendar its own color.

![Adding an event](docs/images/event.png)

## Getting started

There is no download button yet. For now Apollo is started from its source code, which takes a few typed commands. You need [Node.js](https://nodejs.org) (version 20 or later) and [pnpm](https://pnpm.io) (version 10 or later).

```bash
pnpm install
APOLLO_DEMO=1 pnpm dev
```

This opens a demo with sample data. It needs no account and no internet connection. To use Apollo with your own data, run `pnpm dev` instead and follow [the setup guide](docs/setup.md).

The first time Apollo opens, you can create an account or continue as a guest. It then walks you through a few things: allowing the microphone, setting your city if you want local weather, and turning on "Hey Apollo".

An account saves your settings, so you set Apollo up once. Sign in on another computer and you go straight in. The online account service is not live yet, so for now accounts work only in the demo.

<img src="docs/images/signup.png" alt="Creating an account" width="420">

## Your privacy

- Your notes, calendar and conversations are stored on your own computer.
- If you sign in, your settings are also saved to your account: your name, city, preferences and quick questions.
- Your location is never guessed. You can press **Use my location**, which sends your internet address to [geojs.io](https://www.geojs.io) to find your city, or pick a city yourself.
- Apollo only connects to a short list of services. You can read the list in **Settings**, **Privacy**, **Advanced**.
- A web page or an email cannot make Apollo do something on its own.

## If something goes wrong

| Problem | What to try |
|---|---|
| Apollo does not react to "Hey Apollo" | Use **Option+Space** (**Alt+Space** on Windows). The spoken wake word needs an extra key, explained in the [setup guide](docs/setup.md). |
| Apollo cannot hear you | Allow the microphone in your computer's privacy settings. |
| The voice sounds different | The online voice was slow or you are offline, so your computer's own voice answered. |
| "The assistant isn't set up yet" | Timers, notes and the calendar still work. For questions and answers, finish the [setup guide](docs/setup.md). |
| The app does not start | Run `env -u ELECTRON_RUN_AS_NODE pnpm dev`. |

## For developers

Built with Electron, React and TypeScript, with a SQLite database on the device and a Fastify and PostgreSQL server for accounts.

```bash
pnpm lint && pnpm typecheck && pnpm test
```

[Features](docs/features.md) · [Architecture](docs/architecture.md) · [Development](docs/development.md) · [Decisions](DECISIONS.md) · [Progress](PROGRESS.md) · [Spec](SPEC.md) · [Still to do](HUMAN_TODO.md)
