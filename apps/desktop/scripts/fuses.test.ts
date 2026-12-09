import { describe, expect, it } from 'vitest';
import { FuseState, FuseV1Options } from '@electron/fuses';
import { REQUIRED_FUSES, verifyFuses } from './fuses.mjs';

/**
 * H3: the fuse verification (build-time afterPack) is driven by REQUIRED_FUSES.
 * This asserts the required set matches the spec so a regression in the config
 * is caught in CI, not only at package time.
 */
describe('Electron fuse configuration (H3)', () => {
  it('locks down the required fuses exactly per spec', () => {
    expect(REQUIRED_FUSES[FuseV1Options.RunAsNode]).toBe(false);
    expect(REQUIRED_FUSES[FuseV1Options.EnableNodeOptionsEnvironmentVariable]).toBe(false);
    expect(REQUIRED_FUSES[FuseV1Options.EnableNodeCliInspectArguments]).toBe(false);
    expect(REQUIRED_FUSES[FuseV1Options.EnableCookieEncryption]).toBe(true);
    expect(REQUIRED_FUSES[FuseV1Options.OnlyLoadAppFromAsar]).toBe(true);
  });
});

/** What getCurrentFuseWire reports for a binary: FuseState values, not booleans. */
const wireFor = (over: Partial<Record<number, FuseState>> = {}): Record<number, FuseState> => ({
  [FuseV1Options.RunAsNode]: FuseState.DISABLE,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: FuseState.DISABLE,
  [FuseV1Options.EnableNodeCliInspectArguments]: FuseState.DISABLE,
  [FuseV1Options.EnableCookieEncryption]: FuseState.ENABLE,
  [FuseV1Options.OnlyLoadAppFromAsar]: FuseState.ENABLE,
  [FuseV1Options.LoadBrowserProcessSpecificV8Snapshot]: FuseState.DISABLE,
  ...over,
});

describe('verifyFuses (the build-time read-back)', () => {
  it('accepts a binary with every required fuse set as required', () => {
    expect(verifyFuses(wireFor())).toEqual([]);
  });

  it('names each fuse that is set the wrong way', () => {
    const problems = verifyFuses(wireFor({ [FuseV1Options.RunAsNode]: FuseState.ENABLE, [FuseV1Options.OnlyLoadAppFromAsar]: FuseState.DISABLE }));
    expect(problems).toEqual([
      'fuse RunAsNode: want DISABLE, got ENABLE',
      'fuse OnlyLoadAppFromAsar: want ENABLE, got DISABLE',
    ]);
  });

  it('does not take a removed or inherited fuse as set', () => {
    expect(verifyFuses(wireFor({ [FuseV1Options.RunAsNode]: FuseState.REMOVED }))).toHaveLength(1);
    expect(verifyFuses(wireFor({ [FuseV1Options.EnableCookieEncryption]: FuseState.INHERIT }))).toHaveLength(1);
  });
});

