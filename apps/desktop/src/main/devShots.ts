import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { nativeTheme, type BrowserWindow } from 'electron';
import { STRINGS } from '@apollo/shared';
import { pushTo } from './ipc/router';
import { createOnboardingWindow, openCaptureWindow, openSettingsWindow } from './windows';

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

async function save(win: BrowserWindow, outDir: string, name: string, opts: { keepHover?: boolean } = {}): Promise<void> {
  // The real pointer may rest over the window while the run goes on, and the row under it
  // would be caught in its hover color. Unless a shot is about a hover, the pointer leaves first.
  if (!opts.keepHover) {
    win.webContents.sendInputEvent({ type: 'mouseLeave', x: -1, y: -1 });
    await new Promise((r) => setTimeout(r, 150));
  }
  const image = await win.webContents.capturePage();
  writeFileSync(join(outDir, `${name}.png`), image.toPNG());
}

const pressButton = (text: string): string =>
  `Array.from(document.querySelectorAll('button')).find((b) => b.textContent === ${JSON.stringify(text)})?.click()`;

const pressLabel = (label: string): string =>
  `document.querySelector('button[aria-label=' + ${JSON.stringify(JSON.stringify(label))} + ']')?.click()`;

/** Types into the input with this placeholder the way React notices. */
/** Types into the first input of a given type (email, password): those fields carry no placeholder. */
const typeIntoType = (type: string, value: string): string => `(() => {
  const input = document.querySelector('input[type="${type}"]');
  if (!input) return false;
  input.focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)});
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`;

const typeInto = (placeholder: string, value: string): string => `(() => {
  const input = Array.from(document.querySelectorAll('input')).find((e) => e.placeholder === ${JSON.stringify(placeholder)});
  if (!input) return false;
  input.focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)});
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`;

/** Types into the name field, the only input without a type or placeholder. */
const typeIntoName = (value: string): string => `(() => {
  const input = document.querySelector('input:not([type]):not([placeholder])');
  if (!input) return false;
  input.focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)});
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`;

/** Types into the sign-in box ("email or username" is a plain text field) or the sign-up username box. */
const typeIntoLogin = (value: string): string => `(() => {
  const input = Array.from(document.querySelectorAll('input[autocomplete="username"]')).pop();
  if (!input) return false;
  input.focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)});
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`;

/** Types into the sign-up username box, the first username field (the email box comes after it). */
const typeIntoUsername = (value: string): string => `(() => {
  const input = document.querySelector('input[autocomplete="username"]');
  if (!input) return false;
  input.focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)});
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`;

