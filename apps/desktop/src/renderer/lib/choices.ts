/**
 * The lists behind the settings that used to be typed by hand. A shortcut or a
 * voice id spelled slightly wrong fails silently, so the user picks one.
 */
export interface Option<T extends string | number = string> {
  value: T;
  label: string;
}

export const PTT_SHORTCUTS = ['Alt+Space', 'Control+Alt+Space', 'CommandOrControl+Shift+Space', 'Control+Shift+Space'];
export const CAPTURE_SHORTCUTS = ['CommandOrControl+Shift+N', 'CommandOrControl+Shift+J', 'CommandOrControl+Alt+N', 'Alt+Shift+N'];

/** The shortcut as it is printed on this computer's keys. */
export function shortcutLabel(accelerator: string, mac: boolean): string {
  const names: Record<string, string> = {
    CommandOrControl: mac ? 'Command' : 'Ctrl',
    Control: mac ? 'Control' : 'Ctrl',
    Alt: mac ? 'Option' : 'Alt',
  };
  return accelerator
    .split('+')
    .map((key) => names[key] ?? key)
    .join(' + ');
}

export function shortcutOptions(accelerators: string[], mac: boolean): Option[] {
  return accelerators.map((value) => ({ value, label: shortcutLabel(value, mac) }));
}

/** Edge neural voices. */
export const VOICES: Option[] = [
  { value: 'en-US-JennyNeural', label: 'Jenny (American)' },
  { value: 'en-US-AriaNeural', label: 'Aria (American)' },
  { value: 'en-US-GuyNeural', label: 'Guy (American)' },
  { value: 'en-GB-SoniaNeural', label: 'Sonia (British)' },
  { value: 'en-GB-RyanNeural', label: 'Ryan (British)' },
  { value: 'en-AU-NatashaNeural', label: 'Natasha (Australian)' },
];

export function numberOptions(values: number[], label: (n: number) => string): Option<number>[] {
  return values.map((value) => ({ value, label: label(value) }));
}

/** A value saved before there was a list stays selectable instead of silently changing. */
export function withCurrent<T extends string | number>(options: Option<T>[], current: T, label: (v: T) => string = String): Option<T>[] {
  return options.some((o) => o.value === current) ? options : [{ value: current, label: label(current) }, ...options];
}
