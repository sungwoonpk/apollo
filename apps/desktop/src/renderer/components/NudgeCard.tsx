import React from 'react';
import { type SuggestionDTO } from '@apollo/shared';
import { CardView } from './cards/CardView';
import { CopyButton } from './CopyButton';
import { nudgeCopyText } from '../lib/stage';
import * as ui from '../ui/controls';

/**
 * F3 nudge presentation in the orb panel. A single suggestion or a grouped
 * digest, each with its action buttons. Actions route back through
 * suggestion.action; the card's optional rich payload renders via CardView.
 */
export function NudgeCard({ suggestion, onAction }: { suggestion: SuggestionDTO; onAction: (suggestionId: string, actionId: string) => void }): React.JSX.Element {
  return (
    <div>
      <div style={{ fontSize: 'var(--fs-body)', fontWeight: 600, color: 'var(--text-1)' }}>{suggestion.title}</div>
      {suggestion.body ? <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-2)', marginTop: 2 }}>{suggestion.body}</div> : null}
      {suggestion.card ? (
        <div style={{ marginTop: 'var(--sp-2)' }}>
          <CardView card={suggestion.card} />
        </div>
      ) : null}
      <div style={{ display: 'flex', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
        {suggestion.actions.map((a) => (
          <button
            key={a.id}
            onClick={() => onAction(suggestion.id, a.id)}
            style={a.kind === 'primary' ? primaryBtn : ghostBtn}
          >
            {a.label}
          </button>
        ))}
        <CopyButton text={nudgeCopyText(suggestion)} style={{ marginLeft: 'auto' }} />
      </div>
    </div>
  );
}

export function NudgeGroupCard({ suggestions, onAction }: { suggestions: SuggestionDTO[]; onAction: (suggestionId: string, actionId: string) => void }): React.JSX.Element {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
      {suggestions.map((s) => (
        <div key={s.id} style={{ borderBottom: '1px solid var(--border)', paddingBottom: 'var(--sp-3)' }}>
          <NudgeCard suggestion={s} onAction={onAction} />
        </div>
      ))}
    </div>
  );
}

const primaryBtn: React.CSSProperties = ui.small(ui.primaryBtn);
const ghostBtn: React.CSSProperties = ui.small(ui.secondaryBtn);
