import React from 'react';

/** The short line shown where a list has nothing in it yet. Always centered. */
export function EmptyState({ text, small = false }: { text: string; small?: boolean }): React.JSX.Element {
  return (
    <div style={{ textAlign: 'center', color: 'var(--text-3)', fontSize: small ? 'var(--fs-caption)' : 'var(--fs-body)', padding: 'var(--sp-5) var(--sp-3)' }}>
      {text}
    </div>
  );
}
