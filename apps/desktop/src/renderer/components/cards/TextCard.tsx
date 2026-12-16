import React from 'react';

const OPEN = '☐ ';
const DONE = '☑ ';

/**
 * Plain text, as said. A list read back ("☐ milk" / "☑ eggs" lines, with a
 * file name line above each group) shows round checks like the To Do page
 * instead of the square text boxes, and the file names as small headings.
 */
export function TextCard({ body }: { body: string }): React.JSX.Element {
  const lines = body.split('\n').filter((l) => l.trim() !== '');
  const box = (l: string | undefined): boolean => l !== undefined && (l.startsWith(OPEN) || l.startsWith(DONE));
  // A list read back is only boxes, each other line naming the file below it. Anything else
  // (a saved note that happens to hold a box line) stays plain text.
  const isList = lines.some(box) && lines.every((l, i) => box(l) || box(lines[i + 1]));
  if (!isList) {
    return <div style={{ whiteSpace: 'pre-wrap', fontSize: 'var(--fs-body)', color: 'var(--text-1)' }}>{body}</div>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 'var(--fs-body)' }}>
      {lines.map((line, i) => {
        const done = line.startsWith(DONE);
        if (!done && !line.startsWith(OPEN)) {
          return (
            <div key={i} style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', marginTop: i > 0 ? 'var(--sp-2)' : 0 }}>
              {line}
            </div>
          );
        }
        return (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
            <span
              aria-hidden="true"
              style={{
                width: 16, height: 16, borderRadius: '50%', flexShrink: 0, boxSizing: 'border-box',
                border: done ? 'none' : '1.5px solid var(--text-3)', background: done ? 'var(--accent)' : 'transparent',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#fff',
              }}
            >
              {done ? (
                <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2.5 6.4 5 8.8l4.6-5.2" />
                </svg>
              ) : null}
            </span>
            <span style={{ color: done ? 'var(--text-3)' : 'var(--text-1)', textDecoration: done ? 'line-through' : 'none' }}>
              {line.slice(OPEN.length)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
