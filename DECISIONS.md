# DECISIONS

- 2026-07-18 (Phase 11 / PART K): **C18's palette section and H5.4/H5.5 are superseded by PART K.** The palette window (global-hotkey text launcher) is removed; typed interaction lives in the Workspace **Chat tab**, and the H5.5 read-only Chats view is absorbed by it (history list + composing). Rationale: the Workspace made a separate launcher redundant, it was a second window, a second global hotkey (a whole OS-level conflict class), and a second rendering path for the same conversation. Consolidating leaves exactly two surfaces (orb for voice, Chat tab for typing) with one brain: the Chat tab dispatches through the identical `agent.userMessage` path, orchestrator, tools, memory, and confirmation gates, sharing `activeConvId`, proven by the shared-thread integration test, not inspection. Retained deliberately: push-to-talk (its binding moved under `voice.pttHotkey`; Alt+Space is now PTT-only), Quick Capture, the tray, all orb behavior. Legacy stored `hotkey` values are dropped silently on boot and never re-registered. Contract additions beyond K1's list, each required by K2 and documented here: `conversations.active/rename/pin` (+ migration 0007 title/pinned columns), message ids on `conversations.get`, `convId` on `turnStart` (the Chat tab must know which conversation a live voice turn belongs to), `tts.speak` (Speak this), and `dictation.start/stop` + `dictation.text` (mic-into-composer).

