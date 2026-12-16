import type React from 'react';

/**
 * The one look for buttons and fields. Screens build on these instead of
 * defining their own, so a button means the same thing everywhere:
 *   primary   the one main action: solid blue, white text
 *   secondary every other action: white, hairline border (the New note look)
 *   danger    a secondary whose text is red; dangerSolid confirms a destructive question
 *   link      an inline action: blue text, no box, no underline
 *   chip      a small rounded choice (quick prompts, suggestions)
 *   icon      a round button that holds only an icon
 *   soft      a quiet round button in the blue wash of a selected row (Edit Home)
 * Shapes: boxes use --radius-ctl, chips and icons are round, cards use --radius-card.
 */
const base: React.CSSProperties = {
  fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)', cursor: 'pointer',
  padding: 'var(--sp-2) var(--sp-4)', borderRadius: 'var(--radius-ctl)', border: '1px solid var(--border)',
};

export const primaryBtn: React.CSSProperties = { ...base, background: 'var(--accent)', borderColor: 'var(--accent)', color: '#fff', fontWeight: 500 };
export const secondaryBtn: React.CSSProperties = { ...base, background: 'var(--surface)', color: 'var(--text-1)' };
export const dangerBtn: React.CSSProperties = { ...secondaryBtn, color: 'var(--danger)' };
/** The confirming button of a destructive question (Delete Forever, Empty Trash). */
export const dangerSolidBtn: React.CSSProperties = { ...primaryBtn, background: 'var(--danger-fill)', borderColor: 'var(--danger-fill)' };

/** A quiet round button: blue words on the soft blue wash, no border. For an action that edits the page it sits on. */
export const softBtn: React.CSSProperties = {
  fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)', fontWeight: 500, cursor: 'pointer',
  padding: 'var(--sp-2) var(--sp-4)', borderRadius: 999, border: 'none',
  background: 'var(--accent-soft)', color: 'var(--accent-text)',
};

/** Smaller version of any box button, for tight places such as cards and toolbars. */
export function small(style: React.CSSProperties): React.CSSProperties {
  return { ...style, fontSize: 'var(--fs-caption)', padding: 'var(--sp-1) var(--sp-3)' };
}

export const linkBtn: React.CSSProperties = {
  fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-caption)', cursor: 'pointer',
  background: 'transparent', border: 'none', padding: 0, color: 'var(--accent-text)',
  // The hover wash takes the button's corners, so a link that has none would light up as a hard rectangle.
  borderRadius: 'var(--radius-ctl)',
};

export const chipBtn: React.CSSProperties = {
  fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-caption)', cursor: 'pointer',
  background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 999, color: 'var(--text-1)',
  padding: 'var(--sp-1) var(--sp-3)',
};

export const iconBtn: React.CSSProperties = {
  width: 32, height: 32, padding: 0, border: 'none', borderRadius: '50%', cursor: 'pointer',
  background: 'transparent', color: 'var(--text-2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
};

/** Text boxes. */
export const field: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-body)',
  padding: 'var(--sp-2) var(--sp-3)', border: '1px solid var(--border)', borderRadius: 'var(--radius-ctl)',
  // backgroundColor, not background: the shorthand would wipe a styled select's arrow.
  backgroundColor: 'var(--bg)', color: 'var(--text-1)',
};

/** The top of a list sidebar (Chat, Notes, To Do): a search box and a full-width New / Add button. */
export const paneSearchInput: React.CSSProperties = field;

/**
 * Bar heights shared by a list sidebar and the pane beside it, so their divider lines meet
 * in one straight line: the head is 12 + a 34 px control + 12 + the 1 px border, the foot
 * is 8 + a 32 px button + 8 + the border.
 */
export const paneHeadHeight = 59;
export const paneFootHeight = 49;
