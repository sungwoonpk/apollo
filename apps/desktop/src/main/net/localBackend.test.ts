import { describe, expect, it } from 'vitest';
import { createEgressPolicy } from './egress';

const allows = (localBackendUrl: string | undefined, url: string) =>
  createEgressPolicy(() => [], localBackendUrl ? { localBackendUrl } : {}).isAllowedUrl(url);

describe('a backend on this computer, in development', () => {
  it('may be reached over http at its exact address', () => {
    expect(allows('http://127.0.0.1:8787', 'http://127.0.0.1:8787/auth/login')).toBe(true);
  });

  it('opens nothing else', () => {
    expect(allows('http://127.0.0.1:8787', 'http://127.0.0.1:9999/')).toBe(false);
    expect(allows('http://127.0.0.1:8787', 'http://example.com/')).toBe(false);
    expect(allows('http://backend.example.com', 'http://backend.example.com/auth/login')).toBe(false);
  });

  it('is not allowed in a packaged app, which never passes the address', () => {
    expect(allows(undefined, 'http://127.0.0.1:8787/auth/login')).toBe(false);
  });
});

describe('a model server on this computer (the offline assistant)', () => {
  const policy = (urls: string[]) => createEgressPolicy(() => [], { localServiceUrls: urls });

  it('may be reached at its exact address, and is listed with the other hosts', () => {
    const p = policy(['http://127.0.0.1:11434']);
    expect(p.isAllowedUrl('http://127.0.0.1:11434/api/chat')).toBe(true);
    expect(p.isAllowedUrl('http://127.0.0.1:11435/api/chat')).toBe(false);
    expect(p.allowedHosts()).toContain('127.0.0.1:11434');
  });

  it('is ignored unless it really is on this computer', () => {
    const p = policy(['http://models.example.com:11434', 'https://127.0.0.1:11434']);
    expect(p.isAllowedUrl('http://models.example.com:11434/api/chat')).toBe(false);
    expect(p.allowedHosts()).not.toContain('models.example.com:11434');
  });
});
