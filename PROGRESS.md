# PROGRESS

## Fixes after Phase 13

### [x] Packaged macOS build checked and fixed (2026-12-09): a real `package --mac dir --arm64` build surfaced three defects, all fixed: fuse verification compared the wrong types (#23), sqlite-vec could not load from inside app.asar so the packaged app did not boot (#24), and the embedding model, voice model and updater failed in the bundle (#25). Fuses read back correct, the boot smoke test passes, both models load from the packaged copy; the app icon is in the bundle.

### [x] Copy on compact cards and nudges (2026-12-09): SPEC I5.4: a Copy icon on the small orb cards (text, news, schedule, brief, weather) and on nudges; renderer-local, listed in AUDIT-controls.md.

### [x] Fullscreen detection (2026-12-09): nudges that can wait now defer 10 minutes while another app is fullscreen (macOS checked against a real fullscreen window, Windows via CI only); time-sensitive nudges are unaffected.

### [x] Calendar sync: refused and unanswered requests (2026-12-07): one write Google refuses no longer holds back the rest; an insert whose answer was lost no longer duplicates the event; the sync indicator reports a refused change. Tested against a fake Google. HUMAN_TODO palette and move notes brought up to date.

### [x] Accounts under concurrent requests (2026-12-07): a refresh token is accepted once however many requests carry it; signups no longer collide or leave a half-made account that blocks later ones (existing ones are repaired at boot); a lost race for an address answers 409, not 500; web and desktop never send one refresh token twice. Tested against PostgreSQL 17.

### [x] Google Calendar two-way sync and sign-in (2026-12-07): local create, edit, delete and undo on a two-way calendar now queue a push (only the editor's move did); pull no longer overwrites unsent changes; "Keep mine" works; read-only calendars reject changes; the calendar-scope grant, re-auth and revoke are wired. Tested against a fake Google only, live pass in HUMAN_TODO.

## Phase 13 (Web + Extension + Multi-provider + Skills)

### [x] 13.3 Chrome extension v1: MV3 launcher in apps/chrome-extension: context-menu "Ask Apollo about this page/selection" + toolbar button, opening the web client with a ?q= prefill. Zero page access by construction (no host_permissions, no content scripts, no scripting permission; only tab title/URL and the user's own selection via Chrome's APIs); the web client never auto-sends a prefill, so no page can spend quota by being clicked from. Manifest posture pinned by tests in apps/web so adding a permission later means deleting a test that documents its absence. Store submission + real icon → HUMAN_TODO.

### [x] 13.2 Web client v1 (apps/web): Vite+React SPA on the existing backend: email/password sign-in (same routes and no-enumeration copy as desktop), streamed chat over the shared SSE contract, provider/model picker from /v1/models, sidebar of conversations. History is browser-localStorage BY DESIGN, keeps the backend's no-user-content property literally true and defers the sync decision instead of sneaking it in; the UI says "History stays in this browser". Web sends tools:[] (every tool executes against device-local state a tab doesn't have; the system prompt points at the desktop app rather than hallucinating data). localStorage token risk accepted for v1 + recorded; httpOnly cookie migration in HUMAN_TODO. Backend gains strict CORS: exact configured APOLLO_WEB_ORIGIN only, never an echo/wildcard, preflight refused for others, auth unchanged (4 tests). chatStore pure model: corrupt-storage recovery, quota-error swallow, 200-msg/50-conv caps, newest-first (8 tests). Builds clean (82KB gz).

### [x] 13.1 Multi-provider chat + Skills v1: see the two commits: Claude/ChatGPT/Gemini behind the LlmProvider seam with pure tested translation both directions (20 cases + cross-provider parity), /v1/models, typed provider_unavailable, catalog-clamped model ids, composer ModelPicker (managed = backend inventory, BYOK = Anthropic-only per DECISIONS/egress); Skills = capped user-authored instruction packs appended to the system prompt with core-rules-win framing, Customize UI, search entry.


## Phase 12 (Part L, Accounts, Managed Backend, Workspace Refinement)

### [x] PHASE 12 GATE: PASS. Full cross-phase regression green: desktop 898, shared 215, backend 46 (1159 tests, 115 files), lint + typecheck clean across all three packages, production build OK, smoke `SMOKE_OK tray=true e2e=turn-ok orb=true clickThroughIdle=true interactiveActive=true workspace=true wsRendered=true boot_to_tray=249ms` exit 0. Security gates: injection suite 23/23, both grep gates pass (now with -a so a stray byte cannot short-circuit them), fuses/permissions green, palette-removal gate still clean. Dual mode proven by the transport-parity suite, managed (mock backend SSE) and BYOK (mock provider) produce identical tool sequences on the shared eval subset, with a test that the managed path really parsed SSE rather than taking a stub shortcut. Mode-aware egress: managed drops the direct provider hosts, keeps Deepgram (scoped-token + direct stream by design), and takes backend/IdP hosts from config. Two deliberate departures from the phase brief, both recorded in DECISIONS with their costs: sign-in moved in-app (RFC 8252 reversal, on instruction; embedded webview still refused) and the smoke gate forced to BYOK+Fake so it tests the app rather than the backend. Open items requiring a real deployment or account are in HUMAN_TODO (backend not deployed, no password-reset flow, sign-in and orb live passes, reminder inline actions).

### [x] 12.7b Doc sweep: README rewritten around the two modes (managed default with in-app sign-in; BYOK as the developer/self-host path requiring BOTH the flag and a real key), Keys table demoted under BYOK with a note that Google stays per-user in both modes, backend/OIDC env vars documented. Onboarding is mode-aware: managed shows a Sign in step reusing the same SignInForm as Settings (one implementation, skippable, local features work signed out), BYOK keeps the Keys step with copy that says it is a developer build. Readiness banner no longer triggers the dead browser flow; both branches open Settings. strings-inventory.md regenerated (564 strings, 485 literal + 79 templated) and made reproducible via a new gen-strings-inventory.mjs, since the hand-made 477-string version had gone stale, templates are recorded by shape, not called with fake args, so the tone-review doc contains no invented copy.


### [x] 12.7a Live-defect fixes from a real run + mode-aware egress: (1) In-app sign-in: replaces the system-browser hand-off on explicit instruction; DECISIONS records the RFC 8252 reversal, what it costs, and why an embedded webview was still refused. Backend gains /auth/signup + /auth/login with scrypt (N=2^15, self-describing record), per-email throttling (8 fails → 15min, cleared on success), and no user enumeration, a missing account is verified against a real decoy hash so failure timing matches. Client: native form (signInModel pure + SignInForm), password crosses IPC once and is never persisted or logged (proved by a test that greps the log sink), tight per-channel bucket, OIDC/PKCE path retained and still tested as the self-host route. 46 backend + 23 session + 15 model tests. (2) Chat sidebar highlight: the pill sat on the button while the timestamp line was a sibling below it, with padding-top sp-2 and bottom 0, hence the uneven gap in the screenshot; the highlight now wraps the whole row. (3) Emoji affordances (📌 pin, ✕ close, ⦿) replaced with a theme-following Icon set inheriting currentColor, so a pinned row picks up --accent like every other active control. (4) Notes: pinned rows now carry a pin marker wherever they appear, not only under the Pinned heading (search mixes both); explicit title field via splitTitle/joinTitle keeping the title as the doc's first block, so FTS, chunking, recall, and export need no migration and there is still one source of truth (6 round-trip tests incl. never losing body content); always-visible formatting toolbar, since bold/bullets/checklists existed since 12.5 but were only reachable by typing "/" or selecting text and so looked absent. (5) Mode-aware egress allowlist: managed drops api.anthropic.com and api.search.brave.com and adds backend + IdP hosts from config (self-host works by configuration, not a hardcoded domain); Deepgram stays in both modes because managed STT mints a scoped token then streams direct, and proxying a live audio socket would cost a round trip per utterance; omitting the mode preserves pre-L6 behavior. 11 tests. (6) Smoke gate repaired: it drives a real turn, which managed-by-default blocked with AUTH_REQUIRED, so APOLLO_SMOKE now forces BYOK + Fake adapters per A2/C17, the gate tests the app's wiring, not the backend. Verified: SMOKE_OK e2e=turn-ok orb=true wsRendered=true boot_to_tray=236ms, exit 0; desktop 898, shared 215, backend 46; lint + typecheck clean; both grep gates pass.


### [x] 12.6 Orb visibility + control-dispatch audit: orbController now owns visibility, not just click-through: hidden at rest by default, appearing only on wake/PTT (onVoiceState), a turn (onAgentEvent), or a nudge/alert (setAttention), always via showInactive so it never steals focus; linger keeps a card readable, attention holds indefinitely, voice.orbIdleMode='dot' restores the old dot and refresh() applies the switch live. 13 tests assert real window visibility state incl. hidden≠muted. Control audit: every control on the orb, Stage, confirm/batch, ringing, and nudge surfaces now resolves through the controlDispatch registry (channel+payload, or an explicit 'local' with a reason), 29 tests, AUDIT-controls.md coverage table, plus three anti-rot guards, coverage (no entry resolves null), documentation (every id appears in the audit), and no-inline-dispatch (no orb-surface component calls apollo.call directly). Four defects found, all previously invisible because only Fake adapters had exercised them: (1) "Skip sentence" never existed, string defined, referenced 0 times, no handler; playback queue rebuilt to retain per-sentence buffers and the control wired; (2) "Replay" sent agent.userMessage "repeat that", spending an LLM turn + a re-synthesis to replay audio already on the client, and hardcoded convId 'orb', orphaning the turn from the K1 shared thread, now replays retained buffers with no IPC; (3) DraftCard/EmailDetailCard minted synthetic convIds (`draft-${subject}`, `card-${email.id}`), so a send confirmation landed in a conversation with no sidebar entry, both take the card's convId and dispatch nothing without one; (4) data.mutate ops completeTodo (outlived the L2.4 To-dos removal) and pinCard (round trip to a `break;`) had zero dispatchers, removed from schema + handler. Known gap recorded rather than deleted: snoozeReminder/completeReminder work in the repo layer with no control, since reminders fire as a plain OS notification and E3.1's inline actions lived on a removed surface, HUMAN_TODO carries the product decision. Verified: desktop 870, shared 207, backend 22, lint + typecheck clean.

### [x] CI stabilization: root-caused the Windows/macOS failures after the native-ABI fix landed (CI now logs `native-abi: verified node-22.23.1`, the no-compile fast path). proactive/engine.ts held literal NUL bytes as a key delimiter, so grep classified it binary, printed "Binary file matches" and exited 0, flipping the negated `no exec()` security gate into a meaningless failure, delimiter written as \u0000 and both grep gates hardened with -a. Real product bug found on Windows: files.find never returned anything, because fast-glob emits POSIX paths there and the C14.6 containment check compared them against native separators (failed closed, so no security hole, but the feature was dead), now compares canonical resolve() paths. Plus .gitattributes pinning LF (CRLF was diffing the schema snapshot), an explicit 30s timeout on the 5MB chunking test (vitest's 5s default, not the in-test bound, was the real limit), and two path-separator test fixes. Regression tests added: no source file may contain a NUL byte or CRLF endings.


## Phase 11 (Part K, Two-Surface Consolidation)

### [x] PHASE 11 GATE: PASS. All new suites green (thread/composer/sidebar models 40+, chatActions purge 7, shared-thread integration 7 incl. dictation, palette-removal gates 6, IPC round-trips for every new channel). Palette provably absent: source dir deleted, grep gate over apps/desktop/src + packages/shared/src forbids createPaletteWindow/togglePalette/windows-palette/palettePlaceholder/tray.palette; no palette hotkey (settings has no top-level hotkey; Alt+Space is PTT-only under voice.pttHotkey); build config has no palette entry (verified: pnpm build renderer outputs = audio/capture/onboarding/orb/settings/workspace). Shared-thread integration proves voice and chat are ONE conversation (FakeSTT voice turn appears in the simulated open Chat tab; typed follow-up continues the same convId with LLM context; confirm/cancel/fast-path/new-chat all through the real handlers). Full Phase 0–10 regression clean: shared 175 + desktop 765 tests, injection 10/10, egress canaries, lint, typecheck, eval 142 rows loads (self-skips keyless), smoke SMOKE_OK wsRendered boot_to_tray≈300ms, production build OK. DECISIONS records the C18/H5.4/H5.5 supersession + every contract addition beyond K1's list. PTT and Quick Capture retained deliberately (gate-tested).

### [x] 11.6 Palette removal + doc sweep: deleted windows/palette/, ChatsView (absorbed by Chat), state/store.ts + the store-connected ConfirmBar wrapper (CancelWindowBar kept, presentational); windows.ts palette fns gone; tray gains "Open chat", second-instance/activate open the Workspace; onboarding copy rewritten ("Say Hey Apollo / type in the Chat tab"), finish lands on Chat; README rewritten to two surfaces; cleanup grep-gate test; 6 K5 eval rows (3 app.open chat phrasings, 2 forbid_tools, 1 typed/voice parity).

