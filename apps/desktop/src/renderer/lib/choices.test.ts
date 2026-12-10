import { describe, expect, it } from 'vitest';
import { defaultSettings } from '@apollo/shared';
import { CAPTURE_SHORTCUTS, PTT_SHORTCUTS, shortcutLabel, VOICES, withCurrent } from './choices';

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
