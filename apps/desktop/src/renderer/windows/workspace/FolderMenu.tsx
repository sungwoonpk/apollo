import React, { useState } from 'react';
import { STRINGS } from '@apollo/shared';
import * as ui from '../../ui/controls';
import { Icon } from '../../components/Icon';

/**
 * The panel for making a folder: a box for its name, and (when there are any)
 * common names to pick in one press, most used first. Used by To Do and by Notes.
 */
export function FolderPanel({
  presets = [],
  existing,
  addLabel,
  onCreate,
}: {
  presets?: readonly string[];
  existing: string[];
  addLabel: string;
  onCreate: (name: string) => void;
}): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const taken = new Set(existing.map((e) => e.trim().toLowerCase()));
  const open = presets.filter((p) => !taken.has(p.toLowerCase()));
  const [name, setName] = useState('');
  const ready = name.trim().length > 0;
  return (
    <div style={{ padding: 'var(--sp-2)' }}>
      <div style={{ display: 'flex', gap: 'var(--sp-2)' }}>
        <input
          autoFocus
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && ready) { e.preventDefault(); onCreate(name.trim()); } }}
          placeholder={n.folderName}
          aria-label={n.folderName}
          style={{ ...ui.field, flex: 1, minWidth: 0 }}
        />
        <button type="button" disabled={!ready} onClick={() => onCreate(name.trim())} style={{ ...ui.small(ui.primaryBtn), flexShrink: 0, opacity: ready ? 1 : 0.5, cursor: ready ? 'pointer' : 'default' }}>
          {addLabel}
        </button>
      </div>
      {open.length > 0 ? (
        <>
          <div style={{ margin: 'var(--sp-3) var(--sp-1) var(--sp-2)', fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>{n.folderSuggestions}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)' }}>
            {open.map((p) => (
              <button key={p} type="button" onClick={() => onCreate(p)} style={chip}>{p}</button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

const chip: React.CSSProperties = {
  border: 'none', borderRadius: 999, background: 'var(--surface-2)', color: 'var(--text-1)', cursor: 'pointer',
  padding: '5px 12px', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)',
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

