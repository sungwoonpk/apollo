import { describe, expect, it } from 'vitest';
import { firstEnabled, stepIndex, typeAhead } from './selectNav';

const opts = [{ label: 'Apple' }, { label: 'Avocado', disabled: true }, { label: 'Banana' }, { label: 'Blueberry' }, { label: 'Cherry' }];

describe('stepIndex', () => {
  it('skips disabled options and stops at the ends', () => {
    expect(stepIndex(opts, 0, 1)).toBe(2);
    expect(stepIndex(opts, 2, -1)).toBe(0);
    expect(stepIndex(opts, 4, 1)).toBe(4);
    expect(stepIndex(opts, 0, -1)).toBe(0);
  });
  it('starts at the first or last enabled option when nothing is active', () => {
    expect(stepIndex(opts, -1, 1)).toBe(0);
    expect(firstEnabled(opts, -1)).toBe(4);
  });
  it('finds nothing in a list with no enabled option', () => {
    expect(firstEnabled([{ label: 'x', disabled: true }])).toBe(-1);
  });
});

describe('typeAhead', () => {
  it('jumps to the next label that starts with the letters', () => {
    expect(typeAhead(opts, 0, 'b')).toBe(2);
    expect(typeAhead(opts, 2, 'b')).toBe(3);
    expect(typeAhead(opts, 3, 'b')).toBe(2);
  });
  it('keeps the current option while more of its word is typed', () => {
    expect(typeAhead(opts, 3, 'bl')).toBe(3);
    expect(typeAhead(opts, 2, 'bl')).toBe(3);
  });
  it('ignores disabled options and finds nothing for no match', () => {
    expect(typeAhead(opts, -1, 'av')).toBe(-1);
    expect(typeAhead(opts, 0, 'z')).toBe(-1);
    expect(typeAhead(opts, 0, '')).toBe(-1);
  });
});
