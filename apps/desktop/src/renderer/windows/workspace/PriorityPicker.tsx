import React from 'react';
import { STRINGS, TODO_PRIORITIES, type TodoPriority } from '@apollo/shared';
import { priorityColors, priorityLabel } from './todoModel';

/**
 * Five numbered dots, 1 (red, most urgent) to 5 (green). Press one to pick it,
 * press the picked one again to clear it.
 */
export function PriorityPicker({ value, onChange }: { value: TodoPriority | null; onChange: (next: TodoPriority | null) => void }): React.JSX.Element {
  return (
    <div role="radiogroup" aria-label={STRINGS.workspace.notes.todoPriority} style={{ display: 'inline-flex', gap: 6 }}>
      {TODO_PRIORITIES.map((p) => {
        const on = value === p;
        const { fill, ink } = priorityColors(p);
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
              width: 26, height: 26, padding: 0, borderRadius: '50%', border: 'none', cursor: 'pointer', background: fill, color: ink,
              fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-caption)', fontWeight: 600,
              // The picked one stands out with a ring; the others sit back until one is picked.
              opacity: value === null || on ? 1 : 0.4,
              boxShadow: on ? '0 0 0 2px var(--bg), 0 0 0 4px var(--text-1)' : 'none',
              transition: 'opacity 120ms ease, box-shadow 120ms ease',
            }}
          >
            {p}
          </button>
        );
      })}
    </div>
  );
}

/** A priority as it reads on a to-do: its colored number in a small round chip. */
export function PriorityChip({ priority }: { priority: TodoPriority }): React.JSX.Element {
  const { fill, ink } = priorityColors(priority);
  return (
    <span
      title={priorityLabel(priority)}
      aria-label={priorityLabel(priority)}
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, borderRadius: '50%', background: fill, color: ink, fontSize: 11, fontWeight: 600 }}
    >
      {priority}
    </span>
  );
}
