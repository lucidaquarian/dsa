import { describe, expect, it } from 'vitest';
import { generateTreeInput } from '@/algorithms/trees/input';
import {
  generatePathSumInput,
  referenceHeight,
  referenceInorder,
  referenceMirror,
  referencePaths,
  referenceSerialise,
  referenceSize,
  referenceTree,
} from '@/algorithms/trees/shapeInput';
import { treeMeasure } from '@/algorithms/trees/treeMeasure';
import { treeMirror } from '@/algorithms/trees/treeMirror';
import { treePathSum } from '@/algorithms/trees/treePathSum';
import { treeSerialise } from '@/algorithms/trees/treeSerialise';
import { inorder, reachable } from '@/engine/reducers/tree';
import type { Trace, TreeSnapshot } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);

const last = (trace: Trace): TreeSnapshot =>
  (trace.snapshots[trace.snapshots.length - 1] ?? trace.initial) as TreeSnapshot;

/** The values the panel actually draws, left to right. */
const drawnInorder = (snapshot: TreeSnapshot): number[] => inorder(snapshot).map(Number);

const aux = (trace: Trace, name: string): Record<string, unknown> =>
  (last(trace).auxiliary[name]?.state ?? {}) as Record<string, unknown>;

const message = (trace: Trace): string => {
  const events = trace.events;
  for (let i = events.length - 1; i >= 0; i--) {
    const text = events[i]?.message;
    if (typeof text === 'string') return text;
  }
  return '';
};

describe('Tree height and size', () => {
  it('agrees with a plain recursive count on every seed', () => {
    for (const seed of SEEDS) {
      const input = generateTreeInput(seed);
      const ref = referenceTree(input.values);
      const snapshot = last(treeMeasure.run(input));
      const root = snapshot.root ?? '';
      expect(Number(snapshot.nodes[root]?.meta?.h), `seed ${String(seed)} height`).toBe(
        referenceHeight(ref),
      );
      expect(Number(snapshot.nodes[root]?.meta?.n), `seed ${String(seed)} size`).toBe(
        referenceSize(ref),
      );
    }
  });

  it('writes the right numbers on every node, not only the root', () => {
    // A walk that returned the root's numbers correctly while labelling the rest from the wrong
    // subtree would pass a root-only check.
    const input = generateTreeInput(3);
    const snapshot = last(treeMeasure.run(input));
    const byValue = new Map<number, { h: number; n: number }>();
    for (const id of reachable(snapshot)) {
      const node = snapshot.nodes[id];
      byValue.set(Number(node?.value), {
        h: Number(node?.meta?.h),
        n: Number(node?.meta?.n),
      });
    }
    const walk = (ref: ReturnType<typeof referenceTree>): void => {
      if (ref === null) return;
      expect(byValue.get(ref.value), `node ${String(ref.value)}`).toEqual({
        h: referenceHeight(ref),
        n: referenceSize(ref),
      });
      walk(ref.left);
      walk(ref.right);
    };
    walk(referenceTree(input.values));
  });

  it('returns once per node and once per empty slot', () => {
    // The cost claim: a tree of n nodes has n + 1 empty slots, so the walk returns 2n + 1 times
    // however lopsided the tree is. A second visit to any node would push the count past it.
    for (const seed of SEEDS) {
      const input = generateTreeInput(seed);
      const n = input.values.length;
      expect(Number(aux(treeMeasure.run(input), 'walk').returns), `seed ${String(seed)}`).toBe(
        2 * n + 1,
      );
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generateTreeInput(seed);
      const a = treeMeasure.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(treeMeasure.run(input).events));
      expectValidLineReferences(treeMeasure, a);
    }
    expectValidLineReferences(treeMeasure, treeMeasure.run({ values: [] }));
    expectValidLineReferences(treeMeasure, treeMeasure.run({ values: [5] }));
  });
});

