import React from 'react';

/** Text with every match of the search words marked, so it is clear why a result showed up. */
export function Highlight({ text, query }: { text: string; query: string }): React.JSX.Element {
  const needle = query.trim();
  if (!needle) return <>{text}</>;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} style={{ background: 'var(--accent-soft)', color: 'var(--text-1)', borderRadius: 3, padding: '0 1px', fontWeight: 600 }}>{part}</mark>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        ),
      )}
    </>
  );
}