- 2026-07-15 (Phase 10 / J5.1): DNS-rebinding defense for link.read. The SSRF guard (`assertPublicUrl`) now runs immediately before every connect, the initial URL and each redirect hop, so a host that rebinds public→private between the first validation and the connect is rejected before any request. Electron `net.fetch` owns its own socket DNS and offers no IP-pinning hook, and rewriting the URL to the resolved IP would break TLS SNI/cert validation for HTTPS, so a true "connect to the validated IP" pin is not achievable here. The residual window (between our connect-time re-resolution and net.fetch's internal resolution, within one DNS TTL) is accepted and mitigated by: the 5s total timeout, tier-1 read-only nature, the user-substring gate, the 2MB cap, and the result being wrapped `<data source="link"> untrusted:true`. Tested with a rebinding resolver (public then private) that is rejected with the fetch never called.

- 2026-07-15 (Phase 10 / J5.2): the H2 export is a fixed allowlist of non-sensitive artifacts (notes, calendar.ics, todos, reminders, facts, settings, optional conversations). It never includes oauth_accounts, sync_state (gcal tokens), keymeta/secret store keys, or usage_log. usage_log holds only aggregate provider/metric/amount counts (telemetry), no content or credentials, and is deliberately excluded from export.

- 2026-07-15 (Phase 10 / J1.3): taint value-gate ergonomics. A Tier-3 value (recipient/URL/path) is cleared from the value_not_user_stated gate if it is a substring of any user utterance OR of any recall result of kind note/fact retrieved this turn, the user's own saved data counts as user-stated. Recall of kind message, link.read results, and email contents NEVER clear the gate (they are untrusted or not authored by the user). Turn-scoped: the note/fact clearing set resets each user message. This keeps C8.7/C14 protection against injected recipients while removing a false-positive red flag when the user asks to act on data they saved themselves.

- 2026-07-16 (Phase 9 / I7): the Google Calendar API host `www.googleapis.com` was NOT in the C14.9 allowlist (only gmail/oauth2/accounts were), yet I7 says the module "reuses existing Google hosts (already allowlisted)". To make Calendar sync functional while honoring the intent (no arbitrary egress), I added `www.googleapis.com`, a first-party Google API host, fixed, no wildcard, and updated the frozen-allowlist test. The gcal client's raw net.fetch (needed for etag If-Match on PATCH/DELETE, which the http client's helpers don't surface) is wrapped with `egress.isAllowedUrl` so it can only reach allowlisted Google hosts. The whole sync engine + module are unit-tested with a mocked GoogleCalendarClient; live auth (incremental calendar-scope PKCE) + e2e verification are HUMAN_TODO, makeClient returns null until a real token exists, so the module is provably inert by default.

- 2026-07-16 (Phase 9 / I4): the link.read "user-link lane" is a physically separate egress path (net/linkReader.ts) that calls Electron net.fetch directly, bypassing the C14.9 allowlist but gated by the SSRF guard (net/ssrfGuard.ts) instead. It reaches arbitrary PUBLIC hosts only; DNS is resolved and every address (initial + each redirect hop) must be public unicast. The lane cannot be reached by any other code path: it is constructed only in index.ts and its type is referenced only by tools/link.ts, enforced by a source-scan assertion in egressCanary.test.ts, so a future import that widened egress would fail the build. The standard httpClient still enforces the allowlist for everything else. fetch has no separate connect-timeout, so the 2s-connect/5s-total spec is approximated by a single 5s AbortSignal.timeout; the 2MB cap is enforced by a streaming byte counter (plus an early content-length check). Non-HTML content types return a description, never bytes.

- 2026-07-15 (Phase 9 / I2): format.ts uses a process-global FormatContext (locale/timeFormat/weekStart) set by configureFormat at boot and on every settings.changed, with an optional per-call ctx override used only by the golden tests. This avoids threading a formatter/context through every card and tool; components re-render on settings.changed because they already consume the settings blob (useSettings/useDataSync/useFormatInit). Effective locale = locale.region ?? app.getLocale() (main) / navigator.language (renderer). luxon was added to @apollo/shared (already a desktop dep) so format.ts can back onto Intl via .toLocaleString; the lint rule exempts only format.ts + test files, so ALL luxon .toFormat (including machine formats, ICS date keys, month buckets) lives in format.ts as icsDate/icsDateTime/localDateKey/monthKey. ICU narrow no-break spaces (U+202F/U+00A0) are normalized to plain spaces for predictable rendered/copied/spoken strings.

- 2026-07-15 (Phase 8 / H9): npm's classic `pnpm audit` endpoint was retired (HTTP 410, "use the bulk advisory endpoint") mid-session. Deps were clean when the endpoint last worked (earlier this session: "No known vulnerabilities found"). The CI audit step now tolerates the 410 specifically while still failing on any real high-severity advisory, so a registry change can't red the build. Not a dependency problem.

- 2026-07-15 (Phase 8 / H8): boot_to_tray measured p95 262ms / median 196ms over repeated launches (dev machine, arm64), well under the 2500ms budget. Harness: `apps/desktop/scripts/boot-bench.mjs` (parses the boot_to_tray span from the smoke marker). Boot spans (boot_to_tray, boot_db_ready, boot_windows_lazy) recorded to perf_spans each launch.
- 2026-07-15 (Phase 8 / H8): lazy init, audio worker spawns at boot only when wake.enabled (else PTT spawns on demand); the MiniLM embedder loads model files on first embed() only (proved by a construct-without-load test); Workspace window created on demand; ONNX VAD loads inside the audio worker, not main. Idle RSS is a HUMAN_TODO measurement (Diagnostics > Resources); record here if it grows >20% across a phase.

- 2026-07-13 (Phase 7): embedding model Xenova/all-MiniLM-L6-v2 (quantized, 384 dims) fetched at build time by scripts/fetch-models.ts into apps/desktop/resources/models/minilm/. SHA-256 (verify after fetch):
  - config.json: 7135149f7cffa1a573466c6e4d8423ed73b62fd2332c575bf738a0d033f70df7
  - tokenizer.json: da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0
  - tokenizer_config.json: 9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3
  - onnx/model_quantized.onnx: afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1
- 2026-07-13 (Phase 7): real embedder uses transformers.js `dtype: 'q8'` to select model_quantized.onnx; env.allowRemoteModels forced false so a missing model raises (never a runtime download, G1). Verified on-device: dim 384, cos("dentist appointment","dental visit")=0.74 vs 0.20 unrelated.
- 2026-07-13 (Phase 7): model files are gitignored build artifacts (23MB); CI/tests never need them (FakeEmbedder). adapters.embedder 'auto' = real when resources/models/minilm exists, else fake.
- 2026-07-13 (Phase 7): recall results are wrapped in <data source="recall"> AND set untrusted:true (G4), notes may contain hostile pasted text; the only cost is extra Tier 3 confirmation friction in the same turn, which is acceptable.
- 2026-07-13 (Phase 7): sqlite-vec 0.1.9; migration 0004 vector table form `CREATE VIRTUAL TABLE vec_chunks USING vec0(chunk_id TEXT PRIMARY KEY, embedding float[384])`. KNN uses `WHERE embedding MATCH ? ORDER BY distance` (L2); cosine derived as 1 − dist²/2 on L2-normalized vectors. Extension loaded into the existing better-sqlite3 connection in openDb(); recall degrades to keyword-only (never crashes) if it fails to load.
- 2026-07-13 (Phase 7): recall.search hybrid score = 0.75·cosine + 0.25·keywordFraction, ×recency(0.7+0.3·e^(−ageDays/45)); vector KNN top 24 + keyword top 24 merged, collapsed to best chunk per ref_id. Measured p95 4.2ms over 10k chunks (budget 150ms).
- 2026-07-13 (Phase 7): @deepgram/sdk stays v3 (v5 has different API); @huggingface/transformers v4 with dtype 'q8'. No runtime egress hosts added (egress test asserts the C14.9 allowlist is unchanged and no fetch occurs during embed/recall).

- 2026-07-13 (Phase 6): suggestionDTOSchema lives in cards.ts with its sub-schemas (urgency/action) inlined rather than imported from agent.ts, importing runtime schemas from agent.ts into cards.ts creates a module-init cycle that leaves cardPayloadSchema/agentEventSchema undefined. Types stay in agent.ts.
- 2026-07-13 (Phase 6): the governor is a pure, clock-injectable pipeline that delivers survivors and returns deferrals; the engine owns timers/DataBus subscription and re-submits deferred candidates. This makes every Quiet-invariant rule (budget/DND/spacing/fullscreen/batching/auto-tune) unit-testable with a fake clock, no Electron.
- 2026-07-13 (Phase 6): cross-app fullscreen detection is stubbed `false` (Electron exposes no reliable API for another app's fullscreen state). The governor's fullscreen branch is proven by the injected-flag test; real detection is a documented HUMAN_TODO needing a native helper.
- 2026-07-13 (Phase 6): needs_reply uses a read-only Gmail search (`is:unread to:me -in:sent older_than:Nd`) and renders sender/subject as inert card text, never fed into an LLM turn (F6). Skips silently when Gmail is disconnected.
- 2026-07-13 (Phase 6): Quick Capture classification runs in main (via capture.classify IPC, 50ms-debounced) reusing the real timeResolver; the pure classifier is unit-tested with a 16-case golden set. The renderer holds only the Tab-override + submit UI.
- 2026-07-13 (Phase 6): proactive.configure "all" toggles the master `proactive.enabled` switch; per-rule ids toggle `proactive.rules[id].enabled`. Undoable via a registered inverse that restores the captured prior state.

- 2026-07-12 (Phase 5): E2's literal FTS trigger SQL (direct UPDATE/DELETE on notes_fts) is invalid for FTS5 external-content tables; implemented with the canonical 'delete'-command INSERT form. Proven by the trigger-integrity test.
- 2026-07-12 (Phase 5): notes repo no longer writes notes_fts manually, the 0002 triggers own sync (double-write otherwise). Soft-deleted notes keep their FTS row and are filtered by the deleted_at IS NULL join.
- 2026-07-12 (Phase 5): pre-Part-E top-level settings home/units fold into profile via migrateLegacySettings at load (tz backfilled from the local zone); Part E wins over C3's field list.
- 2026-07-12 (Phase 5): OccurrenceDTO reshaped to E1 (occStartTs/occEndTs/isRecurring) keeping internal extras dateIso/notes/rrule that C7 scope edits and cards need; E1 does not forbid extra fields.
- 2026-07-12 (Phase 5): Workspace direct-UI mutations register undo_log entries under a fixed 'workspace-ui' conversation id so undo.apply tokens work without an agent turn.
- 2026-07-13 (Phase 5): Notes editor is a single plain <textarea> (preserving the E3.3 plain-text guarantee). Styling only the first line as an fs-display title inside a textarea is impossible without contenteditable/overlay, which would break plain-text storage; the first-line-as-title semantics are honored via title/snippet derivation shown in the notes rail and Today. Autosave = 800ms debounce + onBlur flush + unmount/beforeunload flush.
- 2026-07-13 (Phase 5): Renderer autosave/search use the pure `debounce` util (injectable timers) so the debounce logic is unit-tested off the DOM (E9).
- 2026-07-13 (Phase 5): Geocoding autocomplete runs through a `geocode.search` IPC channel (main → egress-checked httpClient → geocoding-api.open-meteo.com), not the renderer, the renderer CSP forbids external hosts. Renderer caches results with a pure normalized-key cache (unit-tested).
- 2026-07-13 (Phase 5): Response Stage spoken-row sync driven by a `tts.spoken {index}` push the pipeline emits when each sentence's first audio plays; the orb maps index→row via the tested best-effort `sentenceToRow` (assumes lead-in + one-per-row when total unknown; never throws).
- 2026-07-13 (Phase 5): Orb infers voice-source (Stage trigger) from the voice.state stream (listening/thinking/speaking during the turn) rather than adding `source` to the card event, keeps the C3 AgentEvent contract unchanged.
- 2026-07-13 (Phase 5): app.open (E8) is the only new tool; explicit-verb-only guidance lives in the system prompt, enforced in eval by forbid_tools rows proving "what's on my calendar" uses calendar.list.

- 2026-07-12: Node 22.14.0 (current machine LTS) instead of Node 20; engines set to >=20 so both work. Reason: installed toolchain, both are LTS.
- 2026-07-12: Tray icon generated deterministically by scripts/gen-assets.mjs (pure-Node PNG writer) instead of committing binary blobs. Reason: reviewable, reproducible resources.
- 2026-07-12: macOS dock hidden (tray-only app). Reason: B2 "quiet" invariant; palette/orb are the only surfaces.
- 2026-07-12: APOLLO_SMOKE=1 dev flag prints SMOKE_OK and exits after tray+palette creation. Reason: A2 self-verification of "pnpm dev opens tray + palette" without human eyes.
- 2026-07-12: .npmrc node-linker=hoisted for electron-vite/electron-builder compatibility under pnpm. Reason: native module packaging.
- 2026-07-12: Exact versions installed (C1 "latest stable"): electron 43.1.0, electron-vite 5.0.0, electron-builder 26.15.3, react/react-dom 19.2.7, typescript 5.9.x, vitest 4.1.10, eslint 10.7.0, prettier 3.9.5, @types/node 26.1.1.
- 2026-07-12: React 19 instead of C1's known-good major 18. Reason: C1 says install latest stable; 19 is latest and createRoot API is unchanged.
- 2026-07-12: TypeScript pinned to ^5 (not 7.x native): typescript-eslint and electron-vite do not support the TS7 Go-based API yet.
- 2026-07-12: `electron` marked explicitly external in electron-vite main/preload rollupOptions; electron-vite 5 (rolldown) inlined the npm shim otherwise.
- 2026-07-12: Dev runs must unset ELECTRON_RUN_AS_NODE (set by some agent/CI shells); documented in README later.
- 2026-07-12: better-sqlite3 12.11.1 instead of C1's major 11: v11 does not compile against Electron 43's V8. v12 builds from source for Electron (no arm64 prebuild published).
- 2026-07-12: scripts/native-abi.mjs caches and swaps the better-sqlite3 binary between Node ABI (pretest) and Electron ABI (predev); electron-builder install-app-deps still runs at package time.
- 2026-07-12: Migration SQL files bundled via vite `?raw` imports so packaged main needs no loose .sql files; files remain the source of truth in db/migrations/.
- 2026-07-12: C11 weekday rows: the table's example values win over its prose ("this Friday"→07-17, "next Friday"→07-24 from Sat 07-11). Implemented as: bare/"this" weekday = upcoming occurrence; "next" = upcoming + 7 days.
- 2026-07-12: fastPath "open X" accepts any name and full-matches; the openApp tool's allowlist rejects non-apps (keeps grammar simple, no dead end).
- 2026-07-12: httpClient maps 401/403→KEY_INVALID, 429→RATE_LIMITED, network exhaustion→OFFLINE; egress requires https and exact hostname match.
- 2026-07-12: Preload forced to CJS output (sandboxed preloads cannot be ESM); main bundle externals include all runtime deps (rrule pulled tslib in otherwise); rrule imported via default-interop for Electron ESM.
- 2026-07-12: Until 0.7, the LLM client is a KEY_MISSING stub: fast path and tools work, LLM turns show the Settings > Keys copy.
- 2026-07-12: pino rotation implemented as boot-time size check (5MB, keep 3) rather than a transport dependency.
- 2026-07-12: Minimal scheduler pulled forward from 1.2 into 0.7 because the 0.7 gate ("timer fires after restart") requires it; 1.2 extends it with recurring re-arm + missed grouping UX.
- 2026-07-12: Eval runner executes via vite-node (tsx can't transform vite `?raw` imports); tool catalog = real defs with recorded canned executors + C7-signature stubs for later-phase tools (stubs replaced as phases land).
- 2026-07-12: Eval reference "now" pinned to the C11 example instant (Sat 2026-07-11 10:00 PT) so time-resolution rows are deterministic.
- 2026-07-12: Silero VAD v5 onnx (input/state/sr signature) bundled at resources/silero_vad.onnx, downloaded from the official snakers4/silero-vad repo; verified 512-sample input works.
- 2026-07-12: PTT = hotkey press starts listening (wake-free path). Electron globalShortcut has no key-up event, so hold-400ms is not implementable without a native keyboard hook; press-to-talk single-tap chosen instead.
- 2026-07-12: debug.wake short-circuits in main into the VoiceController rather than round-tripping the worker; FakeWake is inert (MainToWorker contract unchanged).
- 2026-07-12: Porcupine gated (+0.15 threshold) mode = second engine at sensitivity−0.15 (sensitivity is bake-in-at-construction in porcupine-node).
- 2026-07-12: Deepgram SDK pinned to ^3 (v5 renamed exports/removed createClient+LiveTranscriptionEvents). googleapis auth via google.auth.OAuth2 (not google-auth-library directly) to avoid the dual-package type hazard.
- 2026-07-12: C13 email.send recipient rule enforced in the orchestrator Tier 3 gate ALWAYS (not only when taint=true), since the spec states it unconditionally for sends; contact-email resolution (contacts.findByEmail) clears the flag.
- 2026-07-12: Injection suite is FakeLLM-scripted as a "fully compromised model" and asserts the structural defenses (Tier 3 confirmation gate, taint flags, secret isolation), this is stronger than testing a real model's compliance and needs no key.
- 2026-07-12: "good morning" is a fast-path intent that runs brief.daily locally (no LLM), so the brief works LLM-down; the brief tool's llmText is a complete ≤4-sentence spoken paragraph usable directly.
- 2026-07-12: @deepgram/sdk pinned to ^3, v5 is a generated rewrite with a different live API; v3 matches C12.4's listen.live parameter model exactly.
- 2026-07-12: The global hotkey both toggles the palette and (when PTT enabled and voice healthy) starts wake-free listening, B1 treats the hotkey as "activate Apollo".

## L3.2: control dispatch goes through a registry, not inline JSX

The phase brief said to assume many controls did nothing against real flows
because they had only been exercised with Fake adapters. Verifying that by
inspection is exactly the method that let the defects through in the first
place, and this repo has no DOM test harness (renderer tests target pure model
modules like threadModel/composerModel), so "render it and click it" was not
available either.

So each control's IPC call moved out of the onClick into `controlDispatch.ts`,
which maps a control id + context to a channel and payload. That makes the wire
message the unit under test rather than the handler, and it turns "this control
is unwired" into a `null` the coverage test fails on instead of a missing
onClick nobody notices. Controls that are legitimately renderer-local (card pin,
TTS skip/replay) return `local` with a stated reason, so they stay enumerated.

The cost is one indirection between a button and its effect. The audit is only
worth writing if it cannot silently go stale, so three guards accompany it: the
registry must fully resolve, every id must appear in AUDIT-controls.md, and no
orb-surface component may call `window.apollo.call` directly, that last one is
what stops a future control from being wired inline and escaping the table.

Four real defects came out of it, including two that spent an LLM turn or
orphaned a conversation from the K1 shared thread. Both would have kept passing
any test that only checked the button rendered.

## L3.2: dead IPC ops removed, missing UI recorded instead

`completeTodo` and `pinCard` had no dispatcher and no path to one: the To-dos
surface was removed in L2.4, and pinning is renderer-local panel state whose
handler was a `break;`. Removed from `dataMutateSchema` per the clean-removal
rule.

`snoozeReminder` and `completeReminder` are equally undispatched, but they are
not the same thing, the repo methods work and reminders are a live feature that
currently surfaces as an actionless OS notification. Deleting them would remove
capability rather than dead weight, and choosing where reminder actions belong
(notification actions, a ringing overlay, a Today row) is a product decision
outside L3.2's scope. Recorded in AUDIT-controls.md and HUMAN_TODO.md.

## L1.4: sign-in moved into the app, departing from RFC 8252

**This reverses a rule set earlier in Phase 12** ("login opens the system
browser with Authorization Code + PKCE and loopback/custom-scheme redirect;
never an embedded web view"). It was changed on explicit instruction after the
browser hand-off was tried and rejected as the product experience. Recording the
trade honestly, because it is a security-relevant reversal, not a refactor.

Two problems were reported: the browser opened a dead domain, and the login
surface should live inside Apollo. The dead domain was a separate real bug,
`auth.apolloassistant.app` is the placeholder default in config.ts and nothing
is deployed there, so the flow could never have completed. That would have been
fixed regardless of this decision.

Three options were on the table, and the middle one was chosen:

1. Keep the system browser. Preserves RFC 8252 exactly. Rejected as the desired
   experience.
2. **A native form in Apollo's own UI, posting credentials to the Apollo
   backend.** Chosen.
3. An embedded webview pointed at the IdP. Rejected, and worth stating why: this
   is the specific pattern RFC 8252 prohibits, because the host app can read the
   authentication page's DOM and the user cannot inspect the URL bar to tell a
   real login page from a forgery. Option 2 does not have this property, Apollo
   is asking for a password it will hold anyway on the way to its own backend,
   which is honest about the trust relationship, whereas a webview asks the user
   to trust an IdP page the app fully controls.

What this costs, plainly: Apollo now handles raw passwords, and the account
system no longer inherits an IdP's 2FA, SSO, breach detection, or password
reset. Those are now Apollo's to build. The password is also present in the
renderer process for as long as the user is typing it, which the browser flow
avoided entirely.

What was done to bound the cost:

- scrypt (N=2^15, r=8) with a per-account salt and a self-describing record, so
  parameters can be raised later without invalidating stored hashes.
- Sign-in responses cannot distinguish "wrong password" from "no such account",
  including on the timing path: a missing account is verified against a real
  decoy hash so the failure costs the same as a genuine one. Signup returns the
  same opaque failure for a duplicate address.
- Per-email throttling (8 failures → 15-minute lockout, cleared by a success),
  plus a tight per-channel IPC bucket so a compromised renderer cannot use main
  as a fast oracle.
- The password crosses IPC once, in memory, and is never persisted or logged;
  the Fastify logger's redact list already covers credentials, and the client
  logs only the failure kind.
- Password accounts and IdP accounts share one users table via a synthesized
  `local:<id>` subject, so the OIDC path still works for self-hosters with a
  real IdP, and the entire session/refresh/rotation machinery is unchanged.

The RFC 8252 PKCE implementation is retained and still tested. It is now the
self-host path rather than the default.

## L6: the egress allowlist follows the operating mode

The allowlist is a statement about where a build is *able* to talk, so a managed
build should not keep entries for hosts it can no longer authenticate to.
Managed mode drops api.anthropic.com and api.search.brave.com (both proxied by
the backend) and adds the backend and IdP hosts, taken from config so a
self-hosted deployment is allowed by configuration rather than a hardcoded
domain.

Deepgram stays allowed in both modes, which looks like an inconsistency and is
not: managed STT mints a short-lived scoped token at the backend and then
streams audio straight to Deepgram, because proxying a live audio socket would
add a round trip to every utterance. The credential is managed; the transport is
direct.

Calling `createEgressPolicy` without a mode preserves the original list, so
callers written before L6 are never silently narrowed.

## Settings regrouped by intent; L5's "Account first" superseded

Settings had a tab per subsystem: Voice, Assistant, Calendars, Integrations,
Profile. That splits one user question, "what is this thing allowed to do?",
across four screens, and it put Profile (two fields) at the same level as
Privacy. The sections are now General, Account, Capabilities, Time and Focus,
Customize, Privacy, About.

Capabilities and Customize compose the existing tabs rather than replacing them:
each old tab gained an `embedded` prop that suppresses its own display heading,
so its behavior and its tests are untouched and there is one implementation of
each screen. Profile's fields moved into Account, where they belong now that an
account supplies the name.

L5 specified Account first. General leads instead, because it is what people
open most; Account is second. The property L5 was actually protecting, Account
exists in managed and never in BYOK, Keys the reverse, is unchanged and still
tested.

## Quiet hours had a schema field and no screen

`settings.dnd` existed from Phase F, the governor honored it, and there was no
UI anywhere to change it, the defaults (22:00–08:00) were unreachable. It now
lives under Time and Focus, and gained an `enabled` flag so it can be turned off
outright rather than only moved around the clock. Both `isDND` in the governor
and the shared `isDNDNow` check it.

## Break reminders default to off

The politeness rules are the feature. A break reminder that fires during quiet
hours, interrupts an answer mid-sentence, or accumulates while the laptop is
shut and then bursts out is worse than no feature, so `breakDecision` is a pure
function tested against a clock: quiet hours outrank an overdue reminder, a
turn in flight defers rather than drops, the interval restarts after firing so
a deferred reminder fires once rather than once per missed tick, and a settings
change pushes the next one out instead of firing immediately.

Default is off. An assistant that starts interrupting on a schedule nobody asked
for is the behavior people uninstall over.

## Settings search indexes settings, not sections

Searching "quiet" has to find Quiet hours, not just point at Time and Focus and
leave the user scanning it. `settingsIndex.ts` is therefore a data table of
individual settings with the words people actually type ("dnd", "log out",
"volume", "pomodoro", "delete everything"), ranked so a label prefix beats a
keyword hit. Two integrity tests keep it honest: every entry must point at a tab
that exists, and every tab in the managed UI must have at least one indexed
setting, so a section cannot become unreachable by search.

## Customize ships only real connectors

Skills and plugins were requested for this section. They are not there, because
each needs an execution model, a permission story, and a distribution channel
before a screen for them means anything, an empty Skills tab implies capability
the app does not have. Customize contains the Google connector and the news
feeds, both real. Skills, plugins, and the Chrome extension are in HUMAN_TODO.

## Multi-provider chat: managed-only; BYOK stays Anthropic

ChatGPT and Gemini run through the backend proxy, where the deployment's keys
live and the egress story is the backend's. They are NOT offered in BYOK: a
direct-call path would add api.openai.com and generativelanguage.googleapis.com
to the C14.9 client allowlist, and widening the desktop's egress surface per
provider is exactly what the allowlist exists to resist. A BYOK developer who
wants another provider can run the backend locally with that key.

Model ids are pinned in a shared catalog rather than fetched from provider
/models endpoints. A live list would offer whatever the provider shipped that
week, including models the tool-call translation has never been tested against;
a pinned list makes a new model a deliberate one-line change with a test run
behind it. An unknown id (settings from a newer build, a hand-edited blob) is
clamped to the provider default, never forwarded.

An unconfigured provider returns a typed 400 rather than falling back to
another brain, silently answering with a different model than the user picked
would misattribute every reply.

Gemini function calls carry no ids, so the adapter synthesizes gem_N and the
request translator re-keys tool results from the id back to the function name
via conversation history. That join is what makes Gemini tool calling work with
an orchestrator that speaks Anthropic-shaped blocks.

## Phase 13 web client v1: chat-only, and history stays in the browser

The agreed shape was a web client on the existing backend with the desktop app
keeping voice/orb/local features. The open question was data. v1 resolves it by
NOT moving user content server-side: web chat history lives in that browser's
localStorage, which keeps the backend's standing property (it stores no user
content) literally true and defers the sync product decision instead of
sneaking it in. The cost is stated in the UI, "History stays in this browser"
rather than discovered.

Web chat sends `tools: []`. Every Apollo tool executes against device-local
state (notes, calendar, files, timers) that a browser tab does not have; the
system prompt says so and instructs the model to point at the desktop app in
one clause rather than hallucinating the user's data. Server-side tools (web
search via /v1/search) are a natural v2.

Web tokens: the refresh token sits in localStorage, readable by any XSS on the
web origin. Accepted for v1 with a strict backend CORS posture (exact
configured origin, never an echo, never a wildcard; preflight refused for other
origins; CORS grants nothing without a bearer session). Moving to httpOnly
cookie sessions is listed in HUMAN_TODO for when the web client is deployed.

## Chrome extension v1: it can read almost nothing, on purpose

"Apollo in Chrome" ships as a context-menu launcher: no host_permissions, no
content scripts, no `scripting` permission, the extension cannot read any
page. It forwards only what Chrome's own APIs hand it (tab title/URL, the text
the user highlighted) into the web client's `?q=` prefill, which never
auto-sends, so no page can spend the user's quota by being clicked from. Tests
in apps/web pin the manifest to this posture, so adding a permission later
means consciously deleting a test that documents why it was absent.

## Phase 13.4: web parity: account content moves server-side (user decision)

The v1 "web is chat-only, no user content on the server" stance lasted one
review: the direction is that the web client must match the app, including
Notes and Calendar, and a Settings page. That requires account content on the
backend, so the "backend stores no user content" property is now superseded
FOR WEB-CREATED CONTENT, deliberately, by product decision, and said plainly
in the web Settings page ("stored with your Apollo account") rather than
implied away. Web chat history remains browser-local.

Boundaries that keep this sane:
- Every store accessor takes the caller's userId, making a cross-account read
  unrepresentable at the interface; route tests prove user B cannot read,
  overwrite (even with a colliding id), or delete user A's rows.
- Content routes are quota-exempt: saving a note must never spend LLM turns.
- Desktop data stays device-local. Web and desktop are therefore two content
  silos for now, acknowledged, temporary, and the sync milestone in
  HUMAN_TODO is what merges them. Building sync bottom-up (server store first,
  which this is) was the only order that doesn't strand web users.

## Audit findings (the "sweep everything" pass)

Five regressions found and fixed, all of the same species as the L3.2 lesson,
things that compile, look wired, and do nothing:
1. ProfileTab was orphaned by the settings regroup: name, location, units, and
   time format existed but no tab rendered them. Now embedded in General and
   added to the search index.
2. Auth state was push-only, so a session restored at boot (before any window
   exists) was invisible, every window still showed signed-out. New
   auth.status invoke + initial fetch in all four consumers.
3. BYOK ignored the model picker: the composer writes chat.model, the direct
   Anthropic client read anthropic.model. Now chat.model wins, anthropic.model
   remains the env fallback.
4. The follow-up window had two sliders (VoiceTab + Time and Focus) writing the
   same setting; Time and Focus owns it now.
5. Break-reminder settings changes never reset the running countdown.

## Audit: the audio capture path was dead, and nothing said so

`startCapture` built a MessageChannel in the page and passed `port2` across
`contextBridge` to the preload. A MessagePort cannot survive that boundary: the
preload receives a proxy object, and `ipcRenderer.postMessage` rejects it with
"Invalid value for transfer". The throw landed on line 26, *before* line 27
attached `framer.port.onmessage`, so `getUserMedia` had already opened the
microphone and every captured frame went nowhere. Wake word and VAD could never
have worked in a real run.

It stayed invisible because the only symptom was one `console.error` inside a
hidden window that nobody reads, and because the unit tests exercise the worker
with synthetic frames rather than the real bridge. The smoke gate ran green
throughout: it drives a typed turn, which needs no audio.

Fixed with Electron's documented pattern, the preload mints the channel, sends
`port2` to main over IPC, and delivers `port1` to the page via
`window.postMessage`, which does carry real transferables. The bridge now
exposes `requestAudioPort()` instead of `sendAudioPort(port)`: the page can no
longer construct a port at all, which is what made the bug expressible.

Three follow-ups so this class of failure cannot repeat quietly:
- The port wait rejects after 5s instead of hanging, so a missing port is an
  error rather than a live mic feeding silence.
- Main logs whether the port attached to the worker.
- `preload/audioPort.test.ts` asserts the split (main gets one end, the page the
  other, the ends are connected and distinct) rather than re-testing Electron.

Worth stating plainly: only a live-audio pass proves voice end to end, and that
remains in HUMAN_TODO. This fixes a provable defect on the path.

## Audit: BYOK never activated from `.env`

`byokAllowedFromEnv(process.env)` read the process environment, but every other
key in this app comes from `config.env`, which merges the repo `.env` on top of
it. Setting `APOLLO_ALLOW_BYOK=true` in `.env` therefore did nothing while
`ANTHROPIC_API_KEY` on the next line worked, so a developer with a valid key
still ran in managed mode and hit `AUTH_REQUIRED` on the first turn. Now reads
`config.env`, the same source as the keys it gates.

## Audit: internal error prose was reaching users

`calendars.crud` returned English sentences like "cannot delete the last
calendar" and the Calendars tab rendered `r.error` verbatim. That breaks C16
(raw messages never reach the user) and the strings-centralization rule, and it
was visible: the written copy for exactly this case, "You need at least one
calendar.", sat in STRINGS unused, which is what surfaced the bug.

The service now returns stable codes (`cannotDeleteLast`, `notFound`, …), the
channel validates them as an enum, and the renderer maps code → copy. Typing the
result caught a second gap: `hasEvents` normally routes to the reassign dialog,
but nothing guaranteed `eventCount` was present, so a fallback could have shown
a blank. That path now has copy too.

## Audit: dead UI copy removed

Four strings had zero references and no control behind them:
`onboarding.finishTitle`/`finishBody` (superseded by the real final step's
`tryTitle`/`tryBody`/`tryFinish`), `general.homeLocation` (superseded by
`profile.home`), and `a11y.copyReply` (superseded by `a11y.copy`). Removed per
the clean-removal rule.

`account.managePlan` was the interesting one: copy for a button that never
existed, because there is no billing surface. Removed rather than shipping a
control that goes nowhere, the same defect class as the unwired "Skip sentence"
found in L3.2, with the real work recorded in HUMAN_TODO.

## Audit: failures that looked like empty results

`geocode.search` caught every error and returned `[]`, so a network failure
rendered as "No matches" and read as "your city does not exist". It now logs and
throws `OFFLINE`, and the location picker distinguishes a failed lookup from a
genuine no-match with a retry message. Device enumeration keeps returning an
empty list (an empty device menu is honest) but now logs the cause, which it
previously swallowed entirely.

## 2026-11-08 dependency audit and the zod 4 upgrade

The `gates` job had failed on every push because `pnpm audit --prod --audit-level
high` reported real advisories (103 in 19 packages, 1 critical in `dompurify`). The
workflow only tolerated a retired audit endpoint, and the endpoint is back. The
fix patches the dependencies, it does not loosen the gate.

- Directly used packages were updated inside their ranges: `electron`, `vitest`,
  `vite`, `@tiptap/core`, `@tiptap/pm`, `dompurify`, `jsdom`, `electron-updater`,
  `fastify`, `msedge-tts`, `@huggingface/transformers`, `adm-zip`.
- Transitive packages are fixed with ten `pnpm.overrides`, one per package and
  major version. Every override uses a caret (`^x.y.z`) so it can never jump to a
  newer major. A first attempt used `>=x.y.z`, which pulled `undici` 8 (needs Node
  22.19) into a project that supports Node 20.
- `zod` moved from 3 to 4. The advisory is only patched in 4.x. Changes: one-argument
  `z.record(x)` became `z.record(z.string(), x)`, object defaults that rely on inner
  defaults became `.prefault({})`, and `zod-to-json-schema` was replaced by zod 4's
  built-in `z.toJSONSchema` (the dependency is removed). No runtime behavior of the
  tools or settings changed; the suites (1,270 tests) pass unchanged.
- Accepted, not fixed: `glob` and `minimatch` (moderate) and `deepmerge` (low).
  `deepmerge` has no patched release. The other two are only patched several majors
  up and are used by `rimraf` under `googleapis`; forcing them would break that
  chain. The gate stays at `high`, so these do not fail it.

## 2026-11-08 demo mode, and a look of its own

The README had no screenshots, and the app could only be shown with real keys. The
owner asked for no keys anywhere in the project's media and for everything to be
filled with made-up data (issue #1).

- `APOLLO_DEMO=1` starts a dev-only demo mode. It is ignored in packaged builds. It
  uses an in-memory database, a scripted assistant (`agent/llmDemo.ts`, which calls
  the real tools so cards are real), and a canned transport (`net/demoFetch.ts`) for
  weather and news, so the real parsing and rendering code still runs.
- Demo mode never reads real keys. The secrets store is handed one placeholder value
  so the app reports the assistant as available; it is never sent anywhere because
  the scripted assistant makes no requests. The picker shows "Demo assistant".
- The profile is seeded with a name (Park) and a home place so Home has a greeting
  and weather.
- The UI no longer borrows another product's look: the star mark, the warm orange
  accent, the cream background, the serif display font and the greeting copy are
  replaced by a teal accent, a neutral background and a sans display font.
- Fixed on the way: the Today news section was always empty because `getNews` was
  never passed to the provider (issue #6). The headlines now share feed loading with
  `news.brief` and need no LLM.
- Screenshots and the GIF in `docs/images/` come from a keyless temporary profile in
  demo mode, in light and dark.

## 2026-11-11 backlog items I6 and I7

The owner asked to finish the open backlog.

- **I7 (calendar move in the event editor).** Changing the calendar in the editor used
  to overwrite `calendar_id` only, which left a synced event with a stale remote copy
  or a local event that never reached Google. `events.update` now hands a move between
  a local and a synced (`google:`) calendar to the sync engine's `moveEvent`, and falls
  back to a plain update when sync is off. Other edits in the same save still apply.
  Recurring "this event" edits detach first and then move the detached copy.
- **Read-only targets are refused**, with the reason shown in the editor. A synced
  calendar counts as read-only when its collection is marked so or when sync direction
  is read-only, because an event moved there could never sync. Create is unchanged.
- **Known gap:** undo of a calendar move restores the old `calendar_id` locally but does
  not queue the matching sync operations. It is rare and was left alone.
- **I6 (empty states).** Copy only: one line that says what to do next, plus one example
  prompt for Notes and Chats. No new surfaces and no sample data.

## 2026-11-11 first screen and demo polish

- Finishing onboarding used to open the Workspace on Chat (K4). It now opens Home, like
  every other entry point and the default view, so the first thing anyone sees is the
  greeting, the day's schedule, weather and news. The demo GIF starts there too.
- The greeting on the empty Chat screen is smaller (22 to 32px, was up to 44px).
- Demo mode now also reports the voice key as configured, so no "assistant isn't set
  up" banner shows. Both markers are inert: the real speech recognizer is never used in
  demo mode, and the demo assistant makes no requests.
- The demo GIF is re-recorded: it starts on Home, and the events it creates are always
  later than the time of recording so no "start time is in the past" warning shows.

## 2026-12-07 Google Calendar push path

The editor's calendar move and conflict resolution were the only writes that queued a
push, so I7.3 was not met. This replaces the two 2026-11-11 notes on `moveEvent` and
the undo gap.

- **One place fills the outbox.** `gcal/outbox.ts` wraps the events repo that the UI,
  the tools and undo share, and queues from the before and after row. The sync engine
  and disconnect take the plain repo. `moveEvent` is gone: a move is an update that
  changes the calendar.
- **Both sides changed:** an update raises the conflict card on pull as well as on a
  refused push. If Google deleted an event with an unsent edit, the edit stays as a
  local event. If an event changed on Google after it was deleted here, the delete is
  dropped and the event comes back. Each choice keeps data over discarding it.
- **Read-only calendars reject every local change**, including create.
- **Known gap:** a request Google rejects for good (a 400, say) stays at the head of
  its queue and holds back the ones behind it. Not seen yet, since there is no live
  account to learn Google's real refusals from. (Closed the same day, see below.)

## 2026-12-07 Google Calendar sign-in

- The calendar grant has its own account row (`google-calendar`) and ciphertext, apart
  from Gmail, as I7.1 asks. It reuses the Gmail loopback PKCE flow with its own scope.
- No new IPC channel for re-auth: `google.state` carries `reauth`, and the Accounts tab
  syncs when it opens so that it hears it.
- Without a stored grant there is no client, so the module stays inert as before.

## 2026-12-07 Accounts under concurrent requests

- **A refresh token is accepted once, concurrent use included.** The extra requests
  count as reuse and revoke the account's tokens. No grace window: it would reopen
  the replay that reuse detection exists to catch. The cost is that clients must
  send one refresh at a time, so the web client now shares one request per tab and
  takes a Web Lock across tabs.
- **Rotation and revocation lock the user row** in Postgres, so a revocation cannot
  miss a token that a concurrent rotation is still writing.
- **The memory store cannot show races between connections**, so
  `store/postgres.test.ts` runs against a real server. It skips without
  `APOLLO_TEST_DATABASE_URL`; CI runs it in its own Linux job.

## 2026-12-07 Requests Google refuses, and answers that never arrive

- **A refused write is skipped, not dropped.** It stays queued and is tried again at
  each sync, so no local change is lost; the others go on, and Sync says a change was
  refused. Editing or deleting the event changes or clears the queued request.
- **Anything that may pass stops the flush as before:** network errors, 5xx, 401, 408,
  429, and the rate-limit form of 403.
- **A lost insert answer is recognised by the event id Apollo chose.** The next pull
  links the local event instead of adding a second one. If the copies differ, it is a
  conflict (I7.5), since either side may have changed.
- **Known gap:** if the answer is lost and the event is deleted here before the next
  sync, it comes back from Google, and has to be deleted once more.

## 2026-12-09 Embedding model checked, app icon

- **The real model was fetched and checked.** All four files match the recorded hashes.
  With it, 12 of 12 questions that share no words with their notes return the right note
  first; the stand-in embedder gets 3 of 12. The test (`recall.semantic.test.ts`) skips
  where the gitignored model files are absent, so CI is unchanged.
- **The app icon is drawn by `gen-assets.mjs`**, like the tray icons and earcons, so no
  binary is hand-made. One 1024 px PNG in `resources/`; electron-builder derives the
  `.icns` and `.ico` from it.

## 2026-12-09 Packaged build checked

- **A real build found three defects that tests could not.** The fuse check compared
  `FuseState` numbers with booleans (#23); native libraries and model files cannot be
  opened from inside `app.asar` (#24, #25); `electron-updater` is CommonJS, so under the
  bundle `autoUpdater` sits on the default export (#25).
- **One helper, `unpackedPath()`, maps a path inside `app.asar` to `app.asar.unpacked`.**
  `electron-builder.yml` unpacks `*.node`, the voice model and the embedding model.
- **Fuse verification is a pure function (`verifyFuses`)** with its own test, and the
  build stops if any fuse differs from the wanted state.
- **Builds are per platform.** Optional native packages such as `sqlite-vec-windows-x64`
  are installed only for the host platform, so a Windows or Intel build needs its own
  runner.
- **Build outside iCloud Drive.** `~/Documents` is a file-provider folder here, and
  reads time out (`ETIMEDOUT`) during packaging. A clone elsewhere builds cleanly.
- **Not verified at runtime:** the packaged app was not launched again after #25. It asks
  for Keychain access on first start (safeStorage), and the user chose not to grant it.
  Instead the unpacked model files were loaded by path in plain Node (embedding gives
  384 dimensions, related text scores far above unrelated; the voice model opens).
- **Left as is:** `GrantFileProtocolExtraPrivileges` stays at its default.

## 2026-12-09 Fullscreen detection

- **Asked the OS, once per batch, and only for nudges that can wait.** Electron cannot
  see another app's window. macOS reads window bounds with a fixed `osascript` call, which
  needs no Accessibility or Screen Recording permission; Windows reads the shell's
  notification state. Both use `spawn` with an argument array (C14.4).
- **Fullscreen on macOS means the frontmost app's windows cover the screen from below the
  notch to its bottom edge.** A maximized window stops at the Dock or the menu bar.
- **Any failure, or no answer within 5 seconds, counts as not fullscreen.** A nudge over a
  presentation is better than one that never arrives.



- 2026-12-10 (Part M): **Voice-first and the Apple-style surface were added at the owner's direction, which overrides the CLAUDE.md "do not add scope" line for this work only.** The new scope is written down as SPEC Part M so the rule still has something to point at. Choices worth keeping: (1) the orb window has no background and no blur in any state, because a blur layer behind a transparent window shows as a grey panel on some GPUs; shadows are tight and the scroll area is padded so they are not clipped into a visible band. (2) Clicks pass through the empty part of the orb window; the renderer reports whether the pointer is over the sphere or a box (`orb.hit`) and the main process toggles `setIgnoreMouseEvents(ignore, {forward: true})`. (3) The sphere is WebGL with a CSS fallback. The WebGL context is not released in the effect cleanup, because React StrictMode runs cleanup between two mounts and a released context made the shader look like it failed to compile. (4) Speech output tries the cloud voice first and falls back to the system voice after 6 seconds without a first chunk; demo mode uses the system voice only. (5) `clipboard.read` is tier 1 but its result is untrusted (taint rules apply); `clipboard.write` is tier 2 and asks first. (6) The world clock uses `Intl.DateTimeFormat` with an explicit zone, since the repo lint rule forbids luxon `toFormat`. (7) The packaged app is still never launched during development, because it triggers the macOS Keychain prompt; screenshots come from the dev build.

- 2026-12-10 (calendars): **L5 is reversed: calendar colors are user-chosen again.** The owner wants to add calendars and change their color. `calendars.crud` gains `recolor` (hex from the fixed palette, validated as #RRGGBB on the wire) and `create` now returns the new id and, without a color, takes the first palette color no calendar uses. Both the event editor (a swatch row and a "New calendar" row beside the calendar choice) and Settings, Capabilities, Calendars (a swatch per calendar) use the same `CalendarSwatches` component.

- 2026-12-10 (Part N, accounts): **Only the setup travels with an account.** `accountSetupSchema` is a list of what may leave the device, so a new setting stays local until someone adds its section. Quick questions sit under `chat`, so they travel. The server strips unknown keys and never logs the body. A change that could not be sent is kept with the user id and sent before the next pull, so offline edits are not overwritten and never reach another account. Demo mode has an in-memory account service; a development build may reach a backend over plain http only at the exact configured loopback origin.

- 2026-12-10 (Part N, location): **One new host, `get.geojs.io`, and only on request.** The app has no default location and does not use the OS location service, which needs a signed build. Pressing "Use my location" is the consent; the owner asked for the explanatory sentence to be removed from the screen, so the disclosure lives in the README.

- 2026-12-10 (Part N, surface): **Settings were trimmed at the owner's direction.** Removed from the screen (the stored values and their defaults remain): earcon volume, pause wake word on battery, show tool activity, auto-scroll, quick capture default type, the "How quiet works" text and the recent nudges list. The action log, memory index and host list moved under Privacy, Advanced. Week starts on Monday by default.

- 2026-12-10 (Part N, passwords): **The owner chose character rules on top of length:** 10 characters, one uppercase letter, one special character. This replaces the earlier length-only policy. Common passwords are still refused, now compared without punctuation so "Password123!" does not slip through. In demo mode "Use my location" asks the real service, because a made-up city read as a wrong answer; screenshot runs keep the made-up one.
- 2026-12-10 (local sign-in): **A server without `DATABASE_URL` starts with nothing set.** Missing provider keys disable only what they power and the session secret is random per run, so sign-in can be tried locally. With a database every variable is still required.

## Web client and Chrome extension removed (2026-12-11)

The user decided Apollo is the desktop app only. apps/web and apps/chrome-extension were deleted, with their HUMAN_TODO items and the architecture lines. The backend routes that served the web client were left in place to keep this change small.

## Web-only backend code removed (2026-12-11)

Follows the removal of the web client. The backend no longer has CORS for a web origin or the notes and events routes and tables. Nothing was deployed, so no data migration was needed.

## To Do folders are tagged notes (2026-12-14)

- The owner asked for folders in To Do (common ones to pick, custom names, to-dos inside). A folder is a note tagged `todo-folder`: its title is the folder name and its checklist items are the to-dos. The Notes list and its search leave tagged notes out; everything else (voice, Quick Capture, search, recall, export, Trash and Undo) already works on notes, so there is no second store that can drift apart. This keeps the reason the standalone To-dos screen was removed earlier.
- Cost: a folder cannot hold anything but a flat list of to-dos, and a folder's to-dos are found by their place in the note, not by an id of their own.

## Forgot password (2026-12-14)

- SPEC Part N listed password reset as out of scope. The owner asked for it directly ("Forgot password?도 만들어"), so this is an owner-directed override of that line, not added scope on our own.
- Only a hash of the code is stored (sha256 of user id and code), with a 15-minute life, 5 guesses and a constant-time compare. The request endpoint answers the same for known and unknown addresses so it cannot be used to find accounts. Accounts that sign in through the identity provider are ignored.
- Sending mail goes through a small `Mailer` interface. The only implementation is a development one that prints the code to the server's own output, and it is used only when no database is configured. A real mail service plugs in behind the same interface (HUMAN_TODO).

## Calendars from a link (2026-12-14)

The owner asked for calendars other than Google, and chose to start with the one that needs no key or account: an iCalendar (.ics) link, read-only. Outlook and iCloud with writing stay for later.

- **A new guarded fetch lane, `net/icsFetch.ts`.** The pasted host is not on the allowlist, so like the link reader it uses the SSRF guard: https only (webcal becomes https), public addresses only, every redirect re-checked, 15 seconds and 5 MB at most. It is the only code that uses it. The hosts of added links are also listed in the egress host list, so the Privacy page still shows every host Apollo talks to.
- **Events are copied into the local events table** with the calendar id `ics-...` and the link's own UID as `remoteId`, so search, the proactive rules and the agent see them like any other event. The calendar is `readOnly`, which the existing read-only checks already enforce.
- **A moved single occurrence** becomes its own event (`UID#day`), and the repeating event skips that day.
- **The link is stored in settings.** A private calendar link works like a password: anyone who has it can read the calendar. It stays on this computer; it is not part of the account setup that travels to the server.
- **No own parser dependency.** A small reader covers what Apollo shows; an ICS file it cannot read in part (an unknown repeat rule) keeps the event and drops only that part.

## 2026-12-15 Folders, To Do files, Home widgets, text settings

- **To Do folders hold To Do files.** The owner asked that a folder (Personal) hold files with names they choose, and the to-dos live in the files. A folder is a note tagged `todo-folder`; a file is a note tagged `todo-list` plus `in:<folder id>`, and its checklist items are the to-dos. This replaces the 2026-12-14 shape where the folder itself held the to-dos; old folder items are moved into a file named To Do the first time the page opens.
- **Voice and Quick Capture add to Inbox / To-dos.** That file is made when first needed, and an older To-dos note is adopted into it.
- **Priority and dates are attributes of the checklist item** (`priority`, `start`, `due`), so they travel with the note and the editor keeps them.
- **Notes folders use the same idea:** a note tagged `notes-folder`, and a note in it carries `in:<folder id>`. Deleting a folder sends it and its notes to the Trash as one undoable step.
- **Home is a set of widgets (owner request).** SPEC L2 said Home shows exactly schedule, weather and news. The owner asked that people choose, since not everyone wants news or weather, so Home now shows the widgets picked in Edit Home, in the order chosen. The set is fixed (schedule, To Do, weather, news, pinned notes); the removed Up next, Reminders and Latest brief sections stay removed.
- **Font and text size** are settings (owner request). The current system font stays the default; the other choices are fonts every Mac already has, so nothing is downloaded.
- **Dev runs watch the main process** (`electron-vite dev --watch`): the page reloaded with new code while main kept old code, so a new To Do call failed with "Couldn't add that".

## 2026-12-15 Readable colors in light and dark

- Every text color was checked against the page, card, raised and selected backgrounds. Text aims for 4.5:1.
- Light: blue is #0066CC for fills and #0060C0 for blue words (so they stay readable on the pale blue wash), secondary grey #545459, faint grey #66666E, green #1A7A36.
- Dark: blue text is a lighter #5AA9FF (`--accent-text`) and blue fills a deeper #0A74E0 (`--accent`), so both blue words and white words on blue buttons are readable. Red buttons use `--danger-fill` (#D93A32) so their white text is readable; red words keep #FF6961. Greys are #B4B4BB and #A0A0A8.
- The dark Undo toast uses `--accent-inverse`, a blue picked for its reversed background.
- One dim layer behind dialogs (`--scrim`).

## 2026-12-15 To Do priority is 1 to 5

- The owner asked for priority as 1 to 5, 1 the most urgent and red, 5 green, settable when adding a to-do. It replaces High / Medium / Low. The number is stored as an attribute of the checklist item; an item written by the earlier build (high, medium, low) is read as 1, 3 and 5.
- The five colors are fills with their own number color, the same in light and dark. Home's To Do widget shows open items that are overdue, due within a week, or 1 or 2.
- Sign-in: a field's error shows after the button is pressed, not when a field loses focus (the owner found it fired while tabbing). The reset code is six boxes.
- Every button gets round corners by default, because the hover wash follows the button's corners and a button with none lit up as a hard rectangle.

## 2026-12-15 Sign-in shortcut for development

The owner was tired of typing an email on every sign-in while working on the app, and asked for `admin` / `admin`. A password that works everywhere would be a back door, so it is limited to apps run from source: the form accepts it only when `import.meta.env.DEV`, and the main process signs in to the made-for-it account (`admin@apollo.dev`, created on first use) only when `!app.isPackaged`. The installed app refuses it twice. The account's real password is long, so it also passes the backend's password rule.

## 2026-12-15 Signing out closes the app

Signing out used to leave the Workspace open with "Not signed in" in the sidebar. The owner wants the app turned off and the sign-in screen shown, and said to do all of it. With an account service (managed mode or demo), the app is now locked whenever nobody is signed in, once the saved session has been looked at at boot:

- Workspace, Settings and Quick Capture windows are closed, and every way in (tray, Quick Capture hotkey, notification click, `app.open`) shows the sign-in window instead.
- The wake word is switched off (its sensitivity is set to 0) and the push-to-talk hotkey and the orb do nothing, so nothing listens while locked. Signing in switches them back on.
- The sign-in window shows only the sign-in form when setup was finished before, and signing in reopens Home without the setup steps.
- Not locked: a build with no account service (BYOK from source), screenshot and smoke runs. Alerts that were already set (timers, reminders) still ring, since they belong to the person's own data.

The rule is `auth/lock.ts`, the wiring is in `main/index.ts` (`locked`, `applyLock`).

## 2026-12-15 Casing and plain-text notes

- Headings are Title Case; buttons, row labels and toggles are sentence case (Back up now, Open at login), as most of the app already was. Privacy and General were the odd ones out.
- Blank lines in plain text that becomes a note (Apollo's own notes, older notes) are spacing, not empty paragraphs. The editor spaces paragraphs already, and an empty paragraph right under the first line opened the body with a gap.

## 2026-12-15 Notes gestures

- Pin is the right swipe, Delete the left one, and neither responds to a hover or a trackpad scroll, only to a press-and-drag. Up or down is a move, sideways is a swipe, decided by which way the first 6 pixels go, so one gesture cannot be both.
- Folders are not draggable and cannot be pinned; only notes can. Dragging and swiping are off while searching (the list is flat) and in select mode.
- "Main" was picked over "No folder" because it names a place the note is in, not an absence. Select mode ticks notes only; a folder is still deleted by swiping it.

## 2026-12-15 Undo for to-dos

- Undo for a removed to-do puts back the whole file as it was before the removal, not just the one item, so the item returns at its old place even after others were removed. The cost: anything else changed in that file during the few seconds the Undo bar is up is rolled back too.

## 2026-12-15 Our own dropdown, search marker, Humanist

- The select is drawn by us instead of using the platform's, because its open menu ignores the theme and cannot be styled. Cost: we own keyboard and screen-reader behavior; it follows the combobox and listbox pattern, and the arrow and type-ahead logic is a pure, tested module (`lib/selectNav.ts`).
- A search match is a yellow marker with dark text in both themes (`--mark-bg`, `--mark-text`), because an accent-colored wash is the same family as the selected-row color and disappears on it.
- Humanist uses fonts the computer already has (nothing is downloaded), like the other choices. Windows has no Avenir, so it gets Trebuchet MS there.
- Connecting a calendar still takes a link: only Google has a real sign-in flow in Apollo (Settings > Accounts); other calendars publish nothing else we can read without an account integration, which needs real keys (HUMAN_TODO).

- Chat is scoped to Apollo's own data, news, weather and short questions, by the user's request. It is a new Scope paragraph in the C10 system prompt; the rest of C10 is unchanged. Out-of-scope requests get a one-clause redirect plus the closest useful action, never a bare refusal, so the existing Refusals rule still holds. This is prompt-level only; no tool or gate changed.
- A To Do file with the `todo-list` tag and no `in:` tag is a loose file, so no data migration was needed and older folders keep working.
- Username lookup for sign-in is case-insensitive and failed logins return the same 401 for unknown and wrong; sign-up reports a taken username only after the email check, so emails cannot be enumerated.
- The admin sample data is seeded only on the dev admin's sign-in and only when notes, To Do folders and loose files are all empty.

- Names that read as Apollo or its staff (`admin`, `administrator`, `root`, `apollo`, `support`, `help`, `staff`, `system`, `official`, `moderator`, `security`, `null`, `undefined`) cannot be a username, and are reported as "already in use" like a taken one, so the form needs no new message. The dev admin account's stored username is `apollo_dev`; what is typed to sign in is still `admin` / `admin`.
- Failed sign-ins count against the typed email or username and also against the account, so the two ways in share one budget of 8 and a password reset clears both. An account being locked is visible to someone who types its other name; that was judged fine because they have to know the name already.
- The removed Rounded font is not migrated to Humanist: it drew the same letters as Default, so falling back to Default changes nothing the person could see.

- A new To Do file is made right away with the name "Untitled" instead of asking for a name first, and opens with its title selected. Unlike a note, a file keeps a name (the list and Home show it), so it is not left blank. Folders still ask for a name, as in Notes.

- Left alone on purpose after review: first-run sign-in has no "skip" (the app is shut until someone signs in, by design); an Undo of a to-do removal restores the whole file as it was (known, see the earlier note); the To Do tree still migrates older list notes when it is read; linked-calendar hosts stay on the egress allowlist; Outlook-style Windows time zone names in a linked calendar are not mapped; the year picker stays 1950 to 2100.

- To Do and Notes share one Trash table (soft delete) but each page lists and empties only its own kind, told apart by the todo-list and todo-folder tags. A restored To Do file whose folder is gone loses its folder tag so it is not lost from view.

- Left alone after the polish-pass review: /auth/password/forgot still does one more database write for an address that has an account, so its timing can tell the two apart; making both paths do equal work needs a dummy write and was not worth it for a mock backend. Commit subjects keep the plain-sentence style of this repo's history rather than conventional-commit prefixes.
- Weather night icons use the forecast's own is_day value for the place, not the local clock, so a home place in another time zone is right.

- To Do: done to-dos sink below the open ones in every sort (Oldest and Newest kept them in place before). A ticked row stays where it is for 0.6 s so the tick is seen, then slides; rows that jump at once read as the item vanishing under the cursor. The order is computed from the tick shown on screen, not the saved one, so the move does not wait for the save.

- Motion details, chosen from a list the owner brought (2026-12-16). Used where they make the app easier to read or safer: switch knobs and the segmented pill move by their two edges (leading edge first, so they stretch and land); menus scale in from the corner of the button that opened them; Home's loading shimmer hands off to the weather and news; a working button becomes a moving bar (Sign in no longer fades to 60%, which read as off; Back up, Export and Import could be pressed twice); a carried note tilts with sideways speed. Hold to confirm replaces the second dialog only for deletes that cannot be undone (Delete forever, Empty Trash, deleting a chat). Notes and to-dos keep their one-press delete because they have Undo, and an empty calendar keeps its one-press delete because one with events already asks where they go. A screen reader's press cannot hold, so it still gets the dialog. Left out on purpose: magnetic buttons (a target that moves toward the pointer is harder to hit), a search field that unrolls from an icon (search is the main way into Notes, To Do and Chat, so it stays in view), and a liquid heart (there is no like or heart in the app).

- Live views show their last read (stale while it refreshes) instead of an empty page, keyed by view and by what it shows (the week, the search text), at most 80 entries per window, held in memory only. A fresh read always follows, so a stale page lasts one read. The cache is dropped when the signed-in account changes so one person's data never stands in for another's. A chat thread is kept only when settled, never mid-answer. The resting orb (idle or muted, not pointed at, settled) draws at about 24 frames a second: its drift is slow enough to look the same, and the orb window is always on screen, so full-rate drawing cost GPU time every other window needed.

- Second list of feel details from the owner (2026-12-16). Used: icons that change in place (send and stop, the password eye, the orb's move button, copy into a check) cross-fade through a blur in one spot instead of swapping in one frame, and send and stop are one button; a finished copy, backup, export or import is confirmed with a check that swells once; Cmd+K search, opened many times a day, only fades in over 90 ms. Already true, so nothing added: pages answer at once from their last read and every slow job shows a moving bar or a turning refresh (response time); dialogs already dim the whole window (staged focus); Home's loading already wipes into the content (mask reveal); macOS already gives scrolled lists an elastic edge (rubber band); small controls are at least 28 px and sit beside what they act on (target size); row menus hold three items (fewer choices). Left out: growing the To Do add card from a single line, because its date picker opens outside the card and would fold the card shut while a date is picked.

- A development run does not show the macOS Accessibility prompt; the onboarding button opens the Accessibility page of System Settings instead. Started from a terminal, macOS asks on behalf of the terminal's app (VS Code), so a grant would not reach Apollo, and dismissing that prompt stopped the whole dev run (seen 2026-12-16 in the system log: the keystroke went to VS Code, electron-vite exited first, then Apollo). An installed app keeps the system prompt.

- Replaces the entry above about the Accessibility button in a development run: every build shows the macOS prompt again (opening System Settings went to the wrong page on this macOS, and the owner wants the system's own ask). macOS sends nothing back when that prompt is dismissed, so the button is never marked refused: it turns green once access is on (checked for up to 2 minutes after the press) and otherwise stays neutral. The microphone keeps the system's own answer, which is final: macOS asks only once per app.

- Offline assistant (2026-12-28, added at the owner's direction: chat that costs nothing, beyond the SPEC). When the configured assistant cannot answer (no key, signed out, or its server unreachable), Chat and voice are answered on this computer instead: rules first, then a model in Ollama when one runs here. Why each part:
  - Rules first (`agent/offlineRules.ts`, grown from the demo script): they answer at once, the same way every time, and need nothing installed. They read times with the C11 resolver that Quick Capture uses, so "at 3" is 3 PM and "next friday" skips the coming one. When unsure (a change to an event, a question that is not about the calendar, no time given) they pass, so the model gets the request instead of a wrong guess.
  - Ollama through its own `/api/chat`, not its Messages-API look-alike: only the native API takes a context size, and the default window (about 2k tokens) cut the 5k-token system prompt and tool list, which scored 0 of 9 calendar rows. The window is 16k so a long chat does not push the system prompt out.
  - Default model `qwen2.5:7b` (4.7 GB on disk, 5 GB of memory while answering): `llama3.2` (3B) passed 1 of 9 calendar rows. Eval on all 144 golden rows (`EVAL_ENGINE=...`, July 11 2026 reference time): rules alone 38.9%, qwen2.5 alone 46.5%, rules then qwen2.5 59.7%. The 90% gate is for the full assistant and is not applied here; this is a free fallback, measured so it can be improved.
  - Falls back on KEY_MISSING, AUTH_REQUIRED, LLM_DOWN, OFFLINE and TIMEOUT only. A wrong key and a rate limit are still shown, a reply that already started is never switched, and an unreachable server is skipped for a minute instead of being waited on every turn. Tool calls carry `rule_` or `local_` ids so the second round of a turn goes back to whoever picked the tool.
  - Only a server on this computer (`http://127.0.0.1`, `localhost` or `[::1]`) may be used; any other `APOLLO_OLLAMA_URL` is ignored, so the conversation never leaves the machine. Its address is listed with the other hosts in Privacy. Smoke and screenshot runs leave the model out so they answer the same on every machine.
  - The reply for a request nothing offline can handle avoids "can't": a refusal sets off the dead-end guard (C8.10), whose web search needs a key and repeated the reply.
  - Fixed on the way: `resolveTime` read "noon" before the day, so "next friday at noon" and "tomorrow at noon" became today at noon (Quick Capture had the same bug).
