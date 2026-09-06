import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { MAX_WORDS, narrationSteps, stepAfter, stepAt, toUtterances } from '@/engine/narration';
import type { Trace } from '@/engine/trace';

function traceOf(id: string, seed = 3): Trace {
  const algorithm = registry.byId(id);
  if (!algorithm) throw new Error(`No algorithm ${id}`);
  return algorithm.run(algorithm.generateInput(seed));
}

describe('narration steps', () => {
  it('says each sentence once, however many events carry it', () => {
    // A hand-built trace with a literal expectation, rather than re-deriving the answer with the
    // same loop the implementation uses — a test that asks the function what the answer should be
    // passes whatever the function does.
    const events = [
      { type: 'compare', message: 'Compare 4 and 2.' },
      { type: 'pointer' }, // no message: inherits the one above, so must not be spoken again
      { type: 'swap', message: 'Compare 4 and 2.' }, // repeats it outright: same
      { type: 'swap', message: 'Swap them.' },
      { type: 'pointer' },
      { type: 'markSorted', message: 'Done.' },
    ];
    const trace = { structure: 'array', initial: {}, events, snapshots: [] } as unknown as Trace;
    expect(narrationSteps(trace)).toEqual([
      { cursor: 1, text: 'Compare 4 and 2.' },
      { cursor: 4, text: 'Swap them.' },
      { cursor: 6, text: 'Done.' },
    ]);
  });

  it('collapses repeats in a real trace without dropping a distinct sentence', () => {
    const trace = traceOf('bubble-sort');
    const steps = narrationSteps(trace);
    const distinct = new Set(trace.events.map((e) => e.message).filter((m) => m !== undefined));
    // Every sentence the trace contains is spoken, and none is spoken twice in a row.
    expect(new Set(steps.map((s) => s.text))).toEqual(distinct);
    expect(steps.length).toBeLessThan(trace.events.length);
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i]?.text).not.toBe(steps[i - 1]?.text);
    }
  });

  it('is strictly ordered and never points past the trace', () => {
    for (const id of ['bubble-sort', 'binary-search', 'fibonacci-heap']) {
      const trace = traceOf(id);
      const steps = narrationSteps(trace);
      expect(steps.length, id).toBeGreaterThan(0);
      for (const [i, step] of steps.entries()) {
        expect(step.cursor, id).toBeGreaterThan(i === 0 ? 0 : (steps[i - 1]?.cursor ?? 0));
        expect(step.cursor, id).toBeLessThanOrEqual(trace.events.length);
        // The cursor names the step whose narration this is, so the trace must agree.
        expect(trace.events[step.cursor - 1]?.message, id).toBe(step.text);
      }
    }
  });

  it('finds the step covering a cursor, and the one after it', () => {
    const steps = [
      { cursor: 3, text: 'a' },
      { cursor: 7, text: 'b' },
    ];
    expect(stepAt(steps, 0)).toBeNull();
    expect(stepAt(steps, 2)).toBeNull();
    expect(stepAt(steps, 3)?.text).toBe('a');
    expect(stepAt(steps, 6)?.text).toBe('a');
    expect(stepAt(steps, 7)?.text).toBe('b');
    expect(stepAt(steps, 99)?.text).toBe('b');
    expect(stepAfter(steps, 0)?.text).toBe('a');
    expect(stepAfter(steps, 3)?.text).toBe('b');
    expect(stepAfter(steps, 7)).toBeNull();
  });
});

describe('utterance splitting', () => {
  const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;

  it('keeps a short narration whole', () => {
    expect(toUtterances('15 is the smallest key.')).toEqual(['15 is the smallest key.']);
  });

  it('breaks a long narration at sentence ends, losing no words', () => {
    const text =
      'The linking that was skipped at insert was paid in full at the first extract. ' +
      'The marks cost a bit per node, and a plain binary heap would have finished in fewer ' +
      'comparisons than the eight spent here. The bound only repays when decrease-key runs far ' +
      'more often than extract-min, and it is an amortised bound, so no single operation on ' +
      'screen demonstrates it.';
    const chunks = toUtterances(text);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(words(chunk)).toBeLessThanOrEqual(MAX_WORDS);
    // Every word survives the split, in order: a chunker that dropped a clause would still
    // sound fluent and would be saying something the page did not write.
    expect(chunks.join(' ').split(/\s+/)).toEqual(text.split(/\s+/));
  });

  it('splits a single runaway sentence that has no full stop to break on', () => {
    const text = Array.from({ length: 80 }, (_, i) => `word${String(i)}`).join(' ');
    const chunks = toUtterances(text);
    expect(chunks).toHaveLength(Math.ceil(80 / MAX_WORDS));
    for (const chunk of chunks) expect(words(chunk)).toBeLessThanOrEqual(MAX_WORDS);
    expect(chunks.join(' ')).toBe(text);
  });

  it('keeps every narration in the catalogue under the utterance cut-off', () => {
    // Chrome stops speaking after about fifteen seconds and fires no event, which would strand
    // the cursor. At roughly 2.5 words a second, MAX_WORDS is about fourteen — just inside it.
    let longest = 0;
    for (const algorithm of registry.all) {
      const trace = algorithm.run(algorithm.generateInput(3));
      for (const step of narrationSteps(trace)) {
        for (const chunk of toUtterances(step.text)) {
          longest = Math.max(longest, words(chunk));
          expect(words(chunk), `${algorithm.id}: ${chunk}`).toBeLessThanOrEqual(MAX_WORDS);
        }
      }
    }
    expect(longest).toBeGreaterThan(20); // the cap is doing work, not vacuously satisfied
  });
});
