import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { stringAlgorithms } from '@/algorithms/strings';
import { cleanPattern, MAX_PATTERN, MAX_TEXT } from '@/algorithms/strings/input';
import { buildLps, kmp } from '@/algorithms/strings/kmp';
import { naiveSearch } from '@/algorithms/strings/naiveSearch';
import { rabinKarp } from '@/algorithms/strings/rabinKarp';
import type { AlgorithmMeta } from '@/engine/registry';
import type { ArraySnapshot, CompositeSnapshot, Trace } from '@/engine/trace';
import { ArrayTracer, codePoints } from '@/engine/tracer';
import { expectValidLineReferences } from './harness';

/**
 * Edge-case inputs built from a page's own schema rather than assumed to be text-and-pattern.
 * The string section now holds pages that take two words, or one string and nothing else, and an
 * invariant that hands every page the same shape tests the wrong thing on most of them.
 */
function blankedInputs(meta: AlgorithmMeta): Record<string, unknown>[] {
  const base = meta.generateInput(3) as Record<string, unknown>;
  const stringKeys = meta.inputSchema.fields.flatMap((f) => (f.kind === 'string' ? [f.key] : []));
  const all: Record<string, unknown> = { ...base };
  for (const key of stringKeys) all[key] = '';
  return [all, ...stringKeys.map((key) => ({ ...base, [key]: '' }))];
}

const lastArray = (trace: Trace<'array'>): ArraySnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
const lastComposite = (trace: Trace<'composite'>): CompositeSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
const matchesOf = (s: { auxiliary: Record<string, { state: unknown }> }) =>
  (s.auxiliary.matches?.state as number[] | undefined) ?? [];

function refMatches(text: string, pattern: string): number[] {
  const out: number[] = [];
  for (let s = 0; s + pattern.length <= text.length; s++) {
    if (text.slice(s, s + pattern.length) === pattern) out.push(s);
  }
  return out;
}

function refLps(p: string): number[] {
  const lps = Array.from(p, () => 0);
  for (let i = 1; i < p.length; i++) {
    for (let k = i; k >= 1; k--) {
      if (p.slice(0, k) === p.slice(i - k + 1, i + 1)) {
        lps[i] = k;
        break;
      }
    }
  }
  return lps;
}

const word = (max: number) => fc.stringMatching(new RegExp(`^[ab]{1,${max}}$`));
const inputs = fc
  .tuple(word(MAX_TEXT), word(MAX_PATTERN))
  .map(([text, pattern]) => ({ text, pattern }));

describe('Pattern matching', () => {
  it('naive search reports exactly the reference matches and highlights them', () => {
    fc.assert(
      fc.property(inputs, (input) => {
        const s = lastArray(naiveSearch.run(input));
        const ref = refMatches(input.text, input.pattern);
        expect(matchesOf(s)).toEqual(ref);
        const found = s.highlights.find((h) => h.style === 'found')?.indices ?? [];
        expect(new Set(found)).toEqual(
          new Set(
            ref.flatMap((x) => Array.from({ length: input.pattern.length }, (_, k) => x + k)),
          ),
        );
        expect(s.window).toBeNull();
        expect(s.pointers).toEqual({});
      }),
      { numRuns: 100 },
    );
  });

  it('Rabin-Karp reports the reference matches and only compares characters on hash hits', () => {
    fc.assert(
      fc.property(inputs, (input) => {
        const trace = rabinKarp.run(input);
        expect(matchesOf(lastArray(trace))).toEqual(refMatches(input.text, input.pattern));
        const spurious = trace.events.filter((e) => e.message?.includes('spurious')).length;
        const skipped = trace.events.filter((e) => e.message?.includes('cannot match')).length;
        const shifts = Math.max(0, input.text.length - input.pattern.length + 1);
        expect(spurious + skipped + refMatches(input.text, input.pattern).length).toBe(shifts);
      }),
      { numRuns: 100 },
    );
  });

  it('KMP builds the right LPS table, reports the reference matches, and never moves i backwards', () => {
    fc.assert(
      fc.property(word(MAX_PATTERN), (p) => {
        expect(buildLps(Array.from(p, (c) => c.codePointAt(0) ?? 0))).toEqual(refLps(p));
      }),
      { numRuns: 100 },
    );
    fc.assert(
      fc.property(inputs, (input) => {
        const trace = kmp.run(input);
        const s = lastComposite(trace);
        expect(matchesOf(s)).toEqual(refMatches(input.text, input.pattern));
        const patPanel = s.panels[0];
        if (patPanel?.kind !== 'array') throw new Error('pattern panel');
        expect(patPanel.state.aux).toEqual(refLps(input.pattern));
        let lastI = -1;
        for (const snap of trace.snapshots) {
          const txt = snap.panels[1];
          if (txt?.kind !== 'array') continue;
          const i = txt.state.pointers.i;
          if (i !== undefined) {
            expect(i).toBeGreaterThanOrEqual(lastI);
            lastI = i;
          }
        }
      }),
      { numRuns: 100 },
    );
  });

  it('cleans inputs: trims to the limits and substitutes an empty pattern', () => {
    expect(cleanPattern({ text: 'abc', pattern: '' })).toEqual({
      text: ['a', 'b', 'c'],
      pattern: ['a'],
    });
    expect(cleanPattern({ text: 'x'.repeat(40), pattern: 'y'.repeat(20) })).toEqual({
      text: Array.from('x'.repeat(MAX_TEXT)),
      pattern: Array.from('y'.repeat(MAX_PATTERN)),
    });
    expect(matchesOf(lastArray(naiveSearch.run({ text: 'ab', pattern: 'abc' })))).toEqual([]);
    expect(matchesOf(lastArray(rabinKarp.run({ text: 'ab', pattern: 'abc' })))).toEqual([]);
    expect(matchesOf(lastComposite(kmp.run({ text: 'ab', pattern: 'abc' })))).toEqual([]);
  });
});

