import React from 'react';

/**
 * A round selection control for lists where several rows can be picked. The
 * platform checkbox is square and looks different on each OS; this is a circle
 * with a check, drawn from the same tokens as the rest of the app. It is a real
 * `role="checkbox"` button, so Space and Enter toggle it and screen readers
 * announce its state.
 */
export function RoundCheck({ checked, onChange, ariaLabel }: { checked: boolean; onChange: (checked: boolean) => void; ariaLabel: string }): React.JSX.Element {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      style={{
        width: 20,
        height: 20,
        padding: 0,
        marginTop: 1,
        flexShrink: 0,
        borderRadius: '50%',
        border: checked ? '1.5px solid var(--accent)' : '1.5px solid var(--text-3)',
        background: checked ? 'var(--accent)' : 'transparent',
        color: '#fff',
        transition: 'background 140ms ease, border-color 140ms ease',
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* The check is always there and draws itself in when checked. */}
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2.5 6.4 5 8.8l4.6-5.2" style={{ strokeDasharray: 12, strokeDashoffset: checked ? 0 : 12, transition: 'stroke-dashoffset 180ms ease' }} />
      </svg>
    </button>
  );
}
