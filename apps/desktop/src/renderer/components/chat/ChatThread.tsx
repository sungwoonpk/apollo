import React, { useCallback, useEffect, useRef, useState } from 'react';
import { STRINGS } from '@apollo/shared';
import { CardShell, CardView } from '../cards/CardView';
import { CancelWindowBar } from '../ConfirmBar';
import { isPinnedToBottom, usedToolNamespaces, visibleSlice, type ThreadItem, type ThreadState } from './threadModel';

const CONTENT_MAX_W = 720;
/** The width of the sphere mark and its gap, so everything of Apollo's lines up. */
const MARK_INDENT = 30;

export interface ChatThreadProps {
  thread: ThreadState;
  showToolActivity: boolean;
  autoScroll: boolean;
  /** Per-message hover actions (11.4); rendered under assistant/user rows. */
  renderMessageActions?: (item: Extract<ThreadItem, { kind: 'msg' }>) => React.ReactNode;
  /** Full row override (11.4 inline edit); return null for the default rendering. */
  renderMessage?: (item: Extract<ThreadItem, { kind: 'msg' }>) => React.ReactNode | null;
  onCancelWindow?: (confirmationId: string) => void;
}

/**
 * K2 message thread, in Apollo's own look: your messages in blue bubbles on the
 * right, Apollo's in white bubbles led by the little sphere, cards lined up
 * under them,
 * streaming cursor, dim tool-activity line, auto-scroll with detach +
 * jump-to-latest, and windowed rendering for long threads.
 */
export function ChatThread({ thread, showToolActivity, autoScroll, renderMessageActions, renderMessage, onCancelWindow }: ChatThreadProps): React.JSX.Element {
  const [toolsExpanded, setToolsExpanded] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(true);
  const [pages, setPages] = useState(1);
  const [lastConvId, setLastConvId] = useState(thread.convId);

  // Reset windowing + pin when switching conversations (adjust-during-render).
  if (lastConvId !== thread.convId) {
    setLastConvId(thread.convId);
    setPages(1);
    setPinned(true);
  }
  const { hidden, visible } = visibleSlice(thread.items, pages);

  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setPinned(isPinnedToBottom(el));
  }, []);

  // Follow the stream while pinned (K2, honors chat.autoScroll).
  useEffect(() => {
    const el = scrollRef.current;
    if (el && autoScroll && pinned) el.scrollTop = el.scrollHeight;
  }, [thread.items, thread.activity, autoScroll, pinned]);

  const jumpToLatest = (): void => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    setPinned(true);
  };

  return (
    <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div ref={scrollRef} onScroll={onScroll} style={{ flex: 1, overflowY: 'auto', padding: 'var(--sp-4)' }}>
        <div style={{ maxWidth: CONTENT_MAX_W, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
          {hidden > 0 ? (
            <button onClick={() => setPages((p) => p + 1)} style={showEarlierStyle}>
              {STRINGS.workspace.chat.showEarlier(hidden)}
            </button>
          ) : null}
          {visible.map((item) => (
            <ThreadRow key={item.id} item={item} convId={thread.convId} renderMessageActions={renderMessageActions} renderMessage={renderMessage} />
          ))}
          {showToolActivity && thread.activity ? (
            <div role="status" style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', fontStyle: 'italic' }}>{thread.activity}</div>
          ) : null}
          {showToolActivity && !thread.streaming && thread.usedTools.length > 0 ? (
            <button onClick={() => setToolsExpanded((v) => !v)} style={usedChipStyle} aria-expanded={toolsExpanded}>
              {toolsExpanded
                ? thread.usedTools.map((t) => STRINGS.toolActivity(t).replace(/…$/, '')).join(' · ')
                : STRINGS.workspace.chat.usedTools(usedToolNamespaces(thread.usedTools))}
            </button>
          ) : null}
          {thread.streaming && !thread.activity && !visible.some((i) => i.kind === 'msg' && i.streaming && i.content !== '') ? (
            <div role="status" style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', fontStyle: 'italic' }}>{STRINGS.workspace.chat.thinking}</div>
          ) : null}
          {thread.cancelWindow && onCancelWindow ? (
            <CancelWindowBar endsAt={thread.cancelWindow.endsAt} onCancel={() => onCancelWindow(thread.cancelWindow!.confirmationId)} />
          ) : null}
        </div>
      </div>
      {!pinned ? (
        <button onClick={jumpToLatest} style={jumpPillStyle}>
          ↓ {STRINGS.workspace.chat.jumpToLatest}
        </button>
      ) : null}
    </div>
  );
}

function ThreadRow({ item, convId, renderMessageActions, renderMessage }: {
  item: ThreadItem;
  /** K1: cards that re-enter the agent must continue this conversation. */
  convId: string | null;
  renderMessageActions?: (m: Extract<ThreadItem, { kind: 'msg' }>) => React.ReactNode;
  renderMessage?: (m: Extract<ThreadItem, { kind: 'msg' }>) => React.ReactNode | null;
}): React.JSX.Element {
  const [hover, setHover] = useState(false);
  if (item.kind === 'card') {
    return (
      <div style={{ paddingLeft: MARK_INDENT }}>
        <CardShell>
          <CardView card={item.card} convId={convId} />
        </CardShell>
      </div>
    );
  }
  if (item.kind === 'error') {
    return <div role="alert" style={{ fontSize: 'var(--fs-body)', color: 'var(--danger)', paddingLeft: MARK_INDENT }}>{item.text}</div>;
  }
  const override = renderMessage?.(item);
  if (override) return <>{override}</>;
  const isUser = item.role === 'user';
  return (
    <div onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} style={{ display: 'flex', flexDirection: 'column', alignItems: isUser ? 'flex-end' : 'stretch' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 'var(--sp-2)', justifyContent: isUser ? 'flex-end' : 'flex-start' }}>
        {isUser ? null : <span aria-hidden className="apollo-mark" />}
        <div style={isUser ? userBubble : apolloBubble}>
          {item.content}
          {item.streaming ? <span aria-hidden style={{ color: 'var(--text-3)' }}>▌</span> : null}
        </div>
      </div>
      {renderMessageActions ? (
        // The row keeps its height while hidden, so hovering never shifts the thread.
        <div style={{ height: 26, display: 'flex', gap: 'var(--sp-2)', justifyContent: isUser ? 'flex-end' : 'flex-start', paddingLeft: isUser ? 0 : MARK_INDENT }}>
          {hover && !item.streaming ? renderMessageActions(item) : null}
        </div>
      ) : null}
    </div>
  );
}

