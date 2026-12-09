import { DateTime } from 'luxon';
import { type Settings, type SuggestionDTO } from '@apollo/shared';
import { type Repos } from '../db/repos/index';
import { type Outcome } from '../db/repos/suggestions';
import { createGovernor, type Deferral, type GovernorDeps } from './governor';
import { BUILTIN_RULES } from './rules/index';
import { ruleEnabled, type CandidateSuggestion, type ProactiveRule, type RuleTrigger } from './types';

export interface EngineDeps {
  repos: Repos;
  settings: () => Settings;
  tz: () => string;
  gmailConnected: () => boolean;
  voiceBusy: () => boolean;
  /** Asked the OS, so it may take a moment; a failure should answer false. */
  isFullscreen: () => boolean | Promise<boolean>;
  deliver: (group: SuggestionDTO[], opts: { silent: boolean }) => void;
  emailNeedingReply?: (staleHours: number) => Promise<Array<{ from: string; subject: string }>>;
  weatherPrecipNext12h?: () => Promise<number | null>;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => { cancel: () => void };
  rules?: ProactiveRule[];
  log?: (msg: string) => void;
}

const TICK_HORIZON_MS = 60 * 60_000; // recompute the tick at least hourly

export function createEngine(deps: EngineDeps) {
  const now = deps.now ?? Date.now;
  const rules = deps.rules ?? BUILTIN_RULES;
  const setTimer =
    deps.setTimer ??
    ((fn: () => void, ms: number) => {
      const h = setTimeout(fn, Math.max(0, ms));
      return { cancel: () => clearTimeout(h) };
    });

  const ruleName = (id: string): string => rules.find((r) => r.id === id)?.name ?? id;

  const governorDeps: GovernorDeps = {
    now,
    tz: deps.tz,
    repo: deps.repos.suggestions,
    settings: deps.settings,
    voiceBusy: deps.voiceBusy,
    isFullscreen: () => fullscreen,
    deliver: deps.deliver,
    ruleDisplayName: ruleName,
    log: deps.log,
  };
  const governor = createGovernor(governorDeps);
  // The governor decides synchronously, so runBatch asks the OS first and leaves the answer here.
  let fullscreen = false;

  // Pending deferrals keyed by ruleId+dedupeKey so a rule that keeps re-emitting
  // the same candidate doesn't pile up timers.
  const pending = new Map<string, { timer: { cancel: () => void }; atMs: number }>();
  let tick: { cancel: () => void } | null = null;
  let stopped = false;

  function scheduleDeferrals(deferrals: Deferral[]): void {
    for (const d of deferrals) {
      const key = `${d.candidate.ruleId}\u0000${d.candidate.dedupeKey}`;
      const existing = pending.get(key);
      if (existing && existing.atMs <= d.atMs) continue; // keep the earlier one
      existing?.timer.cancel();
      const timer = setTimer(() => {
        pending.delete(key);
        void runBatch([d.candidate]);
      }, d.atMs - now());
      pending.set(key, { timer, atMs: d.atMs });
    }
  }

  async function evaluateRules(triggered: ProactiveRule[]): Promise<CandidateSuggestion[]> {
    const settings = deps.settings();
    const ctx = {
      now: now(), tz: deps.tz(), repos: deps.repos, settings, gmailConnected: deps.gmailConnected(),
      ...(deps.emailNeedingReply ? { emailNeedingReply: deps.emailNeedingReply } : {}),
      ...(deps.weatherPrecipNext12h ? { weatherPrecipNext12h: deps.weatherPrecipNext12h } : {}),
    };
    const out: CandidateSuggestion[] = [];
    for (const rule of triggered) {
      if (!ruleEnabled(rule, settings)) continue;
      try {
        out.push(...(await rule.evaluate(ctx))); // isolated: a throwing rule is logged + skipped
      } catch (e) {
        deps.log?.(`proactive rule ${rule.id} threw: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    return out;
  }

  async function runBatch(candidates: CandidateSuggestion[]): Promise<void> {
    if (stopped || candidates.length === 0) return;
    // Time-sensitive nudges ignore fullscreen, so they never need the question asked.
    if (candidates.some((c) => c.urgency !== 'time-sensitive')) {
      fullscreen = await Promise.resolve(deps.isFullscreen()).catch(() => false);
      if (stopped) return;
    }
    const { deferrals } = governor.process(candidates);
    scheduleDeferrals(deferrals);
  }

  async function runTrigger(trigger: RuleTrigger): Promise<void> {
    if (stopped || !deps.settings().proactive.enabled) return;
    const triggered = rules.filter((r) => r.triggers.includes(trigger));
    await runBatch(await evaluateRules(triggered));
  }

  /** Coarse tick: armed to the earliest next-relevant timestamp (next meeting lead,
   *  next daily rule hour), recomputed on any mutation. Never per-second polling. */
  function armTick(): void {
    tick?.cancel();
    if (stopped || !deps.settings().proactive.enabled) return;
    const next = Math.min(nextRelevantTimestamp(), now() + TICK_HORIZON_MS);
    tick = setTimer(() => {
      void runTrigger('tick').then(armTick);
    }, Math.max(1000, next - now()));
  }

  function nextRelevantTimestamp(): number {
    const t = now();
    let earliest = t + TICK_HORIZON_MS;
    // next meeting lead boundary: an occurrence start minus its lead window
    const leadMin = 10;
    const occ = deps.repos.events.expandOccurrences(t, t + 24 * 60 * 60_000);
    for (const o of occ) {
      if (o.allDay) continue;
      const at = o.occStartTs - leadMin * 60_000;
      if (at > t && at < earliest) earliest = at;
    }
    // next daily-rule HH boundary (weather 07:30≈7, needs_reply 13, overdue 16, tomorrow 21)
    for (const hh of [7, 13, 16, 21]) {
      let at = DateTime.fromMillis(t, { zone: deps.tz() }).startOf('day').plus({ hours: hh });
      if (at.toMillis() <= t) at = at.plus({ days: 1 });
      if (at.toMillis() < earliest) earliest = at.toMillis();
    }
    return earliest;
  }

  const unsub: Array<() => void> = [];

  return {
    start(): void {
      stopped = false;
      // DataBus → data:* triggers; recompute tick on every mutation.
      unsub.push(
        deps.repos.bus.subscribe((change) => {
          armTick();
          const trig: RuleTrigger | null =
            change.entity === 'event' ? 'data:event' : change.entity === 'todo' ? 'data:todo' : change.entity === 'reminder' ? 'data:reminder' : null;
          if (trig) void runTrigger(trig);
        }),
      );
      void runTrigger('boot').then(armTick);
    },
    onResume(): void {
      void runTrigger('resume').then(armTick);
    },
    /** Re-arm after a settings change (engine picks up new rule params / DND). */
    reconfigure(): void {
      armTick();
    },
    /** Record an outcome for a delivered suggestion (from suggestion.action / auto-dismiss). */
    recordOutcome(suggestionId: string, outcome: Outcome): void {
      deps.repos.suggestions.recordOutcome(suggestionId, outcome);
    },
    /** Snooze re-entry: schedule a fresh candidate with a suffixed dedupeKey (F3.2 step 2). */
    snooze(suggestionId: string, minutes: number): void {
      const row = deps.repos.suggestions.get(suggestionId);
      if (!row) return;
      deps.repos.suggestions.recordOutcome(suggestionId, 'snoozed');
      const suffix = /:s(\d+)$/.exec(row.dedupeKey);
      const n = suffix ? parseInt(suffix[1] as string, 10) + 1 : 1;
      const baseKey = row.dedupeKey.replace(/:s\d+$/, '');
      const candidate: CandidateSuggestion = {
        ruleId: row.ruleId,
        urgency: row.urgency,
        title: row.payload.title,
        body: row.payload.body,
        ...(row.payload.card ? { card: row.payload.card } : {}),
        actions: row.payload.actions,
        dedupeKey: `${baseKey}:s${n}`,
        expiresAt: now() + 24 * 60 * 60_000,
      };
      const at = now() + minutes * 60_000;
      const key = `${candidate.ruleId}\u0000${candidate.dedupeKey}`;
      const timer = setTimer(() => {
        pending.delete(key);
        void runBatch([candidate]);
      }, at - now());
      pending.set(key, { timer, atMs: at });
    },
    stop(): void {
      stopped = true;
      tick?.cancel();
      for (const p of pending.values()) p.timer.cancel();
      pending.clear();
      for (const u of unsub.splice(0)) u();
    },
    // test hooks
    _runTrigger: runTrigger,
    _governor: governor,
  };
}

export type Engine = ReturnType<typeof createEngine>;