describe('Mirror a tree', () => {
  it('produces the tree a separate mirroring function builds', () => {
    for (const seed of SEEDS) {
      const input = generateTreeInput(seed);
      const mirrored = referenceMirror(referenceTree(input.values));
      expect(drawnInorder(last(treeMirror.run(input))), `seed ${String(seed)}`).toEqual(
        referenceInorder(mirrored),
      );
    }
  });

  it('reverses the reading of a search tree and keeps every value', () => {
    // Mirroring a BST is the one case where the answer is obvious from the outside, which makes
    // it worth checking separately from the structural comparison above.
    for (const seed of SEEDS) {
      const input = generateTreeInput(seed);
      const before = referenceInorder(referenceTree(input.values));
      const after = drawnInorder(last(treeMirror.run(input)));
      expect(after, `seed ${String(seed)}`).toEqual([...before].reverse());
      expect([...after].sort((a, b) => a - b)).toEqual([...input.values].sort((a, b) => a - b));
    }
  });

  it('swaps once per node that has a child', () => {
    for (const seed of SEEDS) {
      const input = generateTreeInput(seed);
      const ref = referenceTree(input.values);
      let branching = 0;
      const count = (node: ReturnType<typeof referenceTree>): void => {
        if (node === null) return;
        if (node.left !== null || node.right !== null) branching++;
        count(node.left);
        count(node.right);
      };
      count(ref);
      expect(Number(aux(treeMirror.run(input), 'work').swaps), `seed ${String(seed)}`).toBe(
        branching,
      );
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generateTreeInput(seed);
      const a = treeMirror.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(treeMirror.run(input).events));
      expectValidLineReferences(treeMirror, a);
    }
    expectValidLineReferences(treeMirror, treeMirror.run({ values: [] }));
    expectValidLineReferences(treeMirror, treeMirror.run({ values: [5] }));
  });
});

describe('Root-to-leaf path sum', () => {
  /** Whether the page says it found a path, read from its closing message. */
  const claimsFound = (trace: Trace): boolean => message(trace).startsWith('Found it');

  it('agrees with checking every root-to-leaf path by brute force', () => {
    for (const seed of SEEDS) {
      const input = generatePathSumInput(seed);
      const sums = referencePaths(referenceTree(input.values)).map((path) =>
        path.reduce((a, b) => a + b, 0),
      );
      expect(claimsFound(treePathSum.run(input)), `seed ${String(seed)}`).toBe(
        sums.includes(input.target),
      );
    }
  });

  it('reports a path that really adds up to the target', () => {
    // The answer being "yes" is not enough: the path shown has to be a real root-to-leaf path
    // with the right total, which a walk that forgot to undo a step would get wrong.
    for (const seed of SEEDS) {
      const input = generatePathSumInput(seed);
      const trace = treePathSum.run(input);
      if (!claimsFound(trace)) continue;
      const shown =
        message(trace)
          .replace(/^Found it: /, '')
          .split(' = ')[0] ?? '';
      const values = shown.split(' + ').map(Number);
      expect(
        values.reduce((a, b) => a + b, 0),
        `seed ${String(seed)}`,
      ).toBe(input.target);
      expect(
        referencePaths(referenceTree(input.values)).some(
          (path) => path.length === values.length && path.every((v, i) => v === values[i]),
        ),
        `seed ${String(seed)}: ${shown} is a real root-to-leaf path`,
      ).toBe(true);
    }
  });

  it('stops at the first path that works and tries them all when none does', () => {
    const withPath = SEEDS.map((s) => generatePathSumInput(s)).filter((input) =>
      referencePaths(referenceTree(input.values))
        .map((p) => p.reduce((a, b) => a + b, 0))
        .includes(input.target),
    );
    expect(withPath.length, 'seeds that reach a target').toBeGreaterThan(0);
    for (const input of withPath) {
      const total = referencePaths(referenceTree(input.values)).length;
      const tried = Number(aux(treePathSum.run(input), 'walk')['leaves tried']);
      expect(tried).toBeGreaterThan(0);
      expect(tried).toBeLessThanOrEqual(total);
    }
    // When nothing is found there is no early exit to take, so every leaf must be reached.
    const missing = { values: [50, 25, 75, 10, 30], target: 1 };
    expect(Number(aux(treePathSum.run(missing), 'walk')['leaves tried'])).toBe(
      referencePaths(referenceTree(missing.values)).length,
    );
  });

  it('generates targets that are reachable most but not all of the time', () => {
    const hits = SEEDS.filter((seed) => claimsFound(treePathSum.run(generatePathSumInput(seed))));
    expect(hits.length).toBeGreaterThan(SEEDS.length / 2);
    expect(hits.length).toBeLessThan(SEEDS.length);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generatePathSumInput(seed);
      const a = treePathSum.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(treePathSum.run(input).events));
      expectValidLineReferences(treePathSum, a);
    }
    for (const input of [
      { values: [], target: 5 },
      { values: [5], target: 5 },
      { values: [5], target: 4 },
    ])
      expectValidLineReferences(treePathSum, treePathSum.run(input));
  });
});

