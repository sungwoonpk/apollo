import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fmtRelative, STRINGS, type NoteListItem } from '@apollo/shared';
import { Icon } from '../../components/Icon';
import { plainSnippet } from '../../lib/snippet';
import { Highlight } from '../../components/Highlight';

/** The toast with Undo that follows a delete. */
export function UndoToast({ onUndo, onExpire, message }: { onUndo: () => void; onExpire: () => void; message?: string }): React.JSX.Element {
  useEffect(() => {
    const t = setTimeout(onExpire, 5000);
    return () => clearTimeout(t);
  }, [onExpire]);
  return (
    <div className="apollo-toast" style={{ position: 'fixed', bottom: 'var(--sp-5)', left: '50%', transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', padding: 'var(--sp-2) var(--sp-4)', background: 'var(--text-1)', color: 'var(--bg)', borderRadius: 'var(--radius-ctl)', boxShadow: 'var(--shadow-card)', zIndex: 200 }}>
      <span style={{ fontSize: 'var(--fs-body)' }}>{message ?? STRINGS.workspace.notes.deletedToast}</span>
      <button onClick={onUndo} style={{ background: 'transparent', border: 'none', color: 'var(--accent-inverse)', cursor: 'pointer', fontWeight: 600, fontSize: 'var(--fs-body)' }}>
        {STRINGS.workspace.notes.undo}
      </button>
    </div>
  );
}

const SWIPE_REVEAL = 64;
/** Moving a hair is a click; past this it is a gesture. */
const START = 6;

/** What a note being dragged to a folder reports to the list: where it is hovering, and where it was let go. */
export interface RowDrag {
  onStart: () => void;
  /** The folder id under the pointer, '' for the main list, null for nothing. */
  onHover: (target: string | null) => void;
  onDrop: (target: string | null) => void;
}

/** The folder id of the drop area under a point: '' is the main list, null is none. */
function dropTargetAt(x: number, y: number): string | null {
  const holder = document.elementFromPoint(x, y)?.closest('[data-drop-folder]');
  return holder ? (holder.getAttribute('data-drop-folder') ?? '') : null;
}

/**
 * A row in the list. Press and drag it:
 * - left: a trash button appears under it; pressing that moves the note to the Trash.
 * - right (when the row can be pinned): a pin button appears; pressing that pins or unpins it.
 * - up or down (when the row can be moved): it follows the pointer and goes into the folder it is let go over.
 * Nothing happens unless the button is held down, so a pointer or a trackpad swipe passing over rows
 * cannot trigger anything by accident.
 */
export function NoteRow({
  note,
  active,
  onClick,
  onDelete,
  onPin,
  drag: dragTo,
  selecting,
  trailing,
  highlight = '',
  leading,
}: {
  note: NoteListItem;
  active: boolean;
  onClick: () => void;
  onDelete: () => void;
  /** Pin or unpin this row; without it the row cannot be swiped right. */
  onPin?: () => void;
  /** Lets the row be dragged into a folder. */
  drag?: RowDrag;
  /** In select mode: the row shows a check box and a press toggles it, no swiping or dragging. */
  selecting?: { checked: boolean };
  highlight?: string;
  /** A round "+" at the end of the row, such as adding to a folder. It sits out of the way while the row is swiped. */
  trailing?: { label: string; onPress: () => void };
  /** Shown before the title, such as a folder's arrow and icon. */
  leading?: React.ReactNode;
}): React.JSX.Element {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  // A carried row hangs from the pointer and swings with how fast it is moved sideways (tilt, in degrees).
  const [carry, setCarry] = useState<{ x: number; y: number; tilt: number } | null>(null);
  const lastMove = useRef<{ x: number; t: number } | null>(null);
  const upright = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (upright.current) clearTimeout(upright.current); }, []);
  const rootRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; from: number; mode: 'none' | 'swipe' | 'move' } | null>(null);
  const swallowClick = useRef(false);
  const canPin = onPin !== undefined && !selecting;
  const canSwipe = !selecting;
  const deleteOpen = offset <= -SWIPE_REVEAL / 2;
  const pinOpen = offset >= SWIPE_REVEAL / 2;

  const settle = (value: number): void => setOffset(value < -SWIPE_REVEAL / 2 ? -SWIPE_REVEAL : canPin && value > SWIPE_REVEAL / 2 ? SWIPE_REVEAL : 0);
  const clamp = (v: number): number => Math.max(-SWIPE_REVEAL, Math.min(canPin ? SWIPE_REVEAL : 0, v));

  // Anything pressed outside this row closes it again.
  useEffect(() => {
    if (offset === 0) return;
    const away = (e: PointerEvent): void => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOffset(0);
    };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [offset]);

  // Escape lets go of a row being carried, without moving it.
  useEffect(() => {
    if (!carry) return;
    const key = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      drag.current = null;
      // The press is still held: its release must not count as a click on the row.
      swallowClick.current = true;
      setCarry(null);
      lastMove.current = null;
      dragTo?.onDrop(null);
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [carry, dragTo]);

  // A row carried away by a reload (it was deleted, say) must not leave the drop targets showing.
  const dropRef = useRef(dragTo);
  useEffect(() => {
    dropRef.current = dragTo;
  });
  useEffect(() => {
    return () => {
      if (drag.current?.mode === 'move') dropRef.current?.onDrop(null);
    };
  }, []);

  const autoScroll = (y: number): void => {
    const box = document.querySelector('[data-note-scroll]');
    if (!box) return;
    const r = box.getBoundingClientRect();
    if (y < r.top + 36) box.scrollTop -= 12;
    else if (y > r.bottom - 36) box.scrollTop += 12;
  };

  return (
    <div ref={rootRef} style={{ position: 'relative', overflow: 'hidden', borderRadius: 'var(--radius-ctl)', marginBottom: 2, opacity: carry ? 0.45 : 1 }}>
      {canPin ? (
        <button
          type="button"
          tabIndex={pinOpen ? 0 : -1}
          aria-hidden={!pinOpen}
          aria-label={note.pinned ? STRINGS.workspace.notes.unpin : STRINGS.workspace.notes.pin}
          title={note.pinned ? STRINGS.workspace.notes.unpin : STRINGS.workspace.notes.pin}
          onClick={() => { setOffset(0); onPin?.(); }}
          style={{
            position: 'absolute', top: 0, left: 0, bottom: 0, width: SWIPE_REVEAL, border: 'none', cursor: 'pointer',
            visibility: offset > 0 ? 'visible' : 'hidden',
            background: 'var(--accent)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <Icon name="pin" size={18} />
        </button>
      ) : null}
      {canSwipe ? (
        <button
          type="button"
          tabIndex={deleteOpen ? 0 : -1}
          aria-hidden={!deleteOpen}
          aria-label={STRINGS.workspace.notes.delete}
          title={STRINGS.workspace.notes.delete}
          onClick={onDelete}
          style={{
            position: 'absolute', top: 0, right: 0, bottom: 0, width: SWIPE_REVEAL, border: 'none', cursor: 'pointer',
            // Not there at all until the row is pulled aside, so a see-through row cannot show it.
            visibility: offset < 0 ? 'visible' : 'hidden',
            background: 'var(--danger-fill)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <Icon name="trash" size={18} />
        </button>
      ) : null}
      <button
        onClick={() => {
          if (swallowClick.current) { swallowClick.current = false; return; }
          if (offset !== 0) { setOffset(0); return; }
          onClick();
        }}
        onKeyDown={(e) => { if (e.key === 'Delete' && canSwipe) { e.preventDefault(); onDelete(); } }}
        onPointerDown={(e) => {
          if (selecting || e.button !== 0) return;
          drag.current = { x: e.clientX, y: e.clientY, from: offset, mode: 'none' };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (d.mode === 'none') {
            if (Math.max(Math.abs(dx), Math.abs(dy)) < START) return;
            // Sideways is a swipe; up or down is a carry, when the row can be carried.
            if (Math.abs(dx) >= Math.abs(dy)) d.mode = 'swipe';
            else if (dragTo && offset === 0) d.mode = 'move';
            else return;
            e.currentTarget.setPointerCapture(e.pointerId);
            if (d.mode === 'swipe') setDragging(true);
            else dragTo?.onStart();
          }
          if (d.mode === 'swipe') {
            setOffset(clamp(d.from + dx));
          } else {
            const now = performance.now();
            const last = lastMove.current;
            const vx = last ? (e.clientX - last.x) / Math.max(8, now - last.t) : 0;
            lastMove.current = { x: e.clientX, t: now };
            setCarry({ x: e.clientX, y: e.clientY, tilt: Math.max(-12, Math.min(12, vx * 10)) });
            // When the pointer rests, the row swings back upright.
            if (upright.current) clearTimeout(upright.current);
            upright.current = setTimeout(() => setCarry((c) => (c ? { ...c, tilt: 0 } : c)), 80);
            dragTo?.onHover(dropTargetAt(e.clientX, e.clientY));
            autoScroll(e.clientY);
          }
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (!d || d.mode === 'none') return;
          swallowClick.current = true;
          if (d.mode === 'swipe') {
            setDragging(false);
            settle(clamp(d.from + (e.clientX - d.x)));
          } else {
            setCarry(null);
            lastMove.current = null;
            dragTo?.onDrop(dropTargetAt(e.clientX, e.clientY));
          }
        }}
        onPointerCancel={() => {
          const d = drag.current;
          drag.current = null;
          setDragging(false);
          if (d?.mode === 'move') { setCarry(null); lastMove.current = null; dragTo?.onDrop(null); }
          else settle(offset);
        }}
        style={{
          display: 'block', width: '100%', textAlign: 'left', padding: trailing ? 'var(--sp-2) 40px var(--sp-2) var(--sp-3)' : 'var(--sp-2) var(--sp-3)',
          borderRadius: 'var(--radius-ctl)', border: 'none', cursor: carry ? 'grabbing' : 'pointer', touchAction: 'pan-y',
          // Opaque either way: the highlight color is see-through, so it sits on the page color.
          background: active ? 'linear-gradient(var(--accent-soft), var(--accent-soft)), var(--bg)' : 'var(--bg)',
          transform: `translateX(${offset}px)`, transition: dragging ? 'none' : 'transform 160ms ease',
          position: 'relative', userSelect: 'none',
        }}
      >
        {/* A folder's mark sits in its own column, so the count lines up under the name, not under the mark. */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--sp-1)' }}>
          {selecting ? (
            <span aria-hidden="true" style={{ display: 'flex', alignItems: 'center', height: '1lh', fontSize: 'var(--fs-body)', marginRight: 'var(--sp-1)' }}>
              <span
                style={{
                  width: 16, height: 16, boxSizing: 'border-box', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  border: selecting.checked ? 'none' : '1.5px solid var(--text-3)', background: selecting.checked ? 'var(--accent)' : 'transparent', color: '#fff',
                }}
              >
                {selecting.checked ? <Icon name="check" size={11} /> : null}
              </span>
            </span>
          ) : null}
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
      {trailing && !selecting ? (
        <button
          type="button"
          aria-label={trailing.label}
          title={trailing.label}
          tabIndex={offset === 0 ? 0 : -1}
          // Keeps focus where it is, so a name box being typed in is not closed by the press before the press can toggle it.
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => { e.stopPropagation(); trailing.onPress(); }}
          style={{
            position: 'absolute', top: '50%', right: 8, transform: 'translateY(-50%)', zIndex: 2, width: 24, height: 24, padding: 0,
            borderRadius: '50%', border: 'none', background: 'var(--surface-2)', color: 'var(--text-2)', cursor: 'pointer',
            display: offset === 0 ? 'flex' : 'none', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <Icon name="plus" size={13} />
        </button>
      ) : null}
      {/* The row being carried, following the pointer. In the page, not in the row, which is clipped. */}
      {carry
        ? createPortal(
            <div
              aria-hidden="true"
              className="apollo-carry"
              style={{
                position: 'fixed', left: carry.x + 12, top: carry.y + 8, zIndex: 300, pointerEvents: 'none', maxWidth: 220,
                transform: `rotate(${carry.tilt}deg)`, transformOrigin: 'top left', transition: 'transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1)',
                padding: 'var(--sp-1) var(--sp-3)', borderRadius: 'var(--radius-ctl)', background: 'var(--surface)', border: '1px solid var(--accent)',
                boxShadow: 'var(--shadow-card)', fontSize: 'var(--fs-body)', fontWeight: 500, color: 'var(--text-1)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              }}
            >
              {note.title || STRINGS.workspace.notes.untitled}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
