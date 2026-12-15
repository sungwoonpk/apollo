import React, { useState } from 'react';
import { STRINGS } from '@apollo/shared';
import { Icon } from './Icon';

/**
 * Copy action for compact orb cards (SPEC I5.4). Renderer-local like stage.copy:
 * it writes the clipboard directly and never touches the IPC bridge.
 */
export function CopyButton({ text, style }: { text: string; style?: React.CSSProperties }): React.JSX.Element | null {
  const [copied, setCopied] = useState(false);
  if (!text) return null;
  const copy = (): void => {
    void navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => undefined); // a refused clipboard write leaves the label as "Copy"
  };
  const label = copied ? STRINGS.cards.copied : STRINGS.cards.copy;
  return (
    <button
      aria-label={label}
      title={label}
      onClick={copy}
      style={{ border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', color: copied ? 'var(--accent-text)' : 'var(--text-2)', ...style }}
    >
      <Icon name="copy" size={14} />
    </button>
  );
}
