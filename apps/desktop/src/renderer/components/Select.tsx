import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { firstEnabled, stepIndex, typeAhead } from '../lib/selectNav';

export interface SelectOption<T extends string | number = string> {
  value: T;
  label: string;
  /** A heading the option sits under; options with the same group should be next to each other. */
  group?: string;
  disabled?: boolean;
}

type Variant = 'row' | 'field' | 'pill';

/**
 * Apollo's own dropdown. The platform's select opens the system's menu, which
 * ignores the theme; this is a button that opens a rounded list drawn from the
 * same tokens as everything else. The list is in the page body, so no
 * scrolling box or modal can cut it off, and it opens upward when there is
 * more room above. Keyboard: arrows, Home, End, Enter, Escape, and typing a letter.
 *
 * variant "row": a bordered field for a settings row. "field": full width, for forms.
 * "pill": small and round, for toolbars.
 */
export function Select<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  variant = 'row',
  width,
  align = 'start',
  disabled = false,
  title,
  style,
  placeholder,
}: {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  variant?: Variant;
  width?: number | string;
  /** Where the chosen word sits in the button. */
  align?: 'start' | 'center';
  disabled?: boolean;
  title?: string;
  /** Overrides for the button. */
  style?: React.CSSProperties;
  /** Shown when the value is not in the list. */
  placeholder?: string;
}): React.JSX.Element {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [box, setBox] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null);

  const selected = useMemo(() => options.findIndex((o) => o.value === value), [options, value]);
  const shown = selected >= 0 ? options[selected]!.label : (placeholder ?? '');

  const close = (): void => setOpen(false);
  const show = (): void => {
    if (disabled || options.length === 0) return;
    setActive(selected >= 0 ? selected : firstEnabled(options));
    setOpen(true);
  };
  const pick = (i: number): void => {
    const o = options[i];
    if (!o || o.disabled) return;
    close();
    buttonRef.current?.focus();
    if (o.value !== value) onChange(o.value);
  };

  // Place the list under the button, or over it when there is more room above.
  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const r = buttonRef.current.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const up = below < 180 && above > below;
    const maxHeight = Math.max(120, Math.min(320, up ? above : below));
    const widthPx = Math.max(r.width, 140);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - widthPx - 8));
    setBox(up ? { left, bottom: window.innerHeight - r.top + 4, width: widthPx, maxHeight } : { left, top: r.bottom + 4, width: widthPx, maxHeight });
  }, [open]);

  // Close on a press outside, on scrolling or resizing the page behind it, and on Escape.
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent): void => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || buttonRef.current?.contains(t)) return;
      close();
    };
    const scrolled = (e: Event): void => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) return;
      close();
    };
    window.addEventListener('mousedown', away);
    window.addEventListener('scroll', scrolled, true);
    window.addEventListener('resize', close);
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('mousedown', away);
      window.removeEventListener('scroll', scrolled, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('blur', close);
    };
  }, [open]);

  // Keep the active option in view as the arrows move it.
  useEffect(() => {
    if (!open || active < 0) return;
    menuRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active, box]);

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (disabled) return;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActive((a) => stepIndex(options, a, 1));
        return;
      case 'ArrowUp':
        e.preventDefault();
        setActive((a) => stepIndex(options, a, -1));
        return;
      case 'Home':
        e.preventDefault();
        setActive(firstEnabled(options));
        return;
      case 'End':
        e.preventDefault();
        setActive(firstEnabled(options, -1));
        return;
      case 'Enter':
      case ' ':
        e.preventDefault();
        pick(active);
        return;
      case 'Escape':
        // Closes the list only, not the dialog it may be in.
        e.preventDefault();
        e.stopPropagation();
        close();
        return;
      case 'Tab':
        close();
        return;
      default:
        if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
          const now = Date.now();
          typed.current = { text: now - typed.current.at > 700 ? e.key : typed.current.text + e.key, at: now };
          const hit = typeAhead(options, active, typed.current.text);
          if (hit >= 0) setActive(hit);
        }
    }
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        aria-label={ariaLabel}
        title={title}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKeyDown}
        style={{ ...BASE, ...VARIANTS[variant], ...(width !== undefined ? { width } : null), justifyContent: align === 'center' ? 'center' : 'flex-start', ...(open ? OPEN : null), opacity: disabled ? 0.5 : 1, cursor: disabled ? 'default' : 'pointer', ...style }}
      >
        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: shown ? undefined : 'var(--text-3)' }}>{shown || ' '}</span>
        <span aria-hidden="true" style={{ position: 'absolute', right: 8, top: 0, bottom: 0, display: 'flex', alignItems: 'center', color: 'var(--text-3)', transform: `rotate(${open ? -90 : 90}deg)`, transition: 'transform 140ms ease' }}>
          <Icon name="chevron" size={14} />
        </span>
      </button>
      {open && box
        ? createPortal(
            <div
              ref={menuRef}
              id={`${id}-list`}
              className={box.bottom !== undefined ? 'apollo-pop-up' : 'apollo-pop'}
              role="listbox"
              aria-label={ariaLabel}
              // The list never takes focus from the button, so typing keeps working.
              onMouseDown={(e) => e.preventDefault()}
              // React sends events from a portal up to the parts that hold the button; a press here is the list's own.
              onClick={(e) => e.stopPropagation()}
              style={{ ...MENU, left: box.left, top: box.top, bottom: box.bottom, width: box.width, maxHeight: box.maxHeight }}
            >
              {options.map((o, i) => (
                <React.Fragment key={`${o.value}`}>
                  {o.group && o.group !== options[i - 1]?.group ? <div style={GROUP}>{o.group}</div> : null}
                  <div
                    id={`${id}-${i}`}
                    role="option"
                    aria-selected={i === selected}
                    aria-disabled={o.disabled || undefined}
                    data-index={i}
                    onMouseMove={() => { if (!o.disabled && active !== i) setActive(i); }}
                    onClick={() => pick(i)}
                    style={{
                      ...ITEM,
                      background: i === active ? 'var(--accent-soft)' : 'transparent',
                      fontWeight: i === selected ? 600 : 400,
                      opacity: o.disabled ? 0.45 : 1,
                      cursor: o.disabled ? 'default' : 'pointer',
                    }}
                  >
                    <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.label}</span>
                    {i === selected ? (
                      <span style={{ color: 'var(--accent-text)', display: 'flex' }}>
                        <Icon name="check" size={14} />
                      </span>
                    ) : null}
                  </div>
                </React.Fragment>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

const BASE: React.CSSProperties = {
  position: 'relative',
  display: 'inline-flex',
  alignItems: 'center',
  boxSizing: 'border-box',
  maxWidth: '100%',
  textAlign: 'left',
  fontFamily: 'var(--font-sans)',
  fontSize: 'var(--fs-body)',
  color: 'var(--text-1)',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'var(--border)',
  transition: 'border-color 120ms ease, box-shadow 120ms ease',
};
const OPEN: React.CSSProperties = { borderColor: 'var(--accent)', boxShadow: '0 0 0 3px var(--accent-soft)' };
const VARIANTS: Record<Variant, React.CSSProperties> = {
  row: { padding: 'var(--sp-1) 28px var(--sp-1) var(--sp-3)', minHeight: 30, borderRadius: 'var(--radius-ctl)', backgroundColor: 'var(--surface)' },
  field: { width: '100%', padding: 'var(--sp-2) 30px var(--sp-2) var(--sp-3)', borderRadius: 'var(--radius-ctl)', backgroundColor: 'var(--bg)' },
  pill: { padding: '0 28px 0 var(--sp-3)', height: 28, borderRadius: 999, fontSize: 'var(--fs-caption)', backgroundColor: 'transparent' },
};
const MENU: React.CSSProperties = {
  position: 'fixed',
  zIndex: 1000,
  boxSizing: 'border-box',
  overflowY: 'auto',
  padding: 4,
  borderRadius: 'var(--radius-card)',
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  boxShadow: 'var(--shadow-card)',
  fontFamily: 'var(--font-sans)',
};
const ITEM: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--sp-2)',
  padding: 'var(--sp-2) var(--sp-3)',
  borderRadius: 'var(--radius-ctl)',
  fontSize: 'var(--fs-body)',
  color: 'var(--text-1)',
};
const GROUP: React.CSSProperties = {
  padding: 'var(--sp-2) var(--sp-3) var(--sp-1)',
  fontSize: 'var(--fs-caption)',
  fontWeight: 600,
  color: 'var(--text-3)',
};
