import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import type { IntArrayField } from '@/engine/registry';

/**
 * Every array page, fed the edges of its own declared schema.
 *
 * The per-algorithm tests all run on generated input, and a generator makes ordinary arrays: a
 * random spread, distinct enough, rarely uniform. So the shapes that break an algorithm are
 * exactly the ones nothing was trying. Dutch national flag threw on `[1,1,1]` — a legal input on
 * a page labelled "Values (1, 2 or 3)" — because the partition ends with `mid` one past the end
 * and the tracer validates the index it is handed. That was found by a sweep like this one, and
 * this is the sweep, kept.
 *
 * It asserts only that the run completes and its output is the same multiset it was given. What
 * the algorithm computes is its own test's business; what this holds is that the edges of the
 * schema are inputs the page can actually draw.
 */

/** The cases a page promises to accept, built from what its own field declares. */
function edges(field: IntArrayField): { name: string; values: number[] }[] {
  const { min, max } = field.size;
  const [lo, hi] = field.range;
  const fill = (n: number, v: number) => Array.from({ length: n }, () => v);
  const cases = [
    { name: 'smallest allowed', values: fill(min, lo) },
    { name: 'all at the top of the range', values: fill(min, hi) },
    { name: 'largest allowed, all equal', values: fill(max, lo) },
    {
      name: 'ascending across the range',
      values: Array.from({ length: max }, (_, i) => Math.min(hi, lo + i)),
    },
  ];
  if (field.sorted !== true) {
    cases.push({
      name: 'descending across the range',
      values: Array.from({ length: max }, (_, i) => Math.max(lo, hi - i)),
    });
  }
  // A distinct field cannot take a repeated case at all, so only the strictly increasing one
  // survives — and it has to fit inside the range to stay distinct.
  if (field.distinct === true) {
    const span = hi - lo + 1;
    return [
      {
        name: 'smallest allowed, distinct',
        values: Array.from({ length: min }, (_, i) => lo + (i % span)),
      },
      {
        name: 'largest allowed, distinct',
        values: Array.from({ length: Math.min(max, span) }, (_, i) => lo + i),
      },
    ];
  }
  return cases;
}

describe('the edges of a page are inputs it can draw', () => {
  const pages = registry.all
    .map((meta) => {
      const field = meta.inputSchema.fields.find((f) => f.kind === 'intArray');
      return field?.kind === 'intArray' ? { meta, field } : null;
    })
    .filter((p) => p !== null);

  it('covers the array pages of the catalogue', () => {
    // If this drops, the sweep below is quietly checking less than it reads as checking. The
    // floor is the number the catalogue has today, less a little room to move: 30 would have
    // passed with four fifths of the pages gone.
    expect(pages.length).toBeGreaterThanOrEqual(130);
  });

  it('runs every array page at the edges of its own schema', () => {
    const broken: string[] = [];
    for (const { meta, field } of pages) {
      const base: unknown = meta.generateInput(4);
      for (const { name, values } of edges(field)) {
        try {
          meta.run({ ...(base as object), [field.key]: values });
        } catch (e) {
          broken.push(`${meta.id} — ${name}: ${String(e).slice(0, 90)}`);
        }
      }
    }
    expect(broken.sort()).toEqual([]);
  });

  it('gives back the multiset it was given, wherever the page is a rearrangement', () => {
    // Only the sorting pages, because a category is the coarsest thing available to select on
    // and `arrays` is not one thing: Dutch flag and rotation rearrange, but prefix sums and
    // Kadane's compute something else entirely and would fail this on the first row. Dutch
    // flag's own permutation check lives in `arraysInPlace.test.ts`, against a reference.
    const rearrangers = new Set(['sorting']);
    for (const { meta, field } of pages) {
      if (!rearrangers.has(meta.category)) continue;
      const base: unknown = meta.generateInput(4);
      for (const { name, values } of edges(field)) {
        const trace = meta.run({ ...(base as object), [field.key]: values });
        const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
        const elements: unknown = Reflect.get(snapshot, 'elements');
        if (!Array.isArray(elements)) continue;
        const out = (elements as { value: number }[]).map((e) => e.value).sort((a, b) => a - b);
        expect(out, `${meta.id} — ${name}`).toEqual([...values].sort((a, b) => a - b));
      }
    }
  });
});
