import React from 'react';

/**
 * A row of choices where exactly one is picked (Light / Dark / Auto, Month /
 * Week / Agenda, Fahrenheit / Celsius). One look everywhere: a soft round track
 * with the picked choice raised on a white pill.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
}): React.JSX.Element {
  return (
    <div role="radiogroup" aria-label={ariaLabel} style={{ display: 'inline-flex', padding: 2, gap: 2, borderRadius: 999, background: 'var(--accent-soft)' }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          style={{
            padding: '3px var(--sp-3)', border: 'none', borderRadius: 999, cursor: 'pointer', fontSize: 'var(--fs-caption)', fontFamily: 'var(--font-sans)',
            background: value === o.value ? 'var(--surface)' : 'transparent', color: value === o.value ? 'var(--text-1)' : 'var(--text-2)',
            fontWeight: value === o.value ? 600 : 400,
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