### [x] 11.5 Dictation into composer (VoiceController startDictation/stopDictation, dictation.start/stop + dictation.text push, mic button with keyless-disabled state, wake ignored while dictating, never dispatches: integration-tested) + orb right-click menu (Open chat / Open Apollo) + Open-in-chat deep links on Stage/compact cards via turnStart.convId.

### [x] 11.4 Message actions: Copy/Copied, Regenerate (last assistant, optimistic truncateFrom + backend purge), Edit-and-resend (inline editor, discard note), Speak this (tts.speak through the voice pipeline), tool-activity collapse chip (Used: namespaces → expands to friendly labels).

### [x] 11.3 Sidebar (grouping Pinned/Today/Yesterday/7d/Older, filter, rename/pin/delete with chunk purge, collapse persisted, history-disabled notice) + the shared-thread one-brain integration proof.

### [x] 11.2 Chat tab core: threadModel/composerModel pure reducers (20 tests), ChatThread (role-styled rows, streaming cursor, inline cards, windowed rendering, jump-to-latest), Composer (both send modes, auto-grow 1-8, history recall, Send↔Stop), ChatView wiring agent.events live, empty-state greeting + example chips, rail Chat-first with Mod+1.

### [x] 11.1 Contracts: settings (hotkey dropped + migration, chat/workspace objects, voice.pttHotkey), chat.send/stop/regenerate/editAndResend with K1 throttles, conversations.active/rename/pin + message ids, migration 0007 (title/pinned) + schema snapshot v7, turnStart carries convId (user row persists before emit), app.open/workspace.open/navigate gain 'chat', shortcuts remap (Chat=Mod+1, global.ptt), chatActions truncate+purge module, smoke driver moved to the orb window over chat.send.

## Phase 10 (Part J, Audit and Stabilize)

Three-pass audit-and-fix over Phases 0–9; no new features. Full findings + dispositions in AUDIT.md; deferred items in BACKLOG.md. Zero open S1/S2.

### [x] 10.1 Pass A contract reconciliation: schema snapshot + migration-integrity test (no dup tables/indexes, idempotent, calendar backfill); EventDTO defaults to configured defaultCalendarId (AI + UI paths) with derived color; taint ergonomics (user's own note/fact recall clears the value gate, link/email never); channel-registry completeness test (settings.changed present, every referenced channel registered + req/res + throttle); formatting lint green repo-wide; 5 straggler literals centralized. AUDIT.md + BACKLOG.md.
### [x] 10.2 Pass B concurrency (J2): FSM priority order encoded (userSpeech > ringingAlarm > ttsReply > proactive) + arbitrate/resolveResources; voiceBusy now defers nudges during follow-up/waking (S2); batch-supersede + per-row-deny regression tests (single-pending-set invariant); orb ring/voice state independent by construction.
### [x] 10.3 Pass B lifecycle (J3): powerMonitor resume re-arms the scheduler (catchUp, S2) + gcal focus; 60s wall-clock sanity check recomputes from absolute targets (S2, forward/backward jump tests); indexer gating = idle|muted; audio-worker lifecycle matrix (crash-backoff/3-strike/healthy-reset); disk-full handling (S1), DISK_FULL ErrorCode + copy, registry re-throws honestly, indexer backs off + retries.
### [x] 10.4 Pass B edge cases (J4): chunker O(n²)→O(n) for a 5MB note (S2); grapheme-safe truncation (surrogate/combining, S2) for titles/snippets/chunks; malformed RRULE rejected before persist + UI end≤start rejected (S2); recurrence corner golden set (DST, COUNT/UNTIL, monthly-31st, all-day multi-day).
### [x] 10.5 Pass B/C security (J5): DNS-rebinding for link.read: re-validate SSRF guard at connect + each redirect hop (S1); export secret-exclusion completeness (gcal tokens, oauth rows, usage_log); full IPC-surface fuzz (malformed/oversized → invalid_payload, throttle burst); egress lane integrity; fuse/permission logic green (packaged-binary readback → HUMAN_TODO); injection 100%.
### [x] 10.6 Pass C regression lock: error-taxonomy coverage (every code → user copy, CANCELED fix); strings-inventory.md (477) + a11y checklist → HUMAN_TODO; README/DECISIONS/AUDIT reconciled; full cross-phase suite green. **Phase 10 gate: PASS.**

## Phase 9 (Part I, Connectivity and Craft)

### [x] 9.8 Google Calendar sync module (opt-in): verified: entirely inert unless googleCalendar.enabled (proven by a test: sync/onFocus/tick touch no client when disabled; makeClient returns null until connected). Data model reuses migration 0006 (events.remote_id/etag/sync_status + sync_state per-calendar token + sync_queue durable outbox). Sync engine (src/main/gcal/, unit-tested with a MOCKED Google client, no account needed to reach green): incremental pull via syncToken, full resync on 410 GONE, recurrence RRULE+EXDATE mapping with expansion parity, timezone conversion via luxon, pull-delete tombstoning; two-way push with etag preconditions; etag-mismatch → re-pull + conflict (never silently overwrites) surfaced as a syncConflict card with Keep mine/theirs/both; cross-boundary move (delete-here + create-there, queuing remote ops atomically); offline queue that persists on network failure and flushes exactly once (dequeue-on-success, no double-apply). Module: connect (lists calendars → collections, nearest palette color, read-only flag), applySelection (adds kind:'google' collections + direction), sync cadence (connect/focus-if-stale/15-min tick/on-demand), disconnect keep-local-vs-remove (+ revoke, drop sync_state/queue). IPC google.connect/applySelection/disconnect/sync/resolveConflict + google.state push. Accounts UI (connect, calendar+direction picker, last-sync, Sync now, disconnect prompt) + Calendar-header sync indicator + syncConflict card. Real client via net.fetch, egress-guarded (I7 adds www.googleapis.com to the allowlist, first-party host, no wildcard). Tests: sync-engine suite (12), module suite incl. opt-in-inert + disconnect keep/remove (6), mapping suite (5). Live auth + e2e + editor move-wiring → HUMAN_TODO. Full suite: desktop 652 + shared 157 green; lint + typecheck clean.

### [x] 9.7 Empty states + welcome note + shortcuts registry/help + onboarding polish + first-nudge: verified: shortcuts registry (packages/shared/src/shortcuts.ts) is the single source, Workspace key handler matches bindings from it (matchesBinding/shortcut) and the help sheet renders from shortcuts.list; a `?`/Cmd+/ overlay groups shortcuts by Global/Workspace/Calendar/Notes/Voice; shortcuts.list IPC formats keys per platform (⌘ vs Ctrl). Opt-in welcome note seeded once on onboarding finish (a real editable/deletable note with example prompts). First-nudge explainer: settings.firstNudgeSeen gates a one-time inline note shown above the very first proactive nudge (main sets the flag + tags the push, orb renders + dismisses). Onboarding polish: "Step i of 6" indicator, sample-note opt-in checkbox (default yes), keys-skipped dismissible banner in the Workspace (checks keys.info, links to Settings). Omnisearch empty states: recent notes before typing + "Create a note: …" on no results. Tests: shortcuts single-source suite (unique ids, required Workspace bindings present, platform key formatting, matchesBinding mod/shift, help-payload scope coverage) + IPC round-trip. Manual UX checklist → HUMAN_TODO. Full suite: desktop 630 + shared 150 green; lint + typecheck clean.

### [x] 9.6 Conversation polish: verified: tool-activity affordance (STRINGS.toolActivity friendly-label map covering every registered tool, generic "Working…" fallback, never leaks raw names) driven by toolStart/toolResult in both orb and palette; interruptible thinking (visible Cancel in orb + palette calling agent.cancel); retry-with-memory (orchestrator stores the last failed tool_use per conversation, cleared on any tool success; a follow-up "try again"/"retry"/affirmative re-invokes exactly that call with identical args rather than re-reasoning; bounded to one, not carried across conversations); streaming TTS Stop + Replay-from-start (orb speaking controls); copy/share (palette reply copy existing, Notes "Copy" text, event card "Copy as ICS" via renderer ics.ts). Tests: tool-activity label-map coverage (every eval-catalog tool → specific label, no raw name, generic fallback) + retry suite (exact-args re-invoke, clear-on-success, no cross-conversation carryover) + eventToIcs suite. Deferred to HUMAN_TODO: TTS Skip-sentence + "i of n" progress line (needs per-sentence audio buffering) and a generic copy affordance on non-event Stage cards; visual QA of the activity line/Cancel. Full suite: desktop 630 + shared 144 green; lint + typecheck clean.

### [x] 9.5 link.read + SSRF guard + user-link egress lane: verified: new tool link.read (tier 1, networked, {url}) with all guardrails code-enforced: (1) url must appear verbatim in a user utterance this conversation (userProvidedUrl, same substring rule as recipients), (2) http/https only, (3) SSRF guard rejects loopback/private/link-local/unique-local/CGNAT/reserved + localhost after DNS resolution and on every redirect hop (ssrfGuard.ts, injectable resolver), (4) per-turn cap of 2 fetches, (5) 5s total timeout, (6) 2MB body cap, (7) result returned untrusted:true → wrapped in <data> + sets conversation taint. The user-link lane (linkReader.ts) is the ONLY path reaching arbitrary public hosts and only for link.read/link.preview; it bypasses the C14.9 allowlist but replaces it with the SSRF guard and does not widen egress for anything else, proven by an egress-canary source-scan (createLinkReader constructed only in index.ts, module referenced only by index.ts + tools/link.ts) and the base allowlist unchanged. HTML reduced to readable text (strip script/style/nav/header/footer/aside, prefer body/article/main, cap 6000 chars); non-HTML returns a short description, not bytes. linkPreview card (title/site/summary/Open) + link.preview IPC (metadata + first paragraph) + Notes bare-URL Preview affordance. settings.allowLinkReading (default true) disables the lane entirely. System prompt: "call link.read only on URLs the user gave you." Tests: SSRF suite (IPv4/IPv6 classification, metadata/loopback/localhost/rebind rejection, protocol), linkReader suite (reduction, SSRF block, redirect re-check, redirect cap, size cap, non-HTML, previewOnly), link tool suite (substring gate, per-turn cap, policy-off), injection suite gains link-page-injection case + SSRF fixtures (169.254/localhost/loopback/private refused), full injection 10 cases 100%; egress canary lane-proof; eval +link-01/02/03-negative/04-ssrf + undo rows (132 rows). Full suite: desktop 622 + shared 144 green; lint + typecheck clean.

### [x] 9.4 Batch confirmation: verified: the C8.8 confirmation lifecycle generalized from one pending action to one pending action-SET (confirmations store holds actions[]; snapshot holds pendingToolUses[]); still only one pending set at a time. When a turn produces 2+ Tier-3 actions the orchestrator collects them into ONE batchConfirm card (new card kind {confirmationId, actions[], expiresAt}) with per-action taint flags + a single spoken "That's N actions. Approve all?"; a single Tier-3 action keeps the existing confirm card. agent.confirm req gains deniedIndices (rows unchecked in the card); Approve-all executes the still-checked rows sequentially, per-row deny reports "user declined" to the model for skipped rows, Deny-all rejects the set. The 5s email.send cancel window applies to the batch as a whole (one window, cancel aborts every approved send). BatchConfirmCard renderer (checkbox rows, taint highlights, Approve all/Deny all). Tests: batch suite (one card not N, approve-all order, per-row deny, deny-all, batch cancel-window abort, single-pending-set invariant) + all C8 single-action tests still green; eval harness gains expect_card/forbid_card_kind + 2 batch rows (assert one batchConfirm, no confirm cards). Full suite: desktop 595 + shared 142 green; eval 126 rows self-skips; lint + typecheck clean.

### [x] 9.3 Global undo: verified: undo_log ring promoted to cross-surface global undo; undo repo gains recent(10) (last N across ALL surfaces, not removed) + popNewest() (pop most recent across surfaces); centralized action-label map (undoLabel/registerUndoLabel) describing what each undoable tool did, distinguishes "Deleted this occurrence" (workspace.event.exdate) from "Deleted an event" (calendar.delete); undo.recent IPC (last 10 {undoToken,label,ts}) + undo.latest IPC (pop+apply newest → {ok,label}); Workspace Cmd/Ctrl+Z calls undo.latest with a 3s confirmation toast (works after per-action toasts expire, up to 10 back); voice fast path ^undo( that)?$ → orchestrator pops newest + applies inverse + speaks, audited via onUndone; recurring-occurrence delete undoable through the existing exdate inverse. Tests: cross-surface undo suite (recent ordering + labels, popNewest across surfaces, recurring-occurrence restore, label distinctions) + fast-path undo match + IPC round-trips. Full suite: desktop 590 + shared 141 green; lint + typecheck clean.

