import React, { useId, useState } from 'react';
import { STRINGS } from '@apollo/shared';
import { Icon } from './Icon';

/**
 * A small "i" that explains something on hover or keyboard focus. It keeps
 * secondary explanations out of the layout until someone asks for them.
 */
export function InfoTip({
  text,
  align = 'center',
  placement = 'bottom',
}: {
  text: string;
  /** Which edge of the "i" the bubble lines up with, so it stays inside the window. */
  align?: 'start' | 'center' | 'end';
  placement?: 'top' | 'bottom';
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const id = useId();
  const horizontal: React.CSSProperties =
    align === 'start' ? { left: -6 } : align === 'end' ? { right: -6 } : { left: '50%', transform: 'translateX(-50%)' };
  return (
    <span
      style={{ position: 'relative', display: 'inline-flex', verticalAlign: 'middle' }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={STRINGS.app.moreInfo}
        aria-describedby={open ? id : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        // Inside a clickable row the "i" must not toggle the row.
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        style={{ border: 'none', background: 'transparent', padding: 2, display: 'flex', color: 'var(--text-3)', cursor: 'help', borderRadius: '50%' }}
      >
        <Icon name="info" size={14} />
      </button>
      {open ? (
        <span
          id={id}
          role="tooltip"
          style={{
            position: 'absolute',
            ...(placement === 'top' ? { bottom: 'calc(100% + 6px)' } : { top: 'calc(100% + 6px)' }),
            ...horizontal,
            zIndex: 100,
            width: 'max-content',
            maxWidth: 240,
            padding: '6px 10px',
            borderRadius: 10,
            fontSize: 'var(--fs-caption)',
            lineHeight: 1.4,
            fontWeight: 400,
            textAlign: 'left',
            color: 'var(--text-1)',
            background: 'color-mix(in srgb, var(--surface) 86%, transparent)',
            backdropFilter: 'saturate(180%) blur(14px)',
            WebkitBackdropFilter: 'saturate(180%) blur(14px)',
            boxShadow: 'var(--shadow-float)',
            pointerEvents: 'none',
          }}
        >
          {text}
        </span>
      ) : null}
    </span>
  );
}
