# Features

What Apollo does and how the pieces behave.

## Voice

- **Wake word**: "Hey Apollo" (dev builds fall back to the built-in "jarvis"
  keyword until a custom `resources/hey_apollo.ppn` is trained on the Picovoice
  console). **Push-to-talk** (the hotkey) always works with no wake engine.
- TTS defaults to the keyless `msedge-tts` voice `en-US-JennyNeural`
  (configurable in Settings → Capabilities → Voice). If that voice gives no audio within 6
  seconds, or the network is down, the system voice (`say` on macOS, System.Speech
  on Windows) speaks instead, so answers are always spoken.
- **The orb window has no background.** Only the sphere and the answer boxes are
  drawn, and clicks pass through every other pixel to the app underneath. The
  sphere is a small WebGL glass sphere with flowing color, a highlight that follows
  the pointer, a ripple on click and motion tied to the state and the microphone
  level; clicking it starts a turn. Explanatory text elsewhere in the app sits
  behind an "i" icon and shows as a small tooltip on hover.
- **Quick helpers**: `math.calculate` ("what's 15% of 240"), `convert.units`
  ("5 miles to km"), `time.world` ("what time is it in Tokyo"), `clipboard.read`
  and `clipboard.write` (asks first).

## Accounts

You create an account or sign in in the first-run window; the app stays shut
until someone signs in. The account stores your setup (name, city, appearance, voice, chat, nudge and Do Not
Disturb preferences, quick questions, skills), so signing in on another computer skips the setup.
Notes, calendar, conversations and keys never leave the computer. A change made
while offline is sent the next time you are signed in and online.

An email address must end in a real top-level domain (the IANA list), in the form
and on the server. A forgotten password takes three screens: your email, then the
six-digit code that was emailed (six boxes; a pasted code fills them all; valid
for 15 minutes), then a new password typed twice. A field's error shows after
the button is pressed, not when you tab past it.

Signing out shuts the app: its windows (Workspace, Settings, Quick Capture) close,
the wake word and push-to-talk stop listening, and the sign-in screen is the only
way in (tray, hotkeys and notifications all lead to it). Signing back in reopens
Home without repeating setup. A build with no account service is never locked.

## Two surfaces, one brain

Apollo has exactly two ways in, both reading and writing the **same** local repos:

- **Orb** (voice), docked at the screen edge; wake word or push-to-talk. Voice
  answers for weather, news, briefs, and schedules render on the **Response
  Stage**: a wider translucent panel with staggered rows, a temperature count-up,
  and a best-effort accent bar on the line being spoken. **Copy**
  puts a Stage answer on the clipboard as plain text, and **Open in chat**
  deep-links a voice answer into its conversation so you can continue by typing;
  the right-click menu offers **Open chat** and **Open Apollo** (Home).
- **Workspace**: a full window (tray click, orb menu, `app.open`, or a card deep
  link) with five views in rail order. **Home** (Mod+1): a greeting and
  widgets you pick and order with **Edit** (today's schedule, To Do items
  that are overdue, due within a week or high, weather, headlines, pinned
  notes). **Calendar** (Mod+2): Month / Week / Agenda. In Week, drag to create,
  move (also to another day) or stretch from either edge; the event glides in
  quarter-hour steps and shows its new times. The event editor picks dates from
  a small month and times from a quarter-hour list. Recurring edits prompt
  *this event* vs *all events*. **Chat** (Mod+3): the typed
  surface, with a message thread and streaming replies, inline cards,
  per-message copy/regenerate/edit/speak, a conversation sidebar with
  rename/pin/delete, dictation into the composer, and **quick questions**: your
  own frequent questions, each saved under a short nickname (up to 12).
  Chat is a scoped, voice-capable assistant, not a general chatbot: it answers
  from your calendar, notes, To Do lists, reminders, email (when connected),
  news, weather and short everyday questions, and steers anything else to the
  closest thing it can do.
  **Notes** (Mod+4): a block editor (headings, lists, checklists, tables), FTS
  search, autosave, pin, delete-with-undo, and folders (make one, add notes in
  it, move a note with the Folder picker). **To Do** (Mod+5): folders (Work,
  School, your own) hold named To Do files; each to-do can have a priority
  (1 is the most urgent, shown red, to 5, green) and a due date, set
  when adding it or later, and a file sorts by oldest, newest, priority or due
  date. Done to-dos always sit below the open ones: a tick shows at once, and a
  moment later the row slides down. All of it is notes under the hood, so voice ("Add milk to my list", which
  goes to Inbox / To-dos), Chat and search see it too. Notes and To Do each
  have their own **Trash**: deleted files and folders wait there to be
  restored or deleted for good. Deleting for good (and deleting a chat) takes
  a held press: a fill grows across the button and the delete runs when it is
  full; letting go early cancels.
- **Text**: Settings > General picks the font (Default, Humanist, Serif, Mono;
  all already on the computer) and the text size, for every window.

Because voice tools, the Chat tab, and the Workspace views all mutate the same repos,
changes propagate live: an event created by voice appears in an open Calendar
within one event-loop tick (a `DataBus` broadcasts `data.changed` to every
window). Settings edits broadcast the same way, no restart to change units,
time format, week start, or profile.

## Chat without a key (offline assistant)

