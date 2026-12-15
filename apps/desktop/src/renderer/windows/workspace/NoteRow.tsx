import React, { useEffect, useRef, useState } from 'react';
import { fmtRelative, STRINGS, type NoteListItem } from '@apollo/shared';
import { Icon } from '../../components/Icon';
import { plainSnippet } from '../../lib/snippet';
import { Highlight } from '../../components/Highlight';

/** The toast with Undo that follows a delete. */
export function UndoToast({ onUndo, onExpire }: { onUndo: () => void; onExpire: () => void }): React.JSX.Element {
  useEffect(() => {
    const t = setTimeout(onExpire, 5000);
    return () => clearTimeout(t);
  }, [onExpire]);
  return (
    <div style={{ position: 'fixed', bottom: 'var(--sp-5)', left: '50%', transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', padding: 'var(--sp-2) var(--sp-4)', background: 'var(--text-1)', color: 'var(--bg)', borderRadius: 'var(--radius-ctl)', boxShadow: 'var(--shadow-card)', zIndex: 200 }}>
      <span style={{ fontSize: 'var(--fs-body)' }}>{STRINGS.workspace.notes.deletedToast}</span>
      <button onClick={onUndo} style={{ background: 'transparent', border: 'none', color: 'var(--accent-inverse)', cursor: 'pointer', fontWeight: 600, fontSize: 'var(--fs-body)' }}>
        {STRINGS.workspace.notes.undo}
      </button>
    </div>
  );
}

const SWIPE_REVEAL = 64;

/**
 * A note in the list. Swipe it left (drag, or two fingers on a trackpad) and a
 * trash button appears under it; pressing that moves the note to the Trash.
 */
export function NoteRow({
  note,
  active,
  onClick,
  onDelete,
  highlight = '',
  leading,
}: {
  note: NoteListItem;
  active: boolean;
  onClick: () => void;
  onDelete: () => void;
  highlight?: string;
  /** Shown before the title, such as a folder's arrow and icon. */
  leading?: React.ReactNode;
}): React.JSX.Element {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; from: number; moved: boolean } | null>(null);
  const swallowClick = useRef(false);
  const wheelTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const open = offset <= -SWIPE_REVEAL / 2;

  const settle = (value: number): void => setOffset(value < -SWIPE_REVEAL / 2 ? -SWIPE_REVEAL : 0);

  // Anything pressed outside this row closes it again.
  useEffect(() => {
    if (offset === 0) return;
    const away = (e: PointerEvent): void => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOffset(0);
    };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [offset]);

  const clamp = (v: number): number => Math.max(-SWIPE_REVEAL, Math.min(0, v));

  return (
    <div ref={rootRef} style={{ position: 'relative', overflow: 'hidden', borderRadius: 'var(--radius-ctl)', marginBottom: 2 }}>
      <button
        type="button"
        tabIndex={open ? 0 : -1}
        aria-hidden={!open}
        aria-label={STRINGS.workspace.notes.delete}
        title={STRINGS.workspace.notes.delete}
        onClick={onDelete}
        style={{
          position: 'absolute', top: 0, right: 0, bottom: 0, width: SWIPE_REVEAL, border: 'none', cursor: 'pointer',
          // Not there at all until the row is pulled aside, so a see-through row cannot show it.
          visibility: offset === 0 ? 'hidden' : 'visible',
          background: 'var(--danger-fill)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        <Icon name="trash" size={18} />
      </button>
      <button
        onClick={() => {
          if (swallowClick.current) { swallowClick.current = false; return; }
          if (offset !== 0) { setOffset(0); return; }
          onClick();
        }}
        onKeyDown={(e) => { if (e.key === 'Delete') { e.preventDefault(); onDelete(); } }}
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, from: offset, moved: false }; }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          if (!d.moved) {
            if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - d.y)) return;
            d.moved = true;
            setDragging(true);
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          setOffset(clamp(d.from + dx));
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (!d?.moved) return;
          swallowClick.current = true;
          setDragging(false);
          settle(clamp(d.from + (e.clientX - d.x)));
        }}
        onPointerCancel={() => { drag.current = null; setDragging(false); settle(offset); }}
        onWheel={(e) => {
          // Two fingers sideways on a trackpad.
          if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
          setDragging(true);
          setOffset((o) => clamp(o - e.deltaX));
          if (wheelTimer.current) clearTimeout(wheelTimer.current);
          wheelTimer.current = setTimeout(() => {
            setDragging(false);
            setOffset((o) => (o < -SWIPE_REVEAL / 2 ? -SWIPE_REVEAL : 0));
          }, 140);
        }}
        style={{
          display: 'block', width: '100%', textAlign: 'left', padding: 'var(--sp-2) var(--sp-3)',
          borderRadius: 'var(--radius-ctl)', border: 'none', cursor: 'pointer', touchAction: 'pan-y',
          // Opaque either way: the highlight color is see-through, so it sits on the page color.
          background: active ? 'linear-gradient(var(--accent-soft), var(--accent-soft)), var(--bg)' : 'var(--bg)',
          transform: `translateX(${offset}px)`, transition: dragging ? 'none' : 'transform 160ms ease',
          position: 'relative',
        }}
      >
        {/* A folder's mark sits in its own column, so the count lines up under the name, not under the mark. */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--sp-1)' }}>
          {leading ? <span style={{ display: 'flex', alignItems: 'center', height: '1lh', fontSize: 'var(--fs-body)' }}>{leading}</span> : null}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-1)' }}>
              {/* A pinned note has to read as pinned wherever it appears, not only by
                  sitting under the Pinned heading, search results mix both. */}
              {note.pinned ? (
                <span style={{ color: 'var(--accent-text)', display: 'flex' }} title={STRINGS.workspace.notes.pinned}>
                  <Icon name="pin" size={12} filled />
                </span>
              ) : null}
              <div style={{ flex: 1, fontSize: 'var(--fs-body)', fontWeight: 500, color: 'var(--text-1)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                <Highlight text={note.title || STRINGS.workspace.notes.untitled} query={highlight} />
              </div>
            </div>
            <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {highlight ? <Highlight text={plainSnippet(note.snippet ?? '')} query={highlight} /> : plainSnippet(note.snippet ?? '') || fmtRelative(note.updatedAt)}
            </div>
          </div>
        </div>
      </button>
    </div>
  );
}
