import React from 'react';

/**
 * A permission the user can grant. The outline says how it went at a glance:
 * green with a check when allowed, red with a cross when it was not.
 */
export function PermissionButton({ label, granted, onClick }: { label: string; granted: boolean | null; onClick: () => void }): React.JSX.Element {
  const color = granted === true ? 'var(--success)' : granted === false ? 'var(--danger)' : null;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={granted === true}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 'var(--sp-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 'var(--fs-body)',
        padding: 'var(--sp-2) var(--sp-4)',
        borderRadius: 999,
        border: `1.5px solid ${color ?? 'var(--border)'}`,
        background: 'var(--surface)',
        color: 'var(--text-1)',
        cursor: 'pointer',
        transition: 'border-color var(--dur) var(--ease)',
      }}
    >
      {label}
      {color ? (
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={granted ? 'allowed' : 'not allowed'}>
          <path d={granted ? 'M3 7.4 5.8 10 11 4.2' : 'M4 4l6 6M10 4l-6 6'} />
        </svg>
      ) : null}
    </button>
  );
}
