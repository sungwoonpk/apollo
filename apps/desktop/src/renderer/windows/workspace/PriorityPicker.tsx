import React from 'react';
import { STRINGS, TODO_PRIORITIES, type TodoPriority } from '@apollo/shared';
import { priorityColors, priorityLabel } from './todoModel';

/**
 * Pick 1 to 5 (1 is the most urgent); a small dot beside the numbers shows that
 * priority's color, red for 1 through green for 5. Press the picked number again to clear it.
 */
export function PriorityPicker({ value, onChange }: { value: TodoPriority | null; onChange: (next: TodoPriority | null) => void }): React.JSX.Element {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
      <span role="radiogroup" aria-label={STRINGS.workspace.notes.todoPriority} style={{ display: 'inline-flex', padding: 2, gap: 2, borderRadius: 999, background: 'var(--accent-soft)' }}>
        {TODO_PRIORITIES.map((p) => {
          const on = value === p;
          return (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={priorityLabel(p)}
              title={priorityLabel(p)}
              onClick={() => onChange(on ? null : p)}
              style={{
                width: 24, height: 22, padding: 0, border: 'none', borderRadius: 999, cursor: 'pointer', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-caption)',
                background: on ? 'var(--surface)' : 'transparent', color: on ? 'var(--text-1)' : 'var(--text-2)', fontWeight: on ? 600 : 400,
              }}
            >
              {p}
            </button>
          );
        })}
      </span>
      <PriorityDot priority={value} />
    </span>
  );
}

/** The color of a priority as a small dot; an empty ring when there is none. */
export function PriorityDot({ priority }: { priority: TodoPriority | null }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      style={{
        width: 10, height: 10, borderRadius: '50%', flexShrink: 0, boxSizing: 'border-box',
        background: priority ? priorityColors(priority).fill : 'transparent',
        border: priority ? 'none' : '1.5px solid var(--border)',
        transition: 'background-color 160ms ease',
      }}
    />
  );
}

/** A priority as it reads on a to-do: its small colored dot and the number. */
export function PriorityChip({ priority }: { priority: TodoPriority }): React.JSX.Element {
  return (
    <span title={priorityLabel(priority)} aria-label={priorityLabel(priority)} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--text-2)' }}>
      <PriorityDot priority={priority} />
      {priority}
    </span>
  );
}
