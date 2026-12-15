import React, { useRef } from 'react';
import { STRINGS } from '@apollo/shared';
import { clearCodeBox, codeBoxes, CODE_LENGTH, fillCode } from './signInModel';

/**
 * The emailed code as six boxes, one digit each. Typing moves to the next box,
 * Backspace on an empty box goes back, the arrow keys move, and a pasted or
 * autofilled code fills every box at once. The last digit sends the form.
 */
export function CodeBoxes({
  value,
  invalid,
  onChange,
  onBlur,
  onComplete,
}: {
  value: string;
  invalid: boolean;
  onChange: (code: string) => void;
  onBlur: () => void;
  onComplete: (code: string) => void;
}): React.JSX.Element {
  const a = STRINGS.settings.account;
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const boxes = codeBoxes(value);

  const focus = (i: number): void => {
    const el = refs.current[Math.max(0, Math.min(CODE_LENGTH - 1, i))];
    el?.focus();
    el?.select();
  };

  const put = (at: number, typed: string): void => {
    const { code, next } = fillCode(value, at, typed);
    if (code === value) return;
    onChange(code);
    focus(next);
    if (/^\d{6}$/.test(code)) onComplete(code);
  };

  const onKeyDown = (i: number, e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (boxes[i]) onChange(clearCodeBox(value, i));
      else if (i > 0) {
        onChange(clearCodeBox(value, i - 1));
        focus(i - 1);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focus(i - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focus(i + 1);
    }
  };

  return (
    <div
      style={{ display: 'flex', gap: 'var(--sp-2)', justifyContent: 'space-between' }}
      // Leaving the boxes, not moving between them, counts as leaving the field.
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onBlur();
      }}
    >
      {boxes.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={digit}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          autoFocus={i === 0}
          aria-label={a.codeDigit(i + 1)}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => put(i, e.target.value.replace(digit, '') || e.target.value)}
          onKeyDown={(e) => onKeyDown(i, e)}
          onPaste={(e) => {
            e.preventDefault();
            put(i, e.clipboardData.getData('text'));
          }}
          style={{
            width: 0, flex: 1, minWidth: 0, height: 52, padding: 0, boxSizing: 'border-box', textAlign: 'center',
            fontSize: 22, fontWeight: 600, fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums',
            borderRadius: 'var(--radius-ctl)', border: `1px solid ${invalid ? 'var(--danger)' : digit ? 'var(--text-3)' : 'var(--border)'}`,
            background: 'var(--surface)', color: 'var(--text-1)', caretColor: 'var(--accent)',
            transition: 'border-color 120ms ease',
          }}
        />
      ))}
    </div>
  );
}
