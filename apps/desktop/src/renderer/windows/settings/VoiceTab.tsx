import React, { useEffect, useState } from 'react';
import { Toggle } from '../../components/Toggle';
import { Slider } from '../../components/Slider';
import { Choice } from '../../components/Choice';
import { InfoTip } from '../../components/InfoTip';
import { ShortcutChoice } from '../../components/ShortcutChoice';
import { PTT_SHORTCUTS, VOICES } from '../../lib/choices';
import { STRINGS, type Settings } from '@apollo/shared';

interface Dev { deviceId: string; label: string }

export function VoiceTab({ embedded = false }: { embedded?: boolean } = {}): React.JSX.Element {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [devices, setDevices] = useState<{ inputs: Dev[]; outputs: Dev[] }>({ inputs: [], outputs: [] });

  useEffect(() => {
    void window.apollo.call('settings.get', {}).then(setSettings);
    void window.apollo.call('devices.list', {}).then(setDevices);
  }, []);

  const patch = (next: Settings): void => {
    setSettings(next);
    void window.apollo.call('settings.set', next);
  };

  if (!settings) return <div style={{ color: 'var(--text-3)' }}>…</div>;

  return (
    <div>
      {embedded ? null : <h2 style={{ fontSize: 'var(--fs-display)', margin: '0 0 var(--sp-4)' }}>{STRINGS.settings.capabilities.voiceSection}</h2>}

      <Row label={STRINGS.settings.voice.wake} info={STRINGS.settings.voice.wakeInfo}>
        <Toggle checked={settings.wake.enabled} onChange={(v: boolean) => patch({ ...settings, wake: { ...settings.wake, enabled: v } })} />
      </Row>

      <Row label={STRINGS.settings.voice.sensitivity} info={STRINGS.settings.voice.sensitivityInfo}>
        <Slider
          min={0}
          max={1}
          step={0.05}
          value={settings.wake.sensitivity}
          onChange={(v) => patch({ ...settings, wake: { ...settings.wake, sensitivity: v } })}
          ariaLabel={STRINGS.settings.voice.sensitivity}
          valueLabel={settings.wake.sensitivity.toFixed(2)}
          width={200}
        />
      </Row>

      <Row label={STRINGS.settings.voice.ptt} info={STRINGS.settings.voice.pttInfo}>
        <Toggle checked={settings.ptt.enabled} onChange={(v: boolean) => patch({ ...settings, ptt: { enabled: v } })} />
      </Row>

      <Row label={STRINGS.settings.voice.pttHotkey}>
        <ShortcutChoice
          value={settings.voice.pttHotkey}
          presets={PTT_SHORTCUTS}
          onChange={(pttHotkey) => patch({ ...settings, voice: { ...settings.voice, pttHotkey } })}
          ariaLabel={STRINGS.settings.voice.pttHotkey}
        />
      </Row>

      <Row label={STRINGS.settings.voice.voice}>
        <Choice value={settings.tts.voice} options={VOICES} onChange={(voice) => patch({ ...settings, tts: { voice } })} ariaLabel={STRINGS.settings.voice.voice} />
      </Row>

      <Row label={STRINGS.settings.voice.inputDevice}>
        <select value={settings.voice.inputDeviceId ?? ''} onChange={(e) => patch({ ...settings, voice: { ...settings.voice, inputDeviceId: e.target.value || null } })} style={inputStyle}>
          <option value="">{STRINGS.settings.voice.systemDefault}</option>
          {devices.inputs.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}
        </select>
      </Row>

      <Row label={STRINGS.settings.voice.outputDevice}>
        <select value={settings.voice.outputDeviceId ?? ''} onChange={(e) => patch({ ...settings, voice: { ...settings.voice, outputDeviceId: e.target.value || null } })} style={inputStyle}>
          <option value="">{STRINGS.settings.voice.systemDefault}</option>
          {devices.outputs.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}
        </select>
      </Row>

      <Row label={STRINGS.settings.voice.ttsRate}>
        <Slider min={0.8} max={1.5} step={0.05} value={settings.voice.ttsRate}
          onChange={(v) => patch({ ...settings, voice: { ...settings.voice, ttsRate: v } })}
          ariaLabel={STRINGS.settings.voice.ttsRate} valueLabel={`${settings.voice.ttsRate.toFixed(2)}×`} width={160} />
      </Row>

      <Row label={STRINGS.settings.voice.earconVolume}>
        <Slider min={0} max={1} step={0.05} value={settings.voice.earconVolume}
          onChange={(v) => patch({ ...settings, voice: { ...settings.voice, earconVolume: v } })}
          ariaLabel={STRINGS.settings.voice.earconVolume} valueLabel={`${Math.round(settings.voice.earconVolume * 100)}%`} width={160} />
      </Row>

      <Row label={STRINGS.settings.voice.pauseWakeOnBattery}>
        <Toggle checked={settings.voice.pauseWakeOnBattery} onChange={(v: boolean) => patch({ ...settings, voice: { ...settings.voice, pauseWakeOnBattery: v } })} />
      </Row>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)', padding: 'var(--sp-1) var(--sp-2)',
  border: '1px solid var(--border)', borderRadius: 'var(--radius-ctl)', background: 'var(--surface)', color: 'var(--text-1)', width: 220,
};

function Row({ label, info, children }: { label: string; info?: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--sp-3) 0', borderBottom: '1px solid var(--border)' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-1)', fontSize: 'var(--fs-body)', color: 'var(--text-1)' }}>
        {label}
        {info ? <InfoTip text={info} align="start" /> : null}
      </span>
      <span style={{ display: 'flex', alignItems: 'center' }}>{children}</span>
    </div>
  );
}
