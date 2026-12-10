import { describe, expect, it } from 'vitest';
import { zoneAbbreviation } from './time';

describe('zoneAbbreviation', () => {
  const winter = Date.UTC(2026, 0, 15);
  const summer = Date.UTC(2026, 6, 15);

  it('names the zone as it is on that date', () => {
    expect(zoneAbbreviation('America/New_York', winter)).toBe('EST');
    expect(zoneAbbreviation('America/New_York', summer)).toBe('EDT');
  });

  it('falls back to an offset where there is no common abbreviation', () => {
    expect(zoneAbbreviation('Asia/Seoul', winter)).toBe('GMT+9');
  });

  it('is empty for a zone that does not exist', () => {
    expect(zoneAbbreviation('Nowhere/Nothing', winter)).toBe('');
  });
});
