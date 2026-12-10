import { describe, expect, it } from 'vitest';
import { type ToolCtx } from '@apollo/shared';
import { evaluate, formatNumber } from './calc';
import { convertUnits } from './units';
import { worldTime } from './worldTime';
import { createUtilityTools } from './utility';

describe('calculator', () => {
  it.each([
    ['2 + 3 * 4', 14],
    ['(2 + 3) * 4', 20],
    ['2 ^ 3 ^ 2', 512],
    ['-3 + 5', 2],
    ['10 / 4', 2.5],
    ['17 % 5', 2],
    ['sqrt(144) + abs(-3)', 15],
    ['max(3, 9, 4)', 9],
    ['2 * pi', 2 * Math.PI],
    ['15% of 240', 36],
    ['what is 12 times 7', 84],
    ['100 divided by 8', 12.5],
    ['5 squared', 25],
    ['1,200 / 4', 300],
    ['3 x 4', 12],
  ])('%s = %s', (expr, want) => {
    expect(evaluate(expr)).toBeCloseTo(want, 9);
  });

  it.each(['', '2 +', '(1 + 2', 'foo(3)', '1 / 0', 'process.exit()', '2 $ 3', 'sqrt', '1 2'])('rejects %j', (expr) => {
    expect(() => evaluate(expr)).toThrow();
  });

  it('never evaluates code', () => {
    expect(() => evaluate('constructor.constructor("return 1")()')).toThrow();
    expect(() => evaluate('globalThis')).toThrow();
  });

  it('formats readable numbers', () => {
    expect(formatNumber(1234567.891)).toBe('1,234,567.891');
    expect(formatNumber(0.1 + 0.2)).toBe('0.3');
    expect(formatNumber(36)).toBe('36');
    expect(formatNumber(-1500)).toBe('-1,500');
  });
});

describe('unit conversion', () => {
  it('converts length, mass, volume and speed', () => {
    expect(convertUnits(5, 'miles', 'km').value).toBeCloseTo(8.04672, 5);
    expect(convertUnits(150, 'lb', 'kg').value).toBeCloseTo(68.0389, 3);
    expect(convertUnits(2, 'cups', 'ml').value).toBeCloseTo(473.176, 2);
    expect(convertUnits(60, 'mph', 'kph').value).toBeCloseTo(96.5606, 3);
    expect(convertUnits(1, 'gb', 'mb').value).toBeCloseTo(1000, 6);
  });
  it('converts temperature both ways', () => {
    expect(convertUnits(72, 'F', 'C').value).toBeCloseTo(22.2222, 3);
    expect(convertUnits(0, 'c', 'f').value).toBeCloseTo(32, 6);
    expect(convertUnits(0, 'c', 'k').value).toBeCloseTo(273.15, 6);
  });
  it('refuses mismatched or unknown units', () => {
    expect(() => convertUnits(1, 'kg', 'km')).toThrow(/can't convert/);
    expect(() => convertUnits(1, 'parsec', 'km')).toThrow(/don't know/);
  });
});

describe('world time', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  it('knows major cities', () => {
    expect(worldTime('Tokyo', now).text).toBe("It's 9:00 PM on Thursday in Tokyo (UTC+9).");
    expect(worldTime('new york', now).text).toBe("It's 7:00 AM on Thursday in New York (UTC-5).");
  });
  it('shows half hour offsets', () => {
    expect(worldTime('Mumbai', now).text).toContain('(UTC+5:30)');
  });
  it('accepts an IANA zone and UTC', () => {
    expect(worldTime('Europe/Paris', now).text).toContain('1:00 PM');
    expect(worldTime('UTC', now).text).toContain('(UTC)');
  });
  it('says so for an unknown place', () => {
    expect(() => worldTime('Atlantis', now)).toThrow(/Try a major city/);
  });
});

describe('utility tools', () => {
  const ctx = { now: () => new Date('2026-12-10T12:00:00Z'), tz: 'UTC', turnId: 't', convId: 'c' } as unknown as ToolCtx;
  let clip = '';
  const tools = createUtilityTools({ clipboard: { read: () => clip, write: (t) => { clip = t; } } });
  const tool = (n: string) => tools.find((t) => t.name === n)!;

  it('calculates and shows a card', async () => {
    const r = await tool('math.calculate').execute({ expression: '15% of 240' }, ctx);
    expect(r.llmText).toContain('= 36');
    expect(r.card).toMatchObject({ kind: 'text' });
  });
  it('reports a bad expression without throwing', async () => {
    const r = await tool('math.calculate').execute({ expression: '2 +' }, ctx);
    expect(r.llmText).toMatch(/^WARNING/);
  });
  it('converts units', async () => {
    const r = await tool('convert.units').execute({ value: 5, from: 'mi', to: 'km' }, ctx);
    expect(r.llmText).toBe('5 miles = 8.04672 kilometers');
  });
  it('tells the time elsewhere', async () => {
    const r = await tool('time.world').execute({ place: 'London' }, ctx);
    expect(r.llmText).toContain('London');
  });
  it('writes and reads the clipboard, marking what it reads as untrusted', async () => {
    await tool('clipboard.write').execute({ text: '123 Main St' }, ctx);
    expect(clip).toBe('123 Main St');
    const r = await tool('clipboard.read').execute({}, ctx);
    expect(r.llmText).toContain('123 Main St');
    expect(r.untrusted).toBe(true);
  });
  it('says when the clipboard is empty and truncates a huge one', async () => {
    clip = '  ';
    expect((await tool('clipboard.read').execute({}, ctx)).llmText).toMatch(/empty/);
    clip = 'x'.repeat(5000);
    const r = await tool('clipboard.read').execute({}, ctx);
    expect(r.llmText).toContain('3000 more characters');
  });
});