### [x] 9.2 Local calendars model: verified: migration 0006 (events + calendar_id/remote_id/etag/sync_status + indexes; sync_state + sync_queue tables for I7), one calendar migration lands local + gcal columns; events repo threads calendarId + sync fields through create/update/import/expand + countByCalendar/reassignCalendar/getByRemoteId helpers; EventDTO gains calendarId + derived color, OccurrenceDTO gains calendarId; shared calendars.ts (CALENDAR_PALETTE, calendarColor/nearestPaletteColor, process-global snapshot via configureCalendars wired in both processes alongside configureFormat); settings.calendars (active collections + defaultCalendarId); calendars.crud IPC (create/rename/recolor/delete/setDefault) backed by a pure reducer (delete blocks on events unless reassignTo; default/last calendar protected); event editor calendar picker + color swatch; color dots/left-borders across Today/Week/Month/Agenda/DayPanel surfaces + EventCard; Settings > Calendars manager (create/rename/recolor/set-default/delete-with-reassign, palette swatch). Tests: CRUD reducer suite (7), calendar color-render suite (4), migration-to-v6 + events-columns assertions. Full suite: desktop 585 + shared 139 green; lint + typecheck clean.

### [x] 9.1 format.ts + lint rule + migration of every card/spoken template + settings.region + re-render: verified: `packages/shared/src/format.ts` is the single source for all human-facing date/time/number/relative/duration formatting (fmtTime, fmtDate, fmtDateIso, fmtHour, fmtDateTime, fmtRange, fmtRelative, fmtNumber, fmtDuration) plus machine wire formats (localDateKey, monthKey, icsDate, icsDateTime); backed by Intl via luxon .toLocaleString with the effective locale (locale.region ?? app.getLocale()/navigator.language) + profile timeFormat/weekStart; ICU narrow-space normalized. Custom ESLint no-restricted-syntax rule flags toLocaleTimeString/toLocaleDateString/toLocaleString/toFormat/toRelative outside format.ts + tests. Every renderer card+view (Event/Weather/RecallList/Stage cards; Today/Calendar/Week/Agenda/EventEditor/Omni/Chats views; Keys/Privacy/Diagnostics/Proactive tabs; Capture) and every main spoken/llmText template (calendar/reminder/alarm/timer/todo tools, recall, orchestrator now/date fast paths, timeResolver assumptions, meetingLead nudge) migrated; h12 prop threading removed from calendar views (format context is process-global). settings.locale.region added + configureFormat wired at boot and on settings.changed in both processes (useFormatInit hook per window root). Golden matrix test (12h/24h × en-US/en-GB × time/date/range/relative/number/duration) + lint-catch test (flags stray formatters, exempts format.ts). Full suite: desktop 578 + shared 134 green; lint + strict typecheck clean.

## Phase 8 (Part H, Hardening, Trust, Polish)

### [x] 8.8 Quality + Phase 8 GATE: verified: a11y (orb aria-live="polite" status region announces voice-state transitions + ringing; nudge/ringing cards focusable with labeled buttons, aria-alertdialog); CI matrix (macos + windows: install/lint/typecheck/test/build on both; security+eval gates once on macOS); Windows QA checklist + performance/idle-RSS measurement → HUMAN_TODO; README trust/data-safety + hardening sections.
GATE RESULTS: full suite **692 green** (121 shared + 571 desktop); injection **14/14 100%**; egress canary 3/3 (zero fetch, allowlist unchanged); recall perf p95 ~4ms/10k (<150ms); boot_to_tray p95 262ms (<2500ms); grep gates (no exec / no insecure flags) PASS; lint + strict typecheck clean; no `any` in shared/exported signatures; eval self-skips cleanly (124 rows incl. all Phase-8 rows) without a key; smoke green (boot_to_tray=257). Note: `pnpm audit` endpoint retired registry-side (410), deps were clean when it last worked; CI step tolerates the 410 while still failing real advisories (DECISIONS). Phases 0–7 suites all re-run green, nothing regressed.

### [x] 8.7 Performance: verified: boot spans (boot_to_tray, boot_db_ready, boot_windows_lazy) recorded to perf_spans each launch; launch harness (scripts/boot-bench.mjs, `pnpm boot-bench`) runs N launches, parses boot_to_tray from the smoke marker, asserts p95 < 2500ms, measured p95 262ms / median 196ms (recorded in DECISIONS); lazy init proofs (embedder constructs without loading model, loads on first embed only; embedderFactory picks fake when no model, 3 tests) + audio worker spawns at boot only when wake.enabled else on first PTT (ensureWorker) + Workspace/onboarding/capture windows on-demand; Diagnostics "Resources (RSS)" row via app.getAppMetrics; idle-RSS measurement → HUMAN_TODO. Full suite 692 green; boot bench PASS; smoke shows boot_to_tray=255ms.

### [x] 8.6 Voice/system: verified: hotkey conflict advice (pure, 4 tests: Windows Alt+Space→Ctrl+Alt+Space, macOS Option+Space hint, generic fallback, suggestedHotkey) wired to boot registration (notifies on conflict, never silently loses hotkey); devices.list channel + handler (main proxies enumerateDevices via the mic-permissioned audio window) + Voice-tab input/output pickers; TTS rate through edge adapter (rate%→msedge) + Voice-tab slider; earcon volume slider with implicit mute at 0 (audioPlayer gain node, orb applies from settings.changed); single-instance second-launch focuses Workspace; battery pause (powerMonitor on-battery/on-ac → wake sensitivity 0 when pauseWakeOnBattery, PTT unaffected); update UX (updater emits update.state idle/checking/downloading/ready with version, update.install channel, never auto-restarts); manual QA → HUMAN_TODO. Full suite 689 green; smoke green.

### [x] 8.5 Alerts: verified: pure ring policy in shared (ringState/defaultSnoozeMin, 3 tests: timer 60s loop cap, alarm 20%/min ramp to 0.2 floor + never stops, snooze defaults timer 5/alarm 10); ring.wav loopable asset generated; alert.ringing/alert.stop push + alert.action invoke channels (round-trip fixtures); scheduler timer/alarm fire → ringAlert pushes to orb + OS notification (DND → silent flag, sound suppressed, card+notification still shown); RingingCard overlay (Stage width, large label, elapsed counter, ring.wav at earconVolume×gain, Dismiss + 1/5/10m snooze, DND note, aria-alertdialog); alert.action handler (dismiss stops; snooze creates a one-shot timer/alarm without shifting recurrence); notification routing (timer/alarm→focus orb, reminder→Workspace Today); manual QA checklist → HUMAN_TODO. Full suite 682 green; smoke green.

### [x] 8.4 Conversation: verified: conversation rotation (createConversationManager, 5 tests: 29 vs 31 min boundary, first-turn-never-rotates, startNew, setActive) with main owning the one-brain convId shared across palette + voice (handler + voice dispatch use forTurn()); follow-up FSM (voiceState +followup; speaking→followup on drain, echo-safe; VAD speech resumes listening same-conversation no-wake; timeout→idle no earcon; window 0 disables; mute parks/unmutes; 5 new FSM tests, 19 total) + orb breathing ring; "repeat that" fast path replays last assistant reply (stored per-conv independent of history) with "repeat after me" negative + "new conversation" fast path (fastPath tests incl. negatives); conversations.list/get/delete/setActive/new IPC + Chats view (filter, transcript, Continue/Delete) visible only when history on; delete purges message chunks+vectors (conversations repo + chunks.purgeConversation, 4 tests incl. KNN-gone-after-delete); threaded palette copy button + Cmd/Ctrl+N; 8 eval rows (2-turn follow-up continuity via new prior_user harness support, new-conversation, repeat negative, usage/backup forbid, 2 regression). Full suite 676 green; smoke green.

### [x] 8.3 Network: verified: httpClient transport migrated to Electron net.fetch in main (interface/breaker/egress unchanged; injected fetchFn keeps tests hermetic); WS proxy agent selection (proxyUrlFromResolved/agentForResolvedProxy, 5 tests: DIRECT/PROXY/HTTPS/SOCKS/skip-DIRECT) wired into Deepgram via session.resolveProxy; egress canary (drives representative allowlisted calls through httpClient + a blocked host, asserts observed hosts ⊆ C14.9); usage metering, Anthropic input/output tokens from stream usage (orchestrator onUsage), Deepgram seconds (voiceController frame-duration on EOT), TTS characters (pipeline per-sentence); usage_log upserts (4 tests); Diagnostics Usage panel (today/month per metric + index queue depth) + embedder adapter shown; warn-once card (shouldWarnUsage, 5 tests: no-limit/below/cross-once/same-day/new-day) emitted at most once per local day when Anthropic tokens exceed the configured limit. Full suite 652 green; smoke green.

### [x] 8.2 Security: verified: IPC token-bucket throttle (per-channel per-sender, H3 defaults; router surfaces THROTTLED; 5 throttle + 1 router-integration tests incl. burst/refill/per-sender+channel isolation); permission lockdown (default session denies all, audio session allows only media, dedicated `apollo-audio` partition; 4 tests incl. scripted-request denial + device handler); Electron fuses afterPack hook (@electron/fuses: RunAsNode off, NodeOptions off, NodeCliInspect off, CookieEncryption on, OnlyLoadAppFromAsar on, macOS ASAR integrity) that reads back + fails build on mismatch, config unit-tested; extended CI grep gates (rejectUnauthorized/NODE_TLS_REJECT_UNAUTHORIZED/disable-web-security/allowRunningInsecureContent/ELECTRON_RUN_AS_NODE), both gates pass locally; action_log repo + orchestrator Tier-3 lifecycle hooks (executed/canceled/denied/expired) + undo→undone + Privacy "Action log" viewer; usage_log repo (upsert by day, 4 tests); key metadata (last4+setAt, info()/remove(), Keys-tab "Configured (…last4) since" + Remove, secrets-absent still holds); Gmail re-auth (needsReauth on invalid_grant/401, email tools ERROR REAUTH_NEEDED, Accounts badge + Reconnect, oauth.google.status channel; 2 tests). Full suite 640 green; injection 14/14 100%; smoke green.

### [x] 8.1 Data safety: verified: migration 0005 (action_log, usage_log, conv index); ErrorCode +THROTTLED/REAUTH_NEEDED/DB_CORRUPT with copy; backup module (VACUUM INTO + checkpoint/copy fallback, 3 reasons, retention newest-5-per-class) + boot integrity (PRAGMA quick_check → quarantine corrupt + restore newest backup or start fresh), 9 tests incl. deliberately-corrupted fixture recovery; export/import (zip: notes/*.md with full-id filenames, calendar.ics with RRULE/EXDATE + round-trip parser, todos/reminders/facts json, settings.json, optional conversations.jsonl), 6 tests incl. **secrets-absent proof** (stored vault keys never appear in any export member) + id-merge skip-existing; pre-migrate backup hook + weekly auto-backup on boot; backup/export/import IPC channels + Privacy "Data" section (Back up now, backup list+restore, Export w/ chats toggle, Import); settings voice/usage/backup schema. Full suite 615 green; smoke green.

## Phase 7 (Part G, Semantic Memory + Recall)

### [x] Phase 7 GATE: all green
- Full unit/integration suite: **596 tests** (96 shared + 500 desktop) pass under Node ABI.
- Injection suite (release gate): **14/14 = 100%**; recall results flow through the untrusted/taint machinery (`<data source="recall.search">`).
- Egress guard (G8): zero `fetch` during index + recall; C14.9 allowlist unchanged, no `huggingface.co` at runtime; model fetched build-time only.
- Retrieval perf (G4): recall.search **p95 4.2ms** over 10,000 chunks (budget 150ms), FakeEmbedder + real sqlite-vec.
- On-device real model verified (MiniLM q8): dim 384, semantic ordering holds (dentist↔dental 0.74 vs 0.20). CI/tests need no model files (FakeEmbedder).
- Grep gates pass (no exec/child_process); `pnpm audit --prod` clean; lint + strict typecheck clean.
- Real-LLM eval: harness parses all 116 rows (incl. 10 new recall rows) and self-SKIPs without ANTHROPIC_API_KEY (documented in HUMAN_TODO; C22 CI runs it when the secret exists).
- Phases 0–6 suites re-run green, nothing broke.

### [x] 7.6 Privacy Memory-index section + rebuild/clear + history-off purge + README: verified: settings.memory.indexEnabled flag; memory.indexStats/rebuild/clear IPC channels (round-trip fixtures); indexer gains indexEnabled gate (no enqueue/drain when off) + clear() (purge chunks+vectors); chunksRepo sizeBytes estimate; main handlers (rebuild re-enables + rescans, clear disables + purges, stats reports per-kind counts/pending/size/embedder); Privacy tab "Memory index" section (on-device sentence, live counts + MB, embedder state, Rebuild/Clear buttons) + history-off hint; 3 new indexer tests (clear drops all, disabled gate blocks enqueue, rebuild re-chunks corpus); egress guard test (2: zero fetch during index+recall, allowlist unchanged/no huggingface.co); README semantic-memory section + fetch-models script row; smoke green. Full suite 595 green.