/** Every first-run page: signing in, then signing up. */
async function onboardingShots(outDir: string, theme: string, setOnboarded: (on: boolean) => Promise<unknown>): Promise<void> {
  const a = STRINGS.settings.account;
  const p = STRINGS.settings.profile;
  const open = async (): Promise<BrowserWindow> => {
    const win = createOnboardingWindow();
    await sleep(1500);
    return win;
  };
  const step = async (win: BrowserWindow, name: string, js?: string): Promise<void> => {
    if (js) await win.webContents.executeJavaScript(js);
    await sleep(700);
    await save(win, outDir, `onboarding-${name}-${theme}`);
  };

  // Signing in again after signing out: setup was finished, so only the sign-in form.
  await setOnboarded(true);
  const back = await open();
  await step(back, '0-returning');
  // Forgot password, then the six code boxes.
  await back.webContents.executeJavaScript(pressButton(a.forgotPassword));
  await sleep(300);
  await back.webContents.executeJavaScript(typeIntoType('email', `park-${theme}@example.com`));
  await sleep(200);
  await step(back, '0-code', pressButton(a.sendCode));
  back.close();
  await sleep(300);

  // The first run.
  await setOnboarded(false);
  const guest = await open();
  await step(guest, '1-account');
  await step(guest, '2-account-signup', pressButton(a.signUpLink));
  await step(guest, '3-account-missing', pressButton(a.createAccount));
  guest.close();
  await sleep(300);

  const member = await open();
  await member.webContents.executeJavaScript(pressButton(a.signUpLink));
  await sleep(300);
  await member.webContents.executeJavaScript(typeIntoName('Park'));
  await member.webContents.executeJavaScript(typeIntoUsername(`park_${theme}`));
  await member.webContents.executeJavaScript(typeIntoType('email', `park-${theme}@example.com`));
  await member.webContents.executeJavaScript(typeIntoType('password', 'A long demo password!'));
  await sleep(300);
  await step(member, '8-signed-up', pressButton(a.createAccount));
  // The city list only shows when no location is set yet.
  await member.webContents.executeJavaScript(pressButton(p.clearHome));
  await sleep(300);
  await member.webContents.executeJavaScript(typeInto(p.countryPlaceholder, 'United States'));
  await sleep(300);
  await member.webContents.executeJavaScript(
    `Array.from(document.querySelectorAll('li')).find((l) => l.textContent === 'United States')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`,
  );
  await sleep(300);
  await member.webContents.executeJavaScript(typeInto(p.cityPlaceholder, 'New'));
  await step(member, '9-city-list');
  await step(member, '10-located', pressButton(p.useMyLocation));
  member.close();
  await sleep(300);
  await setOnboarded(true);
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
    // Demo mode has no location of its own; weather needs one to be on screen.
    const s = await window.apollo.call('settings.get', {});
    const quickPrompts = [
      { id: 'day', name: 'My day', prompt: "What's on my calendar today?" },
      { id: 'weather', name: 'Weather', prompt: "what's the weather" },
      { id: 'tea', name: 'Tea timer', prompt: 'set a timer for 4 minutes' },
    ];
    await window.apollo.call('settings.set', { ...s, onboarded: true, chat: { ...s.chat, quickPrompts }, profile: { ...s.profile, homePlace: { label: 'Columbus, Ohio', lat: 39.96, lon: -83, tz: 'America/New_York' } } });
    const a = await window.apollo.call('conversations.active', {});
    for (const text of ['Schedule design review today at 2pm', 'Note: plan the launch', 'Add oat milk to my shopping list', 'set a timer for 10 minutes']) {
      await window.apollo.call('chat.send', { text, convId: a.id });
      await new Promise((r) => setTimeout(r, 900));
    }
    await window.apollo.call('chat.send', { text: "What's on my calendar tomorrow?", convId: a.id });
    await new Promise((r) => setTimeout(r, 900));
    await window.apollo.call('chat.send', { text: "what's the weather", convId: a.id });
    await new Promise((r) => setTimeout(r, 1200));
    // A short chat of its own for the Chat picture: the voice shots keep adding to the first one.
    const b = await window.apollo.call('conversations.new', {});
    for (const q of quickPrompts) {
      await window.apollo.call('chat.send', { text: q.prompt, convId: b.id });
      await new Promise((r) => setTimeout(r, 1200));
    }
    await window.apollo.call('notes.save', { content: 'Weekend in Chicago\\n\\nBook the train for Friday evening.\\nFind a hotel near the lake.\\nDinner reservation on Saturday.' });
    // To Do: one folder, one list, to-dos with priorities and due dates.
    const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
    const work = await window.apollo.call('todos.createFolder', { name: 'Work' });
    await window.apollo.call('todos.createFolder', { name: 'Personal' });
    const launch = await window.apollo.call('todos.createList', { folderId: work.id, name: 'Launch' });
    await window.apollo.call('todos.createList', { folderId: work.id, name: 'Hiring' });
    const items = [
      { text: 'Write the release notes', priority: 1, due: day(1) },
      { text: 'Check the sign-in screens', priority: 2, due: day(3) },
      { text: 'Book the launch room', priority: 3 },
      { text: 'Order team lunch', due: day(6) },
      { text: 'Send the beta invite' },
    ];
    for (const it of items) await window.apollo.call('todos.addItem', { listId: launch.id, ...it });
    await window.apollo.call('todos.setItem', { listId: launch.id, index: 4, checked: true });
    // Notes: a folder holding one note.
    const trips = await window.apollo.call('noteFolders.create', { name: 'Trips' });
    const pack = await window.apollo.call('notes.save', { content: 'Packing list\\n\\nCharger, passport, rain jacket.' });
    await window.apollo.call('notes.move', { id: pack.id, folderId: trips.id });
    return [a.id, b.id];
  })()`;
  orb.showInactive();
  await sleep(1500);
  const [seededConv, pictureConv] = (await orbCall(seed)) as [string, string];
  // The first theme's onboarding signs in, moves the location and starts a new
  // chat. Put those back, so both themes picture the same thing.
  const restore = `(async () => {
    await window.apollo.call('auth.signOut', {});
    await window.apollo.call('conversations.setActive', { id: ${JSON.stringify(seededConv)} });
    const s = await window.apollo.call('settings.get', {});
    await window.apollo.call('settings.set', { ...s, onboarded: true, profile: { ...s.profile, name: 'Park', homePlace: { label: 'Columbus, Ohio', lat: 39.96, lon: -83, tz: 'America/New_York' } } });
    return 1;
  })()`;

  for (const theme of ['light', 'dark'] as const) {
    nativeTheme.themeSource = theme;
    await orbCall(restore);
    await sleep(400);
    // Transparency probe: with no wallpaper, the empty part of the orb window must have alpha 0.
    if (theme === 'light') {
      const img = await orb.webContents.capturePage();
      const { width, height } = img.getSize();
      const bmp = img.toBitmap();
      const alphaAt = (x: number, y: number): number => bmp[(Math.min(y, height - 1) * width + Math.min(x, width - 1)) * 4 + 3] ?? -1;
      let opaque = 0;
      for (let i = 3; i < bmp.length; i += 4) if ((bmp[i] ?? 0) > 8) opaque++;
      const pts = [[660, 196], [270, 500], [1050, 500], [660, 835], [40, 40], [100, 300], [300, 900], [600, 1000], [width - 20, height - 20], [width - 20, 400]] as const;
      writeFileSync(
        join(deps.outDir, 'orb-alpha.txt'),
        `size ${width}x${height}\nopaque share ${(opaque / (bmp.length / 4)).toFixed(4)}\n` + pts.map(([x, y]) => `alpha(${x},${y}) = ${alphaAt(x, y)}`).join('\n') + '\n',
      );
    }
    await wallpaper(theme === 'dark');
    await sleep(300);
    // Orb with a reply card on screen right after the last turn.
    await save(orb, deps.outDir, `orb-card-${theme}`);

    // The same card with the voice screen on the left side of the screen, and the
    // card's buttons (move and close) shown by hovering it.
    const setEdge = (edge: string): Promise<unknown> =>
      orbCall(`window.apollo.call('settings.get', {}).then((s) => window.apollo.call('settings.set', { ...s, orb: { ...s.orb, edge: ${JSON.stringify(edge)} } }))`);
    await setEdge('left');
    await sleep(500);
    const cardAt = (await orbCall(`(() => { const r = document.querySelector('.apollo-card')?.getBoundingClientRect(); return r ? { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } : null; })()`)) as { x: number; y: number } | null;
    if (cardAt) orb.webContents.sendInputEvent({ type: 'mouseMove', ...cardAt });
    await sleep(400);
    await save(orb, deps.outDir, `orb-left-${theme}`, { keepHover: true });
    await setEdge('right');
    await sleep(400);

    // Orb listening with a live transcript. A new question clears the previous cards.
    pushTo(orb.webContents, 'voice.state', { state: 'listening' });
    pushTo(orb.webContents, 'voice.partial', { transcript: "What's the weather like tomorrow", rms: 0.05 });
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

    // A spoken answer shows the larger Stage card.
    pushTo(orb.webContents, 'voice.state', { state: 'listening' });
    await sleep(200);
    void orbCall(`(async () => { const a = await window.apollo.call('conversations.active', {}); window.apollo.call('chat.send', { text: "what's the weather", convId: a.id }); return 1; })()`);
    await sleep(3);
    pushTo(orb.webContents, 'voice.state', { state: 'thinking' });
    await sleep(900);
    await save(orb, deps.outDir, `orb-stage-${theme}`);
    pushTo(orb.webContents, 'voice.state', { state: 'idle' });
    await sleep(300);

    await orbCall(`window.apollo.call('conversations.setActive', { id: ${JSON.stringify(pictureConv)} })`);
    for (const view of ['chat', 'today', 'calendar', 'notes'] as const) {
      const win = deps.openWorkspace(view);
      if (view === 'notes') {
        // Pin the first note so the pin icon is on screen.
        await win.webContents.executeJavaScript(
          `window.apollo.call('notes.list', {}).then((r) => { const l = Array.isArray(r) ? r : (r.notes ?? []); return l[0] ? window.apollo.call('notes.pin', { id: l[0].id, pinned: true }) : null; }).catch(() => null)`,
        );
      }
      await sleep(1800);
      if (view === 'notes') {
        // Open a note, so the picture shows the editor and not an empty pane.
        await win.webContents.executeJavaScript(
          `[...document.querySelectorAll('button, [role="button"], li, div')].filter((e) => e.textContent.startsWith('Weekend in Chicago')).pop()?.click(); 0`,
        );
        await sleep(900);
      }
      await save(win, deps.outDir, `${view}-${theme}`);
    }

    // To Do: the Launch list, then a to-do's details open.
    const todo = deps.openWorkspace('notes');
    await sleep(500);
    await todo.webContents.executeJavaScript(pressLabel(STRINGS.workspace.nav.todo));
    await sleep(800);
    await todo.webContents.executeJavaScript(`[...document.querySelectorAll('button, [role="button"], li')].filter((e) => e.textContent.trim().startsWith('Launch')).pop()?.click(); 0`);
    await sleep(800);
    await save(todo, deps.outDir, `todo-${theme}`);
    await todo.webContents.executeJavaScript(pressLabel(STRINGS.workspace.notes.todoDetails));
    await sleep(500);
    await save(todo, deps.outDir, `todo-details-${theme}`);
    await todo.webContents.executeJavaScript(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
    await sleep(300);
    // The due date calendar of the add card.
    await todo.webContents.executeJavaScript(pressButton(STRINGS.workspace.notes.todoDue));
    await sleep(500);
    await save(todo, deps.outDir, `todo-due-${theme}`);
    await todo.webContents.executeJavaScript(pressButton(STRINGS.workspace.notes.todoDue));
    await sleep(300);
    // Ticking the first to-do: it is struck through in place at once, then sinks below
    // the open ones. Unticked afterwards, so the list is as it was.
    await todo.webContents.executeJavaScript(pressLabel('Write the release notes'));
    await sleep(150);
    await save(todo, deps.outDir, `todo-ticked-${theme}`);
    await sleep(1200);
    await save(todo, deps.outDir, `todo-sunk-${theme}`);
    await todo.webContents.executeJavaScript(pressLabel('Write the release notes'));
    await sleep(1200);

    // Edit Home.
    const home = deps.openWorkspace('today');
    await sleep(800);
    await home.webContents.executeJavaScript(pressButton(STRINGS.workspace.today.edit));
    await sleep(600);
    await save(home, deps.outDir, `home-edit-${theme}`);
    await home.webContents.executeJavaScript(pressButton(STRINGS.workspace.today.editDone));
    await sleep(300);

    // A new chat, adding a quick question to it, and the account menu.
    const fresh = deps.openWorkspace('chat');
    await sleep(500);
    await fresh.webContents.executeJavaScript(pressLabel(STRINGS.workspace.chat.newChat));
    await sleep(1200);
    await save(fresh, deps.outDir, `chat-new-${theme}`);
    await fresh.webContents.executeJavaScript(pressLabel(STRINGS.workspace.chat.quick.add));
    await fresh.webContents.executeJavaScript(`new Promise((r) => setTimeout(r, 200))`);
    await fresh.webContents.executeJavaScript(pressButton(STRINGS.workspace.chat.quick.save));
    await sleep(600);
    await save(fresh, deps.outDir, `chat-quick-add-${theme}`);
    await fresh.webContents.executeJavaScript(pressButton(STRINGS.workspace.chat.quick.cancel));
    await fresh.webContents.executeJavaScript(pressLabel(STRINGS.workspace.accountMenu.trigger));
    await sleep(600);
    await save(fresh, deps.outDir, `account-menu-${theme}`);
    // Sign in opens a sheet over this window, not Settings.
    await fresh.webContents.executeJavaScript(pressButton(STRINGS.workspace.accountMenu.signIn));
    await sleep(600);
    await save(fresh, deps.outDir, `sign-in-dialog-${theme}`);
    // A real click on "Sign up" while the email field holds text: it
    // must switch at once, with no error flashing first.
    await fresh.webContents.executeJavaScript(typeIntoLogin('not an email'));
    const at = (await fresh.webContents.executeJavaScript(`(() => {
      const b = Array.from(document.querySelectorAll('button')).find((x) => x.textContent === ${JSON.stringify(STRINGS.settings.account.signUpLink)});
      const r = b.getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    })()`)) as { x: number; y: number };
    fresh.webContents.sendInputEvent({ type: 'mouseDown', ...at, button: 'left', clickCount: 1 });
    fresh.webContents.sendInputEvent({ type: 'mouseUp', ...at, button: 'left', clickCount: 1 });
    await sleep(600);
    await save(fresh, deps.outDir, `sign-in-dialog-switched-${theme}`);
    await fresh.webContents.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);

    // The smallest Workspace size must not break.
    const ws = deps.openWorkspace('chat');
    const bounds = ws.getBounds();
    ws.setBounds({ ...bounds, width: 860, height: 600 });
    await sleep(900);
    await save(ws, deps.outDir, `chat-small-${theme}`);
    deps.openWorkspace('calendar');
    await sleep(900);
    await save(ws, deps.outDir, `calendar-small-${theme}`);
    await ws.webContents.executeJavaScript(pressLabel(STRINGS.workspace.nav.todo));
    await sleep(800);
    await save(ws, deps.outDir, `todo-small-${theme}`);
    deps.openWorkspace('notes');
    await sleep(900);
    await save(ws, deps.outDir, `notes-small-${theme}`);
    deps.openWorkspace('calendar');
    await sleep(600);
    // The event editor must fit the smallest window too.
    await ws.webContents.executeJavaScript(pressButton('New event'));
    await sleep(600);
    await save(ws, deps.outDir, `editor-small-${theme}`);
    await ws.webContents.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
    ws.setBounds(bounds);
    await sleep(400);
    // The editor with days picked for a custom repeat, scrolled to that part.
    await ws.webContents.executeJavaScript(pressButton('New event'));
    await sleep(500);
    // The repeat choice is Apollo's own dropdown: open it, then press its Custom option.
    const rec = STRINGS.workspace.editor;
    const recBox = `Array.from(document.querySelectorAll('[role="combobox"]')).find((e) => e.getAttribute('aria-label') === ${JSON.stringify(rec.recurrence)})`;
    // Open once for a picture of the list, then close it again.
    await ws.webContents.executeJavaScript(`(() => { const box = ${recBox}; box.scrollIntoView({ block: 'center' }); setTimeout(() => box.click(), 150); })()`);
    await sleep(700);
    await save(ws, deps.outDir, `dropdown-open-${theme}`);
    await ws.webContents.executeJavaScript(`${recBox}.click()`);
    await sleep(300);
    await ws.webContents.executeJavaScript(`(() => {
      const box = Array.from(document.querySelectorAll('[role="combobox"]')).find((e) => e.getAttribute('aria-label') === ${JSON.stringify(rec.recurrence)});
      box.click();
      setTimeout(() => {
        Array.from(document.querySelectorAll('[role="option"]')).find((o) => o.textContent === ${JSON.stringify(rec.recCustom)}).click();
        setTimeout(() => box.scrollIntoView({ block: 'center' }), 100);
      }, 150);
    })()`);
    await sleep(900);
    await save(ws, deps.outDir, `editor-repeat-${theme}`);
    await ws.webContents.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);

    // Settings tabs, onboarding and Quick Capture. A calendar read from a link
    // (made-up host, answered by the demo transport) is added just for these pictures.
    const linked = (await ws.webContents.executeJavaScript(
      `window.apollo.call('calendars.addIcs', { url: 'https://calendars.demo.invalid/team.ics' })`,
    )) as { ok: boolean; id?: string };
    const settings = openSettingsWindow();
    await sleep(1500);
    const tabs = (await settings.webContents.executeJavaScript(
      `Array.from(document.querySelectorAll('[role="tab"], nav button')).map((b) => b.textContent)`,
    )) as string[];
    for (const [i, label] of tabs.entries()) {
      await settings.webContents.executeJavaScript(
        `Array.from(document.querySelectorAll('[role="tab"], nav button'))[${i}]?.click()`,
      );
      await sleep(500);
      const name = `settings-${i}-${label.replace(/[^a-z0-9]+/gi, '').toLowerCase()}`;
      await save(settings, deps.outDir, `${name}-${theme}`);
      // Long pages get a second picture of the rest.
      const more = (await settings.webContents.executeJavaScript(`(() => {
        const box = Array.from(document.querySelectorAll('*')).find((e) => e.scrollHeight > e.clientHeight + 40 && getComputedStyle(e).overflowY !== 'visible');
        if (!box) return false;
        box.scrollTop = box.clientHeight - 60;
        return true;
      })()`)) as boolean;
      if (more) {
        await sleep(300);
        await save(settings, deps.outDir, `${name}-more-${theme}`);
        // And the very bottom, where the last sections are.
        await settings.webContents.executeJavaScript(`(() => {
          const box = Array.from(document.querySelectorAll('*')).find((e) => e.scrollHeight > e.clientHeight + 40 && getComputedStyle(e).overflowY !== 'visible');
          if (box) box.scrollTop = box.scrollHeight;
        })()`);
        await sleep(300);
        await save(settings, deps.outDir, `${name}-end-${theme}`);
      }
    }
    settings.close();
    if (linked.ok && linked.id) await ws.webContents.executeJavaScript(`window.apollo.call('calendars.crud', { op: 'delete', id: ${JSON.stringify(linked.id)} })`);
    await onboardingShots(deps.outDir, theme, (on) =>
      orbCall(`window.apollo.call('settings.get', {}).then((s) => window.apollo.call('settings.set', { ...s, onboarded: ${on} }))`),
    );
    const capture = openCaptureWindow();
    await sleep(1200);
    await save(capture, deps.outDir, `capture-${theme}`);
    capture.close();
  }
}
