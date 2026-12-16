import React, { useEffect, useRef, useState } from 'react';
import { DateTime } from 'luxon';
import { calendarColor, fmtDate, fmtHour, fmtTime, homeLayout, STRINGS, type HomeWidget, type HomeWidgetSlot, type InvokeRes, type NoteListItem, type OccurrenceDTO, type Settings } from '@apollo/shared';
import { useDataSync } from '../../lib/useLive';
import { WeatherGlyph } from '../../components/WeatherGlyph';
import { EmptyState } from '../../components/EmptyState';
import { Icon } from '../../components/Icon';
import { Toggle } from '../../components/Toggle';
import { plainSnippet } from '../../lib/snippet';
import { Modal } from './Modal';
import { dayLabel, homeTodos, isOverdue, priorityLabel, todayIso, type HomeTodo } from './todoModel';
import * as ui from '../../ui/controls';
import { PriorityDot } from './PriorityPicker';

type Today = InvokeRes<'workspace.today'>;

/**
 * Home: a header, then the widgets the person picked, in their order (Edit Home).
 * By default today's schedule, To Do, weather and news; pinned notes can be added.
 */
export function TodayView({
  settings,
  onOpenCalendar,
  onOpenTodo,
  onOpenNote,
}: {
  settings: Settings | null;
  onOpenCalendar: (dateIso: string) => void;
  onOpenTodo: (listId: string) => void;
  onOpenNote: (noteId: string) => void;
}): React.JSX.Element {
  const t = STRINGS.workspace.today;
  // Captured once at mount; the Today window is short-lived and re-opened fresh.
  const [now] = useState(() => DateTime.now());
  const partOfDay = now.hour < 12 ? 'morning' : now.hour < 18 ? 'afternoon' : 'evening';
  const name = settings?.profile.name ?? '';
  const [editing, setEditing] = useState(false);
  // What was just picked shows at once, and only while its save is on the way. Main sends
  // settings.changed before settings.set answers, so once every save has answered the saved
  // settings already hold it, and a later change made elsewhere (Settings, another window)
  // is never hidden by an old pick.
  const savedLayout = homeLayout(settings?.home.widgets);
  const [picked, setPicked] = useState<{ slots: HomeWidgetSlot[]; pending: number } | null>(null);
  const layout = picked ? picked.slots : savedLayout;

  const dayStart = now.startOf('day').toMillis();
  const dayEnd = now.endOf('day').toMillis();

  const { data: occ } = useDataSync<OccurrenceDTO[]>(['event'], () => window.apollo.call('events.list', { startMs: dayStart, endMs: dayEnd }), [dayStart, dayEnd], 'events.list');
  const { data: today, reload: reloadToday, failed: todayFailed } = useDataSync<Today>(['event'], () => window.apollo.call('workspace.today', {}), [], 'workspace.today');
  // Waiting for weather and news, as opposed to having failed to get them.
  const todayLoading = today === null && !todayFailed;

  const saveLayout = (next: HomeWidgetSlot[]): void => {
    setPicked((p) => ({ slots: next, pending: (p?.pending ?? 0) + 1 }));
    const settled = (): void => setPicked((p) => (p && p.pending > 1 ? { ...p, pending: p.pending - 1 } : null));
    void window.apollo
      .call('settings.get', {})
      .then((s) => window.apollo.call('settings.set', { ...s, home: { ...s.home, widgets: next } }))
      .then(settled, settled);
  };

  const widget = (id: HomeWidget): React.JSX.Element => {
    switch (id) {
      case 'schedule':
        return (
          <Section key={id} title={t.widgets.schedule} empty={occ !== null && occ.length === 0 ? t.emptyEvents : null}>
            {(occ ?? []).map((o) => (
              <Row key={`${o.eventId}-${o.occStartTs}`} onClick={() => onOpenCalendar(o.dateIso)}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: calendarColor(o.calendarId), flexShrink: 0 }} />
                  {o.title}
                </span>
                <span style={{ color: 'var(--text-2)', fontSize: 'var(--fs-caption)' }}>
                  {o.allDay ? STRINGS.cards.allDay : `${fmtTime(o.occStartTs, { tz: o.tz })}–${fmtTime(o.occEndTs, { tz: o.tz })}`}
                </span>
              </Row>
            ))}
          </Section>
        );
      case 'todo':
        return <TodoWidget key={id} onOpen={onOpenTodo} />;
      case 'weather':
        return <WeatherStrip key={id} loading={todayLoading} failed={today === null && todayFailed} weather={today?.weather ?? null} onRefresh={reloadToday} />;
      case 'news':
        return <NewsSection key={id} loading={todayLoading} failed={today === null && todayFailed} items={today?.news ?? []} onRefresh={reloadToday} />;
      case 'notes':
        return <NotesWidget key={id} onOpen={onOpenNote} />;
    }
  };

  const shown = layout.filter((w) => w.shown);

  return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: 'var(--sp-6)' }}>
      <header style={{ marginBottom: 'var(--sp-5)', display: 'flex', alignItems: 'center', gap: 'var(--sp-3)' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
            {fmtDate(now.toMillis(), 'full')}
          </div>
          <h1 style={{ fontSize: 'var(--fs-display)', margin: 'var(--sp-1) 0 0', fontWeight: 600 }}>
            {STRINGS.workspace.greeting(name, partOfDay)}
          </h1>
        </div>
        <button type="button" onClick={() => setEditing(true)} style={{ ...ui.softBtn, flexShrink: 0 }}>
          {t.edit}
        </button>
      </header>

      {/* The widgets wait for the saved layout, so a custom order never starts as the default and jumps. */}
      {settings === null ? null : shown.length === 0 ? <EmptyState text={t.nothingShown} /> : shown.map((w) => widget(w.id))}

      {editing ? <EditHome layout={layout} onChange={saveLayout} onClose={() => setEditing(false)} /> : null}
    </div>
  );
}

