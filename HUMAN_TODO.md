# HUMAN TODO

Items below are truly human-only (account logins, payments, certificates, physical acoustics).
Everything else has been done or self-verified by the agent.

## Phase 11 / PART K Chat tab: subjective visual judgment
Everything behavioral is covered by tests (shared thread, composer bindings, sidebar
grouping, message actions, dictation, cleanup gates). What needs human eyes on a
running app (`env -u ELECTRON_RUN_AS_NODE pnpm dev`, Workspace opens on Home; open Chat from the rail):
- Thread feel: your bubbles on the right, Apollo's on the left beside a small sphere, streaming cursor,
  cards inline at full column width, auto-scroll + "Jump to latest" pill, the
  "Used: …" chip expansion, "Show N earlier" on long threads.
- Composer: 1→8 row auto-grow, the Send button's tooltip (Enter vs Cmd/Ctrl+Enter) matches the setting,
  up-arrow recall, Send↔Stop swap while streaming, mic button states (idle /
  listening pulse / disabled tooltip without a Deepgram key).
- Sidebar: group headers, pinned section, inline rename, delete confirm, collapse.
- One-brain demo: speak "Hey Apollo, set a timer" with the Chat tab open, the
  exchange should appear live; type "cancel it" to continue the same conversation.
- Orb: right-click menu (Open chat / Open Apollo), the ✻ Open-in-chat affordance on
  Stage and compact cards lands on the right conversation.
- Onboarding finish opens Home (the greeting, schedule, weather and news), like every other
  entry point; there is no welcome note any more (see the comment in `finishOnboarding`).
  Confirm the finish-screen copy reads well.

## Phase 9 / I5 conversation polish: visual QA
Implemented and unit-covered where testable (tool-activity label map, retry-with-memory).
The following are wired but need a human eye on a running app (open the orb and the Chat tab,
run a few turns):
- Tool-activity line: while a tool runs, the orb and the Chat thread show a friendly line
  ("Checking your calendar…", "Reading that page…"), never a raw tool name; it clears on result.
- Interruptible thinking: a visible **Cancel** appears during the thinking state (orb + Chat)
  and stops the generation for text-mode users.
- Streaming TTS controls (orb speaking state): **Stop**, **Skip sentence**, **Replay-from-start**
  and the "sentence i of n" progress line for long (>6 sentence) replies are wired (their live
  check is in the orb checklist below).
- Copy/share: Chat reply copy, Notes "Copy" (text), event card "Copy as ICS", and a **Copy** button
  in the Stage header (weather, headlines, schedule, brief): paste it somewhere and check the text
  reads well (headlines keep their links; events carry day and time). The compact orb cards and
  nudges have a small Copy icon too: check that it sits clear of the pin and the open-in-chat mark.
Confirm these read well.

## Phase 10 / J5.5 packaged-build security re-verification (partly done)
Done on macOS arm64 (2026-12-09, see DECISIONS): the build emits an app bundle, the fuses are
verified at build time and read back correct (EnableNodeCliInspectArguments off, OnlyLoadAppFromAsar
on, RunAsNode off, EnableNodeOptionsEnvironmentVariable off, cookie encryption on), and the packaged
app boots (`SMOKE_OK`). Still needs you or a Windows runner:
- Run `pnpm --filter @apollo/desktop package` on Windows and on an Intel Mac; confirm the .exe/.nsis
  and .dmg/.zip are emitted. Build from a folder outside iCloud Drive.
- Launch the packaged app once and allow the Keychain prompt (macOS asks on first start). Confirm
  the embedding model, voice model and update check log no errors; this was not run after #25.
- Permission-denial on the built app: mic/accessibility prompts behave; the default session denies
  geolocation/notifications/openExternal except where explicitly allowed; the audio session allows only media.
- Egress in the packaged app: observe that only the C14.9 allowlist hosts (+ www.googleapis.com) are ever contacted.

## Phase 10 / J6.4 copy & tone review (subjective)
`strings-inventory.md` (generated, 673 strings) is the full inventory of user-facing copy. Give it a
C10/C18 tone pass: sentence case, no corporate filler, present tense, warm-but-brief. Flag any stragglers
that read as robotic or inconsistent. The centralization itself is enforced (all copy lives in strings.ts).

