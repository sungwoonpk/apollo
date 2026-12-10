import { describe, expect, it } from 'vitest';
import { defaultSettings } from '@apollo/shared';
import { acceleratorFromKey, CAPTURE_SHORTCUTS, PTT_SHORTCUTS, shortcutLabel, VOICES, withCurrent } from './choices';

describe('settings choices', () => {
  it('offers every default', () => {
    const s = defaultSettings();
    expect(PTT_SHORTCUTS).toContain(s.voice.pttHotkey);
    expect(CAPTURE_SHORTCUTS).toContain(s.quickCapture.hotkey);
    expect(VOICES.map((v) => v.value)).toContain(s.tts.voice);
  });

  it('names keys the way the computer prints them', () => {
    expect(shortcutLabel('Alt+Space', true)).toBe('Option + Space');
    expect(shortcutLabel('Alt+Space', false)).toBe('Alt + Space');
    expect(shortcutLabel('CommandOrControl+Shift+N', true)).toBe('Command + Shift + N');
    expect(shortcutLabel('CommandOrControl+Shift+N', false)).toBe('Ctrl + Shift + N');
  });

  it('keeps a saved value that is not in the list', () => {
    expect(withCurrent(VOICES, 'ko-KR-SunHiNeural')[0]).toEqual({ value: 'ko-KR-SunHiNeural', label: 'ko-KR-SunHiNeural' });
    expect(withCurrent(VOICES, VOICES[1]!.value)).toHaveLength(VOICES.length);
  });
});

describe('recording a custom shortcut', () => {
  const press = (code: string, mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {}) =>
    acceleratorFromKey({ code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods }, true);

  it('records the keys held with a letter, digit, arrow or space', () => {
    expect(press('KeyN', { metaKey: true, shiftKey: true })).toBe('Command+Shift+N');
    expect(press('Digit1', { ctrlKey: true })).toBe('Control+1');
    expect(press('Space', { altKey: true })).toBe('Alt+Space');
    expect(press('ArrowUp', { altKey: true })).toBe('Alt+Up');
  });

  it('allows a function key on its own', () => {
    expect(press('F8')).toBe('F8');
  });

  it('waits when only modifiers are down, and refuses a bare or shifted letter', () => {
    expect(press('AltLeft', { altKey: true })).toBeNull();
    expect(press('KeyA')).toBeNull();
    expect(press('KeyA', { shiftKey: true })).toBeNull();
  });
});
