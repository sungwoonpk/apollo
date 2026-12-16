import React, { useCallback, useEffect, useState } from 'react';
import { Icon, type IconName } from '../../components/Icon';
import { AccountMenu } from '../../components/AccountMenu';
import { assistantReadiness, matchesBinding, shortcut, STRINGS, type AuthStatus, type ReadinessState } from '@apollo/shared';
import { useFormatInit, useNavigate, useSettings } from '../../lib/useLive';
import { TodayView } from './TodayView';
import { CalendarView } from './CalendarView';
import { NotesView } from './NotesView';
import { TodoView } from './TodoView';
import { ChatView } from './ChatView';
import { OmniSearch } from './OmniSearch';
import { ShortcutsHelp } from './ShortcutsHelp';
import { SignInDialog } from '../../components/auth/SignInDialog';

/** Match a keyboard event against a registered shortcut id (single source, I6). */
function isShortcut(id: string, e: KeyboardEvent): boolean {
  const b = shortcut(id)?.binding;
  return !!b && matchesBinding(b, e);
}

type View = 'chat' | 'today' | 'calendar' | 'notes' | 'todo';

// Wide enough for icon + label. The rail was icon-only, so every destination
// relied on a tooltip nobody hovers for.
const RAIL_W = 168;
// Folded: icons only.
const RAIL_W_FOLDED = 60;
const RAIL_FOLDED_KEY = 'apollo.railFolded';