## Phase 10 / J6.5 accessibility checklist (keyboard + screen reader)
Structural a11y is in place (aria-labels centralized, focus-visible, voice-state announced). Do a manual
pass on each interactive surface:
- **Keyboard-only traversal** of every window/overlay: Orb nudge/ring cards, Workspace (Home/
  Calendar/Week/Agenda/Notes/Chats/Omnisearch), Settings (all tabs), Onboarding,
  Quick Capture, the shortcuts help sheet, batch-confirm & sync-conflict cards. Tab order sane, no traps,
  Esc closes overlays.
- **Screen-reader announcements**: voice state (listening/thinking/speaking/follow-up), alert ringing,
  nudge arrival, and confirmation prompts are announced; cards expose their text.
- **Contrast & focus rings** in both light and dark themes.

## Phase 9 / I6 empty states, onboarding, help: visual QA
Structural pieces are done and tested (shortcuts registry single-source + help sheet,
first-nudge explainer flag, keys-skipped banner, onboarding step indicator).
Give these a human pass on a running app:
- Shortcuts help sheet: press `?` or Cmd/Ctrl+/ in the Workspace, every binding shown matches actual
  behavior (they share the registry); scopes grouped Global/Workspace/Calendar/Notes/Voice.
- Onboarding: run it fresh, "Step i of N" indicator matches the number of steps, Back preserves entered values, finish lands on Home. In a BYOK
  build the dismissible "assistant isn't set up yet" banner appears in the Workspace.
- First proactive nudge ever: the one-time explainer note appears above it, then never again.
- Omnisearch: before typing shows recent notes; a no-match query offers "Create a note: …".
- Empty states were re-copyedited on 2026-11-11 (BACKLOG I6): Chats, Home, news and Notes each
  say what to do next in one line. Give the wording a read.

