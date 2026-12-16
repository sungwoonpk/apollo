import React, { useEffect, useRef, useState } from 'react';
import { STRINGS } from '@apollo/shared';
import { Icon, type IconName } from '../../components/Icon';
import { FolderPanel } from './FolderMenu';

export interface AddAction {
  key: string;
  label: string;
  icon: IconName;
  onPick: () => void;
}

/**
 * One round "+" that says what can be added: pick a kind (a note, a To Do file,
 * a folder) from a short list. Choosing a folder turns the list into the panel
 * for naming it. Replaces two side-by-side buttons that were easy to mix up.
 */
export function AddMenu({
  actions,
  folder,
}: {
  actions: AddAction[];
  folder: { label: string; presets?: readonly string[]; existing: string[]; addLabel: string; onCreate: (name: string) => void };
}): React.JSX.Element {
  const [view, setView] = useState<'closed' | 'list' | 'folder'>('closed');
  const rootRef = useRef<HTMLDivElement>(null);
  const close = (): void => setView('closed');

  // Pressing anywhere else, or Escape, puts it away.
  useEffect(() => {
    if (view === 'closed') return;
    const away = (e: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) close();
    };
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('mousedown', away);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('mousedown', away);
      window.removeEventListener('keydown', key);
    };
  }, [view]);

  return (
    <div ref={rootRef} style={{ position: 'relative', flexShrink: 0 }}>
      <button
        type="button"
        onClick={() => setView((v) => (v === 'closed' ? 'list' : 'closed'))}
        aria-label={STRINGS.workspace.notes.add}
        title={STRINGS.workspace.notes.add}
        aria-haspopup="menu"
        aria-expanded={view !== 'closed'}
        style={{
          width: 34, height: 34, padding: 0, borderRadius: '50%', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'var(--accent)', color: '#fff',
        }}
      >
        <Icon name="plus" size={16} />
      </button>
      {view !== 'closed' ? (
        <div role="menu" className="apollo-pop" style={card}>
          {view === 'list' ? (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {actions.map((a) => (
                <button
                  key={a.key}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    if (a.key === 'folder') setView('folder');
                    else {
                      close();
                      a.onPick();
                    }
                  }}
                  style={item}
                >
                  <span style={{ display: 'flex', color: 'var(--text-2)' }}><Icon name={a.icon} size={16} /></span>
                  {a.label}
                </button>
              ))}
            </div>
          ) : (
            <FolderPanel
              presets={folder.presets}
              existing={folder.existing}
              addLabel={folder.addLabel}
              onCreate={(name) => {
                close();
                folder.onCreate(name);
              }}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}

const card: React.CSSProperties = {
  position: 'absolute', top: 'calc(100% + 6px)', right: 0, transformOrigin: 'top right', zIndex: 30, width: 252, maxHeight: 360, overflowY: 'auto',
  padding: 'var(--sp-1)', borderRadius: 'var(--radius-card)', background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)',
};
const item: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', textAlign: 'left', border: 'none', background: 'transparent', color: 'var(--text-1)', cursor: 'pointer',
  padding: 'var(--sp-2) var(--sp-3)', borderRadius: 'var(--radius-ctl)', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)',
};
