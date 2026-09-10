/**
 * Shareable URL state: the seed reproduces the generated input, `input` carries a hand-edited
 * input when it differs from the seeded one, and `step` is the playback cursor to open at.
 */
export interface ShareState {
  seed?: number;
  step?: number;
  input?: unknown;
}

/** Inputs larger than this are left out of the link; the seed alone is shared instead. */
export const MAX_INPUT_CHARS = 6000;

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): string | null {
  const padded =
    text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

/** Serialises a hand-edited input, or null when it is too large to travel in a URL. */
export function encodeInput(input: unknown): string | null {
  const json = JSON.stringify(input);
  if (json === undefined) return null;
  const encoded = toBase64Url(json);
  return encoded.length > MAX_INPUT_CHARS ? null : encoded;
}

export function decodeInput(text: string): unknown {
  const json = fromBase64Url(text);
  if (json === null) return undefined;
  try {
    const value: unknown = JSON.parse(json);
    return typeof value === 'object' && value !== null ? value : undefined;
  } catch {
    return undefined;
  }
}

/** Query string (without the leading `?`) for the given state; empty when there is nothing to share. */
export function encodeShare(state: ShareState): string {
  const params = new URLSearchParams();
  if (state.seed !== undefined) params.set('seed', String(state.seed));
  if (state.input !== undefined) {
    const encoded = encodeInput(state.input);
    if (encoded !== null) params.set('input', encoded);
  }
  if (state.step !== undefined && state.step > 0) params.set('step', String(state.step));
  return params.toString();
}

/** Largest seed the generators accept: `randomSeed()` returns any unsigned 32-bit value. */
export const MAX_SEED = 0xffffffff;

const nonNegativeInt = (raw: string | null): number | undefined => {
  if (raw === null || !/^\d{1,10}$/.test(raw)) return undefined;
  return Number(raw);
};

/** Parses a query string; anything malformed is simply absent. */
export function decodeShare(search: string): ShareState {
  const params = new URLSearchParams(search);
  const out: ShareState = {};
  const seed = nonNegativeInt(params.get('seed'));
  // Zero is an ordinary seed — `randomSeed()` can return it and the generators accept it. Barring
  // it here made `?seed=0` decode to nothing, so the page fell back to a random seed and then
  // wrote that back to the address bar, destroying the link it was asked to reproduce.
  if (seed !== undefined && seed <= MAX_SEED) out.seed = seed;
  const step = nonNegativeInt(params.get('step'));
  if (step !== undefined) out.step = step;
  const input = params.get('input');
  if (input !== null) {
    const decoded = decodeInput(input);
    if (decoded !== undefined) out.input = decoded;
  }
  return out;
}

/** Structural equality for plain JSON-like values. */
export function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
