/** The Accessibility page of System Settings (Privacy & Security). */
export const ACCESSIBILITY_SETTINGS_URL = 'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility';

/**
 * Asks macOS for Accessibility access and returns whether Apollo has it now.
 *
 * An installed app shows the system prompt. A development run does not: started from a
 * terminal, macOS asks on behalf of that terminal's app (VS Code, say), so the grant would
 * not go to Apollo, and dismissing a prompt tied to the terminal can stop the dev run. It
 * opens the Accessibility page of System Settings instead.
 */
export function requestAccessibility(deps: {
  packaged: boolean;
  /** systemPreferences.isTrustedAccessibilityClient: with true, macOS shows its prompt. */
  isTrusted: (prompt: boolean) => boolean;
  openSettings: (url: string) => void;
}): boolean {
  if (deps.packaged) return deps.isTrusted(true);
  if (deps.isTrusted(false)) return true;
  deps.openSettings(ACCESSIBILITY_SETTINGS_URL);
  return false;
}
