import { assertPublicUrl, SsrfError, type DnsResolver } from './ssrfGuard';

/**
 * Reads the text of a calendar link the person pasted. Like the link reader it
 * reaches a host the allowlist does not know, so it carries the same guard: a
 * public https address only (webcal:// means https://), every redirect checked
 * again, and a hard limit on time and size. Nothing else uses it.
 */
export type IcsFetchResult = { ok: true; text: string } | { ok: false; error: 'invalidUrl' | 'unreachable' | 'tooLarge' };

export const ICS_TIMEOUT_MS = 15_000;
export const ICS_MAX_REDIRECTS = 3;
export const ICS_MAX_BYTES = 5 * 1024 * 1024; // 5MB

export interface IcsFetcherDeps {
  fetchFn: typeof fetch;
  resolver?: DnsResolver;
  log?: (msg: string) => void;
}

/** A pasted link as an https address, or null when it cannot be one. */
export function normalizeIcsUrl(input: string): string | null {
  const raw = input.trim().replace(/^webcals?:\/\//i, 'https://');
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function createIcsFetcher(deps: IcsFetcherDeps) {
  return async function fetchIcs(url: string): Promise<IcsFetchResult> {
    const start = normalizeIcsUrl(url);
    if (!start) return { ok: false, error: 'invalidUrl' };
    const signal = AbortSignal.timeout(ICS_TIMEOUT_MS);
    try {
      let current = await assertPublicUrl(start, deps.resolver);
      for (let hop = 0; hop <= ICS_MAX_REDIRECTS; hop++) {
        // Re-resolve right before every connect, so a host cannot turn private in between.
        await assertPublicUrl(current.toString(), deps.resolver);
        if (current.protocol !== 'https:') return { ok: false, error: 'invalidUrl' };
        const res = await deps.fetchFn(current.toString(), { redirect: 'manual', signal, headers: { accept: 'text/calendar,*/*' } });
        if (res.status >= 300 && res.status < 400) {
          const loc = res.headers.get('location');
          if (!loc || hop === ICS_MAX_REDIRECTS) return { ok: false, error: 'unreachable' };
          current = await assertPublicUrl(new URL(loc, current).toString(), deps.resolver);
          continue;
        }
        if (!res.ok) return { ok: false, error: 'unreachable' };
        if (Number(res.headers.get('content-length') ?? '0') > ICS_MAX_BYTES) return { ok: false, error: 'tooLarge' };
        const body = await readCapped(res, ICS_MAX_BYTES + 1);
        if (body.byteLength > ICS_MAX_BYTES) return { ok: false, error: 'tooLarge' };
        return { ok: true, text: new TextDecoder('utf-8').decode(body) };
      }
      return { ok: false, error: 'unreachable' };
    } catch (e) {
      deps.log?.(`ics fetch failed: ${e instanceof SsrfError ? e.message : e instanceof Error ? e.message : String(e)}`);
      return { ok: false, error: e instanceof SsrfError ? 'invalidUrl' : 'unreachable' };
    }
  };
}

async function readCapped(res: Response, maxBytes: number): Promise<Uint8Array> {
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array(await res.arrayBuffer());
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
      if (total >= maxBytes) {
        void reader.cancel();
        break;
      }
    }
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}
