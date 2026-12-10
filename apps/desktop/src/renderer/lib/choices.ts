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
    Super: 'Windows',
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

export interface PressedKey {
  code: string; // physical key, so Option+N on macOS is still N
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

/**
 * The shortcut for a key press, or null when it would not make a usable one:
 * a modifier on its own, or an ordinary key without Command, Ctrl or Alt, which
 * would swallow that key in every other app.
 */
export function acceleratorFromKey(e: PressedKey, mac: boolean): string | null {
  const fn = /^F([1-9]|1[0-9]|2[0-4])$/.test(e.code);
  const key =
    /^Key[A-Z]$/.test(e.code) ? e.code.slice(3)
    : /^Digit[0-9]$/.test(e.code) ? e.code.slice(5)
    : /^Arrow(Up|Down|Left|Right)$/.test(e.code) ? e.code.slice(5)
    : e.code === 'Space' || fn ? e.code
    : null;
  if (!key) return null;
  if (!fn && !e.metaKey && !e.ctrlKey && !e.altKey) return null;
  const modifiers = [e.metaKey ? (mac ? 'Command' : 'Super') : '', e.ctrlKey ? 'Control' : '', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : ''];
  return [...modifiers.filter(Boolean), key].join('+');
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
