import { z } from 'zod';
import { SettingsSchema, type Settings } from './settings';

/**
 * The part of the settings that belongs to the person, so it follows their
 * account to another computer. Everything tied to one machine (microphone,
 * speakers, shortcuts, folders, window positions, calendars stored in the local
 * database) stays out, and so does anything secret. This is a list of what is
 * sent, so a new setting stays local until it is added here; the schema drops
 * every key it does not name, on both ends.
 */
const s = SettingsSchema.shape;

export const accountSetupSchema = z.object({
  appearance: s.appearance.unwrap().optional(),
  profile: s.profile.unwrap().optional(),
  wake: s.wake.unwrap().optional(),
  tts: s.tts.unwrap().optional(),
  chat: s.chat.unwrap().optional(),
  workspace: s.workspace.unwrap().optional(),
  dnd: s.dnd.unwrap().optional(),
  breaks: s.breaks.unwrap().optional(),
  brief: s.brief.unwrap().optional(),
  history: s.history.unwrap().optional(),
  proactive: s.proactive.unwrap().optional(),
  skills: s.skills.unwrap().optional(),
});
export type AccountSetup = z.infer<typeof accountSetupSchema>;

export function pickAccountSetup(settings: Settings): AccountSetup {
  return accountSetupSchema.parse(settings);
}

/** The settings with the account's choices on top. A section the account lacks stays as it is here. */
export function applyAccountSetup(settings: Settings, setup: AccountSetup): Settings {
  const present = Object.fromEntries(Object.entries(setup).filter(([, v]) => v !== undefined));
  return SettingsSchema.parse({ ...settings, ...present });
}
