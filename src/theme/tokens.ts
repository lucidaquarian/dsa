/**
 * Visual state tokens shared by every renderer. The colors themselves live in
 * `src/index.css` under `@theme` (with dark-mode overrides) so Tailwind
 * utilities and inline styles read the same values.
 */
export const STATE_TOKENS = [
  'default',
  'active',
  'compare',
  'swap',
  'sorted',
  'visited',
  'path',
  'found',
  'error',
  'muted',
  'pointer',
] as const;

export type StateToken = (typeof STATE_TOKENS)[number];

/** CSS custom property reference for a state token. */
export function stateColor(token: StateToken): string {
  return `var(--color-state-${token})`;
}

/** Text colour to use on top of a state colour: black or white, whichever reads. */
export function stateInk(token: StateToken): string {
  return `var(--color-state-${token}-ink)`;
}
