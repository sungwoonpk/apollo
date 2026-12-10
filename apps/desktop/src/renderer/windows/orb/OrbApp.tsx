import React, { useEffect, useRef, useState } from 'react';
import { newId, STRINGS, type AgentEvent, type CardPayload, type SuggestionDTO, type VoiceState } from '@apollo/shared';
import { CardShell, CardView } from '../../components/cards/CardView';
import { Icon } from '../../components/Icon';
import { StageCard } from '../../components/StageCard';
import { NudgeCard, NudgeGroupCard } from '../../components/NudgeCard';
import { RingingCard, type RingingAlert } from '../../components/RingingCard';
import { CopyButton } from '../../components/CopyButton';
import { cardCopyText, isStageCard } from '../../lib/stage';
import { fireControl } from '../../lib/controlDispatch';
import { CancelWindowBar } from '../../components/ConfirmBar';
import { enqueueTtsChunk, playbackProgress, playEarcon, replayFromStart, setEarconVolume, skipSentence, stopPlayback } from '../../lib/audioPlayer';
import { useFormatInit } from '../../lib/useLive';

type OrbState = Extract<VoiceState, 'idle' | 'thinking' | 'speaking' | 'listening' | 'followup' | 'muted' | 'error'>;

interface PanelCard {
  id: string;
  card: CardPayload;
  pinned: boolean;
  stage: boolean;
}

interface NudgePanel {
  id: string;               // panel key
  suggestions: SuggestionDTO[]; // 1 = single nudge; >1 = grouped digest
}

const AUTO_DISMISS_MS = 8_000;       // compact cards
const STAGE_DISMISS_MS = 12_000;     // E4 Stage cards linger longer

/** Listening: the orb breathes with the voice level, with two soft rings behind it. */
function ListeningOrb({ rms }: { rms: number }): React.JSX.Element {
  const level = Math.max(0, Math.min(1, rms * 8));
  return (
    <div aria-label="Apollo is listening" className="apollo-listen" style={{ ['--lvl' as string]: level }}>
      <span className="apollo-ring apollo-ring-1" />
      <span className="apollo-ring apollo-ring-2" />
      <span className="apollo-core" />
    </div>
  );
}

