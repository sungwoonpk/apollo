import React, { useState } from 'react';
import { CALENDAR_PALETTE, STRINGS, type CalendarCollection } from '@apollo/shared';
import { useSettings } from '../../lib/useLive';
import { CalendarSwatches } from '../../components/CalendarSwatches';
import { InfoTip } from '../../components/InfoTip';
import { Icon } from '../../components/Icon';
import { Select } from '../../components/Select';
import * as ui from '../../ui/controls';

/**
 * I1 local calendar collections manager: create, rename, recolor, set default,
 * delete (with reassign). Colors come from the fixed palette.
 */
export function CalendarsTab({ embedded = false }: { embedded?: boolean } = {}): React.JSX.Element {
  const c = STRINGS.settings.calendars;
  const settings = useSettings();
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{ cal: CalendarCollection; count: number } | null>(null);
  const [reassignTo, setReassignTo] = useState<string>('default');
  const [error, setError] = useState<string | null>(null);
  const [colorFor, setColorFor] = useState<string | null>(null);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  if (!settings) return <div />; // nothing while it loads: a placeholder would only flash
  const calendars = settings.calendars.active;
  const defaultId = settings.calendars.defaultCalendarId;
  // A new calendar starts on a color no other calendar has, until one is picked.
  const freeColor = CALENDAR_PALETTE.find((p) => !calendars.some((x) => x.color.toLowerCase() === p.toLowerCase())) ?? CALENDAR_PALETTE[0]!;
  const chosenColor = newColor ?? freeColor;

  const crud = (req: Parameters<typeof window.apollo.call<'calendars.crud'>>[1]): Promise<void> =>
    window.apollo.call('calendars.crud', req).then((r) => {
      if (!r.ok) {
        if (r.eventCount !== undefined) {
          const cal = calendars.find((x) => x.id === (req as { id: string }).id);
          if (cal) {
            setReassignTo(calendars.find((x) => x.id !== cal.id)?.id ?? 'default');
            setDeleting({ cal, count: r.eventCount });
          }
        } else {
          // Map the code to written copy; the raw code must never be shown.
          setError(r.error ? (c[r.error] ?? c.genericError) : c.genericError);
        }
      }
    });

  const addCalendar = (): void => {
    const name = newName.trim();
    if (!name) return;
    void crud({ op: 'create', name, color: chosenColor }).then(() => {
      setNewName('');
      setNewColor(null);
    });
  };

  const addLink = (): void => {
    if (linkBusy || !linkUrl.trim()) return;
    setLinkBusy(true);
    setLinkError(null);
    void window.apollo
      .call('calendars.addIcs', { url: linkUrl.trim() })
      .then((r) => {
        if (r.ok) setLinkUrl('');
        else setLinkError(c.linkErrors[r.error ?? ''] ?? c.genericError);
      })
      .catch(() => setLinkError(c.genericError))
      .finally(() => setLinkBusy(false));
  };

  return (
    <div style={{ maxWidth: 480 }}>
      {embedded ? null : <h2 style={{ fontSize: 'var(--fs-display)', margin: '0 0 var(--sp-1)' }}>{c.title}</h2>}

      {calendars.map((cal) => (
        <div key={cal.id} style={{ padding: 'var(--sp-2) 0', borderTop: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
            <button
              type="button"
              aria-label={STRINGS.workspace.editor.colorLabel}
              aria-expanded={colorFor === cal.id}
              onClick={() => setColorFor((cur) => (cur === cal.id ? null : cal.id))}
              style={{ width: 20, height: 20, padding: 0, borderRadius: '50%', border: 'none', cursor: 'pointer', flexShrink: 0, background: cal.color }}
            />
            <input
              value={cal.name}
              onChange={(e) => void crud({ op: 'rename', id: cal.id, name: e.target.value })}
              style={{ ...input, flex: 1 }}
              disabled={cal.kind === 'google' && cal.readOnly}
            />
            {cal.kind === 'google' ? <Badge text={c.googleBadge} /> : null}
            {cal.kind === 'ics' ? <Badge text={c.linkBadge} /> : null}
            {cal.readOnly && cal.kind !== 'ics' ? <Badge text={c.readOnlyBadge} /> : null}
            {cal.id === defaultId ? (
              <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--accent-text)' }}>{c.isDefault}</span>
            ) : cal.readOnly ? null : (
              <button onClick={() => void crud({ op: 'setDefault', id: cal.id })} style={linkBtn}>{c.makeDefault}</button>
            )}
            {cal.id !== 'default' ? (
              <button
                className="apollo-x"
                onClick={() => void crud({ op: 'delete', id: cal.id })}
                aria-label={`${c.delete} ${cal.name}`}
                title={c.delete}
                style={{ border: 'none', background: 'transparent', color: 'var(--text-3)', cursor: 'pointer' }}
              >
                <Icon name="trash" size={15} />
              </button>
            ) : null}
          </div>
          {colorFor === cal.id ? (
            <div style={{ margin: 'var(--sp-3) 0 var(--sp-1) 28px' }}>
              <CalendarSwatches value={cal.color} onPick={(color) => void crud({ op: 'recolor', id: cal.id, color })} />
            </div>
          ) : null}
        </div>
      ))}

      <div style={{ marginTop: 'var(--sp-4)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
          <span aria-hidden="true" style={{ width: 20, height: 20, borderRadius: '50%', flexShrink: 0, background: chosenColor }} />
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') addCalendar(); }}
            placeholder={c.newNamePlaceholder}
            aria-label={c.newNamePlaceholder}
            style={{ ...input, flex: 1 }}
          />
          <button
            type="button"
            onClick={addCalendar}
            disabled={!newName.trim()}
            aria-label={c.addNew}
            title={c.addNew}
            style={{ ...ui.primaryBtn, width: 32, height: 32, padding: 0, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, opacity: newName.trim() ? 1 : 0.5, cursor: newName.trim() ? 'pointer' : 'default' }}
          >
            <Icon name="plus" size={16} />
          </button>
        </div>
        <div style={{ margin: 'var(--sp-3) 0 0 28px' }}>
          <CalendarSwatches value={chosenColor} onPick={setNewColor} label={c.newColor} />
        </div>
      </div>

      {error ? <div style={{ color: 'var(--danger)', fontSize: 'var(--fs-caption)', marginTop: 'var(--sp-2)' }}>{error}</div> : null}

      <div style={{ marginTop: 'var(--sp-5)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-1)', marginBottom: 'var(--sp-2)' }}>
          <h3 style={{ fontSize: 'var(--fs-title)', margin: 0 }}>{c.linkTitle}</h3>
          <InfoTip text={c.linkInfo} align="start" />
          <div style={{ flex: 1 }} />
          {calendars.some((x) => x.kind === 'ics') ? (
            <button
              className="apollo-x"
              onClick={() => void window.apollo.call('calendars.refreshIcs', {})}
              aria-label={c.linkRefresh}
              title={c.linkRefresh}
              style={{ width: 26, height: 26, borderRadius: '50%', border: 'none', background: 'transparent', color: 'var(--text-2)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="retry" size={14} />
            </button>
          ) : null}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
          <input
            value={linkUrl}
            onChange={(e) => { setLinkUrl(e.target.value); setLinkError(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter') addLink(); }}
            placeholder={c.linkPlaceholder}
            aria-label={c.linkTitle}
            style={{ ...input, flex: 1 }}
          />
          <button onClick={addLink} disabled={linkBusy || !linkUrl.trim()} style={{ ...primary, opacity: linkBusy || !linkUrl.trim() ? 0.5 : 1 }}>
            {linkBusy ? c.linkAdding : c.linkAdd}
          </button>
        </div>
        {linkError ? <div style={{ color: 'var(--danger)', fontSize: 'var(--fs-caption)', marginTop: 'var(--sp-2)' }}>{linkError}</div> : null}
      </div>

      {deleting ? (() => {
        // Where the events go: the pick if it is still a choice, else the first other calendar
        // (the pick can be the calendar being deleted, left over from an earlier delete).
        const targets = calendars.filter((x) => x.id !== deleting.cal.id && !x.readOnly).map((x) => ({ value: x.id, label: x.name }));
        const target = targets.some((t) => t.value === reassignTo) ? reassignTo : (targets[0]?.value ?? reassignTo);
        return (
        <div style={{ marginTop: 'var(--sp-4)', padding: 'var(--sp-3)', border: '1px solid var(--border)', borderRadius: 'var(--radius-card)', background: 'var(--surface)' }}>
          <div style={{ fontSize: 'var(--fs-body)', marginBottom: 'var(--sp-2)' }}>{c.deleteHasEvents(deleting.count)}</div>
          <div style={{ marginBottom: 'var(--sp-2)' }}>
            <Select
              variant="field"
              value={target}
              onChange={setReassignTo}
              ariaLabel={c.deleteHasEvents(deleting.count)}
              options={targets}
            />
          </div>
          <div style={{ display: 'flex', gap: 'var(--sp-2)' }}>
            <button onClick={() => setDeleting(null)} style={ghost}>{c.cancel}</button>
            <button
              onClick={() => {
                const id = deleting.cal.id;
                setDeleting(null);
                void crud({ op: 'delete', id, reassignTo: target });
              }}
              // With no other calendar to move the events to, there is nothing to confirm.
              disabled={targets.length === 0}
              style={{ ...primary, background: 'var(--danger-fill)', borderColor: 'var(--danger-fill)', opacity: targets.length === 0 ? 0.5 : 1 }}
            >
              {c.reassignConfirm}
            </button>
          </div>
        </div>
        );
      })() : null}
    </div>
  );
}

function Badge({ text }: { text: string }): React.JSX.Element {
  return <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', border: '1px solid var(--border)', borderRadius: 'var(--radius-ctl)', padding: '0 6px' }}>{text}</span>;
}

const input: React.CSSProperties = {
  boxSizing: 'border-box', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)',
  padding: 'var(--sp-2) var(--sp-3)', border: '1px solid var(--border)', borderRadius: 'var(--radius-ctl)',
  background: 'var(--bg)', color: 'var(--text-1)',
};
const primary: React.CSSProperties = { ...ui.primaryBtn, whiteSpace: 'nowrap' };
const ghost: React.CSSProperties = ui.secondaryBtn;
const linkBtn: React.CSSProperties = { ...ui.linkBtn, whiteSpace: 'nowrap' };
