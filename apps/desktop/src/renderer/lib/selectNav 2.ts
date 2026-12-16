/** Keyboard movement through the options of a dropdown list. Pure, so it can be tested without a screen. */
export interface NavOption {
  label: string;
  disabled?: boolean;
}

/** The next enabled option from `from` going up or down. Stops at the ends; -1 when none is enabled. */
export function stepIndex(options: readonly NavOption[], from: number, dir: 1 | -1): number {
  for (let i = from + dir; i >= 0 && i < options.length; i += dir) {
    if (!options[i]!.disabled) return i;
  }
  return options.some((o) => !o.disabled) && (from < 0 || from >= options.length) ? firstEnabled(options, dir) : from;
}

/** The first enabled option, or the last one when going backwards. -1 when none is enabled. */
export function firstEnabled(options: readonly NavOption[], dir: 1 | -1 = 1): number {
  if (dir === 1) return options.findIndex((o) => !o.disabled);
  for (let i = options.length - 1; i >= 0; i--) if (!options[i]!.disabled) return i;
  return -1;
}

/**
 * The option that typing `typed` jumps to: the first enabled one whose label starts with it,
 * looking after the current one first, so pressing the same letter again moves on.
 */
export function typeAhead(options: readonly NavOption[], from: number, typed: string): number {
  const word = typed.toLowerCase();
  if (!word) return -1;
  const starts = (o: NavOption): boolean => !o.disabled && o.label.toLowerCase().startsWith(word);
  // Typing more letters of the same word stays where it is.
  if (word.length > 1 && from >= 0 && starts(options[from]!)) return from;
  for (let step = 1; step <= options.length; step++) {
    const i = (Math.max(from, -1) + step) % options.length;
    if (starts(options[i]!)) return i;
  }
  return -1;
}
