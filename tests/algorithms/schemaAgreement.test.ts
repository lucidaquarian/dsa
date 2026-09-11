import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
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
describe('a page agrees with its own schema', () => {
  it('accepts the input it generates, across seeds', () => {
    const disagreements: string[] = [];
    for (const meta of registry.all) {
      for (const seed of [0, 1, 4, 9, 42, 4294967295]) {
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
