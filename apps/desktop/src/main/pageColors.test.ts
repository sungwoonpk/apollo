import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PAGE_BG } from './pageColors';

describe('window colors', () => {
  it('match the page color tokens.css sets for each theme', () => {
    const css = readFileSync(join(__dirname, '../renderer/styles/tokens.css'), 'utf8');
    const dark = css.indexOf('prefers-color-scheme: dark');
    const bgs = [...css.matchAll(/--bg:\s*(#[0-9A-Fa-f]{6})/g)].map((m) => ({ at: m.index ?? 0, color: m[1]!.toUpperCase() }));
    const light = bgs.find((b) => b.at < dark);
    const darkBg = bgs.find((b) => b.at > dark);
    expect(light?.color).toBe(PAGE_BG.light.toUpperCase());
    expect(darkBg?.color).toBe(PAGE_BG.dark.toUpperCase());
  });
});
