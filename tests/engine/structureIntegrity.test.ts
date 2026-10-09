import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { chainFrom, ROOT_POINTER } from '@/engine/reducers/linked';
import { inorder } from '@/engine/reducers/tree';
import type { LinkedSnapshot, TreeSnapshot } from '@/engine/trace';

/**
 * Two things the structures themselves promise, held across the whole catalogue.
 *
 * Both are invariants the per-page tests cannot see, because each page only checks its own
 * answer. They came out of reading the reducers: each one is a sharp edge the page has to
 * respect, and nothing was checking that every page does.
 */

const SEEDS = [1, 4, 9];

describe('a delete never loses more of the list than the node deleted', () => {
  /**
   * `deleteNode` points every incoming link at null rather than splicing, so a page that deletes
   * a middle node before relinking its predecessor truncates the list from there on — and a
   * truncated list is drawn as if those nodes had never existed, with no error anywhere.
   */
  it('holds on every linked page', () => {
    const broken: string[] = [];
    const deleting = new Set<string>();
    let deletes = 0;
    for (const meta of registry.all) {
      for (const seed of SEEDS) {
        const trace = meta.run(meta.generateInput(seed));
        if (trace.structure !== 'linked') continue;
        const root = (s: LinkedSnapshot): string | null => s.pointers[ROOT_POINTER[s.mode]] ?? null;
        for (let i = 0; i < trace.events.length; i++) {
          if (trace.events[i]?.type !== 'deleteNode') continue;
          const before = (i === 0 ? trace.initial : trace.snapshots[i - 1]) as LinkedSnapshot;
          const after = trace.snapshots[i] as LinkedSnapshot;
          const lost =
            chainFrom(before, root(before)).length - chainFrom(after, root(after)).length;
          // One node gone is the point of a delete. Two or more means the tail went with it.
          deleting.add(meta.id);
          deletes++;
          if (lost > 1) {
            broken.push(
              `${meta.id} seed ${String(seed)} at event ${String(i)}: lost ${String(lost)}`,
            );
          }
        }
      }
    }
    expect([...new Set(broken)].sort()).toEqual([]);
    // Without these, the sweep passes by reaching nothing — which is how an invariant test comes
    // to read as cover it does not give. Nine of the 22 linked pages delete at all, between them
    // 106 times over these three seeds; the floors sit just under both.
    expect(deletes).toBeGreaterThanOrEqual(90);
    expect(deleting.size).toBeGreaterThanOrEqual(8);
  });
});

describe('every page that claims a search tree keeps one', () => {
  /** Tags that say the page is about a binary search tree, or about rotating one. */
  const CLAIMS = /\bbst\b|binary-search-tree|search-tree|self-balancing/;

  /**
   * The key a node is ordered on is the leading integer of what it displays. For most pages that
   * is the whole value; `interval-tree` displays `4–12` and is ordered on the low endpoint, which
   * is the same rule. A value with no leading integer is not a key this check can read, and the
   * page is skipped rather than guessed at.
   */
  const keyOf = (value: unknown): number | null => {
    const found = /^-?\d+/.exec(String(value));
    return found === null ? null : Number(found[0]);
  };

  it('ends with its keys in order', () => {
    const checked: string[] = [];
    const broken: string[] = [];
    for (const meta of registry.all) {
      if (!CLAIMS.test(meta.tags.join(' '))) continue;
      for (const seed of SEEDS) {
        const trace = meta.run(meta.generateInput(seed));
        if (trace.structure !== 'tree') continue;
        const last = (trace.snapshots[trace.snapshots.length - 1] ?? trace.initial) as TreeSnapshot;
        const keys = inorder(last).map(keyOf);
        if (keys.length === 0 || keys.some((k) => k === null)) continue;
        checked.push(meta.id);
        const order = keys as number[];
        const sorted = order.every((v, i) => {
          const previous = i === 0 ? undefined : order[i - 1];
          return previous === undefined || previous <= v;
        });
        if (!sorted) broken.push(`${meta.id} seed ${String(seed)}: ${order.join(',')}`);
      }
    }
    expect(broken.sort()).toEqual([]);
    // Insert, search, delete, AVL, red-black, splay, treap, order statistics, interval tree.
    // The multiway trees are drawn as graphs, so this check does not reach them.
    expect(new Set(checked).size).toBeGreaterThanOrEqual(9);
  });
});
