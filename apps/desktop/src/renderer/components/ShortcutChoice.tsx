import React, { useState } from 'react';
import { STRINGS } from '@apollo/shared';
import { Choice } from './Choice';
import { acceleratorFromKey, shortcutLabel, shortcutOptions } from '../lib/choices';

const MAC = navigator.platform.toUpperCase().includes('MAC');
const CUSTOM = 'custom';

/** A few ready-made shortcuts, or "Custom…", which saves whatever keys the user presses next. */
export function ShortcutChoice({ value, presets, onChange, ariaLabel }: {
  value: string;
  presets: string[];
  onChange: (accelerator: string) => void;
  ariaLabel: string;
}): React.JSX.Element {
  const [recording, setRecording] = useState(false);

  if (recording) {
    return (
      <button
        type="button"
        autoFocus
        onBlur={() => setRecording(false)}
        onKeyDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (e.key === 'Escape') return setRecording(false);
          const accelerator = acceleratorFromKey(e, MAC);
          if (!accelerator) return; // still holding modifiers, or a key that cannot be a shortcut
          onChange(accelerator);
          setRecording(false);
        }}
        style={{
          width: 220, padding: 'var(--sp-1) var(--sp-3)', borderRadius: 999, border: '1.5px solid var(--accent)', background: 'var(--accent-soft)',
          color: 'var(--accent-text)', cursor: 'pointer', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)',
        }}
      >
        {STRINGS.settings.pressShortcut}
      </button>
    );
  }

  return (
    <Choice
      value={value}
      options={[
        ...shortcutOptions(presets, MAC),
        // A shortcut the user recorded earlier sits in the list with the ready-made ones.
        ...(presets.includes(value) ? [] : shortcutOptions([value], MAC)),
        { value: CUSTOM, label: STRINGS.settings.customShortcut },
      ]}
      currentLabel={(v) => shortcutLabel(v, MAC)}
      onChange={(v) => (v === CUSTOM ? setRecording(true) : onChange(v))}
      ariaLabel={ariaLabel}
    />
  );
}
