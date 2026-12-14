import { describe, expect, it } from 'vitest';
import { defaultSettings, SettingsSchema } from './settings';

describe('the side of the screen the voice screen sits on', () => {
  it('is the right side unless chosen', () => {
    expect(defaultSettings().orb.edge).toBe('right');
  });

  it('can be the left side', () => {
    const s = SettingsSchema.parse({ ...defaultSettings(), orb: { edge: 'left' } });
    expect(s.orb.edge).toBe('left');
  });

  it('turns the top and bottom of an older build into the right side', () => {
    for (const edge of ['top', 'bottom', 'nonsense']) {
      expect(SettingsSchema.parse({ ...defaultSettings(), orb: { edge } }).orb.edge).toBe('right');
    }
  });
});
