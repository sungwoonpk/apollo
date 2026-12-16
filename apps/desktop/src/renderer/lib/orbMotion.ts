/**
 * How the orb moves for each state. The shader reads two numbers: `swirl`
 * (how fast the surface flows) and `energy` (how bright and colorful it is).
 * Kept apart from the WebGL code so the mapping is plain and testable.
 */
export type OrbMotionState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'followup' | 'muted' | 'error';

export interface OrbTargets {
  swirl: number;
  energy: number;
  /** 1 tints the sphere red. */
  error: number;
}

/** `level` is the microphone level, 0 to 1. `t` is seconds, for the speaking pulse. */
export function orbTargets(state: OrbMotionState, level: number, t: number): OrbTargets {
  const l = Math.max(0, Math.min(1, level));
  switch (state) {
    case 'listening':
      return { swirl: 0.9 + l * 1.6, energy: 0.35 + l * 0.65, error: 0 };
    case 'thinking':
      return { swirl: 2.4, energy: 0.75, error: 0 };
    case 'speaking':
      return { swirl: 1.4, energy: 0.55 + 0.2 * Math.sin(t * 5), error: 0 };
    case 'followup':
      return { swirl: 0.7, energy: 0.4, error: 0 };
    case 'error':
      return { swirl: 0.3, energy: 0.35, error: 1 };
    case 'muted':
      return { swirl: 0.1, energy: 0.05, error: 0 };
    default:
      return { swirl: 0.35, energy: 0.15, error: 0 };
  }
}

/** Moves `current` toward `target` by an amount that does not depend on frame rate. */
export function approach(current: number, target: number, ratePerSecond: number, dt: number): number {
  const k = 1 - Math.exp(-ratePerSecond * dt);
  return current + (target - current) * k;
}

/** How long a calm orb waits between drawings: about 24 a second, which its slow drift still reads as smooth. */
export const CALM_FRAME_MS = 1000 / 24;

/**
 * Whether the orb is at rest: idle or muted, not pointed at, not answering a click, and
 * already settled on its targets. A resting orb drifts so slowly that drawing it at every
 * screen refresh only spends the GPU; anything that moves it draws at full rate again.
 */
export function orbAtRest(
  state: OrbMotionState,
  now: { swirl: number; energy: number; error: number; hover: number },
  target: OrbTargets,
  pointed: boolean,
  clicking: boolean,
): boolean {
  if (state !== 'idle' && state !== 'muted') return false;
  if (pointed || clicking || now.hover > 0.01) return false;
  const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.01;
  return near(now.swirl, target.swirl) && near(now.energy, target.energy) && near(now.error, target.error);
}
