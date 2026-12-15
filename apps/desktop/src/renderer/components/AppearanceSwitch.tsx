import React, { useEffect, useState } from 'react';
import { STRINGS, type Settings } from '@apollo/shared';
import { Segmented } from './Segmented';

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
    <Segmented
      ariaLabel={STRINGS.settings.appearance.label}
      value={value}
      onChange={pick}
      options={CHOICES.map((choice) => ({ value: choice, label: STRINGS.settings.appearance[choice] }))}
    />
  );
}
