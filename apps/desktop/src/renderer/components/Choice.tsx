import React from 'react';
import { type Option, withCurrent } from '../lib/choices';
import { Select } from './Select';

/** A dropdown over a fixed list. A stored value outside the list is shown, not replaced. */
export function Choice<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  currentLabel,
  width = 220,
  form = false,
}: {
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  currentLabel?: (value: T) => string;
  width?: number | string;
  /** Looks like the other fields of a form (full width) instead of a compact settings row. */
  form?: boolean;
}): React.JSX.Element {
  const shown = withCurrent(options, value, currentLabel);
  return <Select value={value} options={shown} onChange={onChange} ariaLabel={ariaLabel} variant={form ? 'field' : 'row'} width={form ? undefined : width} />;
}
