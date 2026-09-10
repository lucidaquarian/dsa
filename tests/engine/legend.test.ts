import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { legendFor } from '@/engine/legend';
import type { AlgorithmMeta } from '@/engine/registry';

/** Runs a page at a fixed seed and reads back the states its legend would list. */
function tokensFor(id: string): string[] {
  const meta: AlgorithmMeta | undefined = registry.byId(id);
  if (!meta) throw new Error(`no such algorithm: ${id}`);
  return legendFor(meta.run(meta.generateInput(3))).map((e) => e.token);
}

describe('the canvas legend is read off the trace', () => {
  it('lists comparing, swapping and settling for a sort', () => {
    const tokens = tokensFor('bubble-sort');
    expect(tokens).toContain('compare');
    expect(tokens).toContain('swap');
    expect(tokens).toContain('sorted');
  });

  it('never lists a state the algorithm does not reach', () => {
    // The point of reading the trace rather than fixing a legend per structure kind: a binary
    // search and a bubble sort are both arrays, and only one of them settles anything.
    expect(tokensFor('binary-search')).not.toContain('swap');
  });

  it('puts the untouched swatch last, since it is what most of the picture is', () => {
    expect(tokensFor('bubble-sort').at(-1)).toBe('default');
  });

  it('calls grey "Unsorted" only where there is a sort to be unsorted for', () => {
    const meta = registry.byId('bubble-sort');
    const sort = meta ? legendFor(meta.run(meta.generateInput(3))) : [];
    expect(sort.at(-1)?.label).toBe('Unsorted');
    const search = registry.byId('binary-search');
    const found = search ? legendFor(search.run(search.generateInput(3))) : [];
    expect(found.at(-1)?.label).toBe('Untouched');
  });

  it('reads the states inside a composite page rather than reporting none', () => {
    // Composite pages wrap another structure's events one level down, so a scan that only looked
    // at the top level came back empty and the page showed no legend at all.
    const meta = registry.all.find((a) => a.run(a.generateInput(1)).structure === 'composite');
    expect(meta, 'the catalogue has at least one composite page').toBeDefined();
    if (!meta) return;
    expect(legendFor(meta.run(meta.generateInput(1))).length).toBeGreaterThan(0);
  });

  it('offers no legend at all when nothing on the page is ever coloured', () => {
    expect(
      legendFor({ structure: 'array', initial: {}, snapshots: [], events: [] } as never),
    ).toEqual([]);
  });
});
