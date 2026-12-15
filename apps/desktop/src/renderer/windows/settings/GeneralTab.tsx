import { ShortcutChoice } from '../../components/ShortcutChoice';
import { CAPTURE_SHORTCUTS } from '../../lib/choices';
import React, { useEffect, useState } from 'react';
import { Toggle } from '../../components/Toggle';
import { InfoTip } from '../../components/InfoTip';
import { ProfileTab } from './ProfileTab';
import { AppearanceSwitch } from '../../components/AppearanceSwitch';
import { STRINGS, TEXT_FONTS, TEXT_SIZES, type Settings } from '@apollo/shared';
import { Segmented } from '../../components/Segmented';

export function GeneralTab(): React.JSX.Element {
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    void window.apollo.call('settings.get', {}).then(setSettings);
  }, []);

  const patch = (next: Settings): void => {
    setSettings(next);
    void window.apollo.call('settings.set', next);
  };

  if (!settings) return <div style={{ color: 'var(--text-3)' }}>…</div>;

  return (
    <div>
      <h2 style={{ fontSize: 'var(--fs-display)', margin: '0 0 var(--sp-4)' }}>{STRINGS.settings.tabs.general}</h2>

      <Row label={STRINGS.settings.appearance.label}>
        <AppearanceSwitch />
      </Row>
      <Row label={STRINGS.settings.text.font}>
        <Segmented
          ariaLabel={STRINGS.settings.text.font}
          value={settings.text.font}
          options={TEXT_FONTS.map((f) => ({ value: f, label: STRINGS.settings.text.fonts[f] }))}
          onChange={(font) => patch({ ...settings, text: { ...settings.text, font } })}
        />
      </Row>
      <Row label={STRINGS.settings.text.size}>
        <Segmented
          ariaLabel={STRINGS.settings.text.size}
          value={settings.text.size}
          options={TEXT_SIZES.map((z) => ({ value: z, label: STRINGS.settings.text.sizes[z] }))}
          onChange={(size) => patch({ ...settings, text: { ...settings.text, size } })}
        />
      </Row>
      <Row label={STRINGS.settings.general.launchAtLogin} info={STRINGS.settings.general.launchAtLoginInfo}>
        <Toggle checked={settings.launchAtLogin} onChange={(v: boolean) => patch({ ...settings, launchAtLogin: v })} />
      </Row>
      <Row label={STRINGS.settings.general.defaultView}>
        <select
          className="apollo-select"
          value={settings.workspace.defaultView}
          onChange={(e) => patch({ ...settings, workspace: { ...settings.workspace, defaultView: e.target.value as Settings['workspace']['defaultView'] } })}
          style={{ ...inputStyle, width: 160 }}
        >
          <option value="today">{STRINGS.workspace.nav.today}</option>
          <option value="chat">{STRINGS.workspace.nav.chat}</option>
          <option value="calendar">{STRINGS.workspace.nav.calendar}</option>
          <option value="notes">{STRINGS.workspace.nav.notes}</option>
        </select>
      </Row>

      {/* Everything a first-time user does not need sits behind one fold: a
          settings page with fifteen visible knobs is itself a usability bug. */}
      <details style={{ marginTop: 'var(--sp-4)' }}>
        <summary style={{ cursor: 'pointer', fontSize: 'var(--fs-body)', color: 'var(--text-2)', padding: 'var(--sp-2) 0' }}>
          {STRINGS.settings.general.advanced}
        </summary>
      <Row label={STRINGS.settings.general.openWorkspaceOnLaunch}>
        <Toggle checked={settings.workspace.openOnLaunch} onChange={(v: boolean) => patch({ ...settings, workspace: { ...settings.workspace, openOnLaunch: v } })} />
      </Row>
      <Row label={STRINGS.settings.general.quickCaptureHotkey}>
        <ShortcutChoice
          value={settings.quickCapture.hotkey}
          presets={CAPTURE_SHORTCUTS}
          onChange={(hotkey) => patch({ ...settings, quickCapture: { ...settings.quickCapture, hotkey } })}
          ariaLabel={STRINGS.settings.general.quickCaptureHotkey}
        />
      </Row>
      </details>

      {/* Profile lost its own tab in the regroup; these fields power weather,
          the brief, and greetings, so they live here where both modes reach them. */}
      <h3 style={{ fontSize: 'var(--fs-title)', margin: 'var(--sp-5) 0 var(--sp-2)' }}>{STRINGS.settings.profile.title}</h3>
      <ProfileTab embedded />
    </div>
  );
}

function Row({ label, info, children }: { label: string; info?: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--sp-3) 0', borderBottom: '1px solid var(--border)' }}>
      <span style={{ fontSize: 'var(--fs-body)', color: 'var(--text-1)', display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)' }}>
        {label}
        {info ? <InfoTip text={info} align="start" /> : null}
      </span>
      {children}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: 'var(--fs-body)',
  padding: 'var(--sp-1) var(--sp-2)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-ctl)',
  backgroundColor: 'var(--surface)',
  color: 'var(--text-1)',
};
