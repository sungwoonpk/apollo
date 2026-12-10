import React, { useEffect, useState } from 'react';
import { STRINGS, type Settings } from '@apollo/shared';

type Appearance = Settings['appearance'];
const CHOICES: Appearance[] = ['light', 'dark', 'system'];

/** Light, dark or follow the computer. It reads and saves the setting itself, so it can sit anywhere. */
export function AppearanceSwitch(): React.JSX.Element {
  const [value, setValue] = useState<Appearance>('system');
  useEffect(() => {
    void window.apollo.call('settings.get', {}).then((s) => setValue(s.appearance));
    return window.apollo.on('settings.changed', (s) => setValue(s.appearance));
  }, []);
  const pick = (appearance: Appearance): void => {
    setValue(appearance);
    void window.apollo.call('settings.get', {}).then((s) => window.apollo.call('settings.set', { ...s, appearance }));
  };
  return (
    <div role="radiogroup" aria-label={STRINGS.settings.appearance.label} style={{ display: 'inline-flex', padding: 2, gap: 2, borderRadius: 999, background: 'var(--accent-soft)' }}>
      {CHOICES.map((choice) => (
        <button
          key={choice}
          type="button"
          role="radio"
          aria-checked={value === choice}
          onClick={() => pick(choice)}
          style={{
            padding: '3px var(--sp-3)', border: 'none', borderRadius: 999, cursor: 'pointer', fontSize: 'var(--fs-caption)', fontFamily: 'var(--font-sans)',
            background: value === choice ? 'var(--surface)' : 'transparent', color: value === choice ? 'var(--text-1)' : 'var(--text-2)',
            fontWeight: value === choice ? 600 : 400,
          }}
        >
          {STRINGS.settings.appearance[choice]}
        </button>
      ))}
    </div>
  );
}
