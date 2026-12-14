/**
 * C9 fast path: runs before the LLM. The pattern must consume the entire
 * normalized utterance; any residue routes to the LLM. Target <100ms.
 */
export type FastPathIntent =
  | { kind: 'timer'; seconds: number }
  | { kind: 'timeNow' }
  | { kind: 'dateToday' }
  | { kind: 'openNews'; pick: { index: number } | { topic: string } }
  | { kind: 'openApp'; app: string }
  | { kind: 'volume'; op: 'up' | 'down' | 'set'; value?: number }
  | { kind: 'mute'; on: boolean }
  | { kind: 'stopTalking' }
  | { kind: 'media'; op: 'playpause' | 'next' | 'prev' }
  | { kind: 'weatherNow' }
  | { kind: 'weatherForecast'; when: 'tomorrow' | 'weekend' }
  | { kind: 'brief' }
  | { kind: 'repeat' }            // H5 "say that again"
  | { kind: 'newConversation' }   // H5 "new conversation"
  | { kind: 'undo' };             // I3 "undo (that)"

export function normalizeUtterance(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/^hey apollo[,!.]?\s*/, '')
    .replace(/[,!.]?\s*please[.!]?$/, '')
    .replace(/[.!?]$/, '');
}

/**
 * Spoken commands may be addressed to Apollo ("stop Apollo", "Apollo, undo"),
 * which is how they are listed in the shortcuts help. The bare form still works.
 */
export function withoutAddress(t: string): string {
  return t.replace(/^apollo,? /, '').replace(/,? apollo$/, '');
}

const UNIT_SECONDS: Record<string, number> = {
  second: 1, seconds: 1, sec: 1, secs: 1, s: 1,
  minute: 60, minutes: 60, min: 60, mins: 60, m: 60,
  hour: 3600, hours: 3600, hr: 3600, hrs: 3600, h: 3600,
};

const ORDINALS: Record<string, number> = {
  first: 1, '1st': 1, one: 1, top: 1, latest: 1,
  second: 2, '2nd': 2, two: 2,
  third: 3, '3rd': 3, three: 3,
  fourth: 4, '4th': 4, four: 4,
  fifth: 5, '5th': 5, five: 5,
  sixth: 6, '6th': 6, six: 6,
};
const TOPIC_WORDS: Record<string, string> = {
  politics: 'Politics', political: 'Politics',
  business: 'Business', economy: 'Business', finance: 'Business',
  tech: 'Tech', technology: 'Tech',
  sports: 'Sports', sport: 'Sports',
  entertainment: 'Entertainment',
  health: 'Health',
};

/** "open the first story" / "open the sports news" / "open news number 3". Needs a news word so "open 1password" still opens an app. */
function openNewsPick(c: string): { index: number } | { topic: string } | null {
  const verb = '(?:open|read|show|go to)(?: me)?(?: the)?';
  const noun = '(?:news|story|stories|headline|article)';
  const byIndex = c.match(new RegExp(`^${verb} (first|second|third|fourth|fifth|sixth|1st|2nd|3rd|4th|5th|6th|top|latest|\\d) ${noun}(?: link)?$`)) ??
    c.match(new RegExp(`^${verb} ${noun}(?: number)? (one|two|three|four|five|six|\\d)$`));
  if (byIndex) {
    const raw = byIndex[1] as string;
    const index = /^\d$/.test(raw) ? parseInt(raw, 10) : ORDINALS[raw];
    return index && index > 0 ? { index } : null;
  }
  const byTopic = c.match(new RegExp(`^${verb} (politics|political|business|economy|finance|tech|technology|sports?|entertainment|health) ${noun}$`));
  if (byTopic) return { topic: TOPIC_WORDS[byTopic[1] as string] as string };
  return null;
}

export function matchFastPath(text: string): FastPathIntent | null {
  const t = normalizeUtterance(text);
  const c = withoutAddress(t); // for the commands that talk to Apollo itself

  // timer: "set a timer for 5 minutes", "5 minute timer", "timer 30 seconds"
  {
    const m =
      t.match(/^(?:set )?(?:a )?timer(?: for)? (\d+) ?(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h)$/) ??
      t.match(/^(?:set )?(?:a )?(\d+) ?(second|sec|minute|min|hour|hr) timer$/);
    if (m) {
      const n = parseInt(m[1] as string, 10);
      const mult = UNIT_SECONDS[m[2] as string];
      if (n > 0 && mult) return { kind: 'timer', seconds: n * mult };
    }
  }

  // E5 weather fast path: template spoken reply + Stage weather card, zero LLM.
  if (/^(?:what'?s|how'?s|hows) the weather(?: like)?(?: today| right now| now)?$/.test(t)) return { kind: 'weatherNow' };
  {
    const m = t.match(/^(?:what'?s|how'?s) the weather (tomorrow|this weekend)$/);
    if (m) return { kind: 'weatherForecast', when: m[1] === 'tomorrow' ? 'tomorrow' : 'weekend' };
  }

  // C19: "good morning" triggers the daily brief (also fired on schedule)
  if (/^good morning(?:,? apollo)?$/.test(t)) return { kind: 'brief' };

  // H5 "repeat that", replays the last assistant reply. "repeat after me" must
  // NOT match (it reaches the LLM); the anchored pattern guarantees that.
  if (/^(?:say that again|repeat(?: that)?|what did you say)$/.test(c)) return { kind: 'repeat' };

  // H5 "new conversation", starts a fresh conversation.
  if (/^(?:new|start a new) (?:conversation|chat)$/.test(c)) return { kind: 'newConversation' };

  // I3 "undo (that)", reverses the most recent undoable action across surfaces.
  if (/^undo(?: that)?$/.test(c)) return { kind: 'undo' };

  if (/^what time is it(?: now)?$/.test(t) || /^what'?s the time$/.test(t)) return { kind: 'timeNow' };

  if (/^what(?:'?s| is) (?:today'?s date|the date(?: today)?)$/.test(t) || /^what day is (?:it|today)$/.test(t)) {
    return { kind: 'dateToday' };
  }

  // Open a headline from the news just shown: "open the second story", "open the sports news".
  {
    const n = openNewsPick(c);
    if (n) return { kind: 'openNews', pick: n };
  }

  {
    const m = t.match(/^(?:open|launch) (.+)$/);
    if (m) return { kind: 'openApp', app: (m[1] as string).trim() };
  }

  {
    const m = t.match(/^(?:turn )?(?:the )?volume (up|down)$/);
    if (m) return { kind: 'volume', op: m[1] as 'up' | 'down' };
    const s = t.match(/^(?:set )?(?:the )?volume(?: to)? (\d{1,3})(?: percent| %)?$/);
    if (s) {
      const v = parseInt(s[1] as string, 10);
      if (v <= 100) return { kind: 'volume', op: 'set', value: v };
    }
  }

  {
    const m = t.match(/^(un)?mute(?: (?:yourself|the mic|your mic|mic|microphone))?$/);
    if (m) return { kind: 'mute', on: !m[1] };
  }

  if (/^(?:stop|quiet|shush|shut up|stop talking|be quiet|silence)$/.test(c)) return { kind: 'stopTalking' };

  {
    const m = t.match(/^(pause|play|resume|next|skip|previous|prev)(?: (?:song|track|music|the music))?$/);
    if (m) {
      const w = m[1] as string;
      if (w === 'next' || w === 'skip') return { kind: 'media', op: 'next' };
      if (w === 'previous' || w === 'prev') return { kind: 'media', op: 'prev' };
      return { kind: 'media', op: 'playpause' };
    }
  }

  return null;
}
