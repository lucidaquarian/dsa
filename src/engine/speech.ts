/**
 * Turning prose written for the eye into something worth listening to: choosing a voice, and
 * saying notation the way a person would read it aloud.
 */

/**
 * The narration is written to be read. A speech synthesiser given `O(n log n)` says "oh, open
 * paren, n, log, n, close paren", and `a[j]` becomes "a, bracket, j" — which is most of what
 * makes the voice sound wrong. These rewrites apply to the spoken copy only; the text on screen
 * is untouched, because on screen the notation is the clearer form.
 */
export function forSpeech(text: string): string {
  return (
    brackets(text)
      // Complexity first, before the bare parentheses rule below can get at it.
      .replace(/\bO\(1\)/g, 'constant time')
      .replace(/\bO\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, (_, inside: string) => `order ${inside}`)
      // Superscripts, both the character and the caret form.
      .replace(/([a-zA-Z0-9])²/g, '$1 squared')
      .replace(/([a-zA-Z0-9])³/g, '$1 cubed')
      .replace(/([a-zA-Z0-9])\^(\w+)/g, '$1 to the $2')
      .replace(/√/g, 'the square root of ')
      .replace(/∞/g, 'infinity')
      .replace(/≈/g, ' about ')
      .replace(/≤/g, ' at most ')
      .replace(/≥/g, ' at least ')
      .replace(/≠/g, ' is not ')
      .replace(/(\d)\s*×\s*(\d)/g, '$1 times $2')
      .replace(/×/g, ' times ')
      .replace(/\s*−\s*/g, ' minus ')
      .replace(/(\w)\s*→\s*(\w)/g, '$1 to $2')
      .replace(/→/g, ' to ')
      .replace(/↔/g, ' and ')
      .replace(/(\d)\s*%\s/g, '$1 per cent ')
      // "log n" reads fine, but "lg" and "ln" do not.
      .replace(/\blg\b/g, 'log')
      .replace(/\bln\b/g, 'natural log')
      // An en dash between numbers is a range, not a minus.
      .replace(/(\d)\s*–\s*(\d)/g, '$1 to $2')
      .replace(/\s*[–—]\s*/g, ', ')
      // Collapse whatever whitespace the rewrites left behind.
      .replace(/\s{2,}/g, ' ')
      .trim()
  );
}

/**
 * Everything written in square brackets, said the way a person reads it: `a[j]` is "a of j",
 * `[1, 14]` is "1 to 14", `[0, 2)` is "0 up to 2", `tails[0..2)` is "tails from 0 up to 2".
 *
 * The rules are applied innermost-first and repeated until nothing changes, because one pass is
 * not enough in two different ways: a chain like `dp[0][0]` leaves its second bracket behind,
 * since `replace` resumes scanning after the match it made, and a nest like `len[link[v]]` has
 * to lose its inner bracket before the outer one can be recognised at all.
 */
function brackets(text: string): string {
  const slice = /\b([a-zA-Z]\w*)\[\s*([^[\].]{1,20}?)\s*\.\.\s*([^[\])]{1,20}?)\s*([\])])/g;
  let out = text.replace(slice, (_, name: string, from: string, to: string, close: string) =>
    close === ']' ? `${name} from ${from} to ${to}` : `${name} from ${from} up to ${to}`,
  );
  for (let pass = 0; pass < 6; pass++) {
    const next = out
      .replace(/\[\s*([^[\],]{1,20}?)\s*,\s*([^[\])]{1,20}?)\s*\]/g, '$1 to $2')
      .replace(/\[\s*([^[\],]{1,20}?)\s*,\s*([^[\])]{1,20}?)\s*\)/g, '$1 up to $2')
      .replace(/([a-zA-Z0-9])\[([^[\]]{1,24})\]/g, '$1 of $2');
    if (next === out) break;
    out = next;
  }
  // Whatever is still bracketed has nothing in front of it to be an index of — "Cell [i][j]" —
  // so the brackets are simply dropped rather than read out.
  return out.replace(/\[([^[\]]{1,24})\]/g, '$1');
}

/** What is known about a voice, without depending on the browser's own type in tests. */
export interface VoiceLike {
  name: string;
  lang: string;
  localService: boolean;
  default?: boolean;
}

/**
 * Names that mark a neural or otherwise high-quality voice. The browser's default pick is
 * whatever the operating system nominates, which on Linux is usually eSpeak and on Windows is
 * usually the old Microsoft David — the robotic ones. The good voices are already installed and
 * simply have to be asked for by name.
 */
const GOOD_NAME = /\b(natural|online|neural|premium|enhanced|siri|google)\b/i;

/** Names known to be the low-quality fallbacks, ranked below everything else. */
const POOR_NAME = /\b(espeak|festival|pico|compact|david|zira|hazel|mbrola)\b/i;

/**
 * Ranks the installed voices, best first, for a page written in English.
 *
 * `localService === false` is the strongest single signal available: a voice served over the
 * network is Chrome's own Google set, which is neural. It is checked after the name rules so
 * that a local premium voice — macOS enhanced, Windows Natural — is not ranked below it.
 */
export function rankVoices(voices: readonly VoiceLike[], lang = 'en'): VoiceLike[] {
  const base = lang.slice(0, 2).toLowerCase();
  return voices
    .filter((v) => v.lang.toLowerCase().startsWith(base))
    .map((voice) => ({ voice, score: scoreVoice(voice) }))
    .sort((a, b) => b.score - a.score || a.voice.name.localeCompare(b.voice.name))
    .map((entry) => entry.voice);
}

function scoreVoice(voice: VoiceLike): number {
  let score = 0;
  if (GOOD_NAME.test(voice.name)) score += 4;
  if (POOR_NAME.test(voice.name)) score -= 4;
  if (!voice.localService) score += 2;
  // A regional match is a tie-break only: any English voice is better than none.
  if (/^en[-_](us|gb)/i.test(voice.lang)) score += 1;
  if (voice.default === true) score += 1;
  return score;
}

/** The voice to use when the visitor has not chosen one, or null where none is installed. */
export function bestVoice(voices: readonly VoiceLike[], lang = 'en'): VoiceLike | null {
  return rankVoices(voices, lang)[0] ?? null;
}

/**
 * Slightly under natural pace. The narration is dense and read without the pauses a person would
 * add, so a shade slower is easier to follow; much slower starts to sound laboured.
 */
export const SPEECH_RATE = 0.95;
