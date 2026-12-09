import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * electron-updater is CommonJS. In the bundled app a dynamic import gives a
 * namespace whose autoUpdater lives on `default`, which once left it undefined
 * and the updater unavailable in every packaged build.
 */
function fakeUpdater() {
  return {
    autoDownload: false,
    autoInstallOnAppQuit: true,
    on: vi.fn(),
    checkForUpdates: vi.fn(async () => undefined),
    quitAndInstall: vi.fn(),
  };
}

const deps = () => ({ isPackaged: true, notify: vi.fn(), onState: vi.fn(), log: vi.fn() });

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
});
afterEach(() => {
  vi.useRealTimers();
  vi.doUnmock('electron-updater');
});

describe('initUpdater', () => {
  it('finds autoUpdater on the default export, as a bundled CommonJS module has it', async () => {
    const autoUpdater = fakeUpdater();
    vi.doMock('electron-updater', () => ({ default: { autoUpdater } }));
    const { initUpdater } = await import('./updater');
    const d = deps();
    await initUpdater(d);
    expect(d.log).not.toHaveBeenCalled();
    expect(autoUpdater.autoDownload).toBe(true);
    expect(autoUpdater.autoInstallOnAppQuit).toBe(false); // never restarts by itself
    expect(autoUpdater.checkForUpdates).toHaveBeenCalledTimes(1);
  });

  it('still works when autoUpdater is a named export', async () => {
    const autoUpdater = fakeUpdater();
    vi.doMock('electron-updater', () => ({ autoUpdater }));
    const { initUpdater } = await import('./updater');
    const d = deps();
    await initUpdater(d);
    expect(d.log).not.toHaveBeenCalled();
    expect(autoUpdater.checkForUpdates).toHaveBeenCalledTimes(1);
  });

  it('does nothing in development', async () => {
    const autoUpdater = fakeUpdater();
    vi.doMock('electron-updater', () => ({ autoUpdater }));
    const { initUpdater } = await import('./updater');
    await initUpdater({ ...deps(), isPackaged: false });
    expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled();
  });
});
