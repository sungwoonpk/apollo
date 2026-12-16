import { describe, expect, it, vi } from 'vitest';
import { requestAccessibility } from './accessibilityPermission';

const noSleep = (): Promise<void> => Promise.resolve();

describe('requestAccessibility', () => {
  it('shows the macOS prompt and answers true at once when access is already on', async () => {
    const isTrusted = vi.fn(() => true);
    await expect(requestAccessibility({ isTrusted, sleep: noSleep })).resolves.toBe(true);
    expect(isTrusted).toHaveBeenCalledWith(true);
  });

  it('answers true once access is turned on while it waits, without prompting again', async () => {
    let checks = 0;
    const isTrusted = vi.fn((prompt: boolean) => (prompt ? false : ++checks >= 3));
    await expect(requestAccessibility({ isTrusted, sleep: noSleep })).resolves.toBe(true);
    expect(isTrusted.mock.calls.filter(([p]) => p).length).toBe(1);
  });

  it('answers null, not false, when access is still off at the end of the wait', async () => {
    await expect(requestAccessibility({ isTrusted: () => false, sleep: noSleep, waitMs: 2_000 })).resolves.toBeNull();
  });
});
