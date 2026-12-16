import { describe, expect, it, vi } from 'vitest';
import { ACCESSIBILITY_SETTINGS_URL, requestAccessibility } from './accessibilityPermission';

describe('requestAccessibility', () => {
  it('shows the system prompt in an installed app', () => {
    const isTrusted = vi.fn(() => false);
    const openSettings = vi.fn();
    expect(requestAccessibility({ packaged: true, isTrusted, openSettings })).toBe(false);
    expect(isTrusted).toHaveBeenCalledWith(true);
    expect(openSettings).not.toHaveBeenCalled();
  });

  it('in a development run, never prompts and opens the Accessibility settings page', () => {
    const isTrusted = vi.fn(() => false);
    const openSettings = vi.fn();
    expect(requestAccessibility({ packaged: false, isTrusted, openSettings })).toBe(false);
    expect(isTrusted).not.toHaveBeenCalledWith(true);
    expect(openSettings).toHaveBeenCalledWith(ACCESSIBILITY_SETTINGS_URL);
  });

  it('in a development run that already has access, opens nothing', () => {
    const openSettings = vi.fn();
    expect(requestAccessibility({ packaged: false, isTrusted: () => true, openSettings })).toBe(true);
    expect(openSettings).not.toHaveBeenCalled();
  });
});
