import { describe, expect, it } from 'vitest';
import { MAX_QUICK_PROMPTS, SettingsSchema, type QuickPrompt } from '@apollo/shared';
import { canAddQuickPrompt, quickPromptErrors, removeQuickPrompt, saveQuickPrompt } from './quickPromptsModel';

const day: QuickPrompt = { id: 'a', name: 'My day', prompt: 'What is on today?' };

describe('quick questions', () => {
  it('starts with none', () => {
    expect(SettingsSchema.parse({}).chat.quickPrompts).toEqual([]);
  });

  it('needs both a nickname and a question', () => {
    expect(quickPromptErrors({ id: null, name: ' ', prompt: '' })).toEqual({ name: 'Give it a nickname.', prompt: 'Write the question.' });
    expect(quickPromptErrors({ id: null, name: 'My day', prompt: 'What is on today?' })).toEqual({ name: null, prompt: null });
  });

  it('adds a new one at the end and trims it', () => {
    expect(saveQuickPrompt([day], { id: null, name: ' Rain ', prompt: ' Will it rain? ' }, 'b')).toEqual([
      day,
      { id: 'b', name: 'Rain', prompt: 'Will it rain?' },
    ]);
  });

  it('edits in place', () => {
    const rain = { id: 'b', name: 'Rain', prompt: 'Will it rain?' };
    expect(saveQuickPrompt([day, rain], { id: 'a', name: 'Today', prompt: 'Brief me' }, 'zzz')).toEqual([
      { id: 'a', name: 'Today', prompt: 'Brief me' },
      rain,
    ]);
  });

  it('deletes', () => {
    expect(removeQuickPrompt([day], 'a')).toEqual([]);
  });

  it('stops at the limit', () => {
    const full = Array.from({ length: MAX_QUICK_PROMPTS }, (_, i) => ({ ...day, id: String(i) }));
    expect(canAddQuickPrompt(full)).toBe(false);
    expect(saveQuickPrompt(full, { id: null, name: 'x', prompt: 'y' }, 'new')).toHaveLength(MAX_QUICK_PROMPTS);
  });
});
