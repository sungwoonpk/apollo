import React from 'react';

/**
 * Theme-following line icons. Emoji were being used as affordances (📌, ✕, ⦿),
 * which renders as a full-color platform glyph that ignores the token palette
 * and shifts between macOS and Windows. These inherit `currentColor` and scale
 * with the type scale instead, so a pinned row picks up --accent like every
 * other active control.
 *
 * Deliberately minimal: 1.5px strokes on a 16px grid, matching the rest of the
 * chrome. Add icons here rather than reaching for a glyph inline.
 */
export type IconName = 'pin' | 'close' | 'copy' | 'speak' | 'retry' | 'edit' | 'home' | 'chat' | 'calendar' | 'note' | 'settings' | 'help' | 'moveLeft' | 'moveRight' | 'signIn' | 'signOut' | 'trash' | 'sidebar' | 'search' | 'bold' | 'italic' | 'code' | 'bulletList' | 'orderedList' | 'checklist' | 'quote' | 'h1' | 'h2' | 'h3' | 'mic' | 'send' | 'stop' | 'skip' | 'info' | 'eye' | 'eyeOff' | 'plus' | 'folder' | 'chevron' | 'chevrons' | 'flag' | 'grip' | 'check';

const PATHS: Record<IconName, React.ReactNode> = {
  mic: (
    <>
      <rect x="6" y="1.8" width="4" height="7.2" rx="2" />
      <path d="M3.5 7.5a4.5 4.5 0 0 0 9 0" />
      <path d="M8 12v2.2" />
    </>
  ),
  send: (
    <>
      <path d="M8 13V3.5" />
      <path d="M4 7.2 8 3.2l4 4" />
    </>
  ),
  eye: (
    <g fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z" />
      <circle cx="8" cy="8" r="2" />
    </g>
  ),
  eyeOff: (
    <g fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z" />
      <circle cx="8" cy="8" r="2" />
      <path d="M3 13 13 3" />
    </g>
  ),
  info: (
    <>
      <circle cx="8" cy="8" r="6.5" strokeWidth="1.2" />
      {/* The letter stays well inside the ring: thin, short, with room above and below. */}
      <path d="M8 7.7v3" strokeWidth="1.2" />
      <circle cx="8" cy="5.4" r="0.75" fill="currentColor" stroke="none" />
    </>
  ),
  skip: (
    <>
      <path d="M3.5 4l4 4-4 4" />
      <path d="M8.5 4l4 4-4 4" />
    </>
  ),
  stop: <rect x="4.5" y="4.5" width="7" height="7" rx="1.4" fill="currentColor" />,
  // An upright pushpin: cap, tapered body, flange, needle. Closed body so the
  // filled "on" state reads as a solid pin.
  pin: (
    <>
      <path d="M6 2.2h4" />
      <path d="M6.9 2.2v3.7L4.7 8.5a.8.8 0 0 0 .6 1.3h5.4a.8.8 0 0 0 .6-1.3L9.1 5.9V2.2" />
      <path d="M8 9.8v4.2" />
    </>
  ),
  folder: <path d="M1.8 4.3a1.1 1.1 0 0 1 1.1-1.1h3l1.5 1.7h5.7a1.1 1.1 0 0 1 1.1 1.1v6.2a1.1 1.1 0 0 1-1.1 1.1H2.9a1.1 1.1 0 0 1-1.1-1.1z" />,
  chevron: <path d="M6 3.5 10.5 8 6 12.5" />,
  // Two chevrons: a bigger step (a year in the calendar, folding a sidebar).
  chevrons: (
    <>
      <path d="M4 3.5 8.5 8 4 12.5" />
      <path d="M8.5 3.5 13 8 8.5 12.5" />
    </>
  ),
  // The reorder handle: three short bars, as iOS lists use.
  grip: <path d="M3 5h10M3 8h10M3 11h10" />,
  check: <path d="M3.5 8.5l3 3 6-7" />,
  flag: (
    <>
      <path d="M3.5 14V2.5" />
      <path d="M3.5 3h8l-1.8 3 1.8 3h-8" />
    </>
  ),
  plus: (
    <>
      <path d="M8 3.5v9" />
      <path d="M3.5 8h9" />
    </>
  ),
  close: (
    <>
      <path d="M4 4l8 8" />
      <path d="M12 4l-8 8" />
    </>
  ),
  copy: (
    <>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
      <path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" />
    </>
  ),
  speak: (
    <>
      <path d="M2.5 6.2h2.4L8.4 3v10L4.9 9.8H2.5z" />
      <path d="M10.6 5.6a3.4 3.4 0 0 1 0 4.8" />
      <path d="M12.4 3.8a6 6 0 0 1 0 8.4" />
    </>
  ),
  retry: (
    <>
      <path d="M13.2 8a5.2 5.2 0 1 1-1.6-3.7" />
      <path d="M13.4 2.6v2.8h-2.8" />
    </>
  ),
  edit: (
    <>
      <path d="m9.6 3.4 3 3L6 13H3v-3z" />
      <path d="m8.4 4.6 3 3" />
    </>
  ),
  // Rail navigation. A house that reads as a house at 17px: roof, walls, door.
  home: (
    <>
      <path d="M2.5 7.8 8 3l5.5 4.8" />
      <path d="M3.8 7V12.6a.9.9 0 0 0 .9.9h6.6a.9.9 0 0 0 .9-.9V7" />
      <path d="M6.6 13.5V9.8h2.8v3.7" />
    </>
  ),
  chat: (
    <>
      <path d="M13.5 9.5a1.8 1.8 0 0 1-1.8 1.8H7.2L4 13.8v-2.5H4a1.8 1.8 0 0 1-1.5-1.8V4.3a1.8 1.8 0 0 1 1.8-1.8h7.4a1.8 1.8 0 0 1 1.8 1.8z" />
      <path d="M5.2 5.8h5.6" />
      <path d="M5.2 8.2h3.6" />
    </>
  ),
  calendar: (
    <>
      <rect x="2.5" y="3.5" width="11" height="10" rx="1.5" />
      <path d="M2.5 6.6h11" />
      <path d="M5.5 2v2.6" />
      <path d="M10.5 2v2.6" />
      <path d="M5.2 9.3h2" />
    </>
  ),
  note: (
    <>
      <path d="M3.5 3.6a1.1 1.1 0 0 1 1.1-1.1h5.6l2.3 2.3v8.6a1.1 1.1 0 0 1-1.1 1.1H4.6a1.1 1.1 0 0 1-1.1-1.1z" />
      <path d="M10 2.6V5h2.4" />
      <path d="M5.6 7.4h4.8" />
      <path d="M5.6 9.8h4.8" />
      <path d="M5.6 12.2h2.8" />
    </>
  ),
  settings: (
    <>
      <circle cx="8" cy="8" r="2.2" />
      <path d="M8 1.5v1.8M8 12.7v1.8M14.5 8h-1.8M3.3 8H1.5M12.6 3.4l-1.3 1.3M4.7 11.3l-1.3 1.3M12.6 12.6l-1.3-1.3M4.7 4.7 3.4 3.4" />
    </>
  ),
  help: (
    <>
      <circle cx="8" cy="8" r="6.2" />
      <path d="M6.3 6.2a1.8 1.8 0 1 1 2.4 1.7c-.5.2-.7.6-.7 1.1v.3" />
      <path d="M8 11.6h.01" />
    </>
  ),
  moveLeft: (
    <>
      <path d="M13.5 8H4.2" />
      <path d="M7.6 4.6 4.2 8l3.4 3.4" />
      <path d="M2.5 3.5v9" />
    </>
  ),
  moveRight: (
    <>
      <path d="M2.5 8h9.3" />
      <path d="M8.4 4.6 11.8 8l-3.4 3.4" />
      <path d="M13.5 3.5v9" />
    </>
  ),
  trash: (
    <>
      <path d="M2.8 4.2h10.4" />
      <path d="M6.2 4.2V2.8h3.6v1.4" />
      <path d="M4 4.2l.6 8.2a1.2 1.2 0 0 0 1.2 1.1h4.4a1.2 1.2 0 0 0 1.2-1.1l.6-8.2" />
    </>
  ),
  sidebar: (
    <>
      <rect x="2.2" y="3" width="11.6" height="10" rx="2.2" />
      <path d="M6.2 3v10" />
    </>
  ),
  signIn: (
    <>
      <path d="M9.8 2.5h2.8a.9.9 0 0 1 .9.9v9.2a.9.9 0 0 1-.9.9H9.8" />
      <path d="M6.4 11 9.4 8 6.4 5" />
      <path d="M9.4 8H2.5" />
    </>
  ),
  signOut: (
    <>
      <path d="M6.2 2.5H3.4A.9.9 0 0 0 2.5 3.4v9.2a.9.9 0 0 0 .9.9h2.8" />
      <path d="M10.6 11 13.5 8l-2.9-3" />
      <path d="M13.5 8H6.4" />
    </>
  ),
  search: (
    <>
      <circle cx="7.2" cy="7.2" r="4.4" />
      <path d="m10.5 10.5 3 3" />
    </>
  ),
  bold: (
    <>
      <path d="M5 3h4.5a3 3 0 0 1 0 6H5z" />
      <path d="M5 9h5a3 3 0 0 1 0 6H5z" />
    </>
  ),
  italic: (
    <>
      <path d="M10 3H6.5" />
      <path d="M9.5 15H6" />
      <path d="M9.5 3 7 15" />
    </>
  ),
  code: (
    <>
      <path d="M5.5 5 2 9l3.5 4" />
      <path d="M10.5 5 14 9l-3.5 4" />
    </>
  ),
  bulletList: (
    <>
      <circle cx="3" cy="5" r="1" />
      <circle cx="3" cy="9" r="1" />
      <circle cx="3" cy="13" r="1" />
      <path d="M6.5 5H14" />
      <path d="M6.5 9H14" />
      <path d="M6.5 13H14" />
    </>
  ),
  orderedList: (
    <>
      <path d="M2 4h1v3" />
      <path d="M2 9h2l-2 3h2" />
      <path d="M2 14h2" />
      <path d="M6.5 5H14" />
      <path d="M6.5 9H14" />
      <path d="M6.5 13H14" />
    </>
  ),
  checklist: (
    <>
      <path d="M2 5l1.2 1.2L5.5 4" />
      <path d="M2 11l1.2 1.2L5.5 10" />
      <path d="M8 5.5H14" />
      <path d="M8 11.5H14" />
    </>
  ),
  quote: (
    <>
      <path d="M3 4v11" />
      <path d="M6.5 6H14" />
      <path d="M6.5 10H12" />
    </>
  ),
  h1: (
    <>
      <path d="M2 4v9" />
      <path d="M7 4v9" />
      <path d="M2 8.5h5" />
      <path d="M10.5 7 12.5 5.5V13" />
    </>
  ),
  h2: (
    <>
      <path d="M2 4v9" />
      <path d="M7 4v9" />
      <path d="M2 8.5h5" />
      <path d="M10.5 6.5a1.8 1.8 0 1 1 3.2 1.2L10.5 13H14" />
    </>
  ),
  h3: (
    <>
      <path d="M2 4v9" />
      <path d="M7 4v9" />
      <path d="M2 8.5h5" />
      <path d="M10.6 5.8a1.7 1.7 0 1 1 1.6 2.6 1.8 1.8 0 1 1-1.6 2.8" />
    </>
  ),
};

export interface IconProps {
  name: IconName;
  size?: number;
  /** Filled variant, used for the "on" state of a toggle like pin. */
  filled?: boolean;
  title?: string;
}

export function Icon({ name, size = 16, filled = false, title }: IconProps): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      focusable="false"
      style={{ flexShrink: 0, display: 'block' }}
    >
      {title ? <title>{title}</title> : null}
      {PATHS[name]}
    </svg>
  );
}
