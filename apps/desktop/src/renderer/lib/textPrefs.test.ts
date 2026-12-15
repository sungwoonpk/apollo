import { describe, expect, it } from 'vitest';
import { textVars } from './textPrefs';

describe('textVars', () => {
  it('changes nothing for the defaults', () => {
    expect(textVars({ font: 'default', size: 'default' })).toEqual({});
  });
  it('sets the font and scales every size', () => {
    const v = textVars({ font: 'serif', size: 'larger' });
    expect(v['--font-sans']).toContain('ui-serif');
    expect(v['--fs-body']).toBe('18px');
    expect(v['--fs-caption']).toBe('15px');
  });
});
