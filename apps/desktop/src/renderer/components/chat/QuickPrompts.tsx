import React, { useState } from 'react';
import { STRINGS, type QuickPrompt } from '@apollo/shared';
import { Icon } from '../Icon';
import { canAddQuickPrompt, quickPromptErrors, removeQuickPrompt, saveQuickPrompt, type QuickPromptDraft } from './quickPromptsModel';

export interface QuickPromptsProps {
  prompts: readonly QuickPrompt[];
  /** A turn is running, so nothing new can be sent yet. */
  busy: boolean;
  onAsk: (prompt: string) => void;
  onChange: (next: QuickPrompt[]) => void;
}

/**
 * The person's own frequent questions, each behind a short nickname. They sit
 * above the composer: press one to ask it. The pencil switches to editing.
 */
export function QuickPrompts({ prompts, busy, onAsk, onChange }: QuickPromptsProps): React.JSX.Element {
  const [draft, setDraft] = useState<QuickPromptDraft | null>(null);
  const [tried, setTried] = useState(false);
  const [editing, setEditing] = useState(false);
  const s = STRINGS.workspace.chat.quick;

  const open = (next: QuickPromptDraft): void => {
    setTried(false);
    setDraft(next);
  };
  const close = (): void => {
    setDraft(null);
    setEditing(false);
  };
  const save = (): void => {
    if (!draft) return;
    const errors = quickPromptErrors(draft);
    if (errors.name || errors.prompt) {
      setTried(true);
      return;
    }
    onChange(saveQuickPrompt(prompts, draft, crypto.randomUUID()));
    close();
  };
  const errors = draft && tried ? quickPromptErrors(draft) : { name: null, prompt: null };

  return (
    <div style={{ padding: '0 var(--sp-4)' }}>
      <div style={{ maxWidth: 720, margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--sp-2)' }}>
        {draft ? (
          <form
            onSubmit={(e) => { e.preventDefault(); save(); }}
            onKeyDown={(e) => { if (e.key === 'Escape') close(); }}
            style={formStyle}
          >
            <label style={labelStyle}>
              {s.nickname}
              <input autoFocus value={draft.name} maxLength={24} placeholder={s.nicknamePlaceholder} onChange={(e) => setDraft({ ...draft, name: e.target.value })} style={fieldStyle} />
              {errors.name ? <span role="alert" style={errorStyle}>{errors.name}</span> : null}
            </label>
            <label style={labelStyle}>
              {s.question}
              <input value={draft.prompt} maxLength={500} placeholder={s.questionPlaceholder} onChange={(e) => setDraft({ ...draft, prompt: e.target.value })} style={fieldStyle} />
              {errors.prompt ? <span role="alert" style={errorStyle}>{errors.prompt}</span> : null}
            </label>
            <div style={{ display: 'flex', gap: 'var(--sp-2)', alignItems: 'center' }}>
              {draft.id ? (
                <button type="button" onClick={() => { onChange(removeQuickPrompt(prompts, draft.id!)); close(); }} style={{ ...textBtn, color: 'var(--danger)' }}>
                  {s.remove}
                </button>
              ) : null}
              <span style={{ flex: 1 }} />
              <button type="button" onClick={close} style={textBtn}>{s.cancel}</button>
              <button type="submit" style={saveBtn}>{s.save}</button>
            </div>
          </form>
        ) : null}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 'var(--sp-2)' }}>
          {prompts.map((q) => (
            <button
              key={q.id}
              type="button"
              title={q.prompt}
              disabled={!editing && busy}
              onClick={() => (editing ? open({ ...q }) : onAsk(q.prompt))}
              style={{ ...pill, ...(editing ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : null) }}
            >
              {q.name}
              {editing ? <Icon name="edit" size={12} /> : null}
            </button>
          ))}
          {canAddQuickPrompt(prompts) ? (
            <button
              type="button"
              aria-label={s.add}
              title={s.add}
              onClick={() => open({ id: null, name: '', prompt: '' })}
              style={prompts.length ? roundBtn : { ...pill, color: 'var(--text-2)' }}
            >
              {prompts.length ? '+' : `+ ${s.add}`}
            </button>
          ) : null}
          {prompts.length ? (
            <button
              type="button"
              aria-label={editing ? s.done : s.edit}
              title={editing ? s.done : s.edit}
              aria-pressed={editing}
              onClick={() => { setEditing((v) => !v); setDraft(null); }}
              style={{ ...roundBtn, ...(editing ? { background: 'var(--accent)', borderColor: 'var(--accent)', color: '#fff' } : null) }}
            >
              <Icon name="edit" size={13} />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

const pill: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)', height: 30, padding: '0 var(--sp-3)',
  border: '1px solid var(--border)', borderRadius: 999, background: 'var(--surface)', color: 'var(--text-1)',
  cursor: 'pointer', fontSize: 'var(--fs-caption)', fontFamily: 'var(--font-sans)',
};

const roundBtn: React.CSSProperties = {
  ...pill, width: 30, padding: 0, justifyContent: 'center', color: 'var(--text-2)', fontSize: 'var(--fs-body)',
};

const formStyle: React.CSSProperties = {
  width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)', padding: 'var(--sp-4)',
  background: 'var(--surface)', borderRadius: 'var(--radius-card)', boxShadow: 'var(--shadow-card)',
};

const labelStyle: React.CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 'var(--sp-1)', fontSize: 'var(--fs-caption)', color: 'var(--text-2)',
};

const fieldStyle: React.CSSProperties = {
  fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)', color: 'var(--text-1)', background: 'var(--bg)',
  border: '1px solid var(--border)', borderRadius: 999, padding: 'var(--sp-2) var(--sp-3)', outline: 'none',
};

const errorStyle: React.CSSProperties = { color: 'var(--danger)' };

const textBtn: React.CSSProperties = {
  border: 'none', background: 'transparent', color: 'var(--text-2)', borderRadius: 999,
  padding: 'var(--sp-1) var(--sp-3)', cursor: 'pointer', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)',
};

const saveBtn: React.CSSProperties = { ...textBtn, background: 'var(--accent)', color: '#fff', fontWeight: 600 };
