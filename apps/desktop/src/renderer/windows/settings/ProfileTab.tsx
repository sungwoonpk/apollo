import React, { useEffect, useState } from 'react';
import { STRINGS, type Settings } from '@apollo/shared';
import { HomeLocation } from '../../components/HomeLocation';
import { InfoTip } from '../../components/InfoTip';

/** E7 Profile tab: name, home location (autocomplete), units, time format, week start. */
export function ProfileTab({ embedded = false }: { embedded?: boolean } = {}): React.JSX.Element {
  const p = STRINGS.settings.profile;
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    void window.apollo.call('settings.get', {}).then(setSettings);
  }, []);

  if (!settings) return <div style={{ color: 'var(--text-3)' }}>…</div>;

  const patch = (partial: Partial<Settings['profile']>): void => {
    const next = { ...settings, profile: { ...settings.profile, ...partial } };
    setSettings(next);
    void window.apollo.call('settings.set', next);
  };

  const prof = settings.profile;

  return (
    <div style={{ maxWidth: 460 }}>
      {embedded ? null : <h2 style={{ fontSize: 'var(--fs-display)', margin: '0 0 var(--sp-4)' }}>{p.title}</h2>}

      <Field label={p.nameRequired}>
        <input
          value={prof.name}
          onChange={(e) => patch({ name: e.target.value.slice(0, 60) })}
          style={{ ...input, ...(prof.name.trim() ? {} : { borderColor: 'var(--danger)' }) }}
        />
      </Field>

      <Field label={p.location} info={p.locationInfo}>
        <HomeLocation value={prof.homePlace} onChange={(homePlace) => patch({ homePlace })} />
      </Field>

      <Field label={p.units}>
        <Segmented
          options={[{ v: 'imperial', label: p.imperial }, { v: 'metric', label: p.metric }]}
          value={prof.units}
          onChange={(v) => patch({ units: v as 'imperial' | 'metric' })}
        />
      </Field>

      <Field label={p.timeFormat}>
        <Segmented
          options={[{ v: '12h', label: p.h12 }, { v: '24h', label: p.h24 }]}
          value={prof.timeFormat}
          onChange={(v) => patch({ timeFormat: v as '12h' | '24h' })}
        />
      </Field>

      <Field label={p.weekStart}>
        <Segmented
          options={[{ v: 'monday', label: p.monday }, { v: 'sunday', label: p.sunday }]}
          value={prof.weekStart}
          onChange={(v) => patch({ weekStart: v as 'monday' | 'sunday' })}
        />
      </Field>
    </div>
  );
}

function Segmented({ options, value, onChange }: { options: Array<{ v: string; label: string }>; value: string; onChange: (v: string) => void }): React.JSX.Element {
  return (
    <div style={{ display: 'inline-flex', border: '1px solid var(--border)', borderRadius: 'var(--radius-ctl)', overflow: 'hidden' }}>
      {options.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          style={{
            padding: 'var(--sp-2) var(--sp-4)', border: 'none', cursor: 'pointer', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)',
            background: value === o.v ? 'var(--accent)' : 'transparent', color: value === o.v ? '#fff' : 'var(--text-1)',
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Field({ label, info, children }: { label: string; info?: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div style={{ marginBottom: 'var(--sp-4)' }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 2, fontSize: 'var(--fs-caption)', color: 'var(--text-2)', marginBottom: 'var(--sp-1)' }}>
        {label}
        {info ? <InfoTip text={info} align="start" /> : null}
      </label>
      {children}
    </div>
  );
}

const input: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)',
  padding: 'var(--sp-2) var(--sp-3)', border: '1px solid var(--border)', borderRadius: 'var(--radius-ctl)',
  background: 'var(--bg)', color: 'var(--text-1)', outline: 'none',
};
