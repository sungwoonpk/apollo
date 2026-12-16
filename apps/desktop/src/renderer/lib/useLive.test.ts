import { describe, expect, it } from 'vitest';
import { foldReads } from './useLive';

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
    m.pending[0]!.reject(new Error('offline'));
    await settle();
    expect(got).toEqual([]);
    reads.run();
    m.pending[1]!.resolve(7);
    await settle();
    expect(got).toEqual([7]);
  });

  it('applies nothing and starts nothing once stopped', async () => {
    const m = manualReads();
    const got: number[] = [];
    const reads = foldReads(m.read, (d) => got.push(d));
    reads.run();
    reads.run();
    reads.stop();
    m.pending[0]!.resolve(1);
    await settle();
    expect(got).toEqual([]);
    expect(m.started()).toBe(1);
  });
});
