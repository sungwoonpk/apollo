import React, { useEffect, useRef, useState } from 'react';
import { STRINGS, type Settings } from '@apollo/shared';
import { Toggle, ToggleRow } from '../../components/Toggle';
import { Slider } from '../../components/Slider';
import { InfoTip } from '../../components/InfoTip';
import { PageTitle } from './PageTitle';

/**
 * When Apollo may interrupt, and when it must stay quiet.
 *
 * Quiet hours already existed in the settings schema (`dnd`) and the FSM
 * honored it, but there was no screen anywhere to set it, the defaults were
 * unreachable. Break reminders are new and deliberately default to off: an
 * assistant that interrupts on a timer nobody asked for is the behavior people
 * uninstall over.
 */
export function TimeFocusTab(): React.JSX.Element {
  const t = STRINGS.settings.timeFocus;
  const [settings, setSettings] = useState<Settings | null>(null);
  // Turning the follow-up window back on returns to the length chosen last.
  const lastFollowUp = useRef(6);

  useEffect(() => {
    void window.apollo.call('settings.get', {}).then((s) => {
      if (s.voice.followupWindowSec > 0) lastFollowUp.current = s.voice.followupWindowSec;
      setSettings(s);
    });
  }, []);

  const patch = (next: Settings): void => {
    setSettings(next);
    void window.apollo.call('settings.set', next);
  };

  if (!settings) return <div style={{ color: 'var(--text-3)' }}>…</div>;

  const followUpOn = settings.voice.followupWindowSec > 0;
  const dnd = settings.dnd;
  const breaks = settings.breaks;

  return (
    <div>
      <PageTitle title={t.title} info={t.subtitle} />

      <Section
        title={t.quietHours}
        info={t.quietHoursBody}
        control={<Toggle checked={dnd.enabled} ariaLabel={t.quietHours} onChange={(v) => patch({ ...settings, dnd: { ...dnd, enabled: v } })} />}
      >
        <div style={{ display: 'flex', gap: 'var(--sp-4)', alignItems: 'center', opacity: dnd.enabled ? 1 : 0.5 }}>
          <HourField
            label={t.quietFrom}
            value={dnd.startHH}
            disabled={!dnd.enabled}
            onChange={(v) => patch({ ...settings, dnd: { ...dnd, startHH: v } })}
          />
          <HourField
            label={t.quietTo}
            value={dnd.endHH}
            disabled={!dnd.enabled}
            onChange={(v) => patch({ ...settings, dnd: { ...dnd, endHH: v } })}
          />
        </div>
      </Section>

      <Section
        title={t.breaks}
        info={t.breaksBody}
        control={<Toggle checked={breaks.enabled} ariaLabel={t.breaks} onChange={(v) => patch({ ...settings, breaks: { ...breaks, enabled: v } })} />}
      >
        <div>
          <Row label={t.breakEvery} dim={!breaks.enabled}>
            <Slider
              min={15}
              max={240}
              step={15}
              value={breaks.everyMin}
              disabled={!breaks.enabled}
              onChange={(v) => patch({ ...settings, breaks: { ...breaks, everyMin: v } })}
              ariaLabel={t.breakEvery}
              valueLabel={t.minutes(breaks.everyMin)}
            />
          </Row>
          <ToggleRow
            label={t.breakOnlyActive}
            description={t.breakOnlyActiveHint}
            checked={breaks.onlyWhenActive}
            disabled={!breaks.enabled}
            onChange={(v) => patch({ ...settings, breaks: { ...breaks, onlyWhenActive: v } })}
          />
        </div>
      </Section>

      <Section title={t.dailyBrief} info={t.dailyBriefBody}>
        <Row label={t.briefTime}>
          {/* The same kind of list as the quiet hours, in quarter hours, instead of the system time box. */}
          <select
            className="apollo-select"
            value={settings.brief.timeHHMM}
            onChange={(e) => patch({ ...settings, brief: { timeHHMM: e.target.value } })}
            aria-label={t.briefTime}
            style={{ ...field, width: 120 }}
          >
            {quarterHourChoices(settings.brief.timeHHMM).map((hhmm) => (
              <option key={hhmm} value={hhmm}>
                {timeLabel(hhmm)}
              </option>
            ))}
          </select>
        </Row>
      </Section>

      <Section
        title={t.followUp}
        info={t.followUpBody}
        control={
          <Toggle
            checked={followUpOn}
            ariaLabel={t.followUp}
            onChange={(on) => patch({ ...settings, voice: { ...settings.voice, followupWindowSec: on ? lastFollowUp.current : 0 } })}
          />
        }
      >
        {followUpOn ? (
          <Row label={t.followUpFor}>
            <Slider
              min={1}
              max={15}
              step={1}
              value={settings.voice.followupWindowSec}
              onChange={(v) => {
                lastFollowUp.current = v;
                patch({ ...settings, voice: { ...settings.voice, followupWindowSec: v } });
              }}
              ariaLabel={t.followUpFor}
              valueLabel={`${settings.voice.followupWindowSec}s`}
            />
          </Row>
        ) : null}
      </Section>
    </div>
  );
}

/** 0-23 as a labelled hour, so "22" reads as 10 PM rather than a raw number. */
function HourField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  disabled: boolean;
}): React.JSX.Element {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
      <span style={{ fontSize: 'var(--fs-body)', color: 'var(--text-2)' }}>{label}</span>
      <select
        className="apollo-select"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ ...field, width: 110 }}
      >
        {Array.from({ length: 24 }, (_, h) => (
          <option key={h} value={h}>
            {hourLabel(h)}
          </option>
        ))}
      </select>
    </label>
  );
}

function hourLabel(h: number): string {
  return timeLabel(`${String(h).padStart(2, '0')}:00`);
}

/** 8:30 AM for "08:30". */
function timeLabel(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  const suffix = h < 12 ? 'AM' : 'PM';
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return `${twelve}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** Every quarter hour of the day, plus the saved time if it falls between them. */
function quarterHourChoices(current: string): string[] {
  const all = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`);
  return all.includes(current) ? all : [...all, current].sort();
}

/** A titled group. `control` sits at the right of the title, so the name is not written twice. */
export function Section({ title, info, control, children }: { title: string; info?: string; control?: React.ReactNode; children?: React.ReactNode }): React.JSX.Element {
  return (
    <section style={{ marginBottom: 'var(--sp-5)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--sp-3)', marginBottom: 'var(--sp-2)' }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-1)', fontSize: 'var(--fs-title)', margin: 0 }}>
          {title}
          {info ? <InfoTip text={info} align="start" /> : null}
        </h3>
        {control}
      </div>
      {children}
    </section>
  );
}

function Row({ label, dim = false, children }: { label: string; dim?: boolean; children: React.ReactNode }): React.JSX.Element {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', padding: 'var(--sp-2) 0' }}>
      <span style={{ flex: 1, fontSize: 'var(--fs-body)', color: 'var(--text-1)', opacity: dim ? 0.5 : 1 }}>{label}</span>
      {children}
    </div>
  );
}

const field: React.CSSProperties = {
  padding: 'var(--sp-1) var(--sp-2)',
  borderRadius: 'var(--radius-ctl)',
  border: '1px solid var(--border)',
  // backgroundColor, not background: the shorthand would wipe the select's arrow.
  backgroundColor: 'var(--surface)',
  color: 'var(--text-1)',
  fontSize: 'var(--fs-body)',
  fontFamily: 'var(--font-sans)',
};