describe('registry, lines, and determinism', () => {
  it('lists the string category with executable line references and deterministic traces', () => {
    const group = registry.byCategory().find((g) => g.category === 'string');
    expect(group?.algorithms.map((a) => a.id)).toEqual(stringAlgorithms.map((a) => a.id));
    for (const meta of stringAlgorithms as AlgorithmMeta[]) {
      for (let seed = 1; seed <= 8; seed++) {
        const input = meta.generateInput(seed);
        const trace = meta.run(input);
        expectValidLineReferences(meta, trace);
        expect(meta.run(input)).toEqual(trace);
      }
      for (const input of blankedInputs(meta)) expectValidLineReferences(meta, meta.run(input));
    }
  });
});

describe('Review follow-ups', () => {
  it('empty text does not throw and every trace ends with no window, pointers, or window highlights', () => {
    for (const meta of stringAlgorithms as AlgorithmMeta[]) {
      for (const input of [...blankedInputs(meta), meta.generateInput(3)]) {
        const trace = meta.run(input);
        expectValidLineReferences(meta, trace);
        const final = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
        // The window and its pointers belong to the array renderer. Some string pages draw a grid
        // instead — a suffix table has no pattern sliding along it — so those panels are skipped
        // rather than cast to a shape they do not have.
        const arrays: ArraySnapshot[] =
          trace.structure === 'composite'
            ? (final as CompositeSnapshot).panels.flatMap((panel) =>
                panel.kind === 'array' ? [panel.state] : [],
              )
            : trace.structure === 'array'
              ? [final as ArraySnapshot]
              : [];
        for (const s of arrays) {
          expect(s.window).toBeNull();
          expect(s.pointers).toEqual({});
          expect(s.windowHighlights).toEqual([]);
        }
      }
    }
  });

  it('string tracer helpers round-trip text and the reducer bounds the window', () => {
    expect(codePoints('a😀')).toEqual([97, 0x1f600]);
    const t = ArrayTracer.fromString('hi 😀');
    expect(t.state.mode).toBe('chars');
    expect(t.text()).toBe('hi 😀');
    expect(() => {
      t.window([1, 2], -2);
    }).toThrow(RangeError);
    expect(() => {
      t.window([1, 2], 5);
    }).toThrow(RangeError);
    expect(() => {
      t.window([-1], 0);
    }).toThrow(RangeError);
    expect(() => {
      t.set(0, 0x110000);
    }).toThrow(RangeError);
    t.window([104], 4);
    t.window([104], 0);
    expect(t.state.window?.offset).toBe(0);
    t.window([], 0);
    expect(t.state.window?.values).toEqual([]);
  });

  it('Rabin-Karp narrates a spurious hit on the window highlight step', () => {
    const trace = rabinKarp.run({ text: 'abababab', pattern: 'ab' });
    const spurious = trace.events.filter((e) => e.message?.includes('spurious'));
    for (const e of spurious) expect(e.type).toBe('highlightWindow');
  });
});
