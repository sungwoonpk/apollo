import { describe, expect, it } from 'vitest';
import { accountSetupSchema, applyAccountSetup, pickAccountSetup } from './accountSetup';
import { defaultSettings } from './settings';

const mine = () => {
  const s = defaultSettings();
  return {
    ...s,
    profile: { ...s.profile, name: 'Sam', homePlace: { label: 'Columbus, Ohio', lat: 40, lon: -83, tz: 'America/New_York' } },
    wake: { ...s.wake, enabled: false },
    voice: { ...s.voice, inputDeviceId: 'mic-on-this-desk' },
    approvedDirs: ['/Users/sam/Documents'],
  };
};

describe('account setup', () => {
  it('carries personal choices to a fresh computer', () => {
    const there = applyAccountSetup(defaultSettings(), pickAccountSetup(mine()));
    expect(there.profile.name).toBe('Sam');
    expect(there.profile.homePlace?.label).toBe('Columbus, Ohio');
    expect(there.wake.enabled).toBe(false);
  });

  it('leaves what belongs to one machine behind', () => {
    const setup = pickAccountSetup(mine()) as Record<string, unknown>;
    for (const key of ['voice', 'approvedDirs', 'orb', 'workspaceBounds', 'calendars', 'googleCalendar', 'onboarded', 'adapters']) {
      expect(setup).not.toHaveProperty(key);
    }
  });

  it('drops anything the schema does not name', () => {
    expect(accountSetupSchema.parse({ refreshToken: 'abc', apiKey: 'sk', profile: { name: 'Sam', password: 'x' } })).not.toHaveProperty('apiKey');
    expect(accountSetupSchema.parse({ profile: { name: 'Sam', password: 'x' } }).profile).not.toHaveProperty('password');
  });

  it('keeps a local section the account has nothing for', () => {
    const here = mine();
    expect(applyAccountSetup(here, {}).wake.enabled).toBe(false);
    expect(applyAccountSetup(here, { profile: { ...here.profile, name: 'Alex' } }).wake.enabled).toBe(false);
  });
});