When the assistant is not set up, cannot be reached, or the account is signed
out, Chat and voice still answer, on this computer and for free. Rules handle the
everyday requests at once (events, reminders, notes and to-dos, quick math, unit
conversions, world clocks, "what's on my calendar") by calling the same tools the
full assistant uses, so the same cards appear. Anything else goes to a model in
Ollama when one runs on this computer; without one, Apollo says what works
offline. A reply that already started is never switched halfway, a wrong key is
still reported rather than hidden, and an unreachable server is tried again after
a minute. Setup is in [Setup](setup.md#chat-without-a-key).

## Proactive nudges (quiet by design)

Apollo also notices things in your **own local data** and offers a small, polite
nudge, a meeting starting soon, a busy tomorrow, stale email threads, rain
before an event. Every rule is deterministic and local: **no LLM
calls and no new network egress**. A **governor** enforces the Quiet invariant in
code before anything reaches you: a per-day budget, Do-Not-Disturb hours,
de-duplication, 20-minute spacing, deferral while you're talking or in
fullscreen, batching into one card, and **auto-tune** (if you dismiss a rule's
nudges five times, it offers to turn that rule off). Time-sensitive nudges are
exempt from the budget but still respect DND (delivered silently). Turn any rule
on/off by voice ("stop reminding me about meetings") or in **Settings →
Capabilities → Proactive nudges**.

## Quick Capture

A global-hotkey micro-window (**Ctrl/Cmd+Shift+N**) saves a thought as a note,
to-do, or reminder in under two seconds, **with zero LLM involvement**. It
classifies as you type, a future time turns it into a reminder (with the time
phrase stripped), a leading `todo` or trailing `!` forces a to-do (saved as a
checklist item on your list note), and Tab cycles the type. It saves through the same repos, so a captured note is live in
the Workspace and available to voice instantly, and it works fully offline.

## Calendars & Google Calendar sync (opt-in)

Events belong to **local calendar collections**, managed in **Settings →
Capabilities → Calendars**; new events land on your default calendar. Calendars are told apart
by name and a color you pick. **Google Calendar sync**
is a strictly opt-in module (**Settings → Customize → Connectors**)
that is completely inert until you enable it, no scopes requested, no background
work, no UI beyond the connect entry. Once connected you pick which calendars to
sync and the direction (read-only default, or two-way). Sync is incremental
(Google `syncToken`, full re-sync on 410), expands recurrence into the same
RRULE/EXDATE model, converts timezones, and pushes two-way edits with etag
preconditions; an etag conflict never overwrites silently, it surfaces a
**Keep mine / theirs / both** card. Disconnecting asks whether to keep synced
events as local copies or remove them, then revokes the scope. It reuses the
existing Google hosts and safeStorage, no new secret store. The sync engine and
the sign-in are tested against a fake Google only; neither has run against a real
account. Connecting needs your own Google OAuth client (see HUMAN_TODO).

## Links & lightweight web reading

When **you** give Apollo a URL and ask about it, the tier-1 `link.read` tool
fetches and summarizes it, the **only** path allowed to reach arbitrary public
hosts, and only for links you typed (same user-substring rule as email
recipients). It is bounded in code: an **SSRF guard** resolves the host and
rejects any private/loopback/link-local/metadata address, **re-validating at
connect time and on every redirect hop** (DNS-rebinding safe); http/https only;
2 fetches per turn; 5s timeout; 2MB cap; HTML reduced to readable text; non-HTML
described, never returned raw. The result is wrapped `<data source="link">` and
marked untrusted, so a hostile page can't trigger a Tier-3 action without your
confirmation. Bare URLs in Notes get an inline **Preview** affordance.

## Keyboard shortcuts

A single **`?`** (or **Cmd/Ctrl+/**) anywhere in the Workspace opens a help sheet
listing every shortcut, grouped by scope (Global, Workspace, Calendar, Notes,
Voice). The list is generated from a single shortcuts registry that also drives
the actual key bindings, so help and behavior can never drift.

## Semantic memory & recall (on-device)

Apollo remembers meaning, not just keywords. Your **notes, past conversations,
and saved memory facts** are embedded on-device with a local MiniLM model
(`@huggingface/transformers`) into a vector index inside the same SQLite file
(`sqlite-vec`), so "what was that idea I noted about the startup last week" is
answered by semantic search, **no network egress for embedding or retrieval,
ever**. A background indexer chunks and embeds on the DataBus (debounced, and
only while no turn is active and voice is idle); `recall.search` does hybrid
vector + keyword ranking with a recency tilt; results are treated as untrusted
(notes can hold pasted text). **Cmd/Ctrl+K** in the Workspace opens an
omnisearch across Notes (To Do files included, with a tag), Events, and Facts.

Memory facts dedupe by meaning (a near-duplicate updates in place; a
contradiction replaces and is undoable). Everything is controllable in
**Settings → Privacy → Advanced → Memory index** (live counts, size on disk, Rebuild,
Clear); turning off conversation history immediately purges indexed chats.

The model is fetched **only at build time** by `pnpm --filter @apollo/desktop
fetch-models` (23 MB quantized ONNX; SHA-256 recorded in `DECISIONS.md`).
Without it, Apollo runs on a deterministic Fake embedder, so all tests and CI
need no model files.
