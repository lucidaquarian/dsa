import type { Trace, TracedKind } from './trace';

/**
 * Speech runs at roughly 150 words a minute, and the narration on this site averages fourteen
 * words a step with a tail out past a hundred. A step of playback is 600ms. So a spoken step
 * overruns a watched one by about seven times at the median, and the two cannot share a clock:
 * either the voice is cut off mid-sentence or the animation stands still waiting for it.
 *
 * Narrate mode resolves that by letting the voice drive. The cursor moves when the utterance
 * ends, not when a timer fires, so the drawing is always showing the step being described.
 */

/** A step worth speaking: the cursor to move to, and the words to say when it gets there. */
export interface NarrationStep {
  /** Playback cursor for this step. */
  cursor: number;
  text: string;
}

/**
 * The distinct narrations of a trace, in order, each paired with the cursor that first shows it.
 *
 * Events without a message inherit the previous one (see `currentMessage`), so a naive walk would
 * say the same sentence several times over. Only the cursor where the words *change* is kept:
 * consecutive events sharing a narration are one spoken step, and the drawing runs through them
 * while the sentence that covers them is read.
 */
export function narrationSteps<K extends TracedKind>(trace: Trace<K>): NarrationStep[] {
  const steps: NarrationStep[] = [];
  let spoken: string | null = null;
  for (const [i, event] of trace.events.entries()) {
    const text = event.message;
    if (text === undefined || text === spoken) continue;
    spoken = text;
    steps.push({ cursor: i + 1, text });
  }
  return steps;
}

/** The step to speak for a cursor: the last one at or before it, or null before the first. */
export function stepAt(steps: readonly NarrationStep[], cursor: number): NarrationStep | null {
  let found: NarrationStep | null = null;
  for (const step of steps) {
    if (step.cursor > cursor) break;
    found = step;
  }
  return found;
}

/** The step after `cursor`, or null at the end. */
export function stepAfter(steps: readonly NarrationStep[], cursor: number): NarrationStep | null {
  return steps.find((s) => s.cursor > cursor) ?? null;
}

/**
 * Chrome stops speaking after roughly fifteen seconds of a single utterance and fires neither
 * `end` nor `error`, which would strand a voice-driven cursor forever on the longest steps —
 * and the longest narration in the catalogue is 115 words, about three quarters of a minute.
 *
 * The split is kept as late as possible, because every boundary between utterances restarts the
 * voice's prosody and inserts a gap: splitting more than necessary is itself a cause of the
 * clipped, mechanical sound. At roughly 2.5 words a second, thirty-five words is fourteen
 * seconds, just inside the cut-off, and it leaves about 85% of the catalogue's narrations whole.
 */
export const MAX_WORDS = 35;

export function toUtterances(text: string): string[] {
  const sentences = text.match(/[^.!?]+(?:[.!?]+|$)/g) ?? [text];
  const out: string[] = [];
  let current = '';
  for (const raw of sentences) {
    const sentence = raw.trim();
    if (sentence === '') continue;
    if (current !== '' && wordCount(current) + wordCount(sentence) > MAX_WORDS) {
      out.push(current);
      current = sentence;
    } else {
      current = current === '' ? sentence : `${current} ${sentence}`;
    }
  }
  if (current !== '') out.push(current);
  return out.flatMap(splitLongSentence);
}

function wordCount(s: string): number {
  return s.split(/\s+/).filter(Boolean).length;
}

/**
 * A single sentence too long to break on a full stop is split at a clause boundary if it has
 * one, and only otherwise mid-phrase, which is where the voice sounds worst.
 */
function splitLongSentence(sentence: string): string[] {
  if (wordCount(sentence) <= MAX_WORDS) return [sentence];
  const clauses = sentence.split(/(?<=[,;:])\s+/);
  if (clauses.length > 1) {
    const out: string[] = [];
    let current = '';
    for (const clause of clauses) {
      if (current !== '' && wordCount(current) + wordCount(clause) > MAX_WORDS) {
        out.push(current);
        current = clause;
      } else {
        current = current === '' ? clause : `${current} ${clause}`;
      }
    }
    if (current !== '') out.push(current);
    if (out.every((chunk) => wordCount(chunk) <= MAX_WORDS)) return out;
  }
  const words = sentence.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; i += MAX_WORDS)
    out.push(words.slice(i, i + MAX_WORDS).join(' '));
  return out;
}
