import React, { useEffect, useState } from 'react';
import { Toggle, ToggleRow } from '../../components/Toggle';
import { Icon } from '../../components/Icon';
import { PageTitle } from './PageTitle';
import { Section } from './TimeFocusTab';
import { fmtDateTime, fmtNumber, STRINGS, type Settings } from '@apollo/shared';
import { buttonStyle } from '../../components/cards/TimerCard';
import { InfoTip } from '../../components/InfoTip';
import { EmptyState } from '../../components/EmptyState';

interface Privacy {
  egressHosts: string[];
  memoryFacts: Array<{ id: string; category: string; fact: string }>;
}

type IndexStats = { note: number; message: number; fact: number; total: number; pending: number; sizeBytes: number; enabled: boolean; embedder: string };

export function PrivacyTab(): React.JSX.Element {
  const [privacy, setPrivacy] = useState<Privacy | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [stats, setStats] = useState<IndexStats | null>(null);
  const [wipeText, setWipeText] = useState('');

  const refresh = (): void => {
    void window.apollo.call('privacy.get', {}).then(setPrivacy);
    void window.apollo.call('settings.get', {}).then(setSettings);
    void window.apollo.call('memory.indexStats', {}).then(setStats);
  };
  useEffect(refresh, []);

  const patch = (next: Settings): void => {
    setSettings(next);
    void window.apollo.call('settings.set', next);
  };

  const addFolder = (): void => {
    void window.apollo.call('dialog.pickFolder', {}).then(({ path }) => {
      if (!path || !settings || settings.approvedDirs.includes(path)) return;
      patch({ ...settings, approvedDirs: [...settings.approvedDirs, path] });
    });
  };

  const deleteFact = (id: string): void => {
    void window.apollo.call('privacy.deleteMemory', { id }).then(refresh);
  };

  const wipe = (): void => {
    if (wipeText !== STRINGS.settings.privacy.wipeConfirmWord) return;
    void window.apollo.call('privacy.wipe', { confirm: 'ERASE' });
  };

  if (!privacy || !settings) return <div />; // nothing while it loads: a placeholder would only flash
  const p = STRINGS.settings.privacy;
  const wipeReady = wipeText === p.wipeConfirmWord;

  return (
    <div>
      <PageTitle title={STRINGS.settings.tabs.privacy} info={p.intro} />

      <Section title={p.history} info={p.historyHint} control={<Toggle checked={settings.history.enabled} ariaLabel={p.history} onChange={(v: boolean) => patch({ ...settings, history: { enabled: v } })} />} />

      <Section title={p.memoryFacts}>
        {privacy.memoryFacts.length === 0 ? (
          <div style={emptyText}>{p.noFacts}</div>
        ) : (
          <div style={list}>
            {privacy.memoryFacts.map((f) => (
              <div key={f.id} style={listRow}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 'var(--fs-body)', color: 'var(--text-1)' }}>
                  {f.fact}
                  <span style={{ marginLeft: 'var(--sp-2)', fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>{f.category}</span>
                </span>
                <RemoveButton label={STRINGS.cards.delete} onClick={() => deleteFact(f.id)} />
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title={p.approvedDirs}>
        {settings.approvedDirs.length > 0 ? (
          <div style={list}>
            {settings.approvedDirs.map((d) => (
              <div key={d} style={listRow}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 'var(--fs-body)', color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={d}>
                  {d}
                </span>
                <RemoveButton label={STRINGS.cards.delete} onClick={() => patch({ ...settings, approvedDirs: settings.approvedDirs.filter((x) => x !== d) })} />
              </div>
            ))}
          </div>
        ) : null}
        <button onClick={addFolder} style={{ ...buttonStyle, marginTop: 'var(--sp-2)' }}>
          {p.addFolder}
        </button>
      </Section>

      <DataSection settings={settings} patch={patch} />

      <details style={{ marginBottom: 'var(--sp-5)' }}>
        <summary style={summary}>{STRINGS.settings.general.advanced}</summary>
        <ActionLogSection />
        <section style={{ margin: 'var(--sp-4) 0' }}>
          <h4 style={{ ...subTitle, display: 'flex', alignItems: 'center', gap: 'var(--sp-1)' }}>
            {p.memoryIndex}
            <InfoTip text={p.memoryIndexWhat} align="start" />
          </h4>
          {stats ? (
            <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-2)' }}>
              {stats.enabled ? p.memoryIndexCounts(stats.note, stats.message, stats.fact, (stats.sizeBytes / 1_048_576).toFixed(1)) : p.memoryIndexDisabled}
              {stats.pending > 0 ? ` · ${p.memoryIndexPending(stats.pending)}` : ''}
            </div>
          ) : null}
          <div style={{ display: 'flex', gap: 'var(--sp-2)', marginTop: 'var(--sp-2)' }}>
            <button style={buttonStyle} onClick={() => void window.apollo.call('memory.rebuild', {}).then(() => setTimeout(refresh, 300))}>
              {p.rebuildIndex}
            </button>
            <button style={buttonStyle} onClick={() => void window.apollo.call('memory.clear', {}).then(refresh)}>
              {p.clearIndex}
            </button>
          </div>
        </section>
        <section style={{ margin: 'var(--sp-4) 0' }}>
          <h4 style={subTitle}>{p.egress}</h4>
          <ul style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-2)', columns: 2, listStyle: 'none', padding: 0, margin: 0 }}>
            {privacy.egressHosts.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </section>
      </details>

      <details style={{ borderTop: '1px solid var(--border)', paddingTop: 'var(--sp-3)' }}>
        <summary style={{ ...summary, color: 'var(--danger)' }}>{p.wipe}</summary>
        <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-2)', margin: 'var(--sp-2) 0' }}>{p.wipeConfirmPrompt}</div>
        <div style={{ display: 'flex', gap: 'var(--sp-2)' }}>
          <input value={wipeText} onChange={(e) => setWipeText(e.target.value)} placeholder={p.wipeConfirmWord} style={inputStyle} />
          <button
            onClick={wipe}
            disabled={!wipeReady}
            style={{ ...buttonStyle, color: wipeReady ? '#fff' : 'var(--text-3)', background: wipeReady ? 'var(--danger-fill)' : 'var(--surface-2)', borderColor: 'transparent' }}
          >
            {p.wipe}
          </button>
        </div>
      </details>
    </div>
  );
}

/** A small round remove control, so a list is not a column of red words. */
function RemoveButton({ label, onClick }: { label: string; onClick: () => void }): React.JSX.Element {
  return (
    <button
      className="apollo-x"
      onClick={onClick}
      aria-label={label}
      title={label}
      style={{ width: 24, height: 24, borderRadius: '50%', border: 'none', background: 'transparent', color: 'var(--text-3)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
    >
      <Icon name="close" size={13} />
    </button>
  );
}

interface BackupItem { filename: string; reason: 'pre-migrate' | 'auto' | 'manual'; sizeBytes: number; createdAt: number }

function DataSection({ settings, patch }: { settings: Settings; patch: (s: Settings) => void }): React.JSX.Element {
  const p = STRINGS.settings.privacy;
  const [backups, setBackups] = useState<BackupItem[]>([]);
  // What the last job did, and a count so the same message twice still pulses again.
  const [status, setStatusState] = useState({ text: '', n: 0 });
  const setStatus = (text: string): void => setStatusState((s) => ({ text, n: s.n + 1 }));
  const [inclChats, setInclChats] = useState(false);
  // One job at a time: the button whose job is running turns into a moving bar until it is done.
  const [busy, setBusy] = useState<'backup' | 'export' | 'import' | null>(null);

  const refreshBackups = (): void => {
    void window.apollo.call('backup.list', {}).then(setBackups);
  };
  useEffect(refreshBackups, []);

  const run = (job: 'backup' | 'export' | 'import', work: () => Promise<void>): void => {
    if (busy) return;
    setBusy(job);
    void work().catch(() => undefined).finally(() => setBusy(null));
  };
  const jobButton = (job: 'backup' | 'export' | 'import', label: string, work: () => Promise<void>): React.JSX.Element => (
    <button
      style={buttonStyle}
      className={busy === job ? 'apollo-busy' : undefined}
      aria-busy={busy === job}
      disabled={busy !== null && busy !== job}
      onClick={() => run(job, work)}
    >
      {busy === job ? <span className="apollo-busy-bar" aria-hidden="true" /> : null}
      {label}
    </button>
  );

  return (
    <Section title={p.data}>
      <div style={{ display: 'flex', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
        {jobButton('backup', p.backupNow, () => window.apollo.call('backup.now', {}).then(() => { refreshBackups(); setStatus(p.backupDone); }))}
        {jobButton('export', p.export, () => window.apollo.call('export.run', { includeConversations: inclChats }).then((r) => setStatus(r.path ? p.exportDone(r.path) : '')))}
        {jobButton('import', p.import, () => window.apollo.call('import.run', {}).then((r) => { if (r.counts) { const n = Object.values(r.counts).reduce((a, b) => a + b, 0); setStatus(p.importDone(n)); } }))}
      </div>
      {status.text ? (
        <div key={status.n} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 'var(--fs-caption)', color: 'var(--text-2)', marginTop: 'var(--sp-2)' }}>
          <span className="apollo-pulse" style={{ display: 'flex', color: 'var(--accent-text)' }}><Icon name="check" size={14} /></span>
          {status.text}
        </div>
      ) : null}
      <div style={{ marginTop: 'var(--sp-2)' }}>
        <ToggleRow label={p.exportWithChats} checked={inclChats} onChange={setInclChats} />
        <ToggleRow label={p.weeklyBackup} checked={settings.backup.autoWeekly} onChange={(v) => patch({ ...settings, backup: { autoWeekly: v } })} />
      </div>
      {/* No fold for an empty list: opening it would only show nothing. */}
      {backups.length > 0 ? (
        <details style={{ marginTop: 'var(--sp-2)' }}>
          <summary style={summary}>{p.backups} ({backups.length})</summary>
          <div style={list}>
            {backups.slice(0, 10).map((b) => (
              <div key={b.filename} style={listRow}>
                <span style={{ flex: 1, fontSize: 'var(--fs-caption)', color: 'var(--text-2)' }}>
                  {fmtDateTime(b.createdAt, { dateStyle: 'weekday-date' })} · {p.backupReason[b.reason] ?? b.reason} · {fmtNumber(Math.max(1, Math.round(b.sizeBytes / 1024)))} KB
                </span>
                <button style={buttonStyle} onClick={() => void window.apollo.call('backup.restore', { filename: b.filename })}>
                  {p.restore}
                </button>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </Section>
  );
}

interface ActionRow { id: string; ts: number; tool: string; summary: string; outcome: string }

function ActionLogSection(): React.JSX.Element {
  const [rows, setRows] = useState<ActionRow[] | null>(null);
  useEffect(() => {
    void window.apollo.call('actionLog.list', {}).then(setRows, () => setRows([]));
  }, []);
  const color: Record<string, string> = { executed: 'var(--success)', denied: 'var(--danger)', canceled: 'var(--text-3)', expired: 'var(--text-3)', undone: 'var(--accent)' };
  return (
    <section style={{ margin: 'var(--sp-4) 0' }}>
      <h4 style={subTitle}>{STRINGS.settings.privacy.actionLog}</h4>
      {rows === null ? null : rows.length === 0 ? (
        <EmptyState small text={STRINGS.settings.privacy.actionLogEmpty} />
      ) : (
        rows.map((r) => (
          <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--sp-3)', padding: 'var(--sp-1) 0', fontSize: 'var(--fs-caption)' }}>
            <span style={{ color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <span style={{ color: 'var(--text-3)' }}>{fmtDateTime(r.ts, { dateStyle: 'weekday-date' })} · </span>
              {r.summary}
            </span>
            <span style={{ color: color[r.outcome] ?? 'var(--text-3)', flexShrink: 0 }}>{STRINGS.settings.privacy.actionOutcome[r.outcome] ?? r.outcome}</span>
          </div>
        ))
      )}
    </section>
  );
}

const subTitle: React.CSSProperties = { fontSize: 'var(--fs-body)', fontWeight: 600, margin: '0 0 var(--sp-2)', color: 'var(--text-1)' };
const summary: React.CSSProperties = { fontSize: 'var(--fs-body)', color: 'var(--text-2)', paddingBlock: 'var(--sp-2)' };
const list: React.CSSProperties = { display: 'flex', flexDirection: 'column' };
const listRow: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', padding: 'var(--sp-2) 0', borderBottom: '1px solid var(--border)' };
const emptyText: React.CSSProperties = { color: 'var(--text-3)', fontSize: 'var(--fs-body)' };
const inputStyle: React.CSSProperties = {
  flex: 1,
  fontFamily: 'var(--font-sans)',
  fontSize: 'var(--fs-caption)',
  padding: 'var(--sp-1) var(--sp-2)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-ctl)',
  background: 'var(--surface)',
  color: 'var(--text-1)',
};