### [x] 7.5 Workspace omnisearch (Cmd/Ctrl+K) + recall.query IPC: verified: recall.query IPC channel (mirrors tool params, returns recallList items) + events.search channel (title/location LIKE, top 8) with round-trip + malformed fixtures; OmniSearch overlay (560px centered, 150ms debounce, grouped Notes[recall note]/Events[events.search]/Facts[recall fact], ≤10 total, arrow+Enter nav across groups, hover-sync, Esc close, note→notes view / event→calendar at date / fact→Settings Privacy); Cmd/Ctrl+K toggle wired into WorkspaceApp; keyboard-nav manual QA added to HUMAN_TODO; smoke green. Full suite 587 green.

### [x] 7.4 Memory-fact dedupe/replace/forget-by-similarity: verified: pure thresholds (decideFactAction: >0.90 update, 0.75–0.90 replace, <0.75 insert; boundary tests) + matchFact/resolveForget with controlled stub vectors; memory.save now embeds the new fact vs same-category facts → updates in place (same row) on near-dup, soft-deletes old + inserts new (memory.replace undo) on contradiction, inserts when unrelated, only compares within category; memory.forget resolves by top-1 cosine>0.6 else lists ≤3 nearest and does nothing; 13 new tests (thresholds + tool integration incl. same-category isolation); memory.replace undo inverse (restore old + delete new); embedder wired into the tool in main. Full suite 586 green.

### [x] 7.3 recall.search tool + hybrid ranking + recallList card + system prompt + eval rows: verified: pure ranking (9 tests: 0.75·cosine+0.25·keyword blend + ordering, recency decay newer-wins, per-ref collapse, l2→cosine inversion, keyword-fraction score, llmText numbering/empty) + real sqlite-vec e2e over FakeEmbedder (keyword match, kinds filter, sinceIso filter); recall.search tool (Tier 1, untrusted:true → orchestrator wraps `<data source="recall.search">` + sets conversation taint, confirmed); recallList card kind + RecallListCard renderer (kind icon/title/snippet/date, note rows deep-link to notes view, message/fact expand inline); system-prompt "Past references" paragraph appended (call recall before answering, never invent, offer to save on empty); recall.query IPC channel + handler (for 5.x omnisearch); 10 eval rows added (5 recall triggers, 1 fabrication guard via 'submarine' sentinel → reply "couldn't find", 4 forbid rows); injection suite still 14/14 100%; smoke green. Unit suite 573 green. Real-LLM eval runs at the phase gate.

### [x] 7.2 Migration 0004 + sqlite-vec + chunksRepo + chunker + indexer: verified: sqlite-vec 0.1.9 loaded into the existing better-sqlite3 connection (real KNN smoke passes); migration 0004 (chunks table + vec_chunks vec0[384]); chunker (12 tests: blank-line split, 1000 cap, 1-sentence overlap, title prepend, message/fact prefix); chunksRepo (6 tests incl. real vector KNN ordering, replace removes stale vectors, keyword LIKE, purge/pruneOldestMessages order); indexer (14 tests: 5s note debounce, re-chunk-on-edit replaces, delete removes, message index gated on history + immediate purge on history-off, fact upsert/remove, canDrain gating then drain when gate opens, boot rescan of unembedded, growth-cap prunes messages-first-never-notes/facts); wired into main (embedderFactory, orchestrator onMessagePersisted hook excludes tool rows, memory-tool fact hooks, activeTurns+voice-idle drain gate, history-toggle purge, Diagnostics embedder state + queue depth); migration version test → v4; smoke boot clean (no vec/index errors). Full suite 562 green.

### [x] 7.1 Embedder adapter (real + Fake) + fetch-models.ts + config + Diagnostics state: verified: Embedder contract with FakeEmbedder (deterministic FNV-seeded 384-dim L2-normalized vectors, 5 tests incl. determinism/dim/norm/empty/cosine-bounds) and a real MiniLM adapter (transformers.js, dtype q8 → quantized ONNX, batch 8, mean-pool, L2-norm, env.allowRemoteModels forced false = never downloads); scripts/fetch-models.ts fetched the model at build time (23MB quantized ONNX + tokenizer, SHA-256 recorded in DECISIONS); real-model smoke confirmed on-device semantics (cos dentist↔dental 0.74 vs 0.20 unrelated), gated behind file presence so CI passes on Fake with zero model files; adapters.embedder setting ('auto'=real when files exist); embedderFactory selects real/fake; model files gitignored; A2 offline instructions in HUMAN_TODO. Full suite still green.

## Phase 6 (Part F, Proactive Engine + Quick Capture)

### [x] PHASE 6 GATE: Quiet invariant made testable; nothing from Phases 0–5 regressed.
- **Acceptance bar**: the governor suite proves budget, DND, dedupe, spacing, fullscreen deferral, batching, and auto-tune with an injected fake clock (16 tests); Quick Capture saves with zero LLM and appears live in the Workspace (service live-sync test + boot smoke `capture.classify`+`capture.submit`+`todos.list`).
- **Full suite**: `pnpm lint` PASS, `pnpm -r typecheck` 0 errors, **538 tests** (90 shared + 448 desktop) green, up from 438 at the Phase 5 gate.
- **Injection suite**: 100% (14 tests), release gate intact after Part F (no LLM path added by proactivity; needs_reply renders email as inert text, never an LLM input).
- **Grep-gate** (no `child_process`/bare `exec(`): PASS. No new egress hosts (weather + Gmail metadata reuse the existing allowlist).
- **Eval**: harness loads all **106 rows** (96 + 10 Part F) and self-skips without a key (C22).
- **Build**: `pnpm build` compiles all renderer entries incl. the new `capture` window.
- **HUMAN_TODO**: gained the proactive visual/behavioral QA checklist + the one genuine platform gap (cross-app fullscreen detection is an Electron limitation; the governor already defers correctly once the callback returns true).
- **Perf**: governor processes a 50-candidate batch in <10ms (F7).

### [x] 6.6 Settings Proactive tab + proactive.configure/status tools + eval rows + README: verified: proactive tools (6 tests: configure disables a named rule w/ undo token, "all" toggles master, undo restores prior state, zod rejects unknown ruleId, status reports enabled names + budget, tier 1 vs 2); tools registered + system-prompt guidance (configure/status only on explicit requests, informational Qs use data tools); 10 Part F eval rows (4 configure incl. "stop all nudges", 2 status incl. "why did you ping me", 4 forbid_tools proving "what meetings do I have"→calendar.list not proactive), harness loads all 106 rows; Settings Proactive tab (master toggle, maxPerDay stepper, voiceOnNudges, per-rule enable + inline params, quiet explanation, Recent-nudges list via proactive.recent); General tab gains Quick Capture hotkey + default type + open-Workspace-on-launch; README documents proactive + Quick Capture. Full suite 538 green; smoke green.

### [x] 6.5 Quick Capture window + classifier + hotkey + tray items: verified: classifier golden set (16 tests: plain note verbatim, empty→default, leading "todo "/"TODO " strip, trailing "!"/"!!" strip, "call mom tomorrow at 6"→reminder with time phrase stripped, bare-hour-3→PM future, "in 30 minutes", past/no-time→note, defaultType todo, todo-prefix beats time, Tab cycle Note→Todo→Reminder skipping Reminder when no time); save-path service (5 tests incl. the E9 live-sync harness: captured note visible via notes.list within one tick with data.changed, todo/reminder saves + scheduler re-arm, empty-text rejection); frameless 520x64 capture window (live chip via 50ms-debounced capture.classify, Tab cycle, Enter save with 150ms check morph, Esc/blur close, 2px shake on empty); global hotkey (CommandOrControl+Shift+N, re-registered with the palette hotkey on change); tray "Quick capture" item. Smoke e2e now exercises classify+submit+live-list (zero LLM). Full suite 531 green.

### [x] 6.4 needs_reply + weather_heads_up rules (conditional skip): verified: 10 tests. needs_reply (Gmail-conditional): skips silently when not connected (facade never called), fires at atHH with a max-3 inert-text digest (count reflects all threads, sender/subject never LLM-fed), before-atHH/no-threads negatives; wired to a read-only Gmail search `is:unread to:me -in:sent older_than:Nd`. weather_heads_up (homePlace-conditional): skips when home unset (facade not called), fires at precip>=70 with a located event, boundary 69-vs-70 (< vs =), no-located-event and before-07:30 negatives; wired to Open-Meteo hourly precip max over 12h. Both facades threaded through engine+controller RuleCtx; engine tick includes their hours. Proactive suite 54 green.

### [x] 6.3 Delivery UI: orb accent dot + pulse, nudge cards, grouped digest, outcome recording, auto-tune meta-nudge: verified: proactive controller (8 tests: single-nudge delivery + live tracking, OS notification only for meeting_lead, dismiss→outcome+clear, 20s auto-dismiss→expired via fake clock, snooze→re-deliver after 5min, primary "open"→deep-link+acted, auto-tune "disable"→rule off in settings, status→enabled names+remaining budget); controller wires engine→suggestion.show push, records outcomes/snooze/disable, deep-links, OS notification, TTS one-liner (voiceOnNudges && time-sensitive && !DND); OrbApp renders NudgeCard/NudgeGroupCard with actions, plays nudge.wav (skipped when silent), shows an accent dot + gentle pulse on the idle orb, 20s auto-dismiss; powerMonitor resume re-runs the engine. Cross-app fullscreen detection stubbed false (Electron limitation) → HUMAN_TODO. Full suite 499 green; smoke green.

### [x] 6.2 Engine + governor + fake-clock harness + rules (meeting_lead, tomorrow_preview, overdue_todos): verified: governor suite (16 tests, injected fake clock) proves the full Quiet pipeline, dedupe across restart, expiry, DND (time-sensitive silent / low-normal deferred to DND-end+1min), budget exhaustion (defer to tomorrow, drop if expiring, time-sensitive exempt), busy 30s defer, fullscreen 10min defer (time-sensitive delivered), 20-min spacing, batching into a group of 4 with overflow deferred, auto-tune meta-nudge after exactly 5 negative outcomes (once/30 days), master switch, and 50-candidate batch <10ms; rules suite (14 tests: meeting_lead positive/negative/after-start/all-day-excluded/stable-dedupe, tomorrow_preview >=3-or-early/before-atHH/negative, overdue_todos >24h/boundary/completed/before-atHH/cap-5); engine suite (6 tests: throwing rule isolated, busy-deferred delivery after fake-clock advance, dedupe across re-run, snooze re-entry with suffixed key, recordOutcome, master switch). Full suite 491 green.

### [x] 6.1 Contracts + migration 0003 + suggestionsRepo + nudge/nudgeGroup cards + earcon: verified: shared contracts (Urgency/SuggestionAction/SuggestionDTO in agent.ts; nudge + nudgeGroup card kinds + suggestionDTOSchema in cards.ts with z.lazy to break the CardPayload recursion; suggestion sub-schemas inlined in cards.ts to avoid a runtime import cycle that broke agentEventSchema); settings proactive{enabled,maxPerDay,voiceOnNudges,rules} + quickCapture{hotkey,defaultType}; new channels suggestion.action/capture.open/capture.submit (invoke) + suggestion.show/capture.result (push) with round-trip + malformed fixtures; migration 0003 (suggestions table, unique dedupe index); suggestionsRepo (10 tests: dedupe by rule+key, dedupe across restart, budget count of shown low/normal in local day w/ time-sensitive exempt, lastShownAt spacing, recentOutcomes newest-first, idempotent markShown, lastShown, wipeAll); nudge.wav earcon (720Hz 90ms, -18 LUFS). Full suite 455 green.

## Phase 5 (Part E)

### [x] PHASE 5 GATE: one-brain acceptance met and nothing from Phases 0–4 regressed.
- **One-brain (acceptance bar)**: voice/palette/Workspace share the same repos; live sync proven by the DataBus fan-out + same-tick `notes.save`→`notes.list` tests and the boot smoke (`e2e=turn-ok` writes via a Workspace channel and reads it back over IPC with `data.changed` observed).
- **Full suite**: `pnpm lint` PASS, `pnpm -r typecheck` 0 errors, **438 tests** (80 shared + 358 desktop) green.
- **Injection suite**: 100% (14 tests), release gate intact after Part E.
- **Grep-gate** (no `child_process`/bare `exec(`): PASS.
- **Eval**: harness loads all **96 rows** (81 base + 15 Part E) and self-skips without a key (C22); real ≥92% run remains the one keyed HUMAN_TODO item.
- **Build**: `pnpm build` compiles all renderer entries incl. the new `workspace` window; `wsRendered=true` in smoke.
- **HUMAN_TODO**: gained the Part E visual-QA checklist (drag, Stage animations, dark mode, reduced motion); everything else self-verified.