## Phase 9 / I7 Google Calendar sync: live account required
The sync engine, mapping, conflict handling, disconnect, offline queue, and opt-in-inert behavior are
fully implemented and unit-tested against a **mocked** Google client (no account needed to reach green).
What genuinely needs a human + a real Google account:
- **Google client and consent.** Sign-in is wired (2026-12-07) but has only met a fake Google. In
  https://console.cloud.google.com/apis/credentials enable the Google Calendar API, add the
  `https://www.googleapis.com/auth/calendar` scope to the consent screen, create a **Desktop app** OAuth
  client, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`, then connect Google Calendar under
  Settings > Customize > Connectors. Check that unticking the calendar permission on Google's screen reports a
  failed connect.
- **Disconnect and Gmail.** Connect both, disconnect Calendar, then run an email request. Google may
  revoke every grant of one OAuth client together; if Gmail then asks you to reconnect, use a separate
  client for Calendar.
- **End-to-end verification** against a real calendar: connect, pick calendars + direction, confirm pull
  (incremental token, recurrence, timezones), two-way push with etag, a real conflict (edit the same
  event in two places) → the conflict card, disconnect keep-vs-remove, and offline queue flush.
- **Editor cross-boundary move**: moving an event between a local and a synced calendar queues the
  remote create or delete, and a read-only target is refused. It is tested against the mocked client
  only, so include it in the end-to-end pass above.
- **Two-way push** (2026-12-07): creates, edits, deletes and undo on a two-way calendar now queue a
  push. Include each in the end-to-end pass, plus an all-day event and clearing an event's location.
- **Refused changes**: Apollo takes a 4xx on a write (other than sign-in, timeout and rate limits) to
  be a refusal, keeps the change queued and says so under Sync. Note what Google really answers.
- Egress note: I7 added `www.googleapis.com` (Calendar API) to the allowlist, a first-party Google host,
  no wildcard. Confirm this is acceptable (see DECISIONS).

## Manual verification script: boot, Chat and keys (0.6, rewritten for the Chat tab)
The palette this script was written for was removed in Phase 11; typed requests now go through the
Chat tab. The agent already smoke-verified boot + an end-to-end turn programmatically
(`env -u ELECTRON_RUN_AS_NODE APOLLO_SMOKE=1 pnpm dev` prints `SMOKE_OK … e2e=turn-ok`). What remains
human is look-and-feel only:
- [ ] `env -u ELECTRON_RUN_AS_NODE pnpm dev`: the tray icon appears; clicking it opens the Workspace on Home.
- [ ] In Chat, type "set a timer for 5 minutes": the reply appears instantly (fast path) with a live countdown card; Cancel works.
- [ ] Type "what time is it": template reply, no LLM.
- [ ] Any other question shows the "The assistant isn't set up yet" copy until a key is added (BYOK) or you sign in (managed).
- [ ] BYOK build with `APOLLO_SHOW_KEYS=1`: Settings > Keys: paste each key, press Test, see a green "Key works." line. Values are write-only (field clears).

## Live-audio checklist (Phase 2): requires a real room mic + speakers
Everything the agent could automate is covered by `debug.injectAudio` (WAV → wake → listen → EOT),
the FakeSTT-driven VoiceController FSM suite, and the TTS→STT round-trip. These four items
physically require a microphone in a room and human ears, so they remain human:
- [ ] Wake: say "Hey Apollo" (or the dev keyword "jarvis" until a .ppn is trained) and confirm the orb expands with the wake earcon.
- [ ] Barge-in under music: while Apollo is speaking with background music playing, speak over it and confirm TTS stops within ~100ms and it starts listening.
- [ ] No self-trigger: confirm Apollo does not wake itself from its own TTS output (gated threshold works).
- [ ] Mute verification: toggle mute (tray/orb); confirm capture fully stops (no partials appear) and unmute restores listening.
- [ ] PTT: press the hotkey and confirm it enters listening without a wake word.

## Proactive nudges: visual/behavioral QA (Phase 6 / Part F, logic is unit-tested)
The governor's Quiet pipeline (budget, DND, dedupe, spacing, fullscreen deferral, batching, auto-tune)
is fully covered by the fake-clock governor suite. What benefits from a human looking:
- [ ] A meeting nudge appears ~10 min before an event with the nudge chime (quieter than wake), an accent dot on the idle orb, and an OS notification; Snooze/Dismiss work.
- [ ] Grouped digest: several nudges arriving together render as one card with per-item actions.
- [ ] Auto-tune: after dismissing a rule's nudges 5 times, the next one becomes "Want me to stop … ?" with Yes/Keep.
- [ ] **Cross-app fullscreen detection** asks the OS (2026-12-09): macOS reads window bounds through a fixed `osascript` call (no permission prompt), Windows asks `SHQueryUserNotificationState`. On macOS it was checked against a real native-fullscreen window; Windows only through CI, which cannot drive a window fullscreen. On Windows, play a video or slideshow fullscreen and confirm a non-urgent nudge waits (10 minutes) while a meeting nudge still arrives. A check that fails or takes over 5 seconds counts as not fullscreen.

## Workspace visual QA (Phase 5 / Part E: human eyes; logic is unit-tested)
The Workspace data flow, calendar math, and one-brain live sync are all covered by
automated tests + the boot smoke (wsRendered=true). What needs a human looking at pixels:
- [ ] Calendar Week view: drag on empty space creates an event snapped to 15 min; drag a chip to move it; drag its bottom edge to resize. Confirm each persists and survives a reload.
- [ ] Overlapping events in Week view tile side-by-side without gaps (lane layout).
- [ ] Response Stage animations: brief/news/weather voice answers fade+rise in, rows stagger, weather temp counts up; the spoken-row accent bar tracks the sentence being read.
- [ ] Dark mode: toggle OS appearance and confirm every Workspace surface (Home, Month/Week/Agenda, Notes, modals) reads correctly.
- [ ] Reduced motion: enable "Reduce motion" and confirm Stage collapses to a plain fade and the waveform/scale transitions are disabled.

## Packaging & updates (code-signing / distribution: real accounts required)
The build itself is verified: `pnpm --filter @apollo/desktop package` produced an unsigned macOS bundle (the earlier 182 MB `.dmg` predates fixes #23 to #25). To ship signed/auto-updating builds:
- [ ] Apple Developer account + Developer ID Application certificate; set `CSC_LINK`/`CSC_KEY_PASSWORD`, flip `notarize: true` in electron-builder.yml, and provide `APPLE_ID`/`APPLE_APP_SPECIFIC_PASSWORD`/`APPLE_TEAM_ID` for notarization.
- [ ] Windows code-signing certificate for the nsis target (set `CSC_LINK`/`CSC_KEY_PASSWORD` on a Windows/CI runner).
- [ ] Update feed: replace `publish.url` in electron-builder.yml with your real HTTPS bucket and publish `latest*.yml` + artifacts there so electron-updater can find them.
- [x] App icon: drawn by `gen-assets.mjs` into `resources/icon.png`; electron-builder derives the `.icns` and `.ico`.

## Semantic memory model (Phase 7 / Part G: on-device embeddings)
Recall works on a Fake embedder out of the box; for real semantic search, fetch the
model **once at build time** (it is never downloaded at runtime):
- [x] Fetched on the development machine on 2026-12-09; all four SHA-256 hashes matched DECISIONS.md.
  Each new machine (and any build that should ship semantic search) still needs it. Run `pnpm --filter @apollo/desktop fetch-models` (needs network). It saves
  `apps/desktop/resources/models/minilm/{config.json, tokenizer.json, tokenizer_config.json, onnx/model_quantized.onnx}`
  from https://huggingface.co/Xenova/all-MiniLM-L6-v2 and prints SHA-256 hashes (recorded in DECISIONS.md).
  If the machine is offline, download those four files manually from that repo into that exact folder.
- [x] Semantic quality with the real model: `recall.semantic.test.ts` seeds 12 notes and asks 12 questions that
  share no words with them; the real model finds all 12 (the stand-in finds 3, which is chance). It runs
  whenever the model files exist and skips otherwise.
- [ ] Omnisearch keyboard nav (Cmd/Ctrl+K in the Workspace): type a query, confirm Notes/Events/Facts groups
  populate, arrow keys move the highlight across groups, Enter opens the selected item (note → Notes view,
  event → Calendar at its date, fact → Settings > Privacy), and Esc closes. (IPC round-trips are unit-tested.)

## Alerts manual QA (Phase 8 / H6: needs a real firing timer + speakers)
- [ ] Set a 1-minute timer; when it fires, the orb shows a ringing card (large label, elapsed counter), ring.wav loops, and the loop auto-stops after 60s while the card stays. Dismiss and Snooze (1/5/10m) both work; snooze re-fires after the chosen minutes.
- [ ] Set an alarm; it rings until dismissed/snoozed, with the volume audibly stepping down every minute.
- [ ] During the DND window, a fired timer/alarm shows the card + OS notification but plays no sound ("Silenced" note visible).
- [ ] Clicking the OS notification focuses the ringing card (reminders open Home).

## Voice/system manual QA (Phase 8 / H7: device + OS behaviors)
- [ ] Settings > Capabilities > Voice: pick a non-default microphone and speaker; confirm capture/playback follow the choice; unplug the device and confirm Apollo falls back to system default with a one-time notice.
- [ ] Speech rate slider changes TTS speed.
- [ ] Bind the hotkey to a combo already in use → inline conflict error names the conflict and suggests an alternative; app keeps working.
- [ ] Launch a second instance → the existing Workspace focuses and the second process exits.
- [ ] Pause wake word on battery (`voice.pauseWakeOnBattery`; there is no control for it in Settings): with it on, unplug AC → wake word stops (PTT still works), orb shows the badge; replug → wake resumes.
- [ ] (Packaged only) When an update finishes downloading, About + tray show "Restart to update {version}"; it never auto-restarts.

## Performance measurement (Phase 8 / H8: measured, not a hard CI gate)
- [ ] Idle RSS: with `APOLLO_SHOW_KEYS=1`, open Settings > About > Advanced > Resources after ~1 min idle; note main/worker/renderer RSS. If it grows >20% across a phase, record it in DECISIONS.md. (Boot budget boot_to_tray p95 < 2500ms is machine-checked by `pnpm --filter @apollo/desktop boot-bench`; measured 262ms.)

## Windows platform QA (Phase 8 / H9: CI builds Windows but can't drive the UI)
- [ ] Hotkey: default Alt+Space vs the system window menu, confirm the conflict advice appears and pick Ctrl+Alt+Space.
- [ ] Acrylic: the Quick Capture window shows the acrylic backdrop.
- [ ] Notifications: timer/alarm/reminder fire native Windows notifications; clicking routes correctly.
- [ ] Ringing overlay appears above fullscreen apps; sound plays; snooze/dismiss work.
- [ ] Single instance: launching a second copy focuses the existing window and exits.

## Product decisions needed before these can be built
- [ ] **Skills v2 (code-executing) / plugins.** Prompt-pack skills shipped in Customize. Anything that executes needs the sandbox/permission/distribution decisions before a screen for it means anything.
- [ ] **Desktop ↔ account sync.** Web notes/calendar now live on the account (user decision, DECISIONS); desktop data is still device-local, so the two are separate silos until the desktop gains a sync engine against /v1/notes and /v1/events (conflict policy + offline queue needed). This is the single biggest remaining parity gap.

## Multi-provider live pass (built; needs real keys at deployment)
- [ ] Set `OPENAI_API_KEY` and/or `GOOGLE_AI_API_KEY` on the backend; confirm `/v1/models` lists them and the picker shows the groups.
- [ ] Verify the pinned model ids in `packages/shared/src/providerCatalog.ts` against live provider docs (OpenAI and Gemini ids drift); update the catalog if renamed.
- [ ] Run one tool-using turn per provider live (e.g. "set a timer for 5 minutes") and confirm the tool fires and the reply attributes correctly; the translation layer is fully unit-tested but the live wire format is verified in deployment only, like the Deepgram adapter.
- [ ] Decide per-provider quota pricing: turns are metered identically today regardless of provider cost.

## Backend deployment (Phase 12 / L1: BLOCKS managed sign-in)
- [ ] Nothing is deployed at `api.apolloassistant.app` (the placeholder default in config.ts), so managed sign-in cannot succeed on any machine yet. Deploy `apps/backend` (Fastify; needs `SESSION_SECRET` ≥32 bytes, `DATABASE_URL` for Postgres, and `ANTHROPIC_API_KEY`, `DEEPGRAM_API_KEY`, `DEEPGRAM_PROJECT_ID` and `BRAVE_API_KEY`), then set `APOLLO_BACKEND_URL`. Until then, run with `APOLLO_ALLOW_BYOK=true` plus a local `ANTHROPIC_API_KEY` to exercise the app.
- [ ] Decide the account-recovery story before real users exist. In-app password sign-in means Apollo owns password reset, and there is no reset flow yet, a forgotten password is currently an unrecoverable account. See the L1.4 entry in DECISIONS.md for the full list of what moving off an IdP costs (2FA, SSO, breach detection all now Apollo's to build).

## Sign-in live pass (Phase 12 / L1.4: needs a running backend)
- [ ] Create an account from Settings → Account: the form accepts a password of 10+ characters with an uppercase letter and a special character, rejects a weaker one inline, and lands signed in without any browser window opening.
- [ ] Sign out, sign back in with the same credentials. Then try a wrong password: the message must not reveal whether the account exists.
- [ ] Try an email that has no account: identical message and comparable response time to the wrong-password case.
- [ ] Fail sign-in 8 times for one email: the 9th is refused with "try again in 15 minutes" even if the password is correct.
- [ ] Sign up with an address that already exists: an opaque failure, never "this account already exists".
- [ ] Onboarding on a fresh profile shows the Sign in step (not Keys) in managed mode, with "Continue as a guest"; notes, calendar, and timers all work signed out.
- [ ] Check `~/Library/Application Support/@apollo/desktop/logs/apollo.log` after all of the above: no password appears anywhere in it.

## Orb / control live-pass checklist (Phase 12 / L3.2: needs a real desktop)
- [ ] The orb is invisible at rest: launch, touch nothing, confirm no dot anywhere on screen. Say the wake word and confirm it appears without stealing focus from the app you were typing in.
- [ ] Wake word still fires while hidden (this is the whole point of hidden ≠ muted).
- [ ] During a long spoken reply press Skip: it jumps to the next sentence with no gap and no network traffic. Press Replay: the reply restarts from its first sentence, and no new turn appears in the conversation.
- [ ] A reply over 6 sentences shows the "i of n" progress line.
- [ ] Set a reminder for a minute out. When it fires, the orb shows a quiet card (no sound) with Done and Snooze; Done completes the reminder, Snooze (10/30/60 minutes) re-fires it after the chosen time, and closing the card without Done leaves it pending (AUDIT-controls.md, "the reminder gap is closed").
- [ ] From an email draft card, press Send: the confirm card appears in the SAME conversation, openable from the sidebar.

## API keys (app runs with Fake adapters until provided)
- [ ] Anthropic API key: create at https://console.anthropic.com/settings/keys, then either set `ANTHROPIC_API_KEY` in `apollo/.env` or paste into Settings > Keys (shown with `APOLLO_SHOW_KEYS=1`) and press Test.
  - [ ] After adding the key, run `pnpm eval` from the repo root, the 0.7 gate requires >= 90% pass rate (50 rows). The harness machinery is already self-verified; only the real-model run needs the key.
- [ ] Deepgram API key (STT): https://console.deepgram.com/ → API Keys. Set `DEEPGRAM_API_KEY` in `.env`.
- [ ] Picovoice access key (wake word): https://console.picovoice.ai/ → AccessKey. Set `PICOVOICE_ACCESS_KEY`. Optional: train a "Hey Apollo" keyword on the console and save as `apps/desktop/resources/hey_apollo.ppn` (until then the dev wake word is "jarvis").
- [ ] Brave Search API key: https://api-dashboard.search.brave.com/ → set `BRAVE_API_KEY`.
- [ ] Google OAuth client (Gmail, Phase 3): create an installed-app OAuth client at https://console.cloud.google.com/apis/credentials with scopes gmail.readonly and gmail.send; set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

## Billing / plan management (audit: deferred, not dropped)
- [ ] The Account tab had a "Manage plan" string with no button and no billing
  surface behind it. Removed the dead copy rather than shipping a button that
  goes nowhere. Real plan management needs a payment provider and a billing
  portal URL the Account tab can open; decide the provider first.


## Voice-first assistant (Part M: runs on fakes until real keys arrive)
- [ ] Real keys, when ready: speech to text, cloud voice (Edge voice needs none, but the system voice is the fallback), wake word (Picovoice access key and a custom "Apollo" keyword file). Until then the fake adapters and the demo voice answer.
- [ ] Say the wake word and a request out loud on a real microphone and speaker, once a key is in. Check the sphere reacts to your voice level and the answer boxes appear without covering the app underneath.
- [ ] Windows: the system voice (System.Speech), click-through on the transparent orb window and the sphere's WebGL path are covered by tests and macOS screenshots only. Look at them on a Windows machine.
- [ ] Look at the sphere and the "i" tooltips on a real display in light and dark mode; the animation is subjective and cannot be proven by a test.

## Accounts across computers (Part N)
- [ ] Deploy the backend with a PostgreSQL database and set `APOLLO_BACKEND_URL` for the app. Until then accounts work only in demo mode or against a server on your own computer (docs/setup.md).
- [ ] After deploying: sign up on one computer, sign in on a second one and check that it opens straight into the app with the same name, city and quick questions.
- [ ] "Continue with Google" on the sign-in form calls the browser sign-in (`auth.signIn`, OIDC). It needs the real identity provider set up with Google as a login option and its client id in the app's environment; until then the button opens whatever `APOLLO_OIDC_AUTHORIZE_URL` points to.

## Forgot password
- [ ] Plug a real mail service into the backend's `Mailer` interface (`apps/backend/src/lib/mailer.ts`) and pass it to `buildServer`. Until then, a deployment with a database sends no mail, so the "Forgot password?" code never arrives. Without a database the code is printed in the server output (development only).

## Connecting other calendars
- [ ] Apple, Outlook and other calendars connect through a pasted link today (Settings > Calendars > Connect a Calendar). A one-press "Connect to Outlook" or "Connect to Apple" needs an app registration with each provider (client id, redirect) and real keys, like Google Calendar does; add them the same way Google is wired in Settings > Accounts.
