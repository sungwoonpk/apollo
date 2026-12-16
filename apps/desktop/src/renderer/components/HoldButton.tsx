import React, { useEffect, useRef, useState } from 'react';
import { STRINGS } from '@apollo/shared';

// Matches the fill's time in tokens.css (.apollo-hold).
const HOLD_MS = 900;
const HINT_MS = 1600;

/**
 * A button for something that cannot be undone (deleting for good). It acts only when held:
 * a fill grows across it, and when the fill is full the action runs. Let go early and the
 * fill drains back, and nothing happens. A quick press says "Hold to delete" instead.
 *
 * Holding works with the pointer and with Space or Enter. A press that comes with no pointer
 * and no key (a screen reader's activation) cannot hold, so it calls `onPlainPress`, which
 * should ask in the usual way (a confirm dialog), or, when there is no such step, act.
 */
export function HoldButton({
  onConfirm,
  onPlainPress,
  children,
  style,
  ariaLabel,
  hint = STRINGS.cards.holdToDelete,
  hintInLabel = true,
}: {
  onConfirm: () => void;
  onPlainPress: () => void;
  children: React.ReactNode;
  style?: React.CSSProperties;
  ariaLabel?: string;
  hint?: string;
  /** Off for an icon-only button: the hint then shows only as its tooltip. */
  hintInLabel?: boolean;
}): React.JSX.Element {
  const [holding, setHolding] = useState(false);
  const [hinting, setHinting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Set while a pointer or key press is in progress, so its click is not taken for a plain press.
  const pressed = useRef(false);
  const done = useRef(false);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (hintTimer.current) clearTimeout(hintTimer.current);
    },
    [],
  );

  const start = (): void => {
    pressed.current = true;
    done.current = false;
    setHolding(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      done.current = true;
      setHolding(false);
      onConfirm();
    }, HOLD_MS);
  };
  const stop = (): void => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
      setHolding(false);
      // Let go before the fill was full: say how it works.
      setHinting(true);
      if (hintTimer.current) clearTimeout(hintTimer.current);
      hintTimer.current = setTimeout(() => setHinting(false), HINT_MS);
    }
  };
  const isHoldKey = (e: React.KeyboardEvent): boolean => e.key === ' ' || e.key === 'Enter';

  return (
    <button
      type="button"
      className="apollo-hold"
      data-holding={holding ? '' : undefined}
      aria-label={ariaLabel}
      title={hint}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onKeyDown={(e) => {
        if (!isHoldKey(e)) return;
        e.preventDefault();
        if (!e.repeat) start();
      }}
      onKeyUp={(e) => {
        if (!isHoldKey(e)) return;
        e.preventDefault();
        stop();
        pressed.current = false; // a key press makes no click of its own
      }}
      onBlur={stop}
      onClick={() => {
        if (pressed.current) {
          pressed.current = false;
          return;
        }
        if (!done.current) onPlainPress();
      }}
      style={style}
    >
      <span className="apollo-hold-fill" aria-hidden="true" />
      {hintInLabel && hinting && !holding ? hint : children}
    </button>
  );
}