export function WorkspaceApp(): React.JSX.Element {
  useFormatInit();
  const [view, setView] = useState<View>('today'); // L2: Today is the default landing view
  // Open by default; the choice is kept for the next start.
  const [folded, setFolded] = useState<boolean>(() => window.localStorage.getItem(RAIL_FOLDED_KEY) === '1');
  const toggleRail = (): void => {
    setFolded((f) => {
      window.localStorage.setItem(RAIL_FOLDED_KEY, f ? '0' : '1');
      return !f;
    });
  };
  const [navDateIso, setNavDateIso] = useState<string | undefined>(undefined);
  const [navNoteId, setNavNoteId] = useState<string | undefined>(undefined);
  const [navConvId, setNavConvId] = useState<string | undefined>(undefined);
  // Counts every jump to a note or a day. Part of the view's key, so the jump lands even when that view is already open.
  const [navTick, setNavTick] = useState(0);
  const [omniOpen, setOmniOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const closeSignIn = useCallback(() => setSignInOpen(false), []);
  const [undoToast, setUndoToast] = useState<string | null>(null);
  const [mode, setMode] = useState<'managed' | 'byok'>('managed');
  const [showKeys, setShowKeys] = useState(false);
  const [accounts, setAccounts] = useState(false);
  const [readiness, setReadiness] = useState<ReadinessState>({ kind: 'ready' });
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [appliedDefault, setAppliedDefault] = useState(false);
  const settings = useSettings();

  // K1: land on the configured default view once settings arrive (deep links
  // win; adjust-during-render keeps this cascade-free).
  if (!appliedDefault && settings) {
    setAppliedDefault(true);
    setView((v) => (v === 'today' ? settings.workspace.defaultView : v));
  }

  /**
   * L5 readiness, computed at the source. In managed mode this keys off auth
   * (a sign-in prompt) and NEVER off local keys, the old "add your Anthropic
   * and Deepgram keys" banner is gone. BYOK builds keep the keys message.
   */
  useEffect(() => {
    let alive = true;
    const recompute = async (authStatus: AuthStatus): Promise<void> => {
      const { mode, showKeys, accounts } = await window.apollo.call('app.mode', {});
      setMode(mode);
      setShowKeys(showKeys);
      setAccounts(accounts);
      const info = mode === 'byok' ? await window.apollo.call('keys.info', {}) : [];
      const has = (p: string): boolean => info.some((k) => k.provider === p && k.configured);
      if (!alive) return;
      setReadiness(assistantReadiness({ mode, authStatus, hasLlmKey: has('anthropic'), hasSttKey: has('deepgram') }));
    };
    void window.apollo.call('auth.status', {}).then((s) => void recompute(s.status));
    const off = window.apollo.on('auth.state', (s) => void recompute(s.status));
    return () => {
      alive = false;
      off();
    };
  }, []);

  // I3 global undo: Cmd/Ctrl+Z reverses the most recent action across surfaces,
  // including after a per-action toast has expired (up to 10 back).
  const undoLatest = useCallback(() => {
    void window.apollo.call('undo.latest', {}).then((r) => {
      setUndoToast(r.ok && r.label ? STRINGS.workspace.undo.undid(r.label) : STRINGS.workspace.undo.nothing);
      window.setTimeout(() => setUndoToast(null), 3000);
    });
  }, []);

  useNavigate((v, dateIso, noteId, convId) => {
    setView(v);
    setNavDateIso(dateIso);
    setNavNoteId(noteId);
    setNavConvId(convId);
  });

  const go = useCallback((v: View) => {
    setView(v);
    setNavDateIso(undefined);
    setNavNoteId(undefined);
    setNavConvId(undefined);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      // I6: bindings come from the shortcuts registry so help + behavior stay in sync.
      if (isShortcut('workspace.omnisearch', e)) { setOmniOpen((v) => !v); e.preventDefault(); }
      else if ((isShortcut('workspace.help', e) || isShortcut('workspace.helpAlt', e)) && !isTyping(e)) { setHelpOpen((v) => !v); e.preventDefault(); }
      else if (isShortcut('workspace.undo', e) && !isTyping(e)) { undoLatest(); e.preventDefault(); }
      else if (isShortcut('workspace.chat', e)) { go('chat'); e.preventDefault(); }
      else if (isShortcut('workspace.today', e)) { go('today'); e.preventDefault(); }
      else if (isShortcut('workspace.calendar', e)) { go('calendar'); e.preventDefault(); }
      else if (isShortcut('workspace.notes', e)) { go('notes'); e.preventDefault(); }
      else if (isShortcut('workspace.todo', e)) { go('todo'); e.preventDefault(); }
      else if (isShortcut('calendar.today', e) && !isTyping(e)) { go('today'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, undoLatest]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: 'var(--bg)', color: 'var(--text-1)' }}>
      {readiness.kind !== 'ready' && !bannerDismissed ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', padding: 'var(--sp-2) var(--sp-4)', background: 'var(--accent-soft)', borderBottom: '1px solid var(--border)', fontSize: 'var(--fs-caption)' }}>
          <span style={{ flex: 1 }}>
            {readiness.kind === 'signInRequired'
              ? STRINGS.onboarding.signInBanner
              : readiness.kind === 'quotaExceeded'
                ? STRINGS.errors.QUOTA_EXCEEDED
                : STRINGS.onboarding.byokKeysBanner}
          </span>
          {/* Only show an action that leads somewhere: sign-in always does;
              the byok "set up" button is a dead end when the credentials
              screen is hidden, so it appears only when that screen exists. */}
          {readiness.kind === 'signInRequired' || showKeys ? (
            <button
              onClick={() => (readiness.kind === 'signInRequired' ? setSignInOpen(true) : void window.apollo.call('settings.open', {}))}
              style={{ border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-1)', borderRadius: 'var(--radius-ctl)', padding: '1px var(--sp-2)', cursor: 'pointer', fontSize: 'var(--fs-caption)', fontFamily: 'var(--font-sans)' }}
            >
              {readiness.kind === 'signInRequired' ? STRINGS.onboarding.signInAction : STRINGS.onboarding.byokKeysAction}
            </button>
          ) : null}
          <button className="apollo-x" onClick={() => setBannerDismissed(true)} aria-label={STRINGS.onboarding.dismiss} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-3)' }}><Icon name="close" size={14} /></button>
        </div>
      ) : null}
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <nav
        style={{
          width: folded ? RAIL_W_FOLDED : RAIL_W,
          flexShrink: 0,
          borderRight: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          padding: 'var(--sp-3) var(--sp-2)',
          gap: 2,
        }}
      >
        {/* The app's name in the middle with the fold button at the left; folded, only the button stays. */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', height: 38, marginBottom: 'var(--sp-2)' }}>
          <button
            type="button"
            onClick={toggleRail}
            aria-label={folded ? STRINGS.workspace.nav.expand : STRINGS.workspace.nav.collapse}
            title={folded ? STRINGS.workspace.nav.expand : STRINGS.workspace.nav.collapse}
            style={{ position: folded ? 'static' : 'absolute', left: 0, width: 28, height: 28, padding: 0, border: 'none', borderRadius: '50%', background: 'transparent', color: 'var(--text-2)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
          >
            <Icon name="sidebar" size={17} />
          </button>
          {folded ? null : <span style={{ fontSize: 18, fontWeight: 600, letterSpacing: -0.3, color: 'var(--text-1)' }}>{STRINGS.workspace.nav.appName}</span>}
        </div>
        <RailButton folded={folded} label={STRINGS.workspace.nav.today} active={view === 'today'} onClick={() => go('today')} icon="home" />
        <RailButton folded={folded} label={STRINGS.workspace.nav.calendar} active={view === 'calendar'} onClick={() => go('calendar')} icon="calendar" />
        <RailButton folded={folded} label={STRINGS.workspace.nav.chat} active={view === 'chat'} onClick={() => go('chat')} icon="chat" />
        <RailButton folded={folded} label={STRINGS.workspace.nav.notes} active={view === 'notes'} onClick={() => go('notes')} icon="note" />
        <RailButton folded={folded} label={STRINGS.workspace.nav.todo} active={view === 'todo'} onClick={() => go('todo')} icon="checklist" />
        <div style={{ flex: 1 }} />
        {/* The account row replaces the gear: Settings and Log out both live in
            its menu, so signing out is one click from anywhere rather than
            buried at the bottom of a Settings tab. */}
        <AccountMenu mode={mode} accounts={accounts} onHelp={() => setHelpOpen(true)} onSignIn={() => setSignInOpen(true)} compact={folded} />
      </nav>
      <main key={view} className="apollo-view" style={{ flex: 1, overflow: view === 'chat' ? 'hidden' : 'auto', display: view === 'chat' ? 'flex' : undefined }}>
        {view === 'chat' ? (
          <ChatView settings={settings} initialConvId={navConvId} />
        ) : view === 'today' ? (
          <TodayView
            settings={settings}
            onOpenCalendar={(dateIso) => { setView('calendar'); setNavDateIso(dateIso); }}
            onOpenTodo={(listId) => { setView('todo'); setNavNoteId(listId); setNavTick((n) => n + 1); }}
            onOpenNote={(noteId) => { setView('notes'); setNavNoteId(noteId); setNavTick((n) => n + 1); }}
          />
        ) : view === 'calendar' ? (
          <CalendarView key={`calendar-${navTick}`} settings={settings} initialDateIso={navDateIso} openDay={navDateIso !== undefined} />
        ) : view === 'todo' ? (
          <TodoView key={`todo-${navTick}`} initialId={navNoteId} />
        ) : (
          <NotesView key={`notes-${navTick}`} initialNoteId={navNoteId} />
        )}
      </main>
      </div>
      {undoToast ? (
        <div
          role="status"
          className="apollo-toast"
          style={{
            position: 'fixed', bottom: 'var(--sp-5)', left: '50%', transform: 'translateX(-50%)',
            background: 'var(--text-1)', color: 'var(--bg)', padding: 'var(--sp-2) var(--sp-4)',
            borderRadius: 'var(--radius-ctl)', fontSize: 'var(--fs-body)', boxShadow: 'var(--shadow-card)', zIndex: 100,
          }}
        >
          {undoToast}
        </div>
      ) : null}
      {helpOpen ? <ShortcutsHelp onClose={() => setHelpOpen(false)} /> : null}
      {signInOpen ? <SignInDialog onClose={closeSignIn} /> : null}
      {omniOpen ? (
        <OmniSearch
          onClose={() => setOmniOpen(false)}
          onNavigate={(t) => {
            if (t.view === 'notes') { setView(t.todo ? 'todo' : 'notes'); setNavNoteId(t.noteId); setNavDateIso(undefined); }
            else { setView('calendar'); setNavDateIso(t.dateIso); setNavNoteId(undefined); }
            setNavTick((n) => n + 1);
          }}
        />
      ) : null}
    </div>
  );
}

function isTyping(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

function RailButton({ label, icon, active, onClick, folded }: { label: string; icon: IconName; active: boolean; onClick: () => void; folded: boolean }): React.JSX.Element {
  return (
    <button
      onClick={onClick}
      title={folded ? label : undefined}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      style={{
        width: '100%',
        height: 38,
        borderRadius: 'var(--radius-ctl)',
        border: 'none',
        cursor: 'pointer',
        background: active ? 'var(--accent-soft)' : 'transparent',
        color: active ? 'var(--accent-text)' : 'var(--text-2)',
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--sp-2)',
        padding: '0 var(--sp-2)',
        justifyContent: folded ? 'center' : undefined,
        textAlign: 'left',
        fontFamily: 'var(--font-sans)',
        fontSize: 'var(--fs-body)',
        fontWeight: active ? 500 : 400,
      }}
    >
      <span style={{ width: 20, display: 'flex', justifyContent: 'center', flexShrink: 0 }} aria-hidden="true">
        <Icon name={icon} size={17} />
      </span>
      {folded ? null : <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>}
    </button>
  );
}
