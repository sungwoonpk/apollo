import React, { useLayoutEffect, useRef, useState } from 'react';

/**
 * A row of choices where exactly one is picked (Light / Dark / Auto, Month /
 * Week / Agenda, Fahrenheit / Celsius). One look everywhere: a soft round track
 * with the picked choice raised on a white pill.
 *
 * The pill is one shape that glides to the new choice: its leading edge sets off
 * first and the trailing edge catches up a moment later, so it stretches on the way
 * and lands at the choice's own width.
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
  const trackRef = useRef<HTMLDivElement>(null);
  // Where the pill sits, measured from the picked button. `moved` is the way it last went,
  // which decides which edge leads; null until first measured, so it appears without sliding.
  const [pill, setPill] = useState<{ left: number; right: number; moved: 'left' | 'right' | null } | null>(null);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const measure = (): void => {
      const picked = track.querySelector<HTMLElement>('[aria-checked="true"]');
      if (!picked) return;
      const left = picked.offsetLeft;
      const right = track.clientWidth - (picked.offsetLeft + picked.offsetWidth);
      setPill((p) => {
        if (p && p.left === left && p.right === right) return p;
        return { left, right, moved: p === null ? null : left > p.left ? 'right' : left < p.left ? 'left' : p.moved };
      });
    };
    measure();
    // The words change width with the font and text size settings.
    const watch = new ResizeObserver(measure);
    watch.observe(track);
    return () => watch.disconnect();
  }, [value, options.length]);

  const lead = '180ms var(--ease)';
  const trail = '180ms var(--ease) 60ms';
  const transition =
    pill?.moved === 'right' ? `right ${lead}, left ${trail}` : pill?.moved === 'left' ? `left ${lead}, right ${trail}` : 'none';

  return (
    <div ref={trackRef} role="radiogroup" aria-label={ariaLabel} style={{ position: 'relative', display: 'inline-flex', padding: 2, gap: 2, borderRadius: 999, background: 'var(--accent-soft)' }}>
      {pill ? (
        <span
          aria-hidden="true"
          className="apollo-glide"
          style={{ position: 'absolute', top: 2, bottom: 2, left: pill.left, right: pill.right, borderRadius: 999, background: 'var(--surface)', transition }}
        />
      ) : null}
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          style={{
            position: 'relative', padding: '3px var(--sp-3)', border: 'none', borderRadius: 999, cursor: 'pointer', fontSize: 'var(--fs-caption)', fontFamily: 'var(--font-sans)',
            // Before the pill is measured, the picked button paints its own, so nothing flickers.
            background: value === o.value && !pill ? 'var(--surface)' : 'transparent',
            color: value === o.value ? 'var(--text-1)' : 'var(--text-2)',
            fontWeight: value === o.value ? 600 : 400,
            transition: 'color 160ms ease',
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