const bubble: React.CSSProperties = {
  maxWidth: '78%', padding: '10px var(--sp-4)', borderRadius: 20, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
  fontSize: 'var(--fs-body)', lineHeight: 1.5,
};

const userBubble: React.CSSProperties = { ...bubble, background: 'var(--accent)', color: '#fff' };

const apolloBubble: React.CSSProperties = { ...bubble, background: 'var(--surface)', color: 'var(--text-1)', boxShadow: '0 0 0 0.5px var(--border)' };

const showEarlierStyle: React.CSSProperties = {
  alignSelf: 'center', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-2)',
  borderRadius: 'var(--radius-ctl)', padding: 'var(--sp-1) var(--sp-3)', cursor: 'pointer', fontSize: 'var(--fs-caption)', fontFamily: 'var(--font-sans)',
};

const usedChipStyle: React.CSSProperties = {
  alignSelf: 'flex-start', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-3)',
  borderRadius: 999, padding: '1px var(--sp-3)', cursor: 'pointer', fontSize: 'var(--fs-caption)', fontFamily: 'var(--font-sans)',
};

const jumpPillStyle: React.CSSProperties = {
  position: 'absolute', bottom: 'var(--sp-3)', left: '50%', transform: 'translateX(-50%)',
  border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-1)',
  borderRadius: 999, padding: 'var(--sp-1) var(--sp-3)', cursor: 'pointer', fontSize: 'var(--fs-caption)',
  fontFamily: 'var(--font-sans)', boxShadow: 'var(--shadow-card)',
};
