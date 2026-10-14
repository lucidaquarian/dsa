import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { presetFor } from '@/algorithms/graphs/input';
import { validateInput } from '@/engine/validate';

/**
 * Every page must accept the input it generates for itself.
 *
 * The schema is what the Edit panel offers and what a shared link is measured against, and it was
 * written separately from the generator that fills it. Nothing checked the two agreed, and three
 * did not: the two radix pages generate three-digit values — the entire point of a radix sort —
 * while declaring a range of 1 to 99, and bidirectional search builds up to twelve nodes while
 * declaring ten.
 *
 * The visible symptom was in the Edit panel, which refused to accept the numbers already on
 * screen. It went unnoticed because every algorithm test calls `run` directly and never asks the
 * schema anything, so 2,002 tests passed over it.
 */
/**
 * The seed list was six values, and five more pages disagreed with themselves on seeds it never
 * tried. Every graph page that offers a preset picks it on `seed % kinds.length`, and all six of
 * the original seeds are 0 or 1 mod 3 — so no preset was ever generated here. Three pages
 * generated a graph their own field refused, and `tree-path-sum` first does it at seed 26.
 */
const SEEDS = [...Array.from({ length: 60 }, (_, i) => i), 42, 4294967295];

describe('a page agrees with its own schema', () => {
  it('accepts the input it generates, across seeds', () => {
    const disagreements: string[] = [];
    for (const meta of registry.all) {
      for (const seed of SEEDS) {
        let input: unknown;
        try {
          input = meta.generateInput(seed);
        } catch {
          continue;
        }
        const error = validateInput(meta.inputSchema, input);
        if (error !== null) disagreements.push(`${meta.id} at seed ${String(seed)}: ${error}`);
      }
    }
    // Named rather than counted: the message is the fix, since it says which bound is wrong.
    expect([...new Set(disagreements)].sort()).toEqual([]);
  });

  /**
   * The other door into a page. A graph field's presets are fixed graphs offered in the Edit
   * panel's dropdown, and the panel used to hand the page the stored graph untouched: three
   * pages that read graphs as directed offer `classic-7`, which is stored undirected, so
   * choosing it from the dropdown cleared the trace and printed "Graph must be directed on this
   * page" — the page refusing the input its own dropdown had just set. One of them also capped
   * the node count below the preset's seven.
   */
  it('accepts every preset its own dropdown offers', () => {
    const disagreements: string[] = [];
    let checked = 0;
    for (const meta of registry.all) {
      const field = meta.inputSchema.fields.find((f) => f.kind === 'graph');
      if (field?.kind !== 'graph') continue;
      for (const name of field.presets ?? []) {
        const graph = presetFor(name, field);
        if (graph === undefined) {
          disagreements.push(`${meta.id} offers ${name}, which is not a preset`);
          continue;
        }
        const base: unknown = meta.generateInput(0);
        const input = {
          ...(typeof base === 'object' && base !== null ? base : {}),
          [field.key]: graph,
        };
        const error = validateInput(meta.inputSchema, input);
        if (error !== null) disagreements.push(`${meta.id} with preset ${name}: ${error}`);
        checked++;
      }
    }
    expect([...new Set(disagreements)].sort()).toEqual([]);
    expect(checked, 'the sweep reached pages that offer presets').toBeGreaterThan(20);
  });

  it('declares a range wide enough for the values it makes, on the pages that need one', () => {
    // The radix pages specifically, because a single-digit radix sort would not show a second
    // pass and the disagreement there was a fact about the page, not a typo in a bound.
    for (const id of ['radix-sort', 'radix-msd']) {
      const meta = registry.byId(id);
      if (!meta) throw new Error(id);
      const field = meta.inputSchema.fields.find((f) => f.kind === 'intArray');
      expect(field?.kind, id).toBe('intArray');
      if (field?.kind !== 'intArray') continue;
      expect(field.range[1], `${id} allows three digits`).toBeGreaterThanOrEqual(999);
      const values: unknown = Reflect.get(meta.generateInput(4) as object, 'values');
      expect(Array.isArray(values) && values.some((v) => Number(v) > 99), `${id} uses them`).toBe(
        true,
      );
    }
  });
});
