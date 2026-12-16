import React, { useState } from 'react';
import { STRINGS, TRASH_RETENTION_DAYS, type TrashedNote } from '@apollo/shared';
import { useDataSync } from '../../lib/useLive';
import { plainSnippet } from '../../lib/snippet';
import { EmptyState } from '../../components/EmptyState';
import { InfoTip } from '../../components/InfoTip';
import { Modal } from './Modal';
import { HoldButton } from '../../components/HoldButton';
import * as ui from '../../ui/controls';

const toolBtn: React.CSSProperties = ui.small(ui.secondaryBtn);

const DAY_MS = 24 * 60 * 60 * 1000;

/** Deleted notes (or, with `todo`, deleted To Do files and folders): restore one, or remove it (or all of them) for good. */
export function TrashPane({ todo, onClose }: { todo: boolean; onClose: () => void }): React.JSX.Element {
  const n = STRINGS.workspace.notes;
  const { data: trashed, reload, failed } = useDataSync<TrashedNote[]>(['note'], () => window.apollo.call('notes.trash', { todo }), [todo], 'notes.trash');
  // Removing for good takes a held press, so one slip cannot lose a note. A press that cannot
  // hold (a screen reader's) asks in a window of its own instead.
  const [asking, setAsking] = useState<{ kind: 'one'; id: string } | { kind: 'all' } | null>(null);
  const items = trashed ?? [];
  const [now] = useState(() => Date.now());

  const restore = (id: string): void => {
    void window.apollo.call('notes.restore', { id }).then(reload);
  };
  const purge = (a: { kind: 'one'; id: string } | { kind: 'all' }): void => {
    if (a.kind === 'one') void window.apollo.call('notes.purge', { id: a.id }).then(reload);
    else void window.apollo.call('notes.emptyTrash', { todo }).then(reload);
  };
  const confirmed = (): void => {
    const a = asking;
    setAsking(null);
    if (a) purge(a);
  };

  return (
    <div style={{ height: '100%', overflow: 'auto' }}>
      <div style={{ maxWidth: 640, margin: '0 auto', padding: 'var(--sp-4)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', marginBottom: 'var(--sp-3)' }}>
          <h2 style={{ fontSize: 'var(--fs-display)', margin: 0, display: 'flex', alignItems: 'center', gap: 'var(--sp-1)' }}>
            {n.trash}
            <InfoTip text={todo ? n.todoTrashInfo(TRASH_RETENTION_DAYS) : n.trashInfo(TRASH_RETENTION_DAYS)} align="start" />
          </h2>
          <div style={{ flex: 1 }} />
          {items.length > 0 ? (
            <HoldButton onConfirm={() => purge({ kind: 'all' })} onPlainPress={() => setAsking({ kind: 'all' })} style={{ ...toolBtn, color: 'var(--danger)' }}>{n.emptyTrash}</HoldButton>
          ) : null}
          <button onClick={onClose} style={toolBtn}>{n.trashBack}</button>
        </div>
        {trashed === null && !failed ? null : items.length === 0 ? (
          <EmptyState text={n.trashEmpty} />
        ) : (
          items.map((note) => {
            const left = Math.max(1, Math.ceil((note.deletedAt + TRASH_RETENTION_DAYS * DAY_MS - now) / DAY_MS));
            return (
              <div key={note.id} style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', padding: 'var(--sp-2) var(--sp-3)', borderBottom: '1px solid var(--border)' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 'var(--fs-body)', fontWeight: 500, color: 'var(--text-1)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {note.title || n.untitled}
                  </div>
                  <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {n.daysLeft(left)}
                    {note.snippet ? ` · ${plainSnippet(note.snippet)}` : ''}
                  </div>
                </div>
                <button onClick={() => restore(note.id)} style={toolBtn}>{n.restore}</button>
                <HoldButton onConfirm={() => purge({ kind: 'one', id: note.id })} onPlainPress={() => setAsking({ kind: 'one', id: note.id })} style={{ ...toolBtn, color: 'var(--danger)' }}>{n.deleteForever}</HoldButton>
              </div>
            );
          })
        )}
      </div>
      {asking ? (
        <Modal onClose={() => setAsking(null)} width={380}>
          <h2 style={{ fontSize: 'var(--fs-title)', margin: '0 0 var(--sp-2)' }}>{asking.kind === 'all' ? n.emptyTrashTitle : todo ? n.todoDeleteForeverTitle : n.deleteForeverTitle}</h2>
          <p style={{ margin: '0 0 var(--sp-4)', fontSize: 'var(--fs-body)', color: 'var(--text-2)' }}>
            {asking.kind === 'all' ? (todo ? n.todoEmptyTrashBody(items.length) : n.emptyTrashBody(items.length)) : n.deleteForeverBody}
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--sp-2)' }}>
            <button autoFocus onClick={() => setAsking(null)} style={ui.secondaryBtn}>{n.cancel}</button>
            <button onClick={confirmed} style={ui.dangerSolidBtn}>
              {asking.kind === 'all' ? n.emptyTrash : n.deleteForever}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

