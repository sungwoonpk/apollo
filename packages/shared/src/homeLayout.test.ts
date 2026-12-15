import { describe, expect, it } from 'vitest';
import { DEFAULT_HOME_WIDGETS, homeLayout, SettingsSchema } from './settings';

describe('homeLayout', () => {
  it('starts with the defaults', () => {
    expect(homeLayout(undefined)).toEqual(DEFAULT_HOME_WIDGETS);
    expect(SettingsSchema.parse({}).home.widgets).toEqual(DEFAULT_HOME_WIDGETS);
  });
  it('keeps the saved order and adds what is missing at the end', () => {
    const out = homeLayout([{ id: 'news', shown: true }, { id: 'weather', shown: false }]);
    expect(out.map((w) => w.id)).toEqual(['news', 'weather', 'schedule', 'todo', 'notes']);
    expect(out[1]).toEqual({ id: 'weather', shown: false });
  });
  it('drops repeats and names it does not know', () => {
    const parsed = SettingsSchema.parse({ home: { widgets: [{ id: 'news', shown: false }, { id: 'news', shown: true }, { id: 'stocks', shown: true }] } });
    expect(parsed.home.widgets.filter((w) => w.id === 'news')).toEqual([{ id: 'news', shown: false }]);
    expect(parsed.home.widgets.some((w) => (w.id as string) === 'stocks')).toBe(false);
  });
});
