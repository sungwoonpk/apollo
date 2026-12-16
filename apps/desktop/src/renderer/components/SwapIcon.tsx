import React from 'react';
import { Icon, type IconName } from './Icon';

/**
 * One icon that turns into another (copy into a check, send into stop, an eye into a closed
 * eye). Both are drawn in the same spot and cross-fade through a blur, so the change reads as
 * one shape morphing instead of a hard swap that looks like a glitch.
 */
export function SwapIcon({ names, show, size = 16 }: { names: IconName[]; show: IconName; size?: number }): React.JSX.Element {
  return (
    <span className="apollo-swap" style={{ width: size, height: size }}>
      {names.map((n) => (
        <span key={n} data-on={n === show ? '' : undefined}>
          <Icon name={n} size={size} />
        </span>
      ))}
    </span>
  );
}
