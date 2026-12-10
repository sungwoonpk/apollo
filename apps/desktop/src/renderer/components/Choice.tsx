import React from 'react';
import { type Option, withCurrent } from '../lib/choices';

/** A dropdown over a fixed list. A stored value outside the list is shown, not replaced. */
export function Choice<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  currentLabel,
  width = 220,
  fieldStyle,
}: {
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  currentLabel?: (value: T) => string;
  width?: number | string;
  /** Looks like the other fields of a form instead of a compact settings row. */
  fieldStyle?: React.CSSProperties;
}): React.JSX.Element {
  const shown = withCurrent(options, value, currentLabel);
  return (
    <select
      className={fieldStyle ? undefined : 'apollo-select'}
      value={value}
      aria-label={ariaLabel}
      // The DOM hands back a string, so the typed value is looked up again.
      onChange={(e) => {
        const picked = shown.find((o) => String(o.value) === e.target.value);
        if (picked) onChange(picked.value);
      }}
      style={fieldStyle ?? {
        // Longhand padding and color: the shorthands would paint over .apollo-select's arrow.
        fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)', padding: 'var(--sp-1) 26px var(--sp-1) var(--sp-2)', width,
        border: '1px solid var(--border)', borderRadius: 'var(--radius-ctl)', backgroundColor: 'var(--surface)', color: 'var(--text-1)',
      }}
    >
      {shown.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
