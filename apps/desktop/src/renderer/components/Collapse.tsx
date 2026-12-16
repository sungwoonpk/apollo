import React, { useEffect, useState } from 'react';

/**
 * Content that slides open and shut (a folder's notes, a fold's rows) instead of
 * appearing and vanishing at once. It stays mounted while shut, so closing can
 * animate too, but it is inert then: nothing in it takes focus or clicks. The
 * clip is only on while it moves, so a menu inside an open one is never cut off.
 */
export function Collapse({ open, children }: { open: boolean; children: React.ReactNode }): React.JSX.Element {
  // The state that last finished moving; while it differs from `open`, the content is in motion.
  const [settled, setSettled] = useState(open);
  const moving = settled !== open;
  // A safety net for a move whose transitionend never comes (shown while hidden, say).
  useEffect(() => {
    if (!moving) return;
    const t = setTimeout(() => setSettled(open), 400);
    return () => clearTimeout(t);
  }, [moving, open]);
  return (
    <div
      className="apollo-collapse"
      data-open={open}
      inert={!open}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && e.propertyName === 'grid-template-rows') setSettled(open);
      }}
    >
      <div style={{ minHeight: 0, overflow: moving || !open ? 'hidden' : 'visible' }}>{children}</div>
    </div>
  );
}
