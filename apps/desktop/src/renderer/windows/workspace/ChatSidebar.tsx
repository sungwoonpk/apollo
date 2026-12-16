import { Icon } from '../../components/Icon';
import React, { useEffect, useRef, useState } from 'react';
import { STRINGS } from '@apollo/shared';
import { filterConversations, groupConversations, type ConversationSummary } from '../../components/chat/sidebarModel';
import { EmptyState } from '../../components/EmptyState';
import { paneSearchInput, paneHeadHeight } from '../../ui/controls';
import { HoldButton } from '../../components/HoldButton';
import { lastRead, rememberRead } from '../../lib/useLive';
import * as ui from '../../ui/controls';

export type { ConversationSummary };

export interface ChatSidebarProps {
  activeConvId: string | null;
  historyEnabled: boolean;
  /** Bumped by the view when list order/titles may have changed. */
  refreshTick: number;
  onNewChat: () => void;
  onSelect: (id: string) => void;
  /** A conversation was deleted, so the view can leave it if it is the one open. */
  onDeleted?: (id: string) => void;
}

const COLLAPSE_KEY = 'apollo.chat.sidebarCollapsed';

/**
 * K2 conversation sidebar: search, a round "+" for a new chat, grouped list (Pinned/Today/
 * Yesterday/Previous 7 days/Older), per-row Rename/Pin/Delete, collapsible
 * (persisted), and the history-disabled notice.
 */
