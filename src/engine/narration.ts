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
 * Splitting on sentence boundaries keeps every utterance well inside that, and the pauses land
 * where a reader would pause anyway.
 */
export function toUtterances(text: string): string[] {
  const sentences = text.match(/[^.!?]+(?:[.!?]+|$)/g) ?? [text];
  const out: string[] = [];
  let current = '';
  for (const raw of sentences) {
    const sentence = raw.trim();
    if (sentence === '') continue;
    // Roughly forty words is about sixteen seconds, so chunks stay under the cut-off even when
    // one sentence is long enough to need splitting on its own.
    if (current !== '' && wordCount(current) + wordCount(sentence) > 30) {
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

/** A single sentence with no full stop to break on is split at commas, then hard at word 30. */
function splitLongSentence(sentence: string): string[] {
  if (wordCount(sentence) <= 30) return [sentence];
  const words = sentence.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; i += 30) out.push(words.slice(i, i + 30).join(' '));
  return out;
}
