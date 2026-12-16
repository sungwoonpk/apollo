import { describe, expect, it } from 'vitest';
import { foldReads, lastRead, rememberRead } from './useLive';

/** A read the test answers by hand, in any order. */
function manualReads() {
  const pending: Array<{ resolve: (v: number) => void; reject: (e: Error) => void }> = [];
  let count = 0;
  const read = (): Promise<number> =>
    new Promise<number>((resolve, reject) => {
      count += 1;
      pending.push({ resolve, reject });
    });
  return { read, pending, started: () => count };
}

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe('foldReads', () => {
  it('folds many asks during one read into a single read after it', async () => {
    const m = manualReads();
    const got: number[] = [];
    const reads = foldReads(m.read, (d) => got.push(d));
    reads.run();
    for (let i = 0; i < 200; i++) reads.run(); // a burst of change events
    await settle();
    expect(m.started()).toBe(1);
    m.pending[0]!.resolve(1);
    await settle();
    expect(m.started()).toBe(2); // one more read for the whole burst
    m.pending[1]!.resolve(2);
    await settle();
    expect(m.started()).toBe(2);
    expect(got).toEqual([1, 2]);
  });

  it('keeps what is shown when a read fails, and reads again on the next ask', async () => {
    const m = manualReads();
    const got: number[] = [];
    const reads = foldReads(m.read, (d) => got.push(d));
    reads.run();
    await settle();
    m.pending[0]!.reject(new Error('offline'));
    await settle();
    expect(got).toEqual([]);
    reads.run();
    await settle();
    m.pending[1]!.resolve(7);
    await settle();
    expect(got).toEqual([7]);
  });

  it('a loader that throws before returning a promise still lets the next ask read', async () => {
    let calls = 0;
    const errors: unknown[] = [];
    const got: number[] = [];
    const reads = foldReads(
      () => {
        calls += 1;
        if (calls === 1) throw new Error('bad range');
        return Promise.resolve(5);
      },
      (d) => got.push(d),
      (e) => errors.push(e),
    );
    reads.run();
    await settle();
    expect(errors).toHaveLength(1);
    reads.run();
    await settle();
    expect(got).toEqual([5]);
  });

  it('applies nothing and starts nothing once stopped', async () => {
    const m = manualReads();
    const got: number[] = [];
    const reads = foldReads(m.read, (d) => got.push(d));
    reads.run();
    reads.run();
    await settle();
    reads.stop();
    m.pending[0]!.resolve(1);
    await settle();
    expect(got).toEqual([]);
    expect(m.started()).toBe(1);
  });
});

describe('last reads', () => {
  it('gives back what was kept for a key and nothing for an unknown one', () => {
    rememberRead('notes|a', [1, 2]);
    expect(lastRead<number[]>('notes|a')).toEqual([1, 2]);
    expect(lastRead('notes|b')).toBeNull();
    expect(lastRead(null)).toBeNull();
  });

  it('keeps the newest read for a key', () => {
    rememberRead('todo|', 'old');
    rememberRead('todo|', 'new');
    expect(lastRead('todo|')).toBe('new');
  });

  it('drops the oldest keys once it holds too many', () => {
    rememberRead('first', 1);
    for (let i = 0; i < 100; i++) rememberRead(`k${i}`, i);
    expect(lastRead('first')).toBeNull();
    expect(lastRead('k99')).toBe(99);
  });
});
