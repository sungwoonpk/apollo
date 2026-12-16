import React, { useEffect, useState } from 'react';
import { STRINGS, type Settings } from '@apollo/shared';
import { HomeLocation } from '../../components/HomeLocation';
import { InfoTip } from '../../components/InfoTip';
import { Segmented } from '../../components/Segmented';

/** E7 Profile tab: name, home location (autocomplete), units, time format, week start. */
export function ProfileTab({ embedded = false }: { embedded?: boolean } = {}): React.JSX.Element {
  const p = STRINGS.settings.profile;
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    void window.apollo.call('settings.get', {}).then(setSettings);
  }, []);

  if (!settings) return <div />; // nothing while it loads: a placeholder would only flash

  const patch = (partial: Partial<Settings['profile']>): void => {
    const next = { ...settings, profile: { ...settings.profile, ...partial } };
    setSettings(next);
    void window.apollo.call('settings.set', next);
  };

  const prof = settings.profile;

  return (
    // Inside General the fields run as wide as the rows above them.
    <div style={{ maxWidth: embedded ? undefined : 460 }}>
      {embedded ? null : <h2 style={{ fontSize: 'var(--fs-display)', margin: '0 0 var(--sp-4)' }}>{p.title}</h2>}

      <Field label={p.nameRequired}>
        <input
          value={prof.name}
          onChange={(e) => patch({ name: e.target.value.slice(0, 60) })}
          aria-invalid={prof.name.trim() ? undefined : true}
          style={{ ...input, ...(prof.name.trim() ? {} : { borderColor: 'var(--danger)' }) }}
        />
      </Field>

      <Field label={p.location} info={p.locationInfo}>
        <HomeLocation value={prof.homePlace} onChange={(homePlace) => patch({ homePlace })} />
      </Field>

      <Field label={p.units}>
        <Segmented
          ariaLabel={p.units}
          options={[{ value: 'imperial', label: p.imperial }, { value: 'metric', label: p.metric }]}
          value={prof.units}
          onChange={(v) => patch({ units: v })}
        />
      </Field>

      <Field label={p.timeFormat}>
        <Segmented
          ariaLabel={p.timeFormat}
          options={[{ value: '12h', label: p.h12 }, { value: '24h', label: p.h24 }]}
          value={prof.timeFormat}
          onChange={(v) => patch({ timeFormat: v })}
        />
      </Field>

      <Field label={p.weekStart}>
        <Segmented
          ariaLabel={p.weekStart}
          options={[{ value: 'monday', label: p.monday }, { value: 'sunday', label: p.sunday }]}
          value={prof.weekStart}
          onChange={(v) => patch({ weekStart: v })}
        />
      </Field>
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
  padding: 'var(--sp-2) var(--sp-3)', borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--border)', borderRadius: 'var(--radius-ctl)',
  background: 'var(--bg)', color: 'var(--text-1)',
};