/** Edit Home: each widget with a switch to show it, and a handle to drag it up or down. */
function EditHome({ layout, onChange, onClose }: { layout: HomeWidgetSlot[]; onChange: (next: HomeWidgetSlot[]) => void; onClose: () => void }): React.JSX.Element {
  const t = STRINGS.workspace.today;
  const [dragging, setDragging] = useState<HomeWidget | null>(null);

  const moveOver = (over: HomeWidget): void => {
    if (!dragging || dragging === over) return;
    const from = layout.findIndex((w) => w.id === dragging);
    const to = layout.findIndex((w) => w.id === over);
    const next = [...layout];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved!);
    onChange(next);
  };

  return (
    <Modal onClose={onClose} width={380}>
      <h2 style={{ fontSize: 'var(--fs-title)', margin: '0 0 var(--sp-3)' }}>{t.editTitle}</h2>
      <div role="list">
        {layout.map((w) => {
          const label = t.widgets[w.id];
          return (
            <div
              key={w.id}
              role="listitem"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                setDragging(w.id);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                moveOver(w.id);
              }}
              onDragEnd={() => setDragging(null)}
              style={{
                display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', padding: 'var(--sp-2) var(--sp-3)', marginBottom: 'var(--sp-1)',
                borderRadius: 'var(--radius-ctl)', border: '1px solid var(--border)', background: 'var(--surface)',
                opacity: dragging === w.id ? 0.5 : 1, transition: 'opacity 120ms ease',
              }}
            >
              <span title={t.dragToMove} aria-label={t.dragToMove} style={{ display: 'inline-flex', color: 'var(--text-3)', cursor: 'grab' }}>
                <Icon name="grip" size={16} />
              </span>
              <span style={{ flex: 1, fontSize: 'var(--fs-body)', color: w.shown ? 'var(--text-1)' : 'var(--text-3)' }}>{label}</span>
              <Toggle checked={w.shown} ariaLabel={t.showWidget(label)} onChange={(shown: boolean) => onChange(layout.map((x) => (x.id === w.id ? { ...x, shown } : x)))} />
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--sp-4)' }}>
        <button type="button" onClick={onClose} style={ui.primaryBtn}>{t.editDone}</button>
      </div>
    </Modal>
  );
}

/** Open to-dos that are overdue, due soon, or high, from every To Do file. */
function TodoWidget({ onOpen }: { onOpen: (listId: string) => void }): React.JSX.Element {
  const t = STRINGS.workspace.today;
  const { data } = useDataSync<HomeTodo[]>(['note'], async () => {
    const [tree, loose] = await Promise.all([window.apollo.call('todos.tree', {}), window.apollo.call('todos.loose', {})]);
    const lists = [...tree.flatMap((f) => f.lists), ...loose].filter((l) => l.open > 0);
    const per = await Promise.all(
      lists.map((l) => window.apollo.call('todos.items', { listId: l.id }).then((items) => items.map((item) => ({ listId: l.id, listTitle: l.title, item })))),
    );
    return per.flat();
  }, [], 'home.todos');
  const today = todayIso();
  const items = homeTodos(data ?? [], today);
  return (
    <Section title={t.widgets.todo} empty={data !== null && items.length === 0 ? t.emptyTodo : null}>
      {items.map(({ listId, listTitle, item }) => {
        const late = isOverdue(item, today);
        const when = item.due ? STRINGS.workspace.notes.todoDueOn(dayLabel(item.due, today)) : item.priority ? priorityLabel(item.priority) : '';
        return (
          <Row key={`${listId}-${item.index}`} onClick={() => onOpen(listId)}>
            {/* The priority's colored dot, where the schedule shows its calendar's dot; a ring when there is none. */}
            <span style={{ marginRight: 6, display: 'flex' }} title={item.priority ? priorityLabel(item.priority) : undefined}>
              <PriorityDot priority={item.priority} />
            </span>
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.text}</span>
            <span style={{ fontSize: 'var(--fs-caption)', flexShrink: 0, marginLeft: 'var(--sp-2)', color: late ? 'var(--danger)' : 'var(--text-2)' }}>
              {late ? STRINGS.workspace.notes.todoOverdue : when}
              <span style={{ color: 'var(--text-3)' }}> · {listTitle}</span>
            </span>
          </Row>
        );
      })}
    </Section>
  );
}

