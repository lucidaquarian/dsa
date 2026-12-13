import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { catalogue } from '@/algorithms/catalogue';
import { LOADERS } from '@/algorithms/loaders.generated';

/**
 * Whether the generated catalogue and loaders still describe the pages that exist.
 *
 * The app no longer imports the barrel: it reads names from `catalogue.generated.ts` and fetches
 * implementations through `loaders.generated.ts`. Both are written by `pnpm gen:algorithms` from
 * the pages themselves, so the failure to guard against is a page added — or renamed, or moved —
 * without regenerating. That page would still pass every other test in this suite, because they
 * all go through the barrel, and would 404 in the browser.
 */
describe('the generated catalogue and loaders', () => {
  it('is what the generator would write today', () => {
    // Fails with the command to run, rather than with a diff nobody can act on.
    expect(() =>
      execFileSync('node', ['scripts/gen-algorithms.mjs', '--check'], { encoding: 'utf8' }),
    ).not.toThrow();
  });

  it('names exactly the pages the barrel defines', () => {
    const fromBarrel = registry.all.map((a) => a.id).sort();
    expect(catalogue.all.map((e) => e.id).sort()).toEqual(fromBarrel);
    expect(Object.keys(LOADERS).sort()).toEqual(fromBarrel);
  });

  it("copies each page's name, category and shape faithfully", () => {
    for (const entry of catalogue.all) {
      const meta = registry.byId(entry.id);
      expect(meta, `${entry.id} is in the catalogue but not in the barrel`).toBeDefined();
      expect({ name: entry.name, category: entry.category, structure: entry.structure }).toEqual({
        name: meta?.name,
        category: meta?.category,
        structure: meta?.structure,
      });
    }
  });

  it('loads every one of them, and gets back the page it asked for', async () => {
    // All 299, not a sample. A loader that resolves to `undefined` — the shape `import: 'default'`
    // would have produced — builds clean and fails only in the browser, and a sampled check is
    // exactly what would miss the one page whose export name was mistyped.
    const wrong: string[] = [];
    for (const [id, load] of Object.entries(LOADERS)) {
      const meta = await load();
      if ((meta as unknown) === undefined || meta.id !== id) {
        wrong.push(`${id} loaded ${String((meta as { id?: string } | undefined)?.id)}`);
      }
    }
    expect(wrong).toEqual([]);
  }, 60000);
});
