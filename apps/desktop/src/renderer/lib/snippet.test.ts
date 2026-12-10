import { describe, expect, it } from 'vitest';
import { plainSnippet } from './snippet';

describe('plainSnippet', () => {
  it('drops checklist markers', () => {
    expect(plainSnippet('- [ ] oat milk')).toBe('oat milk');
    expect(plainSnippet('- [x] eggs\n- [ ] bread')).toBe('eggs bread');
  });
  it('drops heading, bullet and emphasis marks', () => {
    expect(plainSnippet('## Plan\n* **launch** on `Friday`')).toBe('Plan launch on Friday');
  });
  it('leaves plain text alone and collapses whitespace', () => {
    expect(plainSnippet('call   mom\ntonight')).toBe('call mom tonight');
    expect(plainSnippet('')).toBe('');
  });
});