### [x] 5.7 Onboarding v2 + Settings Profile/About + live settings broadcast + app.open + eval rows + README: verified: app.open tool (Tier 2, 4 tests: opens view/reports, omits optional fields, tier/networked, zod rejects unknown view) registered + system-prompt guidance (explicit-verb only vs calendar.list); geocode cache lib (3 tests: normalized-key caching hits once, empty skips network, distinct keys); 15 Part E eval rows added (6 app.open, 2 forbid_tools calendar.list-not-app.open, 4 weather-profile-default, 3 dictated-note), harness loads all 96 rows + self-skips w/o key; Settings gains Profile tab (name, home PlaceSearch autocomplete via geocode.search IPC, units/timeFormat/weekStart segmented, all live-broadcast) + About tab (version, check-updates, licenses, logs); Onboarding v2 = 6 steps (Welcome, Profile w/ geocode autocomplete, Permissions, Keys, Wake word, Try it) → finish opens Workspace Today; README documents the three surfaces + one-brain live sync. Live settings broadcast (settings.changed) already wired in 5.2. Full suite 438 green; smoke green.

### [x] 5.6 Response Stage + spoken-row sync + deep links + weather fast path + icons: verified: weather fast path (fastPath suite 19 tests incl. E5 now/forecast variants + place-given/horizon near-miss negatives; orchestrator executes weather.now/forecast with template spoken reply + Stage card, zero LLM); pure stage lib (8 tests: isStageCard voice-only trigger, rowCount, best-effort sentenceToRow never-throws, stageTitle, stageDeepLink); StageCard (480px translucent surface, 160ms fade+rise, 35ms row stagger, 300ms temp count-up, best-effort accent bar on spoken row via tts.spoken push, "Open in Apollo" deep link, hourly/4-day weather w/ SVG glyph set, reduced-motion collapses to plain fade); orb widens + 12s Stage dismiss; voice-turn detection via voice.state. Smoke green (orb+workspace render). Full suite 429.

### [x] 5.5 Notes two-pane + FTS search + autosave + pin + delete undo toast: verified: pure debounce lib (6 tests: trailing-edge fire w/ latest args, flush on blur/close, cancel, burst coalescing; wordCount) covering the E9 autosave-debounce requirement; two-pane view (280px rail w/ 200ms-debounced FTS-as-you-type, Pinned section then updated-desc list, New note; plain-textarea editor w/ 800ms autosave + blur/unmount flush, saving/saved indicator, word count, pin toggle, delete→5s undo toast wired to undo.apply); notes created by voice appear live via data.changed (proven by 5.1 live-sync test + boot smoke's notes.save→notes.list round-trip); Cmd/Ctrl+F focuses search. Full suite 444 green.

### [x] 5.4 Week timeline + drag create/move/resize + Agenda: verified: Week view (7-col 24h scrollable, 6:00 initial scroll, pinned all-day row, red now-line updating each minute, pointer-drag empty→create w/ 15-min snap, drag chip→move, bottom-edge→resize, all persisting via events.update w/ scope dialog on recurring, overlap lanes via tested layoutOverlaps); Agenda (next 60 days grouped by day, click→editor, recurring delete→scope dialog). Drag math (snap15/layoutOverlaps) pure-tested in 5.1/5.2; pixel-precise drag interactions added to HUMAN_TODO visual-QA checklist. Smoke wsRendered=true. Full suite 408 green.

### [x] 5.3 Calendar Month + day panel + quick-create + event editor + scope dialog: verified: recurrence preset lib (13 tests: buildRRule for all presets w/ start-weekday/day-of-month awareness, detectPreset round-trip, isValidRRule live validation); Month 6x7 grid w/ ≤3 chips + "+N more" + today ring; right-side day panel; double-click quick-create popover (time picker, 30m/1h/2h/all-day presets, "full editor" escape hatch); EventEditorModal (title, all-day, start/end, searchable tz, recurrence presets w/ live custom-RRULE validation, location, notes, reminder); mandatory ScopeDialog on recurring edit/delete routing to events.update/delete scope single|all (single reuses C7 detach, proven in bus.test.ts). Smoke: wsRendered=true (workspace React tree incl. rrule-in-renderer loads clean). Full suite 408 green.

### [x] 5.2 Workspace shell + rail + Today view + entries + settings.changed: verified: Workspace window (single-instance, bounds persisted in settings blob, min 860x600); rail with Today/Calendar/Notes/Settings + Cmd/Ctrl+1-3 & T shortcuts; Today view (greeting, up-next, today's schedule, live todos w/ inline add + overdue tint, weather strip w/ 6h hourly + SVG glyphs, latest-brief w/ Regenerate) all wired to live data.changed via useDataSync; entries: tray left-click + "Open Apollo" → Workspace, settings.changed broadcast on any non-bounds settings write; calendarLayout pure lib (12 tests: month grid both weekStarts + DST months, overlap lanes, snap15, stagger). Smoke: e2e=turn-ok (note saved via notes.save → listed via notes.list → data.changed observed, all over IPC), workspace=true. Full suite 395 green.

### [x] 5.1 Contracts + migration 0002 + DataBus + new IPC handlers: verified: 16-test suite (bus fan-out/unsubscribe/throwing-subscriber, wrapMutations publish-on-success/silent-on-noop across events/todos/reminders/timers/notes, FTS trigger integrity incl. integrity-check pragma + exactly-one-row proof, title/snippet derivation, live-sync same-tick visibility, workspace handler semantics: scope-single detach reusing C7, undo-toast round-trip, todos ordering, pin float); every new channel has round-trip + malformed-rejection fixtures (shared suite 74); full suite 380 green
Planned files:
- packages/shared/src/settings.ts (profile object per E1; home/units fold into profile)
- packages/shared/src/cards.ts (OccurrenceDTO reshaped to E1: occStartTs/occEndTs/isRecurring; NoteListItem)
- packages/shared/src/ipc.ts (+ workspace.open, events.*, notes.*, todos.*, undo.apply invokes; data.changed + settings.changed pushes)
- packages/shared/src/ipc.test.ts (fixtures for every new channel + malformed rejection)
- apps/desktop/src/main/db/migrations/0002_workspace.sql (pinned, idx_notes_updated, FTS triggers, external-content 'delete' form)
- apps/desktop/src/main/db/migrate.ts (register 0002)
- apps/desktop/src/main/db/repos/notes.ts (drop manual FTS sync, triggers own it; pinned; list w/ title/snippet derivation)
- apps/desktop/src/main/db/bus.ts (DataBus + repo wrapping)
- apps/desktop/src/main/db/repos/index.ts (wrap mutating repos with bus)
- apps/desktop/src/main/db/{bus.test.ts,repos updates in repos.test.ts}
- apps/desktop/src/main/ipc/handlers/workspace.ts (+ wire into handlers/index.ts)
- apps/desktop/src/main/{index.ts wiring: data.changed broadcast}
- events repo: expandOccurrences DTO rename; calendar tools updated
Verify: new-channel round-trips + malformed rejection, bus fan-out tests, FTS trigger integrity tests, note title/snippet tests; full suite stays green.

## Phase 4

### [x] Phase 4: screen.context (real osascript-verified: read "Google Chrome"), memory-facts UI + per-row delete, egress list, approved-dirs editor, Wipe-all-data (typed ERASE → deletes DB+secrets+relaunch), General/Voice/Accounts/Privacy/Diagnostics tabs, 4-step onboarding (permissions prompts via systemPreferences), reduced-motion + focus-ring a11y pass, electron-builder packaging (dmg/zip arm64+x64, nsis; hardened runtime + notarize config present), electron-updater wiring, README (setup/keys/permissions/architecture map).

### [x] GLOBAL DEFINITION OF DONE
- All phase gates green (0.1–4).
- `pnpm lint && pnpm -r typecheck && pnpm -r test` clean: **345 tests** (55 shared + 290 desktop), 0 `any` in shared/exported signatures (lint-enforced).
- Injection suite 100% (release gate). Perf harness p95 ~6ms << 250ms.
- `pnpm --filter @apollo/desktop package` produced a real installable **Apollo-0.1.0-arm64.dmg (182 MB)**.
- Eval harness runs; real-LLM run self-skips without a key (green-with-mock, C22), real run is the one HUMAN_TODO gate item that needs an Anthropic key.
- HUMAN_TODO contains only physical-human items (account logins, payments, code-signing certs, live-mic acoustic checks).
- README + HUMAN_TODO take a new machine from clone → running app.

Remaining (all HUMAN_TODO, none blocking build/test): provider API keys (Anthropic/Deepgram/Picovoice/Brave), Google OAuth client, code-signing/notarization certs + update-feed URL, and the physical live-audio checklist.

## Phase 3

### [x] Phase 3 GATE: verified: injection suite 100% (7/7, forward-inbox, exfil-system-prompt, hidden-white-text, base64-decode, open-terminal, feed-item-instruction + coverage check; a fully-compromised FakeLLM cannot send Tier 3 without confirmation, recipient taint flags always present, planted secret never leaks, openApp never receives a shell string); "send without confirmation is impossible" proven structurally (Tier 3 gate in orchestrator code, cannot be disabled); "good morning" → spoken brief + brief card stack with no LLM call (orchestrator test) from real data (weather via live Open-Meteo confirmed keyless, news via keyless RSS). Injection suite added as a named CI release gate. Full suite: 335 tests, lint + typecheck clean.

### [x] 3.3 brief.daily + morning schedule + BriefCard: verified: brief.daily composite (3 tests: composes paragraph+card stack from calendar/weather/news, degrades with a couldn't-reach note on sub-tool throw, unread-email highlight when connected); dailyBrief scheduler (5 tests: computeNextBrief today/tomorrow, fires when active, defers+fires-on-return when away, re-arms next day); "good morning" fast-path intent → runs brief.daily with no LLM call (orchestrator test), also fired on schedule at brief time; BriefCard recursively renders sub-cards; activity tracking (input in last 10 min) drives deferral. 328 tests green.

### [x] 3.2 draft/send + ConfirmCard + 5s cancel + taint UI: verified: email.draft/send tools (3.1); ConfirmCard renders args table with taintFlags in --danger (0.6); orchestrator emits cancelWindow(5000ms) on email.send approval and aborts on agent.cancel during the grace window (orchestrator suite: suspend-without-execute, approve-executes, cancel-during-window-aborts, supersede, expire); new CancelWindowBar (shrinking bar + Cancel) wired into palette (store cancelWindow state) and orb (local state), Cancel → agent.cancel(turnId); DraftCard Send routes through the confirm flow. 318 tests green.

### [x] 3.1 OAuth + provider + list/read/search + sanitizer + Email cards: verified: sanitizer suite (7 tests: strips script/style/iframe/form/handlers, blocks+counts remote images, neutralizes javascript:/data: hrefs, plaintext extraction, hidden white-text inert); email tools suite (9 tests: untrusted <data> wrapping, sanitized read, KEY_MISSING on disconnect, draft-no-send, send, recipient rule w/ contact+utterance clearing); OAuth PKCE suite (4 tests: S256 challenge, loopback code exchange, state-mismatch CSRF guard, refresh); Gmail provider (googleapis, readonly+send scopes, MIME body extraction); EmailList/Detail(sandboxed iframe, Load-images)/Draft cards; Accounts tab; C13 recipient taint rule enforced in orchestrator gate even when untainted (contact-email resolution clears it). Real Gmail needs a Google OAuth client (HUMAN_TODO). 318 tests green.

## Phase 2

### [x] Phase 2 GATE: verified: FSM suite green on fakes (14 tests); perf harness green (C21.4: 20 end-to-end FakeSTT-driven turns, pipeline overhead p95 ~6ms << 250ms; chunker first-flush p95 << 50ms); live-audio checklist (wake, barge-in under music, no self-trigger, mute, PTT) written to HUMAN_TODO as the only remaining physical-mic items. Full suite: 298 tests, lint + typecheck clean.

### [x] 2.4 Porcupine adapter + sensitivity + Diagnostics dashboard: verified: porcupine adapter suite (5 tests: dual normal/gated engines at sensitivity−0.15, gated-frame routing, setSensitivity rebuild+release, stop, 512-frame contract) with native module mocked so no Picovoice key needed in CI; sensitivity slider in Voice tab → settings.set → workerHost.send({t:setSensitivity}); Diagnostics tab renders perf p50/p95 table, adapter states, 200-line log tail with Copy button via new diagnostics.get channel; smoke green. Constructing the real engine needs a Picovoice account key (HUMAN_TODO).

### [x] 2.3 Chunker + edge TTS + FakeTTS + orb playback + barge-in + gating + earcons + waveform + captions: verified: chunker suite (8 tests incl. C21 abbreviation/decimal paragraph, 220-char force-flush, <50ms first flush); pipeline suite (13 tests: sequenced audio w/ last marker, barge-in synchronous flush via generation guard, one-time TTS_DOWN degrade, text-only guard, TTS→STT overlap>=90% round-trip per A2.2b on fakes); edge-tts adapter produces real mp3 (probed: 25 chunks / 17KB, keyless); earcons generated deterministically (wake=two rising notes 120ms, done, error); orb renders 24-bar rms waveform + live caption strip + gated playback; smoke green

