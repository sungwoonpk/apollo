import React, { useRef, useState } from 'react';
import { STRINGS } from '@apollo/shared';
import { composerKeyAction, composerRows, recallStep, type HistoryRecallState } from './composerModel';
import { Icon } from '../Icon';
import { SwapIcon } from '../SwapIcon';

export interface ComposerProps {
  streaming: boolean;
  inputHistory: readonly string[];
  onSend: (text: string) => void;
  onStop: () => void;
  /** 11.5 dictation-into-composer; absent = mic hidden, disabled = keyless tooltip. */
  mic?: { state: 'idle' | 'dictating' | 'unavailable'; onToggle: () => void };
  /** Degraded-state banner text (missing keys / offline); null = healthy. */
  degraded?: string | null;
  /** Controlled text override (dictation streams into the composer). */
  text: string;
  onTextChange: (text: string) => void;
}

/**
 * K2 composer: one pill docked at the bottom, auto-growing 1–8 rows,
 * Enter sends and Shift+Enter adds a line (the Send tooltip says so),
 * up-arrow history recall, mic on the left, Send/Stop on the right.
 */
export function Composer(p: ComposerProps): React.JSX.Element {
  const [recall, setRecall] = useState<HistoryRecallState>({ idx: null, draft: '' });
  const areaRef = useRef<HTMLTextAreaElement>(null);

  const send = (): void => {
    const text = p.text.trim();
    if (!text || p.streaming) return;
    setRecall({ idx: null, draft: '' });
    p.onSend(text);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    const action = composerKeyAction(
      { key: e.key, shiftKey: e.shiftKey, metaKey: e.metaKey, ctrlKey: e.ctrlKey, isComposing: e.nativeEvent.isComposing },
      { empty: p.text === '', recalling: recall.idx !== null },
    );
    if (action === 'send') {
      e.preventDefault();
      send();
    } else if (action === 'historyPrev' || action === 'historyNext') {
      e.preventDefault();
      const r = recallStep(p.inputHistory, recall, action === 'historyPrev' ? 'prev' : 'next', p.text);
      setRecall(r.state);
      p.onTextChange(r.text);
    }
    // 'newline' falls through to the textarea default
  };

  const sendHint = STRINGS.workspace.chat.sendHintEnter;

  return (
    <div style={{ padding: 'var(--sp-3) var(--sp-4) var(--sp-4)' }}>
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        {p.degraded ? (
          <div role="status" style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-2)', background: 'var(--accent-soft)', borderRadius: 999, padding: 'var(--sp-1) var(--sp-3)', marginBottom: 'var(--sp-2)', textAlign: 'center' }}>
            {p.degraded}
          </div>
        ) : null}
        <div style={barStyle}>
          {p.mic ? (
            <button
              onClick={p.mic.state === 'unavailable' ? undefined : p.mic.onToggle}
              disabled={p.mic.state === 'unavailable'}
              title={p.mic.state === 'unavailable' ? STRINGS.workspace.chat.dictateUnavailable : p.mic.state === 'dictating' ? STRINGS.workspace.chat.dictating : STRINGS.workspace.chat.dictate}
              aria-label={STRINGS.workspace.chat.dictate}
              style={{
                ...inlineBtn,
                background: p.mic.state === 'dictating' ? 'var(--accent)' : 'var(--surface-2)',
                color: p.mic.state === 'dictating' ? '#fff' : 'var(--text-1)',
                opacity: p.mic.state === 'unavailable' ? 0.4 : 1,
                cursor: p.mic.state === 'unavailable' ? 'not-allowed' : 'pointer',
              }}
            >
              <Icon name="mic" size={16} />
            </button>
          ) : null}
          <textarea
            ref={areaRef}
            value={p.text}
            rows={composerRows(p.text)}
            onChange={(e) => { p.onTextChange(e.target.value); if (recall.idx !== null) setRecall({ idx: null, draft: '' }); }}
            onKeyDown={onKeyDown}
            placeholder={STRINGS.workspace.chat.composerPlaceholder}
            style={textareaStyle}
          />
          {/* One button that turns from send into stop and back, so the eye stays on it. */}
          <button
            onClick={p.streaming ? p.onStop : send}
            disabled={!p.streaming && !p.text.trim()}
            title={p.streaming ? STRINGS.workspace.chat.stop : `${STRINGS.workspace.chat.send} (${sendHint})`}
            aria-label={p.streaming ? STRINGS.workspace.chat.stop : STRINGS.workspace.chat.send}
            style={{
              ...sendStyle,
              background: p.streaming ? 'var(--danger-fill)' : 'var(--accent)',
              opacity: p.streaming || p.text.trim() ? 1 : 0.45,
              cursor: p.streaming || p.text.trim() ? 'pointer' : 'default',
            }}
          >
            <SwapIcon names={['send', 'stop']} show={p.streaming ? 'stop' : 'send'} size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}

const barStyle: React.CSSProperties = {
  display: 'flex', alignItems: 'flex-end', gap: 'var(--sp-2)', padding: 'var(--sp-2)',
  background: 'var(--surface)', borderRadius: 26, boxShadow: 'var(--shadow-card)',
};

const textareaStyle: React.CSSProperties = {
  flex: 1, minWidth: 0, resize: 'none', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)', lineHeight: '20px',
  padding: '8px var(--sp-1)', border: 'none', background: 'transparent', color: 'var(--text-1)', outline: 'none',
};

const inlineBtn: React.CSSProperties = {
  width: 36, height: 36, borderRadius: '50%', border: 'none',
  fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0,
};

const sendStyle: React.CSSProperties = {
  width: 36, height: 36, borderRadius: '50%', border: 'none', background: 'var(--accent)', color: '#fff',
  fontSize: 15, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0,
  transition: 'background-color 180ms var(--ease), opacity 180ms var(--ease)',
};
