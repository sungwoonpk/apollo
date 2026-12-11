import { describe, expect, it, vi } from 'vitest';
import { createFullscreenDetector, macFullscreen, MAC_PROBE, WINDOWS_PROBE, type MacScreenState } from './fullscreen';

/**
 * F3.2 step 6. The two recordings below come from the real probe on a MacBook
 * (1512x982 points, 32 point notch): the same Electron window, once windowed and
 * once in native fullscreen.
 */
const LAPTOP = { x: 0, y: 0, w: 1512, h: 982, top: 32 };
const windowed: MacScreenState = { screens: [LAPTOP], windows: [{ pid: 49612, x: 356, y: 191, w: 800, h: 600 }, { pid: 44737, x: 0, y: 33, w: 1512, h: 889 }] };
const fullscreen: MacScreenState = { screens: [LAPTOP], windows: [{ pid: 49612, x: 0, y: 33, w: 1512, h: 949 }] };

describe('macFullscreen', () => {
  it('is false for a windowed app and true for a recorded native fullscreen window', () => {
    expect(macFullscreen(windowed)).toBe(false);
    expect(macFullscreen(fullscreen)).toBe(true);
  });

  it('is false for a maximized window, which stops above the Dock', () => {
    expect(macFullscreen({ screens: [LAPTOP], windows: [{ pid: 1, x: 0, y: 33, w: 1512, h: 889 }] })).toBe(false);
  });

  it('is false for a maximized window with the Dock hidden, since the menu bar is still showing', () => {
    const plain = { x: 0, y: 0, w: 1920, h: 1080, top: 0 };
    expect(macFullscreen({ screens: [plain], windows: [{ pid: 1, x: 0, y: 24, w: 1920, h: 1056 }] })).toBe(false);
  });

  it('counts a screen without a notch', () => {
    const plain = { x: 0, y: 0, w: 1920, h: 1080, top: 0 };
    expect(macFullscreen({ screens: [plain], windows: [{ pid: 1, x: 0, y: 0, w: 1920, h: 1080 }] })).toBe(true);
  });

  it('takes an app\'s toolbar and content windows together', () => {
    const split = [{ pid: 1, x: 0, y: 33, w: 1512, h: 60 }, { pid: 1, x: 0, y: 93, w: 1512, h: 889 }];
    expect(macFullscreen({ screens: [LAPTOP], windows: split })).toBe(true);
  });

  it('only looks at the frontmost app', () => {
    const behind = { pid: 2, x: 0, y: 33, w: 1512, h: 949 };
    expect(macFullscreen({ screens: [LAPTOP], windows: [{ pid: 1, x: 100, y: 100, w: 400, h: 300 }, behind] })).toBe(false);
  });

  it('finds a fullscreen app on a second screen', () => {
    const external = { x: 1512, y: 0, w: 1920, h: 1080, top: 0 };
    expect(macFullscreen({ screens: [LAPTOP, external], windows: [{ pid: 1, x: 1512, y: 0, w: 1920, h: 1080 }] })).toBe(true);
  });

  it('is false with no windows at all', () => {
    expect(macFullscreen({ screens: [LAPTOP], windows: [] })).toBe(false);
  });
});

describe('createFullscreenDetector', () => {
  const answer = (stdout: string, code = 0) => vi.fn(async () => ({ code, stdout }));

  it('on macOS runs the fixed probe with an argument array and reads its answer', async () => {
    const run = answer(JSON.stringify(fullscreen));
    expect(await createFullscreenDetector({ platform: 'darwin', run })()).toBe(true);
    expect(run).toHaveBeenCalledWith('/usr/bin/osascript', ['-l', 'JavaScript', '-e', MAC_PROBE]);
    expect(await createFullscreenDetector({ platform: 'darwin', run: answer(JSON.stringify(windowed)) })()).toBe(false);
  });

  it.each([['1', false], ['2', true], ['3', true], ['4', true], ['5', false], ['7', false]])('on Windows, state %s is %s', async (state, expected) => {
    const run = answer(`${state}\r\n`);
    expect(await createFullscreenDetector({ platform: 'win32', run })()).toBe(expected);
    expect(run).toHaveBeenCalledWith('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_PROBE]);
  });

  it('answers false on other platforms without running anything', async () => {
    const run = answer('');
    expect(await createFullscreenDetector({ platform: 'linux', run })()).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it('answers false when the command fails, prints rubbish, or throws', async () => {
    const log = vi.fn();
    expect(await createFullscreenDetector({ platform: 'darwin', run: answer('', 1) })()).toBe(false);
    expect(await createFullscreenDetector({ platform: 'darwin', run: answer('not json'), log })()).toBe(false);
    expect(await createFullscreenDetector({ platform: 'win32', run: vi.fn(async () => { throw new Error('spawn failed'); }), log })()).toBe(false);
    expect(log).toHaveBeenCalledTimes(2);
  });

  it('gives up after the timeout', async () => {
    vi.useFakeTimers();
    try {
      const run = vi.fn(() => new Promise<{ code: number; stdout: string }>(() => undefined));
      const result = createFullscreenDetector({ platform: 'darwin', run, timeoutMs: 1000 })();
      await vi.advanceTimersByTimeAsync(1000);
      expect(await result).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

// The Windows probe cannot be driven into fullscreen on a CI runner, but running
// it there shows that the command parses and that the shell call answers.
describe.skipIf(process.platform !== 'win32')('the Windows probe on a real machine', () => {
  it('prints a notification state', async () => {
    const { spawnRunner } = await import('../tools/system');
    const res = await spawnRunner()('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_PROBE]);
    expect(res.code).toBe(0);
    expect(res.stdout.trim()).toMatch(/^[1-7]$/);
  }, 30_000); // a cold PowerShell on a busy runner can take longer than the 5 s default
});