export function ChatSidebar({ activeConvId, historyEnabled, refreshTick, onNewChat, onSelect, onDeleted }: ChatSidebarProps): React.JSX.Element {
  // Null until the first list arrives, so "no chats" never flashes before it.
  const [conversations, setConversations] = useState<ConversationSummary[] | null>(() => lastRead<ConversationSummary[]>('conversations.list'));
  const [filter, setFilter] = useState('');
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const reload = (): void => {
    // A failed read shows what it has (or the empty list), never a list that waits forever.
    void window.apollo.call('conversations.list', { limit: 100 }).then(
      (list) => {
        rememberRead('conversations.list', list);
        setConversations(list);
      },
      () => setConversations((c) => c ?? []),
    );
  };

  useEffect(() => {
    if (historyEnabled) reload();
  }, [historyEnabled, refreshTick, activeConvId]);

  useEffect(() => {
    const close = (e: MouseEvent): void => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuFor(null);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);

  const toggleCollapsed = (): void => {
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      return !c;
    });
  };

  const s = STRINGS.workspace.chat;

  if (collapsed) {
    return (
      <aside style={{ width: 44, flexShrink: 0, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 'var(--sp-3)', gap: 'var(--sp-2)' }}>
        <button onClick={toggleCollapsed} title={s.expandSidebar} aria-label={s.expandSidebar} style={iconBtn}><Icon name="chevrons" size={14} /></button>
        <button onClick={onNewChat} title={s.newChat} aria-label={s.newChat} style={iconBtn}><Icon name="plus" size={14} /></button>
      </aside>
    );
  }

  const rename = (id: string, title: string): void => {
    void window.apollo.call('conversations.rename', { id, title }).then(() => {
      setRenaming(null);
      reload();
    });
  };
  const setPinned = (id: string, pinned: boolean): void => {
    void window.apollo.call('conversations.pin', { id, pinned }).then(reload);
  };
  const del = (id: string): void => {
    void window.apollo.call('conversations.delete', { id }).then(() => {
      setConfirmDelete(null);
      reload();
      onDeleted?.(id);
    });
  };

  const groups = groupConversations(filterConversations(conversations ?? [], filter));

  return (
    <aside style={{ width: 280, flexShrink: 0, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {/* The same top as Notes and To Do: the search box, then one round "+". */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', padding: 'var(--sp-3)', minHeight: paneHeadHeight, borderBottom: '1px solid var(--border)' }}>
        <button onClick={toggleCollapsed} title={s.collapseSidebar} aria-label={s.collapseSidebar} style={iconBtn}><span style={{ display: 'inline-flex', transform: 'rotate(180deg)' }}><Icon name="chevrons" size={14} /></span></button>
        {historyEnabled ? (
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={STRINGS.workspace.chats.filter} aria-label={STRINGS.workspace.chats.filter} style={{ ...filterStyle, flex: 1, minWidth: 0 }} />
        ) : (
          <span style={{ flex: 1 }} />
        )}
        <button onClick={onNewChat} title={s.newChat} aria-label={s.newChat} style={newChatStyle}>
          <Icon name="plus" size={16} />
        </button>
      </div>
      {!historyEnabled ? (
        <div style={{ padding: 'var(--sp-3)', fontSize: 'var(--fs-caption)', color: 'var(--text-3)', lineHeight: 1.5 }}>
          {s.historyDisabled}
          <button onClick={() => void window.apollo.call('settings.open', {})} style={linkStyle}>{s.historyDisabledLink}</button>
        </div>
      ) : (
        <>
          <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--sp-2) var(--sp-2) var(--sp-3)' }}>
            {conversations !== null && groups.length === 0 ? (
              <EmptyState text={STRINGS.workspace.chats.empty} />
            ) : null}
            {groups.map((g) => (
              <div key={g.label}>
                <div style={groupLabelStyle}>{g.label}</div>
                {g.conversations.map((c) => (
                  <div
                    key={c.id}
                    style={{
                      position: 'relative',
                      // The highlight belongs to the whole row. It used to live on
                      // the button alone, which excluded the timestamp line below
                      // and left the pill visibly clipped at the bottom.
                      background: c.id === activeConvId ? 'var(--accent-soft)' : 'transparent',
                      borderRadius: 'var(--radius-ctl)',
                      // No padding here: the room around the title belongs to the row
                      // button, so the whole highlighted row is what you can click.
                      marginBottom: 2,
                    }}
                  >
                    {renaming?.id === c.id ? (
                      <input
                        autoFocus
                        value={renaming.title}
                        aria-label={s.renamePrompt}
                        onChange={(e) => setRenaming({ id: c.id, title: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') rename(c.id, renaming.title);
                          else if (e.key === 'Escape') setRenaming(null);
                        }}
                        onBlur={() => setRenaming(null)}
                        style={{ ...filterStyle, margin: 'var(--sp-1) 0' }}
                      />
                    ) : (
                      <button
                        onClick={() => onSelect(c.id)}
                        onContextMenu={(e) => { e.preventDefault(); setMenuFor(c.id); }}
                        aria-current={c.id === activeConvId ? 'true' : undefined}
                        style={rowStyle}
                      >
                        {c.pinned ? (
                          <span style={{ color: 'var(--accent-text)', display: 'flex' }} title={s.groupPinned}>
                            <Icon name="pin" size={13} filled />
                          </span>
                        ) : null}
                        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'left' }}>
                          {c.title}
                        </span>
                        <span
                          role="button"
                          tabIndex={0}
                          aria-label={s.rowMenu}
                          onClick={(e) => { e.stopPropagation(); setMenuFor(menuFor === c.id ? null : c.id); }}
                          style={{ color: 'var(--text-3)', width: 28, height: 28, margin: '-4px -6px -4px 0', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', flexShrink: 0 }}
                        >
                          ⋯
                        </span>
                      </button>
                    )}
                    {menuFor === c.id ? (
                      <div ref={menuRef} className="apollo-pop" style={menuStyle}>
                        <button style={menuItem} onClick={() => { setMenuFor(null); setRenaming({ id: c.id, title: c.title }); }}>{s.rename}</button>
                        <button style={menuItem} onClick={() => { setMenuFor(null); setPinned(c.id, !c.pinned); }}>{c.pinned ? s.unpin : s.pin}</button>
                        {/* A chat deleted is gone for good, so Delete takes a held press. */}
                        <HoldButton
                          style={{ ...menuItem, color: 'var(--danger)' }}
                          onConfirm={() => { setMenuFor(null); del(c.id); }}
                          onPlainPress={() => { setMenuFor(null); setConfirmDelete(c.id); }}
                        >
                          {STRINGS.workspace.chats.delete}
                        </HoldButton>
                      </div>
                    ) : null}
                    {confirmDelete === c.id ? (
                      <div style={{ padding: 'var(--sp-2)', fontSize: 'var(--fs-caption)', color: 'var(--text-2)' }}>
                        {STRINGS.workspace.chats.deleteConfirm}
                        <div style={{ display: 'flex', gap: 'var(--sp-2)', marginTop: 'var(--sp-1)' }}>
                          <button style={{ ...menuItem, color: 'var(--danger)', border: '1px solid var(--border)', borderRadius: 'var(--radius-ctl)' }} onClick={() => del(c.id)}>{STRINGS.workspace.chats.delete}</button>
                          <button style={{ ...menuItem, border: '1px solid var(--border)', borderRadius: 'var(--radius-ctl)' }} onClick={() => setConfirmDelete(null)}>{STRINGS.gcal.cancel}</button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </aside>
  );
}

const newChatStyle: React.CSSProperties = {
  width: 34, height: 34, padding: 0, borderRadius: '50%', border: 'none', cursor: 'pointer', flexShrink: 0,
  display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--accent)', color: '#fff',
};

const iconBtn: React.CSSProperties = {
  width: 32, height: 32, border: 'none', background: 'transparent', color: 'var(--text-2)',
  borderRadius: '50%', cursor: 'pointer', fontSize: 'var(--fs-caption)', fontFamily: 'var(--font-sans)', flexShrink: 0,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0,
};

const filterStyle: React.CSSProperties = paneSearchInput;

const groupLabelStyle: React.CSSProperties = {
  padding: 'var(--sp-2) var(--sp-2) var(--sp-1)', fontSize: 10, color: 'var(--text-3)',
  textTransform: 'uppercase', letterSpacing: '0.04em',
};

const rowStyle: React.CSSProperties = {
  display: 'flex', width: '100%', alignItems: 'center', gap: 'var(--sp-1)',
  border: 'none', cursor: 'pointer', padding: 'var(--sp-2) var(--sp-3)', minHeight: 36, boxSizing: 'border-box', borderRadius: 'var(--radius-ctl)',
  color: 'var(--text-1)', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)', background: 'transparent',
};

const menuStyle: React.CSSProperties = {
  position: 'absolute', right: 4, top: 26, transformOrigin: 'top right', zIndex: 20, background: 'var(--surface)',
  border: '1px solid var(--border)', borderRadius: 'var(--radius-ctl)', boxShadow: 'var(--shadow-card)',
  // As wide as its longest word (plus padding), no wider.
  display: 'flex', flexDirection: 'column', width: 'max-content', padding: 4,
};

const menuItem: React.CSSProperties = {
  border: 'none', background: 'transparent', color: 'var(--text-1)', textAlign: 'left',
  padding: 'var(--sp-1) var(--sp-3)', borderRadius: 'var(--radius-ctl)', cursor: 'pointer', fontSize: 'var(--fs-caption)', fontFamily: 'var(--font-sans)',
};

const linkStyle: React.CSSProperties = { ...ui.linkBtn, display: 'block', marginTop: 'var(--sp-2)' };
