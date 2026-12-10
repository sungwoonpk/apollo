import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { nativeTheme, type BrowserWindow } from 'electron';
import { pushTo } from './ipc/router';

/**
 * Development only: APOLLO_DEMO=1 APOLLO_SHOTS=<dir> renders the app's windows
 * to PNG files and exits. It uses webContents.capturePage, so it needs no
 * screen recording permission, and it is how the README screenshots and the
 * design review images are produced. Never reachable in a packaged build.
 */
export interface ShotDeps {
  outDir: string;
  orb: BrowserWindow;
  /** Opens the Workspace on a view and resolves with its window. */
  openWorkspace: (view: 'chat' | 'today' | 'calendar' | 'notes') => BrowserWindow;
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function save(win: BrowserWindow, outDir: string, name: string): Promise<void> {
  const image = await win.webContents.capturePage();
  writeFileSync(join(outDir, `${name}.png`), image.toPNG());
}

export async function runDevShots(deps: ShotDeps): Promise<void> {
  mkdirSync(deps.outDir, { recursive: true });
  const { orb } = deps;

  const orbCall = (js: string): Promise<unknown> => orb.webContents.executeJavaScript(js);
  // Give the transparent orb a plain wallpaper so the capture is readable.
  const wallpaper = (dark: boolean): Promise<unknown> =>
    orbCall(
      `document.documentElement.style.setProperty('background', '${
        dark ? 'linear-gradient(160deg,#1b2433,#2b3a55 60%,#3b2f55)' : 'linear-gradient(160deg,#dfe9f7,#c8d9f2 60%,#e6d9f1)'
      }', 'important'); 0`,
    );

  // Seed a little life through the same channel the Chat tab uses.
  const seed = `(async () => {
    const a = await window.apollo.call('conversations.active', {});
    for (const text of ['Schedule design review today at 2pm', 'Note: plan the launch', 'Add oat milk to my shopping list', 'set a timer for 10 minutes']) {
      await window.apollo.call('chat.send', { text, convId: a.id });
      await new Promise((r) => setTimeout(r, 900));
    }
    await window.apollo.call('chat.send', { text: "What's on my calendar tomorrow?", convId: a.id });
    await new Promise((r) => setTimeout(r, 900));
    await window.apollo.call('chat.send', { text: "what's the weather", convId: a.id });
    await new Promise((r) => setTimeout(r, 1200));
    return 'ok';
  })()`;
  orb.showInactive();
  await sleep(1500);
  await orbCall(seed);

  for (const theme of ['light', 'dark'] as const) {
    nativeTheme.themeSource = theme;
    await sleep(400);
    await wallpaper(theme === 'dark');
    await sleep(300);
    // Orb with a reply card on screen right after the last turn.
    await save(orb, deps.outDir, `orb-card-${theme}`);

    // Orb listening with a live transcript.
    pushTo(orb.webContents, 'voice.state', { state: 'listening' });
    pushTo(orb.webContents, 'voice.partial', { transcript: "What's on my calendar tomorrow", rms: 0.05 });
    await sleep(500);
    await save(orb, deps.outDir, `orb-listening-${theme}`);
    pushTo(orb.webContents, 'voice.state', { state: 'thinking' });
    await sleep(400);
    await save(orb, deps.outDir, `orb-thinking-${theme}`);
    pushTo(orb.webContents, 'voice.state', { state: 'speaking' });
    await sleep(400);
    await save(orb, deps.outDir, `orb-speaking-${theme}`);
    pushTo(orb.webContents, 'voice.state', { state: 'idle' });
    await sleep(300);

    for (const view of ['chat', 'today', 'calendar', 'notes'] as const) {
      const win = deps.openWorkspace(view);
      await sleep(1800);
      await save(win, deps.outDir, `${view}-${theme}`);
    }
  }
}
