import React from 'react';
import { STRINGS } from '@apollo/shared';
import { Modal } from './Modal';
import * as ui from '../../ui/controls';

/** E3.2 mandatory scope dialog for edits/moves/deletes on a recurring occurrence. */
export function ScopeDialog({
  onChoose,
  onCancel,
}: {
  onChoose: (scope: 'single' | 'all') => void;
  onCancel: () => void;
}): React.JSX.Element {
  const s = STRINGS.workspace.scopeDialog;
  return (
    <Modal onClose={onCancel} width={380}>
      <h2 style={{ fontSize: 'var(--fs-title)', margin: '0 0 var(--sp-2)' }}>{s.title}</h2>
      <p style={{ fontSize: 'var(--fs-body)', color: 'var(--text-2)', margin: '0 0 var(--sp-4)' }}>{s.body}</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
        <button onClick={() => onChoose('single')} style={primaryBtn}>{s.single}</button>
        <button onClick={() => onChoose('all')} style={secondaryBtn}>{s.all}</button>
        <button onClick={onCancel} style={linkBtn}>{s.cancel}</button>
      </div>
    </Modal>
  );
}

const primaryBtn: React.CSSProperties = ui.primaryBtn;
const secondaryBtn: React.CSSProperties = ui.secondaryBtn;
const linkBtn: React.CSSProperties = { ...ui.linkBtn, padding: 'var(--sp-1)', color: 'var(--text-2)' };
