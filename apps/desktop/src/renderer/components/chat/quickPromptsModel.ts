import { MAX_QUICK_PROMPTS, STRINGS, type QuickPrompt } from '@apollo/shared';

export interface QuickPromptDraft {
  /** null = a new one. */
  id: string | null;
  name: string;
  prompt: string;
}

export function quickPromptErrors(draft: QuickPromptDraft): { name: string | null; prompt: string | null } {
  const s = STRINGS.workspace.chat.quick;
  return {
    name: draft.name.trim() ? null : s.errNickname,
    prompt: draft.prompt.trim() ? null : s.errQuestion,
  };
}

export function canAddQuickPrompt(list: readonly QuickPrompt[]): boolean {
  return list.length < MAX_QUICK_PROMPTS;
}

/** Replaces the prompt being edited in place, or adds the new one at the end. */
export function saveQuickPrompt(list: readonly QuickPrompt[], draft: QuickPromptDraft, newId: string): QuickPrompt[] {
  const next = { id: draft.id ?? newId, name: draft.name.trim(), prompt: draft.prompt.trim() };
  if (list.some((q) => q.id === next.id)) return list.map((q) => (q.id === next.id ? next : q));
  return canAddQuickPrompt(list) ? [...list, next] : [...list];
}

export function removeQuickPrompt(list: readonly QuickPrompt[], id: string): QuickPrompt[] {
  return list.filter((q) => q.id !== id);
}
