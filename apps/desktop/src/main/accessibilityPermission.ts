/** How long a request waits for the person to turn Apollo on in System Settings. */
export const ACCESSIBILITY_WAIT_MS = 120_000;
const POLL_MS = 500;

/**
 * Asks macOS for Accessibility access by showing its own prompt, then waits for the answer.
 *
 * macOS says nothing back when the prompt is dismissed: access only changes when the person
 * turns Apollo on in System Settings. So this answers true as soon as access is there, and
 * null (not known) if it is still off when the wait ends, never false, so the button is not
 * marked as refused before the person has done anything.
 */
export async function requestAccessibility(deps: {
  /** systemPreferences.isTrustedAccessibilityClient: with true, macOS shows its prompt. */
  isTrusted: (prompt: boolean) => boolean;
  sleep?: (ms: number) => Promise<void>;
  waitMs?: number;
}): Promise<true | null> {
  if (deps.isTrusted(true)) return true;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const waitMs = deps.waitMs ?? ACCESSIBILITY_WAIT_MS;
  for (let waited = 0; waited < waitMs; waited += POLL_MS) {
    await sleep(POLL_MS);
    if (deps.isTrusted(false)) return true;
  }
  return null;
}