/** Pinned notes, to open in one press. */
function NotesWidget({ onOpen }: { onOpen: (noteId: string) => void }): React.JSX.Element {
  const t = STRINGS.workspace.today;
  const { data } = useDataSync<NoteListItem[]>(['note'], () => window.apollo.call('notes.list', { limit: 200 }), [], 'home.notes');
  const pinned = (data ?? []).filter((n) => n.pinned).slice(0, 6);
  return (
    <Section title={t.widgets.notes} empty={data !== null && pinned.length === 0 ? t.emptyNotes : null}>
      {pinned.map((n) => (
        <Row key={n.id} onClick={() => onOpen(n.id)}>
          <span style={{ flexShrink: 0, fontWeight: 500 }}>{n.title || STRINGS.workspace.notes.untitled}</span>
          <span style={{ flex: 1, minWidth: 0, marginLeft: 'var(--sp-3)', color: 'var(--text-3)', fontSize: 'var(--fs-caption)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'right' }}>
            {plainSnippet(n.snippet ?? '')}
          </span>
        </Row>
      ))}
    </Section>
  );
}

function WeatherStrip({ weather, loading, failed, onRefresh }: { weather: Today['weather']; loading: boolean; failed: boolean; onRefresh: () => void }): React.JSX.Element {
  const [handoff, endHandoff] = useHandoff(loading);
  if (failed) {
    return <Section title={STRINGS.workspace.today.widgets.weather} empty={STRINGS.workspace.today.loadFailed} action={{ label: STRINGS.workspace.today.refresh, onClick: onRefresh }} />;
  }
  // While the forecast is on its way, a quiet placeholder of the same size holds its place,
  // instead of "Set your location" flashing and the page below jumping when it lands.
  if (loading) {
    return (
      <Section title={STRINGS.workspace.today.widgets.weather} empty={null}>
        <Skeleton height={96} />
      </Section>
    );
  }
  // L2: an unset home place gets a single "Set your location" action.
  if (weather === null) {
    return (
      <Section
        title={STRINGS.workspace.today.widgets.weather}
        empty={null}
        action={{ label: STRINGS.workspace.today.refresh, onClick: onRefresh }}
      >
        <Row onClick={() => void window.apollo.call('settings.open', {})}>
          <span style={{ color: 'var(--text-2)' }}>{STRINGS.workspace.today.emptyWeather}</span>
          <span style={{ color: 'var(--accent-text)', fontSize: 'var(--fs-caption)' }}>{STRINGS.workspace.today.setLocation}</span>
        </Row>
      </Section>
    );
  }
  return (
    <Section title={STRINGS.workspace.today.widgets.weather} empty={null} action={{ label: STRINGS.workspace.today.refresh, onClick: onRefresh }}>
      <div className={handoff ? 'apollo-reveal' : undefined} onAnimationEnd={endHandoff}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)' }}>
          <WeatherGlyph condition={weather.now.condition} night={weather.now.night === true} size={28} />
          <span style={{ fontSize: 28, fontWeight: 600 }}>{weather.now.tempF}°</span>
          <span style={{ color: 'var(--text-2)' }}>{weather.now.condition}</span>
          <span style={{ color: 'var(--text-3)', fontSize: 'var(--fs-caption)' }}>{weather.place}</span>
        </div>
        <div style={{ display: 'flex', gap: 'var(--sp-3)', marginTop: 'var(--sp-3)' }}>
          {weather.hours.map((hr) => (
            <div key={hr.iso} style={{ textAlign: 'center', minWidth: 44 }}>
              <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>{fmtHour(DateTime.fromISO(hr.iso).hour)}</div>
              <WeatherGlyph condition={hr.condition} night={hr.night === true} size={18} />
              <div style={{ fontSize: 'var(--fs-caption)' }}>{hr.temp}°</div>
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}

function NewsSection({ items, loading, failed, onRefresh }: { items: Today['news']; loading: boolean; failed: boolean; onRefresh: () => void }): React.JSX.Element {
  const [handoff, endHandoff] = useHandoff(loading);
  if (failed) {
    return <Section title={STRINGS.workspace.today.widgets.news} empty={STRINGS.workspace.today.loadFailed} action={{ label: STRINGS.workspace.today.refresh, onClick: onRefresh }} />;
  }
  if (loading) {
    return (
      <Section title={STRINGS.workspace.today.widgets.news} empty={null}>
        <Skeleton height={120} />
      </Section>
    );
  }
  return (
    <Section
      title={STRINGS.workspace.today.widgets.news}
      empty={items.length === 0 ? STRINGS.workspace.today.emptyNews : null}
      action={{ label: STRINGS.workspace.today.refresh, onClick: onRefresh }}
    >
      <div className={handoff ? 'apollo-reveal' : undefined} onAnimationEnd={endHandoff}>
      {items.map((n) => (
        // A headline opens its story in the browser (windows.ts sends https links to the system browser).
        <Row key={n.url} href={n.url}>
          {n.topic ? <span style={{ color: 'var(--accent-text)', fontSize: 'var(--fs-caption)', fontWeight: 600, flexShrink: 0, width: 96 }}>{n.topic}</span> : null}
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.title}</span>
          <span style={{ color: 'var(--text-3)', fontSize: 'var(--fs-caption)', flexShrink: 0, marginLeft: 'var(--sp-2)' }}>{n.source}</span>
        </Row>
      ))}
      </div>
    </Section>
  );
}

/** A soft block that holds a section's place while its data is on the way, with a light sweeping over it. */
function Skeleton({ height }: { height: number }): React.JSX.Element {
  return <div aria-hidden="true" className="apollo-shimmer" style={{ height, borderRadius: 'var(--radius-card)' }} />;
}

/**
 * Whether a section's content should be revealed by the same sweep that ran over its
 * placeholder: only when the placeholder was on screen first, so content that was already
 * there (Home opened again) just shows. The second value ends it once the sweep is over.
 */
function useHandoff(loading: boolean): [boolean, (e: React.AnimationEvent) => void] {
  const [handoff, setHandoff] = useState(loading);
  const end = (e: React.AnimationEvent): void => {
    if (e.target === e.currentTarget) setHandoff(false);
  };
  return [handoff, end];
}

function Section({
  title,
  empty,
  action,
  children,
}: {
  title: string;
  empty: string | null;
  action?: { label: string; onClick: () => void };
  children?: React.ReactNode;
}): React.JSX.Element {
  return (
    <section style={{ marginBottom: 'var(--sp-5)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--sp-2)' }}>
        <h2 style={{ fontSize: 'var(--fs-caption)', textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--text-3)', margin: 0 }}>
          {title}
        </h2>
        {action ? <RefreshButton label={action.label} onClick={action.onClick} /> : null}
      </div>
      {empty ? <Empty text={empty} /> : children}
    </section>
  );
}

/** Turns while it works, and for at least one full turn so a quick refresh is still seen. */
function RefreshButton({ label, onClick }: { label: string; onClick: () => void }): React.JSX.Element {
  const [spinning, setSpinning] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const press = (): void => {
    if (spinning) return;
    setSpinning(true);
    onClick();
    timer.current = setTimeout(() => setSpinning(false), 800);
  };
  return (
    <button onClick={press} aria-label={label} title={label} aria-busy={spinning} style={iconButton}>
      <span className={spinning ? 'apollo-spin' : undefined} style={{ display: 'flex' }}>
        <Icon name="retry" size={14} />
      </span>
    </button>
  );
}

function Row({ children, onClick, href }: { children: React.ReactNode; onClick?: () => void; href?: string }): React.JSX.Element {
  const Tag = href ? 'a' : 'div';
  return (
    <Tag
      {...(href ? { href, target: '_blank', rel: 'noreferrer' } : {})}
      onClick={onClick}
      className={onClick || href ? 'apollo-row apollo-row-link' : 'apollo-row'}
      style={{
        color: 'inherit',
        textDecoration: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 'var(--sp-2) var(--sp-3)',
        borderRadius: 'var(--radius-ctl)',
        cursor: onClick || href ? 'pointer' : 'default',
        borderWidth: 1,
        borderStyle: 'solid',
        marginBottom: 'var(--sp-1)',
      }}
    >
      {children}
    </Tag>
  );
}

function Empty({ text }: { text: string }): React.JSX.Element {
  return <EmptyState text={text} />;
}

const iconButton: React.CSSProperties = {
  display: 'flex',
  border: 'none',
  background: 'transparent',
  color: 'var(--text-3)',
  cursor: 'pointer',
  borderRadius: '50%',
  padding: 4,
};
