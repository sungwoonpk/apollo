import React, { useEffect, useRef, useState } from 'react';
import { STRINGS } from '@apollo/shared';
import * as ui from '../../ui/controls';
import { Icon } from '../../components/Icon';

/**
 * What an Add Folder button opens: common names to pick (when there are any)
 * and a box to type one's own. Used by To Do and by Notes.
 */
export function FolderMenu({
  presets = [],
  existing,
  addLabel,
  onCreate,
  onClose,
}: {
  presets?: readonly string[];
  existing: string[];
  addLabel: string;
  onCreate: (name: string) => void;
  onClose: () => void;
}): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const taken = new Set(existing.map((e) => e.trim().toLowerCase()));
  const open = presets.filter((p) => !taken.has(p.toLowerCase()));
  const [custom, setCustom] = useState(open.length === 0);
  const [name, setName] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  // Pressing anywhere else, or Escape, puts it away.
  useEffect(() => {
    const away = (e: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', away);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('mousedown', away);
      window.removeEventListener('keydown', key);
    };
  }, [onClose]);

  return (
    <div ref={rootRef} role="menu" style={menuCard}>
      {!custom ? (
        <>
          {open.map((p) => (
            <button key={p} type="button" role="menuitem" onClick={() => onCreate(p)} style={menuItem}>{p}</button>
          ))}
          <button type="button" role="menuitem" onClick={() => setCustom(true)} style={{ ...menuItem, color: 'var(--accent-text)', fontWeight: 500 }}>{n.todoCustomName}</button>
        </>
      ) : (
        <div style={{ display: 'flex', gap: 'var(--sp-2)', padding: 'var(--sp-1)' }}>
          <input
            autoFocus
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && name.trim()) { e.preventDefault(); onCreate(name.trim()); } }}
            placeholder={n.folderName}
            aria-label={n.folderName}
            style={{ ...ui.field, flex: 1, minWidth: 0 }}
          />
          <button type="button" disabled={!name.trim()} onClick={() => onCreate(name.trim())} style={{ ...ui.small(ui.primaryBtn), flexShrink: 0, opacity: name.trim() ? 1 : 0.5, cursor: name.trim() ? 'pointer' : 'default' }}>
            {addLabel}
          </button>
        </div>
      )}
    </div>
  );
}

const menuCard: React.CSSProperties = {
  position: 'absolute', top: 'calc(100% + 6px)', left: 0, right: 0, zIndex: 30, maxHeight: 320, overflowY: 'auto',
  padding: 'var(--sp-1)', borderRadius: 'var(--radius-card)', background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)',
  display: 'flex', flexDirection: 'column',
};
const menuItem: React.CSSProperties = {
  textAlign: 'left', border: 'none', background: 'transparent', color: 'var(--text-1)', cursor: 'pointer',
  padding: 'var(--sp-2) var(--sp-3)', borderRadius: 'var(--radius-ctl)', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)',
};

/** A folder's arrow and icon, for the start of a folder row. */
export function FolderMark({ open }: { open: boolean }): React.JSX.Element {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--text-2)' }}>
      <span style={{ display: 'inline-flex', transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 120ms ease' }}>
        <Icon name="chevron" size={12} />
      </span>
      <Icon name="folder" size={15} />
    </span>
  );
}