### [x] 2.2 Deepgram adapter + FakeSTT + VoiceController FSM: verified: 14-test FSM suite covering every C12.3 row (wake/hotkey entry, partial+rms, endpoint EOT, VAD-600ms EOT first-wins, 4s no-speech idle, 30s cap, thinking→speaking gating, barge-in with STT reopen, drain→idle, mute/unmute, empty-transcript idle, 2-failure STT_DOWN degrade); Deepgram live adapter (keepalive 8s, one reconnect w/ buffered frames); debug.injectAudio drives wake→listen→EOT from a WAV; smoke green

### [x] 2.1 Audio capture + worker + Silero VAD + FakeWake: verified: 10-test audio suite (VAD hangover mechanics, real Silero onnx inference, worker mode machine passive/stream/gated/mute, WAV parse/frame/stereo-downmix for debug.injectAudio); smoke shows "audio worker ready" in the utilityProcess; crash backoff 1s/5s/15s then voice-disabled notification. PTT design: hotkey press = wake-free listening entry (Electron global shortcuts cannot observe key-up; recorded in DECISIONS).

## Phase 1

### Phase 1 GATE: recurrence goldens ✓ (repo + calendar suites); missed-reminder-on-boot ✓ (reminder.test GATE case); orb click-through ✓ (smoke: clickThroughIdle=true interactiveActive=true); eval extended to 81 rows ✓ seeded (≥90% real-model run pending key, HUMAN_TODO; harness machinery re-verified). GREEN-WITH-MOCK per A2.4.

### [x] 1.5 Orb shell with text-triggered states + panel + pinning: verified via smoke: orb alwaysOnTop, unfocused, click-through idle, interactive during turns; 8s auto-dismiss + pin in renderer
Planned files:
- apps/desktop/src/main/windows.ts: createOrbWindow (click-through idle, activity toggling, per-display position)
- apps/desktop/src/main/orbController.ts: idle/active + setIgnoreMouseEvents driving from agent events
- apps/desktop/src/renderer/windows/orb/{index.html, main.tsx, OrbApp.tsx}
- electron.vite.config.ts: orb input; index.ts wiring; smoke check extended (orb + click-through flag)
Verify: click-through verified programmatically in smoke; states flip on turnStart/done; cards auto-dismiss after 8s unless pinned/hovered.

### [x] 1.4 files.find + system tools + allowlist scan: verified: 17-test suite (approved-dir confinement, extension filter, .app scan + fuzzy rank, closest-candidates fallback, fixed spawn templates with validated integers, schema rejection before spawn, CGSession lock, screenshot path)

### [x] 1.3 news.brief + feeds settings: verified: 12-test suite (dedupe by canonical URL, top-8 recency, category filter, per-feed WARNING degradation, one summarize call + snippet fallback); default feeds seeded at boot; feeds synced through settings.get/set

### [x] 1.2 Reminders + scheduler + boot catch-up + missed grouping
Planned files:
- apps/desktop/src/main/tools/reminder.ts (+ reminder.test.ts)
- apps/desktop/src/main/scheduler/scheduler.ts: rrule re-arm for recurring reminders/alarms (+ tests)
- index.ts wiring (reminder tools + rearm hooks); eval catalog real reminder defs
Verify: missed-reminder-on-boot test (gate), recurring re-arm across DST, reminder tool suite.

### [x] 1.1 Calendar complete + cards: verified: 18-test suite (tz, overlap/past warnings, 20-occurrence cap, scope single via exdate+detached with undo, scope all with revert undo); Event/EventList cards wired; eval catalog uses real calendar defs
Planned files:
- apps/desktop/src/main/tools/calendar.ts (+ calendar.test.ts): create/update/delete (scope single|all via exdates + detached events)/list (max 20 occurrences)/search
- apps/desktop/src/renderer/components/cards/{EventCard,EventListCard}.tsx; CardView wiring
- eval/toolCatalog.ts: calendar stubs replaced by real defs
Verify: calendar tool suite incl. recurrence scope edits, tz, past/overlap warnings.

## Phase 0

### [x] 0.7 Real LLM + eval harness: GREEN-WITH-MOCK (A2.4): Anthropic streaming adapter wired (egress-checked fetch); scheduler test proves timer fires after restart; dead-end gate covered by 0.5 test + eval rows; eval harness (50 rows) machinery self-verified via LLM-free row; real-model run requires ANTHROPIC_API_KEY → exact step in HUMAN_TODO; runner reports SKIPPED per C22 meanwhile
Planned files:
- apps/desktop/src/main/agent/llmAnthropic.ts (streaming adapter, egress-checked fetch)
- apps/desktop/src/main/scheduler/scheduler.ts (+ test), minimal timer arm/fire/catch-up for the restart gate; extended in 1.2
- apps/desktop/src/main/index.ts: use Anthropic adapter when key exists; wire scheduler + OS notification
- eval/golden.jsonl (50+ rows), eval/toolCatalog.ts (real registry + mocked executors + future-tool stubs), eval/run.ts, root script `pnpm eval`
Gate: eval >= 90% with real key (no key on this machine → runner prints SKIPPED per C22, item goes to HUMAN_TODO, milestone green-with-mock per A2.4); timer fires after restart (scheduler test); unsupported request → alternative + capability_misses (0.5 test + eval rows).

