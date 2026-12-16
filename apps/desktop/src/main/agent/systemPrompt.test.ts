import { describe, expect, it } from 'vitest';
import { buildSystemPrompt } from './systemPrompt';

describe('buildSystemPrompt scope', () => {
  const prompt = buildSystemPrompt('Sam');

  it('names the user and the data Apollo can answer from', () => {
    expect(prompt).toContain("Sam's personal desktop assistant");
    for (const source of ['calendar', 'notes', 'To Do', 'email', 'news', 'weather']) {
      expect(prompt).toContain(source);
    }
  });

  it('is not a general-knowledge chatbot and redirects out-of-scope requests', () => {
    expect(prompt).toContain('not a general-knowledge chatbot');
    expect(prompt).toContain('outside what you help with here');
    expect(prompt).toContain('offer the closest thing');
  });

  it('works by voice and points to Settings when email is not connected', () => {
    expect(prompt).toContain('by voice');
    expect(prompt).toContain('Settings > Accounts');
  });

  it('has no em dashes', () => {
    expect(prompt).not.toContain('—');
  });
});
