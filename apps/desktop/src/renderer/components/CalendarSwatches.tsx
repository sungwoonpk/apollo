import React from 'react';
import { CALENDAR_PALETTE, STRINGS } from '@apollo/shared';

const NAMES = ['Blue', 'Green', 'Purple', 'Orange', 'Red', 'Cyan', 'Indigo', 'Brown', 'Gray', 'Teal'];

/** A row of round color choices from the fixed calendar palette. */
export function CalendarSwatches({ value, onPick, label }: { value: string; onPick: (color: string) => void; label?: string }): React.JSX.Element {
  return (
    <div role="radiogroup" aria-label={label ?? STRINGS.workspace.editor.colorLabel} style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {CALENDAR_PALETTE.map((color, i) => {
        const on = color.toLowerCase() === value.toLowerCase();
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={NAMES[i] ?? color}
            onClick={() => onPick(color)}
            style={{
              width: 22,
              height: 22,
              padding: 0,
              borderRadius: '50%',
              border: 'none',
              background: color,
              cursor: 'pointer',
              // A ring in the page color, then one in the swatch color, marks the choice.
              boxShadow: on ? `0 0 0 2px var(--surface), 0 0 0 4px ${color}` : 'none',
            }}
          />
        );
      })}
    </div>
  );
}
