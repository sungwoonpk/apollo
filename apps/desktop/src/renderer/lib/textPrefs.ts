import type { Settings, TextFont, TextSize } from '@apollo/shared';

/** Font stacks for each choice. Default leaves tokens.css as it is. */
export const FONT_STACKS: Record<Exclude<TextFont, 'default'>, string> = {
  // Warm, open letters: Avenir Next on a Mac, Trebuchet MS on Windows.
  humanist: "'Avenir Next', Avenir, 'Trebuchet MS', 'Gill Sans', sans-serif",
  serif: "ui-serif, 'New York', Georgia, 'Times New Roman', serif",
  mono: "ui-monospace, 'SF Mono', Menlo, 'Cascadia Mono', Consolas, monospace",
};

/** How much bigger or smaller every text size gets. */
export const SIZE_SCALE: Record<TextSize, number> = { small: 0.9, default: 1, large: 1.12, larger: 1.25 };

/** The text size tokens and their default pixel sizes (tokens.css). */
const BASE_SIZES = { '--fs-caption': 12, '--fs-body': 14, '--fs-title': 16, '--fs-display': 22 } as const;

/** The CSS variables a choice sets; an empty object means the defaults. */
export function textVars(text: Settings['text']): Record<string, string> {
  const out: Record<string, string> = {};
  if (text.font !== 'default') out['--font-sans'] = FONT_STACKS[text.font];
  const scale = SIZE_SCALE[text.size];
  if (scale !== 1) for (const [name, px] of Object.entries(BASE_SIZES)) out[name] = `${Math.round(px * scale)}px`;
  return out;
}

function apply(text: Settings['text']): void {
  const style = document.documentElement.style;
  const vars = textVars(text);
  for (const name of ['--font-sans', ...Object.keys(BASE_SIZES)]) {
    if (vars[name]) style.setProperty(name, vars[name]);
    else style.removeProperty(name);
  }
}

/** Every window calls this once: it applies the chosen font and size now and whenever they change. */
export function followTextPrefs(): void {
  if (typeof window === 'undefined' || !window.apollo) return;
  void window.apollo.call('settings.get', {}).then((s) => apply(s.text)).catch(() => undefined);
  window.apollo.on('settings.changed', (s) => apply(s.text));
}