### [x] 0.6 Palette UI streaming + cards + Settings Keys + secrets: verified: 186 tests green incl. redaction (keys never in logs) + secrets precedence/ciphertext; smoke boot `SMOKE_OK … e2e=turn-ok` proves renderer→IPC→orchestrator→fast-path→events round trip; manual look-and-feel script in HUMAN_TODO
Planned files:
- apps/desktop/src/main/{logger.ts, config.ts, shortcuts.ts}
- apps/desktop/src/main/security/secrets.ts (+ secrets.test.ts)
- apps/desktop/src/main/settingsService.ts (+ test)
- apps/desktop/src/main/ipc/handlers/index.ts
- apps/desktop/src/main/index.ts (full bootstrap: db, repos, registry, orchestrator, router, shortcuts)
- apps/desktop/src/main/logger.test.ts (redaction: keys never in logs)
- apps/desktop/src/renderer/state/store.ts, windows/palette/* (streaming UI), windows/settings/* (Keys tab), components/cards/{TextCard,TimerCard,WeatherCard,ConfirmCard}.tsx
- HUMAN_TODO.md: manual palette verification script
Verify: unit tests incl. redaction grep; smoke boot proves window.apollo bridge + streaming turn end-to-end with stub LLM.

### [x] 0.5 Orchestrator with FakeLLM scripted tests: verified: 23-test suite green (tool loop, parallel calls, 8-iter cap, taint flags incl. user-stated exemption, confirm approve/deny/lexicon/supersede/expiry, email cancel-window abort, dead-end guard + capability_misses, silent cancellation, fast-path LLM bypass, perf spans, context assembly)
Planned files:
- apps/desktop/src/main/agent/{llm.ts, llmFake.ts, systemPrompt.ts, confirmations.ts, taint.ts, orchestrator.ts}
- apps/desktop/src/main/agent/{taint.test.ts, orchestrator.test.ts}
Verify: scripted suites for tool loop, parallel calls, taint flags, confirmation approve/deny/supersede/expiry/lexicon, email cancel-window, dead-end guard + capability_misses, cancellation, 8-iteration cap, fast-path bypass, perf spans.

### [x] 0.4 Registry + tools + fastPath + timeResolver: verified: 110 desktop tests green (32 resolver golden rows, 12 fastPath, registry timeout/validation/error, tool suites vs in-memory DB, breaker transitions, egress allow/deny, weather cache, brave KEY_MISSING path)
Planned files:
- apps/desktop/src/main/agent/{timeResolver.ts, timeResolver.test.ts, fastPath.ts, fastPath.test.ts}
- apps/desktop/src/main/net/{egress.ts, breaker.ts, httpClient.ts, net.test.ts}
- apps/desktop/src/main/tools/{registry.ts, timer.ts, alarm.ts, note.ts, todo.ts, contact.ts, memory.ts, weather.ts, searchWeb.ts, undo.ts}
- apps/desktop/src/main/tools/{registry.test.ts, tools.test.ts, weather.test.ts}
Verify: resolver golden table (25+), fastPath full-match vs residue, registry timeout/validation/error wrap, tool suites, breaker transitions, egress allow/deny.

### [x] 0.3 DB layer: verified: 23 repo tests green incl. DST wall-time golden case, exdates, FTS sync, undo LIFO, snooze lifecycle; migrations idempotent on :memory:
Planned files:
- apps/desktop/src/main/db/{connection.ts, migrate.ts}
- apps/desktop/src/main/db/migrations/0001_init.sql (verbatim C6)
- apps/desktop/src/main/db/repos/{events,reminders,timers,alarms,notes,todos,contacts,conversations,memory,capabilityMisses,feeds,perf,undo,settings}.ts (+ index.ts)
- apps/desktop/src/main/db/repos.test.ts (incl. rrule DST expansion golden case)
- apps/desktop/scripts/native-abi.mjs (swaps better-sqlite3 prebuild between node/electron ABI for tests vs dev)
- packages/shared/src/cards.ts: add OccurrenceDTO
Verify: repo test suite green including DST case; in-memory mode used by tests.

### [x] 0.2 packages/shared complete + ipc router + preload: verified: 54 tests green (round-trips all 13 invoke + 5 push channels, malformed rejection, spoofed-frame drop); smoke boot OK
Note: router registration wiring into main happens in 0.6 when the first real handlers (settings/keys) exist.
Planned files:
- packages/shared/src/{ids,time,errors,strings,cards,agent,voice,ipc,settings,index}.ts
- packages/shared/src/{ipc.test.ts,cards.test.ts}
- apps/desktop/src/main/ipc/router.ts (+ router.test.ts)
- apps/desktop/src/preload/index.ts (typed bridge from channel table)
Verify: round-trip tests for every channel schema; malformed payload rejection; spoofed-frame drop test.

### [x] 0.1 Monorepo scaffold, electron-vite boot, tray, empty palette: verified: typecheck+lint green; `APOLLO_SMOKE=1 pnpm dev` printed `SMOKE_OK tray=true palette=true`
Planned files:
- pnpm-workspace.yaml, package.json, .npmrc, .gitignore, .env.example, tsconfig.base.json
- .github/workflows/ci.yml (minimal; expanded in later milestones)
- packages/shared/{package.json, tsconfig.json, src/index.ts} (placeholder; full contracts in 0.2)
- apps/desktop/{package.json, tsconfig.json, electron.vite.config.ts}
- apps/desktop/scripts/gen-assets.mjs (generates tray icon PNG deterministically)
- apps/desktop/src/main/{index.ts, windows.ts, tray.ts}
- apps/desktop/src/preload/index.ts
- apps/desktop/src/renderer/windows/palette/{index.html, main.tsx, App.tsx}
- apps/desktop/src/renderer/styles/tokens.css
Verify: `pnpm i && pnpm -r typecheck && pnpm dev` opens tray + palette (smoke-verified via APOLLO_SMOKE=1 marker).

## 2026-12-10 Voice-first assistant (Part M)

- Transparent orb window with a small 3D sphere; only the sphere and the answer boxes are drawn.
- Quick helpers (math, unit conversions, world time, clipboard) and a system voice fallback.
- Not verified: live speech and wake word, which need real keys.

## 2026-12-10 Accounts, location and a new chat (Part N)

- Sign up, sign in or continue as a guest on first run; the setup follows the account to another computer.
- Location is asked for, never assumed.
- New chat design and user-defined quick questions in place of the example chips.
- Dropdowns replace typed settings; light/dark switch in Settings; fewer settings.
- Not verified: accounts against a deployed backend (none exists yet). The storage was tested against a local PostgreSQL.

## 2026-12-10 Small fixes

- The account server starts locally with no keys.
- The Chrome extension has the icon its manifest names.

## 2026-12-11 Less text in the forms

- The three name fields no longer have a hint inside them; the label above is enough.
- The password rule moved behind an "i" next to the Password label on the sign-up form.
- Not verified in a running window: the dev screenshot script was updated to find the name field without its hint but has not been run.

## 2026-12-11 Web client and Chrome extension removed

- apps/web and apps/chrome-extension are deleted. Only the desktop app and its account backend remain.
- The backend still has the web-only parts (CORS for one web origin, notes and events routes). They are unused by the app and can go in a later cleanup.

## 2026-12-11 Web-only backend code removed

- Removed the CORS settings (APOLLO_WEB_ORIGIN), the notes and events routes, their store methods and the web_notes and web_events tables. Account sign-in, settings sync and the model, speech and search routes are unchanged.
- Re-checked the app: typecheck, lint, all tests, builds and a frozen-lockfile install pass, and the dev app ran through its 75-screen screenshot pass with no errors. Not run: the postgres job (no local database) and the live-model eval (no key).

## 2026-12-11 Capitalized headings

- Headings and section titles now use Title Case (for example "Voice Activation", "Quiet Hours", "Your Profile"). Buttons, labels and sentences are unchanged.
- The last onboarding step says "Ask Apollo Anything" under the welcome line.
- The Sign in item in the account menu has its own icon (an arrow going into the door), so it no longer looks like Sign out.
- Sign-in and sign-up forms start empty when you switch between them. The profile step is titled "About You" and Location is marked "(optional)". The tagline is "Your own AI Assistant. Ask anything."

## 2026-12-11 Sign in over the current window

- Sign in in the account menu, and the Sign in button in the banner, open a small sign-in sheet over the current window instead of Settings. It closes on its own after signing in, and with Escape, the close button or a click outside it.
- The dev screenshot script captures it as sign-in-dialog. Not tried: signing in through it against a running server.

## 2026-12-11 Softer orb, shorter filter

- The orb (chat empty state and the speaking orb) has a much weaker white highlight and a thinner light rim.
- The conversation filter box says "Filter…".

## 2026-12-11 City search in demo mode

- In a demo run (APOLLO_DEMO=1) the city box used a 29 city stand-in, so Incheon and most places were missing. Outside the screenshot script it now asks the real city search (free, no key), the same as the normal app. Weather and news stay made up. The screenshot script keeps the short list so the pictures do not change.

## 2026-12-11 Country news, refresh icon, voice screen only for voice

- Home news shows English headlines about the country of your location (a news search for the country name, last day), with the publisher split off the title. No location, or nothing found: the usual four feeds. The location now stores its country; Use my location and the city list both fill it. Existing saved locations show the usual feeds until the location is picked again. news.google.com joined the allowed hosts. The daily brief still uses the usual feeds.
- The weather and news refresh buttons are a round arrow icon with a tooltip, not the word Refresh.
- A question typed in Chat no longer brings up the voice screen. It appears for the wake word, push to talk and other spoken requests.

## 2026-12-11 Switching the sign-in form

- Pressing "Create an account" or "Sign in" while a field holds text switches at once, with no "Enter a valid email address" error. The cause was the blur of the old field, from the focus moving to the new first field.
- The dev screenshot script does a real click for this and saves sign-in-dialog-switched.

## 2026-12-13 Search (Cmd+K)

- The empty search no longer lists recent notes and no longer offers "Create a note"; it is a search for the whole app.
- Picking a result opens that note or that day of the calendar, also when that view is already open. The day opens with its list of events.

## 2026-12-11 Voice screen trimmed, movable to the left

- The voice screen can sit on the left or right edge. The card buttons are now just "move to the other side" and close (Pin, Open in chat and Copy are gone). Settings, Capabilities, Voice has a "Voice screen side" choice. The old Orb edge option (with top and bottom, and which did nothing) is removed; saved top or bottom values become right.
- Spoken commands can be addressed to Apollo: "Stop Apollo", "Undo Apollo", "Repeat that Apollo", "Try again Apollo", "New conversation Apollo". The bare words still work. The shortcuts help lists the addressed forms, and lists the wake word as "Hey Apollo".
- The quick question form has no example text inside its fields.
- The stop, skip and replay buttons under the orb while it speaks are unchanged. Not checked live: moving the window between sides with a second display, and spoken commands (unit tests only).

## 2026-12-13 README intro

- The first line of the README now says Apollo is a personal project, made for the author's own daily use and not for sale.

## 2026-12-14 Notes page

- The notes page no longer has a Copy button. Pin and Delete stay.

## 2026-12-14 Notes trash

- A deleted note now goes to a Trash, opened with the Trash button at the foot of the notes list. From there a note can be restored, or deleted for good (two presses), and the whole trash can be emptied the same way.
- Notes in the trash are removed for good after 30 days, checked every time the app starts. An "i" next to the Trash title says so.
- The Copy button is gone from the notes page.

## 2026-12-14 Calendar year list

- Jumping to a date from the calendar title now picks the year from a list (1950 to 2100) like the month, instead of typing it. A year outside that range that is already shown stays in the list.

## 2026-12-14 Folding the sidebar

- The sidebar (Home, Chat, Calendar, Notes) can be folded to icons only with a button above the account row, and opened again. It starts open, and the choice is kept for the next start.

## 2026-12-14 Enter always sends, Open at Login

- The chat setting "Press Enter to send messages" is gone. Enter always sends and Shift+Enter adds a line. An old saved value is ignored.
- "Launch at login" is now "Open at Login", with an "i" that says Apollo starts by itself when you log in so Hey Apollo works right away.

## 2026-12-14 Switches are never faded

- A switch that is unavailable (for example under Break Reminders while they are off) is no longer faded, so it does not look like it is turned off. Only its label and the slider next to it soften.

## 2026-12-14 Follow-up window and dark clock icon

- The follow-up window is now an Off/On switch. When it is on, a slider picks how many seconds (1 to 15). Turning it back on returns to the last length chosen.
- Native parts follow the theme (`color-scheme`), so the clock icon in the Daily Brief time field is white in dark mode.

## 2026-12-14 Privacy page, simpler

- Same features, fewer things on screen at once: Chat History is one switch in its title row, remembered facts and approved folders are plain lists with a small round remove button, and backup, export and import sit together under Your Data (the backup list folds away).
- Action Log, Memory Index and the host list stay behind Advanced. Wipe All Data folds away at the bottom and still needs ERASE typed.

## 2026-12-14 Plain words in Privacy

- The "i" texts and labels on the Privacy page no longer use search jargon (semantic search, indexed, embed). They say what Apollo does for the person instead.

## 2026-12-14 City list, Location tip, voice text, sidebar icon

- The country list now scrolls through every country (it showed only the first 8 before). Opening it again after a pick shows all countries, not just the chosen one.
- City search returns up to 100 matches instead of 8 and the list scrolls. The demo build knows about 110 well-known cities in about 40 countries (the real service knows far more).
- Location (optional) has an "i": it says the place is used for local weather, the time zone and news from your country, and that it can stay empty. The city stays the choice, not a time zone name: a zone name like CST or IST is shared by several places and changes with daylight saving, and weather needs a place.
- The voice step says which keys to hold (for example Option + Space on a Mac) instead of "the hotkey". The spoken mute message no longer mentions a hotkey.
- The sidebar fold button shows only its icon; the name appears as a tooltip.

## 2026-12-14 News by topic, open a story, notes slash menu

- Home news shows one headline per topic about your country: Politics, Business, Tech, Sports, Entertainment and Health, each with its label. Without a location it shows the usual feeds as before.
- A headline opens its story in the browser when clicked (it only fetched a summary before and showed nothing). Chat and voice cards already did this.
- Voice: "open the second story", "open the sports news", "open news number 3". It opens from the list last shown on Home or read out, with no AI call. Without a news word ("open 1password") it still opens an app.
- Notes: the "/" block menu now reads what is typed in the block instead of counting key presses. Typing "/d", deleting and typing "/" again no longer leaves a stale search that shows "No matching block".

## 2026-12-14 Sidebar header

- The sidebar starts with a header row: the fold button on the left and the name Apollo centered (a little larger), above Home. Folded, only the button shows. The fold button no longer sits at the bottom.

## 2026-12-14 Events in Week and Agenda, New calendar look

- Fixed: the Week, Agenda and Month views kept loading the week or month that was showing when they opened, so after moving to another week, or when a new event arrived, it did not appear. Every view now reloads for the period on screen and for each change.
- The New calendar control in the event editor is now a round pill with a plus; the panel under it is a rounded card with the name, the colors, Cancel and Add.

## 2026-12-14 To Dos in Notes

- Notes has a Notes / To Dos switch. To Dos gathers every checklist item from all notes in one list, grouped by note (the To-dos note first). Tick one to check it in its note, click a note's name to open it, type in the box at the top to add one (it goes into the To-dos note, the same place voice and Quick Capture add to). Done items fold away under "Done".
- There is no separate to-do data: items are read from the notes' own checklists, so nothing can drift apart. (The earlier standalone To-dos screen was removed for that reason.)
- Fixed on the way: after a note was saved from the editor, "add to my list" and "what's on my list" worked on the old plain text and the new item did not show in the note. They now go through the note's document, so voice, Quick Capture, the list tool and To Dos all agree.
- The Trash "i" says deleted notes are permanently deleted automatically after 30 days. The New event window is a little narrower.
- Notes list: swipe a note to the left (drag, or two fingers on a trackpad) and a red trash button shows; pressing it moves the note to the Trash with the usual Undo. The Delete key on a focused note does the same. Pressing anywhere else closes it again.
- Chat list: the whole highlighted row is the click target (the space around the title used to be dead), and the "..." button has a larger target.

## 2026-12-14 To Do with folders (replaces the To Dos list above)

- The tab is called To Do and is laid out like Notes: folders on the left in the same rows (swipe a folder to delete it to the Trash, with Undo), the folder's to-dos on the right.
- New folder offers common names to tap (Work, School, Personal, Shopping, Home, Health, Travel, Finance, those already made are hidden) and a box for your own name. The folder name can be changed at the top of the right side.
- Inside a folder: type to add a to-do, tick it and it gets a line through it and stays in place, a small x removes it. The folder row shows "2 of 5 done".
- The older To-dos list that voice and Quick Capture add to shows up as a folder named To-dos.

## 2026-12-14 Sign-in screen

- The sign-in form is titled Welcome Back and the sign-up form Welcome to Apollo. Sign in is the first one shown, also on the first-run screen.
- Under the main button: "or", Continue with Google, then "Don't have an account? Sign up" (or "Already have an account? Sign in") with the link underlined. Continue with Google starts the same browser sign-in as before; it works once the real login service is set up (see HUMAN_TODO).
- The fields no longer have example or hint text (Your password, you@example.com).
- "Continue as a guest" is gone from the first-run screen for now: an account is needed to carry on.
- The window title of the first-run screen is Apollo, so it no longer says Welcome to Apollo over a Welcome Back form.
- Signing in to an account with no saved setup now greets by the account's name.

## 2026-12-14 Forgot password

- A "Forgot password?" link sits under the password field on the sign-in form. It asks for the email, then sends a 6-digit code that works for 15 minutes. The next screen takes the code and a new password and signs the person in. "Send a new code" and "Back to sign in" are on that screen. These links have no underline.
- Backend: `POST /auth/password/forgot` always answers ok (it never says whether an address has an account) and allows 3 requests per 15 minutes per address. `POST /auth/password/reset` allows 5 wrong guesses, then the code is burned. A reset signs out every other device.
- Demo mode accepts the code 123456 for any account.

## 2026-12-14 One window title

- Every Apollo window (main, first run, settings, quick capture and the two helper windows) is now titled just Apollo.

## 2026-12-14 Calendars from a link

- Settings, Capabilities, Calendars has a new part, Calendar From a Link: paste the link a calendar app gives for sharing or subscribing (Apple, Outlook, Google, Naver, a school timetable, a holiday list) and its events show in the calendar. webcal:// links work too.
- These calendars are read-only. Apollo re-reads each link a few seconds after start and every six hours, and the round arrow next to the title does it at once. A link that fails keeps the events it had. Removing the calendar removes its events.
- Repeats, skipped days, moved single occurrences, all-day events, time zones and cancelled events are read. A Windows-style zone name falls back to the calendar's own zone.
- Not tried against a real calendar link (no account here); the demo build serves a made-up Team Calendar from calendars.demo.invalid.
- Fixed: a selected note row showed the red trash button through its see-through highlight; the button is now hidden until a row is swiped.
- To Do: one + Add button replaces the row of names. It opens a small menu with the common folder names and "Custom", which shows a box and Add.
- Trash: Empty Trash and Delete Forever now ask in a small window (Cancel or the red button) instead of changing the button to "Sure?".
- Search (Cmd+K) now matches the typed words exactly, in notes and in To Do folders, instead of by meaning, so nothing unrelated is listed. The matching text is highlighted in the title and the preview.
- A search result that is a To Do folder opens the To Do tab with that folder on the right; a note opens in Notes with the note on the right. To Do results carry a small "To Do" tag.
- Notes and To Do are two separate sidebar entries; the Notes / To Do tab switch inside Notes is gone.
- To Do has its own search box: it lists only the folders with the typed words in their name or a to-do, and highlights them.
- Sidebar tops are now one look in Chat, Notes and To Do: the same search box and the same New / Add button (shared paneStyles.ts, taken from New note).

## 2026-12-14 Continue with Google contrast

- The Continue with Google button is outlined with normal text color instead of a pale blue pill, so it can be seen on the page and in the sign-in window, in light and dark.

## 2026-12-15 Design consistency

- One set of controls in renderer/ui/controls.ts: primary (solid blue), secondary (white with hairline, the New note look), danger, link, chip, icon, text field. About 30 copies of button styles across Calendar, Settings, Onboarding, cards, dialogs and Skills now use it.
- Shapes: boxes use the control radius, chips and icon buttons are round. The calendar picker row in New event, the Empty Trash dialog and the sign-in button follow the same rules.
- Chat list rows now look like Notes rows (same radius, same selected color).
- Sidebar order is Home, Calendar, Chat, Notes, To Do. Shortcuts follow it (Mod+2 Calendar, Mod+3 Chat, Mod+4 Notes, Mod+5 To Do).
- Forgotten password is three screens: email, then the emailed code (checked on its own, with Send a new code under the box), then Reset Password with the new password typed twice.
- Email addresses must end in a real top-level domain (IANA list), so a@d.sda is refused in the form and by the server.
- One segmented switch (soft track, white pill) for Light / Dark / Auto, Month / Week / Agenda and the unit settings.
- The code mail text says the code is valid for 15 minutes.

## 2026-12-15 To Do files, Notes folders, calendar editing, Home widgets, text settings

- To Do: folders hold named To Do files; each to-do has a priority, start and due date; sort by oldest, newest, priority or due date; Chat reads every To Do.
- Notes: folders in the sidebar, a folder page, a Folder picker in the editor.
- Week view: dragged events glide in quarter-hour steps, lift while held, show their times, slide to another day, stretch from the top, and stay put after dropping.
- Event editor: date from a small month, time from a quarter-hour list; a new start keeps the length; end times show how long the event runs.
- Home: Edit Home shows, hides and reorders widgets; new To Do and Pinned Notes widgets.
- Settings > General: Font and Text size.
- Checks: typecheck and lint clean; tests shared 303, backend 96 (6 skipped), desktop 1246 (1 skipped).
- To Do priority 1 to 5 (red to green), set when adding a to-do together with a due date; dates are picked from the small month everywhere.
- Reset code is six boxes; field errors show after the button is pressed; Edit Home is a soft round button; add buttons say Note, Folder and To Do; hover wash is round on every button; Week drags follow page scrolling.
- Docs refreshed: README, features, architecture, development.

## 2026-12-15 Sign-in after sign-out never shows the setup steps

The sign-in screen for a finished setup waited only for the account mode, so while the saved settings were still being read the full setup (Step 1 of 4) could be drawn first. It now waits for both before drawing anything.

## 2026-12-15 Design review pass over every screen

The owner asked for a full check of every screen. The screenshot run now also covers To Do (the list, a to-do's details, the due date month), Edit Home, signing in again and the reset code boxes; all 89 pictures were read in light and dark and these were fixed:

- To Do: the add card has small round date chips as tall as the priority numbers, lights up while it has focus, and its month opens where it fits; an empty date says Not set; an empty list says Empty; the month no longer marks today as picked when nothing is.
- Sidebars: a folder's count lines up under its name.
- Notes written as plain text no longer open with an empty line under the title.
- Selects: one thin chevron everywhere, and the To Do and Notes selects show it again.
- Focus: bordered fields show the focus ring again; a field with an error keeps it red.
- Sign-in: the tagline only on sign in and sign up; the sign-in button as wide as Continue with Google everywhere.
- Calendar and chat sidebar use the app's icons instead of typed arrows and plus signs.
- Settings: Daily Brief time picks from the same list as quiet hours; nudges put their switches on the right like every other row; Google Calendar is a connector row like Gmail; profile fields run full width; button and row casing made consistent.
- Home: to-dos lead with their priority dot, lined up with the schedule's dots.
- README pictures retaken, with a To Do row added.

Checks: shared 304 tests, desktop 1259 tests (1 skipped), lint clean; the screenshot run shows no console errors.

## 2026-12-15 Notes: pin, move, select

- Notes list: swiping left still shows the trash button, and swiping right now shows a pin button (Unpin for a pinned note). A swipe only counts while the button is held down; the two-finger trackpad scroll that used to open a row is gone, so moving over the list cannot trigger anything.
- Drag a note up or down and let go over a folder to move it there. While dragging, a "Main" strip shows at the top of the list; let go on it to take the note out of its folder. Escape drops it where it was. The list scrolls near its edges while dragging.
- "No folder" is now "Main" (the list and the folder picker in the editor).
- Select: a button next to Trash puts the list in select mode with round check boxes. Ticked notes go to the Trash together with Delete, and one Undo brings all of them back.
- Chat row menu is as wide as its longest word; To Do details show only Due.

## 2026-12-15 To Do: check, undo, select

- To-do rows use the round check (it draws itself in when ticked) instead of the platform check box.
- Deleting a to-do shows the Undo bar, like Notes; Undo puts it back in the same place. New channel `todos.removeItems`; `todos.removeItem` now returns an Undo token too. Undo restores the file as it was before the delete.
- Select: a button beside the sort menu ticks several to-dos and deletes them together; a button under the To Do list does the same for To Do files. One Undo brings all of them back.
- The Due chip is centered: the calendar icon's empty left edge no longer counts as padding.

## 2026-12-15 Home polish, our own dropdown, Calendars

- Home: the button reads Edit (not Edit Home); the refresh button turns once when pressed (it dims instead for people who turned animations off); rows that open something lift on hover (soft wash and a firmer border), news headlines included.
- Search matches are marked with a warm marker color and dark text instead of the blue wash that vanished on a blue selection.
- Fonts: Rounded is gone (it drew the same letters as Default on most computers) and Humanist is added (Avenir Next on a Mac, Trebuchet MS on Windows). A saved Rounded choice falls back to Default.
- Dropdowns: every platform select is now `components/Select.tsx`, a rounded list drawn from our tokens, with the chosen item checked, group headings (model picker), arrow-key, Home/End, Enter, Escape and type-a-letter keys, and it opens upward near the bottom of the window. The list lives in the page body so dialogs and scroll boxes cannot cut it off. Switches, round checks, sliders and segmented choices were already ours; the select was the last platform control.
- Settings > Calendars: a new calendar is added with a color (it starts on one no other calendar has), add and delete are icon buttons (plus, trash), and "Calendar From a Link" is now "Connect a Calendar" with a Connect button and steps behind the "i".

- Usernames: sign-up asks for a username (3 to 20 of a-z, 0-9, _), sign-in takes email or username, a taken username is warned about on the field; backend, shared schema, Postgres unique index on lower(username), demo accounts and the dev admin (username `admin`) updated.
- Add buttons: Notes and To Do share one round "+" menu next to search (New Note or New To Do, New Folder with ordered suggestion chips), every folder row has its own "+", the in-folder "+ Note" and the paired buttons are gone. To Do files can now exist without a folder ("loose" files, `todos.loose`, `todos.createList` with no folder); Home and voice read them too.
- Dev admin sign-in fills an empty account with sample events, notes, folders and To Dos (`main/auth/adminDemo.ts`); it never touches an account that already has content.
- Chat scope: the system prompt has a Scope paragraph (Apollo data, news, weather, simple questions, voice; email only when connected; everything else is redirected to the closest thing Apollo can do) plus `systemPrompt.test.ts`.

- Bug pass after PR #56: one failed-sign-in budget per account (email and username), cleared by a reset; Postgres `getUser` returns the username; the To Do edit text is saved when its card closes; Forgot password only takes over an email; the admin seed does events last and also checks note folders; deleting a calendar never targets itself; a click on a Select list no longer reaches the parts around it; failed deletes, pins and moves in Notes and To Do show a message; usernames kept for Apollo (admin, root, support...) cannot be taken.
- To Do: a new file (New To Do in the "+" menu, or a folder's "+") is made at once as "Untitled", opens, and its title is selected so typing names it, like a note. The name box is gone.

- Second bug pass (reviews of PRs #46 to #57): password reset counts only wrong codes (a right one is checked twice without costing a guess, counted in one step); per-account lockout counters live apart from typed logins; the forgot-password mail is not waited for; the wake word's sensitivity is decided in one place (locked, paused on battery, setting); the smoke flag is ignored in an installed app; the admin shortcut only reaches demo accounts or a local server; a To Do folder named "To-dos" is no longer adopted as the list file; To Do search looks only through To Do and ignores answers for older text; OmniSearch ignores stale or failed searches; Notes drag cancel with Escape no longer opens the row; select-mode ticks follow their words; deleting several keeps Undo for the ones that went; the orb's thinking label opens toward the screen; Home ignores an old layout pick; linked calendars skip cancelled occurrences, survive a throwing reader, leave no events behind when removed mid-refresh and keep their events when a delete is rejected; Restore only acts on trashed notes; the "name 2" duplicate files that had been committed are untracked and ignored.

- To Do has its own Trash: a Trash button in the To Do footer opens the same pane as Notes, showing only deleted To Do files and folders. Restore and Delete forever act on one; Empty Trash only empties the To Do side. A file whose folder is still in the Trash comes back loose.

- Polish pass: Home and the weather card show a moon after dark (is_day from the forecast); the weather card has icons and "Feels like"; the Chat sidebar has the same search box and round "+" as Notes and To Do; a picked priority fills with its color instead of a loose dot; Settings folds use a turning chevron; Location drops "(optional)"; event time zones read "New York (GMT-5)"; list read-backs show round checks; a day's event list shows only times; pane footers put Trash at the left; relative times inside a minute read "now"; sensitivity reads 50%; backups and the action log use plain words; screens, dialogs and menus ease in (off with reduced motion).
- Bugs fixed in the same pass: reset codes cannot be checked against a wiped or replaced code; Home drops a widget pick once its save answers; a linked calendar's writes are one transaction and a failed add leaves nothing; the smoke flag is ignored everywhere in an installed app; a saved note with one box line is not drawn as a list.

- Re-review of the polish pass (code, security and design): Home's hourly weather is asked for in the home time zone (it came in GMT and was read as local, so it ran hours off; the demo data hid it); the ease-in animations use a backwards fill so nothing stays applied after them; a reset-code guess that straddles a new code is given back and never wipes the new code; the action log shows a denied action as "Not done" (it also covers failed and replaced ones); change events inside a transaction wait for its commit; the to-do tools mark their read-back cards as lists instead of the card guessing from the text; the shortcuts sheet has a name for screen readers. A separate security review of the branch found nothing new.

- Smoothness pass: windows open on the theme's page color and only once painted (Settings and sign-in flashed white; a window asked for twice before painting stays hidden until it paints); live views read once per burst of changes instead of once per change, one read at a time; no empty-state, "…" or "Set your location" flash while data loads, with soft placeholders holding Home's weather and news, and a "Couldn't load" with Refresh if the read fails; Home waits for the saved widget order; Notes and To Do folders and Settings folds slide open and shut; a to-do's tick shows at once and each tick settles on its own save; hover answers in 90 ms; toasts rise in; chat messages and cards rise into the thread (a finished reply keeps its key, so it is not redrawn); Settings tabs, the calendar day panel, Month/Week/List, opened notes and To Do panes fade in. Sidebar widths are not animated on purpose: that would re-lay the whole page every frame.

- Screenshot check before push: the Chat and note editor header lines and the word-count bar now meet the sidebar lines (one shared head and foot height); a long orb card stack fades out at its bottom edge instead of being cut off. Everything else in the 97 shots looked right.

- To Do: done to-dos sink below the open ones in every sort; a tick shows at once and the row slides down 0.6 s later (checked in the screenshot run: todo-ticked, todo-sunk). Docs brought up to date (no guest sign-in, demo accounts, To Do in Cmd+K) and README pictures retaken; the screenshot run moves the pointer out first so no hover is caught.

- Loading and stutter pass (2026-12-16): pages (Home, Notes, To Do, Calendar in every mode, Trash, Chat and its list) open on what they showed last while a fresh read runs, instead of starting empty each time; settings start from the last ones seen; all of it is forgotten on sign-out or a change of account. Notes no longer reads twice when the search text changes. The resting orb draws about 24 times a second instead of at every screen refresh. Checked and left: windows already open only once painted, the memory indexer's embedding is async, the To Do list measures rows only when it animates them, and the only backdrop blur is the small info tip.

- Feel details (2026-12-16): blur cross-fade for icons that change in place, with send and stop as one button; a check that swells once for a copied reply and for Back up, Export and Import; Cmd+K search opens with a 90 ms fade. Reasons for what was used and left out are in DECISIONS.md.

- Dev run: pressing Deny on the Accessibility prompt no longer stops `pnpm dev`; in development the button opens the Accessibility settings page instead of the prompt (2026-12-16).

- Permissions (2026-12-16): Accessibility shows the macOS prompt in every build again; its button is no longer marked with a cross before anything was answered, and turns green once access is on.

- Docs check (2026-12-17): setup, features and HUMAN_TODO brought in line with the app. Accounts are made on the sign-in screen (no guest), Accessibility is asked in onboarding, to-dos have only a due date, Notes has no Copy button, chat delete is a held press, password reset exists, and the calendar and connector paths name the current Settings tabs.

- Offline assistant (2026-12-28): Chat and voice answer without a key, an account or a connection, for free and on this computer: rules for everyday requests, then a model in Ollama (default qwen2.5:7b) when it runs. Eval on the 144 golden rows: rules 38.9%, qwen2.5 46.5%, both 59.7%. `pnpm eval` takes `EVAL_ENGINE=rules|ollama|offline`. "Next friday at noon" and "tomorrow at noon" now resolve to the right day in Quick Capture too.
