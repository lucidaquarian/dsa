import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { floydWarshall, weightMatrix } from '@/algorithms/graphs/floydWarshall';
import { generateGraph, PRESETS } from '@/algorithms/graphs/generate';
import type { CompositeSnapshot, GridSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'composite'>): CompositeSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
function matrix(s: CompositeSnapshot): GridSnapshot {
  const p = s.panels.find((x) => x.name === 'matrix');
  if (p?.kind !== 'grid') throw new Error('matrix panel');
  return p.state;
}

function refFloyd(w: number[][]): number[][] {
  const n = w.length;
  const d = w.map((r) => r.slice());
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const via = (d[i]?.[k] ?? Infinity) + (d[k]?.[j] ?? Infinity);
        const row = d[i];
        if (row && via < (row[j] ?? Infinity)) row[j] = via;
      }
  return d;
}

const asNumbers = (g: GridSnapshot) =>
  g.cells.map((row) => row.map((v) => (v === '∞' ? Infinity : Number(v))));

describe('Floyd-Warshall', () => {
  it('matches the reference all-pairs distances on 100 seeded graphs', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5000 }),
        fc.integer({ min: 2, max: 7 }),
        fc.constantFrom('connected', 'dag'),
        (seed, n, kind) => {
          const graph = generateGraph(kind, seed, n, { directed: true, weighted: true });
          const trace = floydWarshall.run({ graph });
          expect(asNumbers(matrix(last(trace)))).toEqual(
            refFloyd(weightMatrix({ ...graph, weighted: true })),
          );
        },
      ),
      { numRuns: 100 },
    );
  });

  it('handles the undirected preset symmetrically and keeps the diagonal at 0 in every snapshot', () => {
    const preset = PRESETS['classic-7'];
    if (!preset) throw new Error('preset');
    const trace = floydWarshall.run({ graph: preset });
    const final = asNumbers(matrix(last(trace)));
    final.forEach((row, i) => {
      row.forEach((v, j) => {
        expect(v).toBe(final[j]?.[i]);
      });
    });
    for (const s of trace.snapshots) {
      matrix(s).cells.forEach((row, i) => {
        expect(row[i]).toBe(0);
      });
    }
    expect(final).toEqual(refFloyd(weightMatrix(preset)));
    expectValidLineReferences(floydWarshall, trace);
    expectValidLineReferences(floydWarshall, floydWarshall.run(floydWarshall.generateInput(2)));
  });

  it('only ever lowers cells and never below the reference', () => {
    const graph = generateGraph('connected', 9, 5, { directed: true, weighted: true });
    const trace = floydWarshall.run({ graph });
    const ref = refFloyd(weightMatrix({ ...graph, weighted: true }));
    let prev = asNumbers(matrix(trace.initial));
    for (const s of trace.snapshots) {
      const cur = asNumbers(matrix(s));
      cur.forEach((row, i) => {
        row.forEach((v, j) => {
          expect(v).toBeLessThanOrEqual(prev[i]?.[j] ?? Infinity);
          expect(v).toBeGreaterThanOrEqual(ref[i]?.[j] ?? 0);
        });
      });
      prev = cur;
    }
  });
});
