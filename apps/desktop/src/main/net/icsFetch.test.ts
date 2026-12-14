import { describe, expect, it } from 'vitest';
import { createIcsFetcher, normalizeIcsUrl, ICS_MAX_BYTES } from './icsFetch';

const publicDns = async (): Promise<string[]> => ['93.184.216.34'];
const resp = (body: string, init: ResponseInit = {}): Response => new Response(body, { status: 200, ...init });

describe('normalizeIcsUrl', () => {
  it('turns webcal into https and refuses everything but https', () => {
    expect(normalizeIcsUrl(' webcal://example.com/a.ics ')).toBe('https://example.com/a.ics');
    expect(normalizeIcsUrl('https://example.com/a.ics')).toBe('https://example.com/a.ics');
    expect(normalizeIcsUrl('http://example.com/a.ics')).toBeNull();
    expect(normalizeIcsUrl('file:///etc/passwd')).toBeNull();
    expect(normalizeIcsUrl('not a link')).toBeNull();
  });
});

describe('createIcsFetcher', () => {
  it('returns the text of a public link', async () => {
    const f = createIcsFetcher({ fetchFn: async () => resp('BEGIN:VCALENDAR'), resolver: publicDns });
    expect(await f('webcal://example.com/a.ics')).toEqual({ ok: true, text: 'BEGIN:VCALENDAR' });
  });

  it('refuses an address that resolves to a private network, without calling it', async () => {
    let called = false;
    const f = createIcsFetcher({ fetchFn: async () => { called = true; return resp(''); }, resolver: async () => ['192.168.1.5'] });
    expect(await f('https://example.com/a.ics')).toEqual({ ok: false, error: 'invalidUrl' });
    expect(called).toBe(false);
  });

  it('checks every redirect', async () => {
    let n = 0;
    const f = createIcsFetcher({
      fetchFn: async () => (n++ === 0 ? new Response(null, { status: 302, headers: { location: 'https://internal.example/a.ics' } }) : resp('x')),
      resolver: async (host) => (host === 'internal.example' ? ['10.0.0.8'] : ['93.184.216.34']),
    });
    expect(await f('https://example.com/a.ics')).toEqual({ ok: false, error: 'invalidUrl' });
  });

  it('reports an unreachable link and one that is too large', async () => {
    expect(await createIcsFetcher({ fetchFn: async () => resp('', { status: 404 }), resolver: publicDns })('https://example.com/a.ics')).toEqual({ ok: false, error: 'unreachable' });
    expect(await createIcsFetcher({ fetchFn: async () => { throw new Error('down'); }, resolver: publicDns })('https://example.com/a.ics')).toEqual({ ok: false, error: 'unreachable' });
    const big = createIcsFetcher({ fetchFn: async () => resp('x'.repeat(ICS_MAX_BYTES + 10)), resolver: publicDns });
    expect(await big('https://example.com/a.ics')).toEqual({ ok: false, error: 'tooLarge' });
  });
});