export function OrbApp(): React.JSX.Element {
  useFormatInit();
  const [state, setState] = useState<OrbState>('idle');
  const [cards, setCards] = useState<PanelCard[]>([]);
  const [hovering, setHovering] = useState(false);
  const [caption, setCaption] = useState('');
  const [rms, setRms] = useState(0);
  const [turnId, setTurnId] = useState<string | null>(null);
  const [convId, setConvId] = useState<string | null>(null); // K3: deep-link "Open in chat"
  // I5 "sentence i of n", shown only for long replies (>6 sentences).
  const [progress, setProgress] = useState<{ index: number; total: number }>({ index: 0, total: 0 });
  const [orbMenu, setOrbMenu] = useState(false); // K3 right-click menu
  const [cancelWindow, setCancelWindow] = useState<{ endsAt: number } | null>(null);
  const [spokenIndex, setSpokenIndex] = useState(-1);
  const [activity, setActivity] = useState<string | null>(null); // I5 tool-activity line
  const [nudges, setNudges] = useState<NudgePanel[]>([]);
  const [ringing, setRinging] = useState<RingingAlert[]>([]);
  const [earconVol, setEarconVol] = useState(0.7);
  const [nudgeDot, setNudgeDot] = useState(false); // F3: small accent dot on the idle orb
  const [firstNudgeNote, setFirstNudgeNote] = useState(false); // I6 one-time proactivity explainer
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoveringRef = useRef(false);
  const voiceTurnRef = useRef(false); // E4: is the current turn voice-sourced?

  const cardsRef = useRef<PanelCard[]>([]);
  useEffect(() => {
    hoveringRef.current = hovering;
  }, [hovering]);
  useEffect(() => {
    cardsRef.current = cards;
  }, [cards]);

  useEffect(() => {
    const armDismiss = (): void => {
      if (dismissTimer.current) clearTimeout(dismissTimer.current);
      const anyStage = cardsRef.current.some((c) => c.stage && !c.pinned);
      dismissTimer.current = setTimeout(() => {
        if (hoveringRef.current) {
          armDismiss(); // hovered: try again later
        } else {
          setCards((cs) => cs.filter((c) => c.pinned));
        }
      }, anyStage ? STAGE_DISMISS_MS : AUTO_DISMISS_MS);
    };

    const offAgent = window.apollo.on('agent.events', (e: AgentEvent) => {
      switch (e.type) {
        case 'turnStart':
          setState('thinking');
          setTurnId(e.turnId);
          setConvId(e.convId); // the conversation this turn belongs to (K3 deep link)
          voiceTurnRef.current = false; // reset; voice.state will flip it if this is a voice turn
          setSpokenIndex(-1);
          setActivity(null);
          break;
        case 'toolStart':
          setActivity(STRINGS.toolActivity(e.tool)); // friendly label, never the raw tool name
          break;
        case 'toolResult':
          setActivity(null);
          break;
        case 'card':
          setCards((cs) => [...cs, { id: newId(), card: e.card, pinned: false, stage: isStageCard(e.card, voiceTurnRef.current ? 'voice' : 'text') }].slice(-6));
          break;
        case 'cancelWindow':
          setCancelWindow({ endsAt: Date.now() + e.ms });
          break;
        case 'done':
        case 'error':
          setState('idle');
          setCancelWindow(null);
          setActivity(null);
          armDismiss();
          break;
        default:
          break;
      }
    });
    const offVoice = window.apollo.on('voice.state', ({ state: vs }) => {
      setState(vs as OrbState);
      if (vs === 'listening' || vs === 'thinking' || vs === 'speaking') voiceTurnRef.current = true;
      // A new question starts clean: results from the last one make way, pinned cards stay.
      if (vs === 'listening') setCards((cs) => cs.filter((c) => c.pinned));
      if (vs === 'listening') void playEarcon('wake');
      else if (vs === 'error') void playEarcon('error');
      if (vs !== 'listening') setCaption('');
    });
    const offPartial = window.apollo.on('voice.partial', ({ transcript, rms }) => {
      setCaption(transcript);
      setRms(rms);
    });
    const offAudio = window.apollo.on('tts.audio', ({ data, last }) => {
      enqueueTtsChunk(data, last);
      // Decoding is async, so read the count on the next tick rather than now.
      setTimeout(() => setProgress(playbackProgress()), 0);
    });
    const offStop = window.apollo.on('tts.stop', () => stopPlayback());
    const offSpoken = window.apollo.on('tts.spoken', ({ index }) => setSpokenIndex(index));
    const offNudge = window.apollo.on('suggestion.show', ({ suggestion, group, silent, firstNudge }) => {
      const list = group ?? (suggestion ? [suggestion] : []);
      if (list.length === 0) return;
      if (firstNudge) setFirstNudgeNote(true); // I6 one-time proactivity explainer
      if (!silent) void playEarcon('nudge'); // silent DND delivery skips the chime
      setNudges((ns) => [...ns, { id: newId(), suggestions: list }].slice(-4));
      setNudgeDot(true);
      // auto-dismiss the nudge panel after 20s unless hovered (main records 'expired')
      setTimeout(() => {
        if (!hoveringRef.current) setNudges((ns) => ns.slice(1));
      }, 20_000);
    });
    const offRing = window.apollo.on('alert.ringing', (a) => {
      setRinging((rs) => [...rs.filter((r) => r.id !== a.id), a]);
    });
    const offRingStop = window.apollo.on('alert.stop', ({ id }) => {
      setRinging((rs) => rs.filter((r) => r.id !== id));
    });
    void window.apollo.call('settings.get', {}).then((s) => { setEarconVolume(s.voice.earconVolume); setEarconVol(s.voice.earconVolume); });
    const offSettings = window.apollo.on('settings.changed', (s) => { setEarconVolume(s.voice.earconVolume); setEarconVol(s.voice.earconVolume); });
    return () => {
      offAgent();
      offVoice();
      offPartial();
      offAudio();
      offStop();
      offSpoken();
      offNudge();
      offRing();
      offRingStop();
      offSettings();
      if (dismissTimer.current) clearTimeout(dismissTimer.current);
    };
  }, []);

  const nudgeAction = (suggestionId: string, actionId: string): void => {
    void fireControl('nudge.action', { suggestionId, actionId });
    // drop any panel that only contained this suggestion; clear the dot when none remain
    setNudges((ns) => {
      const next = ns
        .map((p) => ({ ...p, suggestions: p.suggestions.filter((s) => s.id !== suggestionId) }))
        .filter((p) => p.suggestions.length > 0);
      if (next.length === 0) setNudgeDot(false);
      return next;
    });
  };

  const active = state !== 'idle' || cards.length > 0 || nudges.length > 0;
  const orbSize = active ? 56 : 14;

  // The window is a fixed transparent rectangle. Only the orb and the panels take
  // clicks; the empty area around them passes clicks to whatever is underneath.
  const hitProps = {
    onMouseEnter: () => void window.apollo.call('orb.hit', { over: true }),
    onMouseLeave: () => void window.apollo.call('orb.hit', { over: false }),
  };
  const showing = state !== 'idle' || cards.length > 0 || nudges.length > 0 || ringing.length > 0;
  useEffect(() => {
    // A panel that disappears under the pointer never sends mouseleave.
    if (!showing) void window.apollo.call('orb.hit', { over: false });
  }, [showing]);

  // H9 a11y: announce state transitions + ringing to screen readers.
  const announcement =
    ringing.length > 0
      ? STRINGS.alerts.ariaRinging(ringing[ringing.length - 1]!.label ?? ringing[ringing.length - 1]!.kind)
      : STRINGS.a11y.voiceState[state] ?? '';

  return (
    <div
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      style={{ display: 'flex', flexDirection: 'row-reverse', alignItems: 'flex-start', height: '100vh', padding: 'var(--sp-2)' }}
    >
      <div
        aria-live="polite"
        role="status"
        style={{ position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 }}
      >
        {announcement}
      </div>
      {/* orb, docked toward the screen edge (right) */}
      <div {...hitProps} style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0, width: 56 }}>
        {orbMenu ? (
          <div className="apollo-glass" style={{ position: 'absolute', bottom: '100%', right: 0, zIndex: 5, width: 'max-content', display: 'flex', flexDirection: 'column', gap: 2, marginBottom: 'var(--sp-1)', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-ctl)', boxShadow: 'var(--shadow-card)', overflow: 'hidden' }}>
            <button
              onClick={() => { setOrbMenu(false); void fireControl('orb.menu.openChat', { convId }); }}
              style={{ border: 'none', background: 'transparent', color: 'var(--text-1)', cursor: 'pointer', fontSize: 'var(--fs-caption)', fontFamily: 'var(--font-sans)', padding: 'var(--sp-1) var(--sp-3)', textAlign: 'left' }}
            >
              {STRINGS.orbControls.openChat}
            </button>
            <button
              onClick={() => { setOrbMenu(false); void fireControl('orb.menu.openApollo'); }}
              style={{ border: 'none', background: 'transparent', color: 'var(--text-1)', cursor: 'pointer', fontSize: 'var(--fs-caption)', fontFamily: 'var(--font-sans)', padding: 'var(--sp-1) var(--sp-3)', textAlign: 'left' }}
            >
              {STRINGS.orbControls.openApollo}
            </button>
          </div>
        ) : null}
        {state === 'listening' ? (
          <ListeningOrb rms={rms} />
        ) : (
          <div style={{ position: 'relative', marginTop: 4 }} onContextMenu={(e) => { e.preventDefault(); setOrbMenu((v) => !v); }}>
            <div
              aria-label={`Apollo is ${state}`}
              className={`apollo-orb apollo-orb-${state}`}
              style={{
                width: orbSize,
                height: orbSize,
                opacity: active ? 1 : hovering ? 0.9 : 0.6,
                transition: 'all var(--dur) var(--ease)',
              }}
            />
            {nudgeDot ? (
              <span
                aria-label={STRINGS.a11y.nudge}
                style={{ position: 'absolute', top: -1, right: -1, width: 6, height: 6, borderRadius: '50%', background: 'var(--accent)', boxShadow: '0 0 0 2px var(--surface)' }}
              />
            ) : null}
          </div>
        )}
        {state === 'thinking' && activity && cards.length === 0 ? (
          <div className="apollo-glass" style={{ position: 'absolute', right: 'calc(100% + 12px)', top: 16, whiteSpace: 'nowrap', fontSize: 'var(--fs-caption)', color: 'var(--text-2)', borderRadius: 999, padding: 'var(--sp-1) var(--sp-3)' }}>
            {activity}
          </div>
        ) : null}
        <div style={{ position: 'absolute', top: '100%', right: 0, zIndex: 4, paddingTop: 'var(--sp-3)', width: 'max-content', maxWidth: 260, display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
        {state === 'listening' && caption ? (
          <div
            style={{
              maxWidth: 260,
              fontSize: 'var(--fs-body)',
              fontWeight: 500,
              color: 'var(--text-1)',
              borderRadius: 18,
              padding: 'var(--sp-2) var(--sp-3)',
              textAlign: 'right',
            }}
            className="apollo-glass"
          >
            {caption}
          </div>
        ) : null}
        {/* I5 tool-activity + interruptible thinking. The controls are small round
            icon buttons under the orb, so they never reach over the cards. */}
        {state === 'thinking' ? (
          <button
            aria-label={STRINGS.orbControls.cancel}
            title={STRINGS.orbControls.cancel}
            onClick={() => { void fireControl('orb.thinking.cancel', { turnId }); setState('idle'); }}
            style={roundBtn}
            className="apollo-glass"
          >
            <Icon name="close" size={13} />
          </button>
        ) : null}
        {/* I5 streaming TTS controls: Stop, Skip sentence, Replay from start.
            Skip and Replay act on the local playback queue, so neither costs an
            LLM turn or a re-synthesis. */}
        {state === 'speaking' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)', alignItems: 'center' }}>
            <button aria-label={STRINGS.orbControls.stop} title={STRINGS.orbControls.stop} onClick={() => { stopPlayback(); void fireControl('orb.tts.stop'); }} style={roundBtn} className="apollo-glass">
              <Icon name="stop" size={12} />
            </button>
            <button
              aria-label={STRINGS.orbControls.skip}
              title={progress.total > 6 ? `${STRINGS.orbControls.skip} (${STRINGS.orbControls.progress(progress.index, progress.total)})` : STRINGS.orbControls.skip}
              onClick={() => { skipSentence(); setProgress(playbackProgress()); }}
              style={roundBtn}
              className="apollo-glass"
            >
              <Icon name="skip" size={13} />
            </button>
            <button aria-label={STRINGS.orbControls.replay} title={STRINGS.orbControls.replay} onClick={() => { replayFromStart(); setProgress(playbackProgress()); }} style={roundBtn} className="apollo-glass">
              <Icon name="retry" size={13} />
            </button>
          </div>
        ) : null}
        </div>
      </div>
      <style>{`
        @keyframes apollo-breathe { 0%,100% { transform: scale(1); } 50% { transform: scale(1.06); } }
        @keyframes apollo-turn { to { transform: rotate(360deg); } }
        @keyframes apollo-ripple { from { transform: scale(1); opacity: 0.5; } to { transform: scale(1.9); opacity: 0; } }
        .apollo-orb {
          border-radius: 50%;
          background: radial-gradient(circle at 30% 26%, #bfe0ff 0%, #5ea2ff 34%, #6a5cff 72%, #4136c8 100%);
          box-shadow: 0 0 0 0.5px rgba(255,255,255,0.35) inset, 0 6px 22px rgba(52, 96, 255, 0.45), 0 1px 3px rgba(0,0,0,0.25);
          position: relative;
        }
        .apollo-orb-idle { box-shadow: 0 0 10px rgba(52, 96, 255, 0.35); }
        .apollo-orb-error { background: radial-gradient(circle at 30% 26%, #ffd1cc 0%, #ff6961 45%, #c4302b 100%); box-shadow: 0 6px 22px rgba(255, 69, 58, 0.4); }
        .apollo-orb-thinking::before {
          content: ''; position: absolute; inset: -5px; border-radius: 50%;
          background: conic-gradient(from 0deg, rgba(94,162,255,0) 0deg, rgba(94,162,255,0.9) 120deg, rgba(122,92,255,0) 300deg);
          -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px));
          mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px));
          animation: apollo-turn 1.1s linear infinite;
        }
        .apollo-orb-speaking { animation: apollo-breathe 1.6s ease-in-out infinite; }
        .apollo-orb-speaking::after {
          content: ''; position: absolute; inset: 0; border-radius: 50%;
          border: 1.5px solid rgba(94,162,255,0.7); animation: apollo-ripple 1.6s ease-out infinite;
        }
        .apollo-orb-followup { animation: apollo-breathe 2.4s ease-in-out infinite; }
        .apollo-listen { position: relative; width: 56px; height: 56px; margin-top: 4px; }
        .apollo-core {
          position: absolute; inset: 0; border-radius: 50%;
          background: radial-gradient(circle at 30% 26%, #bfe0ff 0%, #5ea2ff 34%, #6a5cff 72%, #4136c8 100%);
          box-shadow: 0 0 0 0.5px rgba(255,255,255,0.35) inset, 0 6px 22px rgba(52, 96, 255, 0.5);
          transform: scale(calc(1 + var(--lvl, 0) * 0.16)); transition: transform 90ms linear;
        }
        .apollo-ring { position: absolute; inset: 0; border-radius: 50%; border: 1.5px solid rgba(94,162,255,0.55); }
        .apollo-ring-1 { animation: apollo-ripple 1.8s ease-out infinite; }
        .apollo-ring-2 { animation: apollo-ripple 1.8s ease-out 0.9s infinite; }
        .apollo-card-tools {
          position: absolute; top: -12px; right: 14px; z-index: 3; display: flex; gap: 2px; padding: 3px 6px;
          border-radius: 999px; opacity: 0; transform: translateY(3px); pointer-events: none;
          transition: opacity var(--dur) var(--ease), transform var(--dur) var(--ease);
        }
        .apollo-card:hover .apollo-card-tools, .apollo-card:focus-within .apollo-card-tools, .apollo-card-tools[data-on='true'] {
          opacity: 1; transform: none; pointer-events: auto;
        }
        .apollo-glass {
          background: var(--material); backdrop-filter: var(--material-blur); -webkit-backdrop-filter: var(--material-blur);
          box-shadow: var(--shadow-card);
        }
        @keyframes apollo-stage-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes apollo-row-in { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: translateY(0); } }
        .apollo-stage { animation: apollo-stage-in 160ms var(--ease) both; }
        .apollo-stage-row { animation: apollo-row-in 160ms var(--ease) both; }
        @media (prefers-reduced-motion: reduce) {
          /* E4: Stage collapses to a plain fade; row stagger + count-up disabled. */
          .apollo-stage { animation: apollo-stage-in 120ms linear both; }
          .apollo-stage-row { animation: none !important; }
          * { animation: none !important; transition: none !important; }
        }
      `}</style>

      {/* H6 ringing overlays (Stage width): timers + alarms, above everything else */}
      {ringing.length > 0 ? (
        <div {...hitProps} style={{ width: 480, display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)', marginRight: 'var(--sp-3)' }}>
          {ringing.map((a) => (
            <CardShell key={a.id}>
              <RingingCard
                alert={a}
                earconVolume={earconVol}
                onAction={(id, action, snoozeMin) => {
                  setRinging((rs) => rs.filter((r) => r.id !== id));
                  const control = action === 'snooze' ? 'ringing.snooze' : action === 'complete' ? 'ringing.complete' : 'ringing.dismiss';
                  void fireControl(control, { alert: { kind: a.kind, id }, ...(snoozeMin ? { snoozeMin } : {}) });
                }}
              />
            </CardShell>
          ))}
        </div>
      ) : null}

      {/* proactive nudge panels (F3): quiet, dismissible, above the reply cards */}
      {nudges.length > 0 ? (
        <div {...hitProps} style={{ width: 380, display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)', marginRight: 'var(--sp-3)' }}>
          {firstNudgeNote ? (
            <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-2)', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-card)', padding: 'var(--sp-3)', display: 'flex', gap: 'var(--sp-2)', alignItems: 'flex-start' }}>
              <span style={{ flex: 1 }}>{STRINGS.nudges.firstNudgeExplainer}</span>
              <button onClick={() => setFirstNudgeNote(false)} aria-label="Dismiss" style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-3)' }}><Icon name="close" size={13} /></button>
            </div>
          ) : null}
          {nudges.map((p) => (
            <CardShell key={p.id}>
              {p.suggestions.length === 1 ? (
                <NudgeCard suggestion={p.suggestions[0]!} onAction={nudgeAction} />
              ) : (
                <NudgeGroupCard suggestions={p.suggestions} onAction={nudgeAction} />
              )}
            </CardShell>
          ))}
        </div>
      ) : null}

      {/* card panel opens toward screen center (left of the orb); widens in Stage mode */}
      {cards.length > 0 || cancelWindow ? (
        <div
          {...hitProps}
          style={{
            // Padding keeps the cards' shadows from being clipped by the scroll area.
            boxSizing: 'content-box',
            width: cards.some((c) => c.stage) ? 480 : 380,
            maxHeight: cards.some((c) => c.stage) ? '70vh' : '60vh',
            overflowY: 'auto',
            padding: '24px 44px 56px 44px',
            margin: '-24px -32px -56px -44px',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--sp-3)',
          }}
        >
          {cancelWindow ? (
            <CancelWindowBar
              endsAt={cancelWindow.endsAt}
              onCancel={() => {
                void fireControl('confirm.cancelWindow', { turnId });
                setCancelWindow(null);
              }}
            />
          ) : null}
          {cards.map((c) => (
            <div key={c.id} className="apollo-card" style={{ position: 'relative' }}>
              <div className="apollo-card-tools apollo-glass" data-on={c.pinned}>
                {c.stage ? null : <CopyButton text={cardCopyText(c.card)} style={{ padding: 3, borderRadius: 8 }} />}
                <OpenInChatButton convId={convId} />
                {c.stage ? null : (
                  <button
                    aria-label={c.pinned ? STRINGS.cards.unpin : STRINGS.cards.pin}
                    onClick={() => setCards((cs) => cs.map((x) => (x.id === c.id ? { ...x, pinned: !x.pinned } : x)))}
                    style={toolBtn(c.pinned)}
                  >
                    <Icon name="pin" size={14} filled={c.pinned} />
                  </button>
                )}
              </div>
              {c.stage ? <StageCard card={c.card} spokenIndex={spokenIndex} /> : (
                <CardShell>
                  <CardView card={c.card} convId={convId} />
                </CardShell>
              )}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** K3: continue a voice answer by typing. Deep-links to the turn's conversation. */
function OpenInChatButton({ convId }: { convId: string | null }): React.JSX.Element | null {
  if (!convId) return null;
  return (
    <button
      aria-label={STRINGS.orbControls.openInChat}
      title={STRINGS.orbControls.openInChat}
      onClick={() => void fireControl('card.openInChat', { convId })}
      style={toolBtn(false)}
    >
      <Icon name="chat" size={14} />
    </button>
  );
}

const toolBtn = (on: boolean): React.CSSProperties => ({
  border: 'none',
  background: 'transparent',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  padding: 3,
  borderRadius: 8,
  color: on ? 'var(--accent)' : 'var(--text-2)',
});

const roundBtn: React.CSSProperties = {
  width: 30,
  height: 30,
  borderRadius: '50%',
  border: 'none',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: 'var(--text-1)',
  padding: 0,
};