describe('Serialise and rebuild a tree', () => {
  it('writes the preorder-with-gaps string a separate encoder writes', () => {
    for (const seed of SEEDS) {
      const input = generateTreeInput(seed);
      const trace = treeSerialise.run(input);
      const written = trace.events
        .map((event) => event.message)
        .filter((text): text is string => typeof text === 'string')
        .find((text) => text.startsWith('The whole tree is now'));
      expect(written, `seed ${String(seed)}`).toContain(
        referenceSerialise(referenceTree(input.values)).join(' '),
      );
    }
  });

  it('rebuilds the same tree from the string alone', () => {
    for (const seed of SEEDS) {
      const input = generateTreeInput(seed);
      const snapshot = last(treeSerialise.run(input));
      expect(drawnInorder(snapshot), `seed ${String(seed)}`).toEqual(
        referenceInorder(referenceTree(input.values)),
      );
      // Same shape, not merely the same values in order: a rebuild that produced a different
      // tree with the same reading would pass an in-order check on its own.
      expect(referenceSerialise(fromSnapshot(snapshot, snapshot.root))).toEqual(
        referenceSerialise(referenceTree(input.values)),
      );
    }
  });

  it('really throws the tree away before rebuilding it', () => {
    // The claim is that the string is enough. If any original node survived into the rebuilt
    // tree, the page would only be proving that a tree can keep existing.
    const input = generateTreeInput(2);
    const trace = treeSerialise.run(input);
    const before = new Set(reachable(trace.initial));
    const after = reachable(last(trace));
    expect(before.size).toBe(input.values.length);
    expect(after).toHaveLength(input.values.length);
    expect(after.filter((id) => before.has(id))).toEqual([]);
    // Nothing left lying around either: a rebuild that only unhooked the old nodes would leave
    // them in the snapshot, and the panel labels unlinked nodes rather than pretending they went.
    expect(Object.keys(last(trace).nodes)).toHaveLength(input.values.length);
    const emptied = trace.snapshots.some(
      (snapshot) => snapshot.root === null && snapshot !== trace.initial,
    );
    expect(emptied, 'the panel shows an empty tree at some point').toBe(true);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generateTreeInput(seed);
      const a = treeSerialise.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(treeSerialise.run(input).events));
      expectValidLineReferences(treeSerialise, a);
    }
    expectValidLineReferences(treeSerialise, treeSerialise.run({ values: [] }));
    expectValidLineReferences(treeSerialise, treeSerialise.run({ values: [5] }));
  });
});

/** Reads the drawn tree back out as the plain structure the reference functions take. */
function fromSnapshot(snapshot: TreeSnapshot, id: string | null): ReturnType<typeof referenceTree> {
  if (id === null) return null;
  const node = snapshot.nodes[id];
  if (node === undefined) return null;
  return {
    value: Number(node.value),
    left: fromSnapshot(snapshot, node.left),
    right: fromSnapshot(snapshot, node.right),
  };
}
