import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { AlgorithmMeta } from '@/engine/registry';
import { sourceLines } from '@/engine/registry';
import type { Trace } from '@/engine/trace';
import type { SortInput } from '@/algorithms/sorting/types';

const NON_EXECUTABLE = /^\s*[{}()\]]*\s*$/;

/** Every `line` in the trace must point at a real, executable source line. */
export function expectValidLineReferences(meta: AlgorithmMeta, trace: Trace): void {
  const lines = sourceLines(meta.source.ts);
  for (const ev of trace.events) {
    if (ev.line === undefined) continue;
    expect(ev.line, `line ${ev.line} out of range for ${meta.id}`).toBeGreaterThanOrEqual(1);
    expect(ev.line, `line ${ev.line} out of range for ${meta.id}`).toBeLessThanOrEqual(
      lines.length,
    );
    const text = lines[ev.line - 1] ?? '';
    expect(
      NON_EXECUTABLE.test(text),
      `line ${ev.line} of ${meta.id} is not executable: "${text}"`,
    ).toBe(false);
  }
}

export function finalValues(trace: Trace<'array'>): number[] {
  const last = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
  return last.elements.map((e) => e.value);
}

export function describeSortingAlgorithm(meta: AlgorithmMeta<'array', SortInput>): void {
  describe(meta.name, () => {
    it('sorts seeded inputs of the default size', () => {
      for (let seed = 1; seed <= 25; seed++) {
        const input = meta.generateInput(seed);
        const expected = [...input.values].sort((a, b) => a - b);
        expect(finalValues(meta.run(input))).toEqual(expected);
      }
    });

    it('sorts arbitrary integer arrays (property)', () => {
      fc.assert(
        fc.property(fc.array(fc.integer({ min: -50, max: 50 }), { maxLength: 40 }), (values) => {
          const trace = meta.run({ values });
          expect(finalValues(trace)).toEqual([...values].sort((a, b) => a - b));
        }),
        { numRuns: 200 },
      );
    });

    it('keeps element identities (a permutation, not new values)', () => {
      const input = meta.generateInput(3);
      const trace = meta.run(input);
      const last = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
      const ids = last.elements.map((e) => e.id).sort();
      expect(ids).toEqual(trace.initial.elements.map((e) => e.id).sort());
    });

    it('marks every index sorted by the end', () => {
      const input = meta.generateInput(4);
      const trace = meta.run(input);
      const last = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
      expect(last.sorted).toEqual(input.values.map((_, i) => i));
    });

    it('references only real, executable source lines', () => {
      expectValidLineReferences(meta, meta.run(meta.generateInput(5)));
    });

    it('is deterministic for the same input', () => {
      const input = meta.generateInput(6);
      expect(meta.run(input)).toEqual(meta.run(input));
    });

    it('handles empty and single-element inputs', () => {
      expect(finalValues(meta.run({ values: [] }))).toEqual([]);
      expect(finalValues(meta.run({ values: [7] }))).toEqual([7]);
    });
  });
}
