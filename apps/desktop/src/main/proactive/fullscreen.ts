import { type SpawnRunner } from '../tools/system';

/**
 * F3.2 step 6: is another app fullscreen right now? Electron cannot say, so ask
 * the OS with a fixed command (C14.4). Any failure answers false: a nudge shown
 * over a presentation is better than one that never arrives.
 */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MacScreenState {
  /** In window coordinates: origin at the top left of the main screen. `top` is the notch height. */
  screens: Array<Rect & { top: number }>;
  /** Normal-level windows on the current Space, frontmost first. */
  windows: Array<Rect & { pid: number }>;
}

/** Reads window bounds only, which needs no Accessibility or Screen Recording permission. */
export const MAC_PROBE = `
ObjC.import('CoreGraphics');
ObjC.import('AppKit');
const screens = ObjC.unwrap($.NSScreen.screens);
const mainHeight = screens[0].frame.size.height;
const windows = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(1 | 16, 0)));
JSON.stringify({
  screens: screens.map((s) => ({
    x: s.frame.origin.x,
    y: mainHeight - s.frame.origin.y - s.frame.size.height,
    w: s.frame.size.width,
    h: s.frame.size.height,
    top: s.safeAreaInsets.top,
  })),
  windows: windows
    .filter((w) => w.kCGWindowLayer === 0 && w.kCGWindowAlpha > 0)
    .map((w) => ({
      pid: w.kCGWindowOwnerPID,
      x: w.kCGWindowBounds.X,
      y: w.kCGWindowBounds.Y,
      w: w.kCGWindowBounds.Width,
      h: w.kCGWindowBounds.Height,
    })),
});
`;

/** SHQueryUserNotificationState: 2 busy (fullscreen), 3 Direct3D fullscreen, 4 presentation mode. */
export const WINDOWS_PROBE = [
  `Add-Type -Namespace Apollo -Name Shell -MemberDefinition '[DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int state);'`,
  '$state = 0',
  '[void][Apollo.Shell]::SHQueryUserNotificationState([ref]$state)',
  '$state',
].join('; ');

const SLACK = 2; // points

/**
 * True when the frontmost app's windows together reach from the top of a screen
 * (below the notch, if any) to its very bottom, across its full width. An app can
 * split a fullscreen window into toolbar and content, so they are taken together.
 * A maximized window stops short of the Dock, or of the menu bar.
 */
export function macFullscreen({ screens, windows }: MacScreenState): boolean {
  const front = windows[0];
  if (!front) return false;
  return screens.some((screen) => {
    const onScreen = windows.filter(
      (w) => w.pid === front.pid && w.x < screen.x + screen.w && w.x + w.w > screen.x && w.y < screen.y + screen.h && w.y + w.h > screen.y,
    );
    if (onScreen.length === 0) return false;
    const left = Math.min(...onScreen.map((w) => w.x));
    const right = Math.max(...onScreen.map((w) => w.x + w.w));
    const top = Math.min(...onScreen.map((w) => w.y));
    const bottom = Math.max(...onScreen.map((w) => w.y + w.h));
    return (
      left <= screen.x + SLACK &&
      right >= screen.x + screen.w - SLACK &&
      top <= screen.y + screen.top + SLACK &&
      bottom >= screen.y + screen.h - SLACK
    );
  });
}

export interface FullscreenDetectorDeps {
  platform: NodeJS.Platform;
  run: SpawnRunner;
  timeoutMs?: number;
  log?: (msg: string) => void;
}

export function createFullscreenDetector(deps: FullscreenDetectorDeps): () => Promise<boolean> {
  const timeoutMs = deps.timeoutMs ?? 5000; // PowerShell compiles the P/Invoke on first use

  async function probe(): Promise<boolean> {
    if (deps.platform === 'darwin') {
      const res = await deps.run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', MAC_PROBE]);
      return res.code === 0 && macFullscreen(JSON.parse(res.stdout) as MacScreenState);
    }
    if (deps.platform === 'win32') {
      const res = await deps.run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_PROBE]);
      return res.code === 0 && ['2', '3', '4'].includes(res.stdout.trim());
    }
    return false;
  }

  return async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const gaveUp = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
    });
    try {
      return await Promise.race([probe(), gaveUp]);
    } catch (e) {
      deps.log?.(`fullscreen check failed: ${e instanceof Error ? e.message : String(e)}`);
      return false;
    } finally {
      clearTimeout(timer);
    }
  };
}
