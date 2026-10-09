import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import {
  CURRICULUM,
  LEVELS,
  LEVEL_BLURBS,
  LEVEL_LABELS,
  curriculumOrder,
  nextInCurriculum,
  stageOf,
} from '@/engine/curriculum';

describe('curriculum', () => {
  it('places every algorithm exactly once', () => {
    const order = curriculumOrder();
    expect(new Set(order).size).toBe(order.length);
    expect([...order].sort()).toEqual(registry.all.map((a) => a.id).sort());
  });

  it('has a unique id, a goal, and at least one algorithm per stage', () => {
    const ids = CURRICULUM.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const stage of CURRICULUM) {
      expect(stage.id).toMatch(/^[a-z0-9-]+$/);
      expect(stage.title.length).toBeGreaterThan(0);
      expect(stage.goal.endsWith('.')).toBe(true);
      expect(stage.algorithms.length).toBeGreaterThan(0);
    }
  });

  it('only depends on earlier stages', () => {
    const seen = new Set<string>();
    for (const stage of CURRICULUM) {
      for (const prerequisite of stage.prerequisites) {
        expect(seen).toContain(prerequisite);
      }
      seen.add(stage.id);
    }
  });

  it('runs from beginner to advanced without going back', () => {
    const rank = CURRICULUM.map((s) => LEVELS.indexOf(s.level));
    expect(rank).toEqual([...rank].sort((a, b) => a - b));
    expect(rank[0]).toBe(0);
    expect(rank.at(-1)).toBe(LEVELS.length - 1);
    for (const level of LEVELS) {
      expect(LEVEL_LABELS[level].length).toBeGreaterThan(0);
      expect(LEVEL_BLURBS[level].length).toBeGreaterThan(0);
      expect(CURRICULUM.some((s) => s.level === level)).toBe(true);
    }
  });

  it('starts with a quadratic sort and ends in the string stage', () => {
    const order = curriculumOrder();
    expect(order[0]).toBe('bubble-sort');
    // Pinning the exact last page churned twice in two changes, each time only because a string
    // algorithm was added at the end. What the curriculum actually promises is the shape: it
    // opens on a quadratic sort and closes on strings.
    const last = order.at(-1) ?? '';
    expect(stageOf(last)?.id).toBe('strings');
    expect(nextInCurriculum(last)).toBeUndefined();
    // Binary search only makes sense once sorting has been seen.
    expect(order.indexOf('binary-search')).toBeGreaterThan(order.indexOf('bubble-sort'));
    // Dijkstra needs a priority queue, and Rabin-Karp needs hashing.
    expect(order.indexOf('dijkstra')).toBeGreaterThan(order.indexOf('heap-extract-min'));
    expect(order.indexOf('rabin-karp')).toBeGreaterThan(order.indexOf('hash-polynomial'));
  });

  it('looks up the stage and the next page for any algorithm', () => {
    expect(stageOf('bubble-sort')?.id).toBe('first-sorts');
    expect(stageOf('nope')).toBeUndefined();
    expect(nextInCurriculum('bubble-sort')).toBe('insertion-sort');
    expect(nextInCurriculum('kmp')).toBe('z-algorithm');
    expect(nextInCurriculum('nope')).toBeUndefined();
    // The last page of a stage points at the first page of the next one. Pinning one such pair
    // by name churned every time a stage was inserted between them, so the rule is checked at
    // every boundary instead: what it promises is the hand-off, not which two pages it joins.
    for (let i = 1; i < CURRICULUM.length; i++) {
      const before = CURRICULUM[i - 1]?.algorithms.at(-1);
      const after = CURRICULUM[i]?.algorithms[0];
      if (before === undefined || after === undefined) continue;
      expect(nextInCurriculum(before), `after ${before}`).toBe(after);
    }
  });

  /**
   * One pair per thing-built-on-another. The list is the argument, so it is written out rather
   * than derived: a page that needs a structure should not be met before the page that teaches it.
   */
  it('teaches the page a page is built on first', () => {
    const AFTER: [string, string][] = [
      ['heap-sort', 'heap-insert'],
      ['dijkstra', 'heap-insert'],
      ['prim', 'heap-insert'],
      ['indexed-pq', 'heap-insert'],
      ['d-ary-heap', 'heap-insert'],
      ['pairing-heap', 'heap-insert'],
      ['fibonacci-heap', 'heap-insert'],
      ['binomial-heap', 'heap-insert'],
      ['median-stream', 'heap-insert'],
      ['top-k', 'heap-insert'],
      ['k-way-merge', 'heap-insert'],
      ['a-star', 'dijkstra'],
      ['johnson', 'bellman-ford'],
      ['johnson', 'dijkstra'],
      ['kruskal', 'union-find'],
      ['boruvka', 'union-find'],
      ['second-best-mst', 'kruskal'],
      ['kosaraju-scc', 'dfs-recursive'],
      ['tarjan-scc', 'dfs-recursive'],
      ['articulation-points', 'dfs-recursive'],
      ['topological-sort-kahn', 'bfs'],
      ['edmonds-karp', 'bfs'],
      ['dinic', 'edmonds-karp'],
      ['min-cost-max-flow', 'edmonds-karp'],
      ['hopcroft-karp', 'bipartite-matching'],
      ['avl-insert', 'bst-insert'],
      ['red-black-tree', 'bst-insert'],
      ['splay-tree', 'bst-insert'],
      ['treap', 'bst-insert'],
      ['order-statistics-tree', 'bst-insert'],
      ['b-tree', 'bst-insert'],
      ['segment-tree-lazy', 'segment-tree'],
      ['merge-sort-tree', 'segment-tree'],
      ['persistent-segment-tree', 'segment-tree'],
      ['heavy-light-decomposition', 'segment-tree'],
      ['lca-binary-lifting', 'bst-traversal'],
      ['lcp-kasai', 'suffix-array'],
      ['longest-repeated-substring', 'suffix-array'],
      ['aho-corasick', 'trie'],
      ['radix-tree', 'trie'],
      ['suffix-tree', 'trie'],
      ['kmp', 'naive-pattern-matching'],
      ['boyer-moore', 'naive-pattern-matching'],
      ['rabin-karp', 'hash-polynomial'],
      ['tim-sort', 'merge-sort'],
      ['intro-sort', 'quick-sort'],
      ['count-inversions', 'merge-sort'],
      ['quick-sort', 'two-pointers'],
      ['hash-linear-probing', 'hash-chaining'],
      ['hash-double-hashing', 'hash-linear-probing'],
      ['cuckoo-hashing', 'hash-linear-probing'],
      ['bloom-filter', 'hash-chaining'],
      ['lru-cache', 'linked-list-doubly'],
      ['lfu-cache', 'lru-cache'],
      ['fibonacci-memoization', 'fibonacci-recursive'],
      ['fibonacci-tabulation', 'fibonacci-memoization'],
      ['knapsack-01-1d', 'knapsack-01'],
      ['matrix-chain-multiplication', 'fibonacci-tabulation'],
      ['palindrome-partitioning', 'longest-palindromic-subsequence'],
    ];
    const order = curriculumOrder();
    const at = new Map(order.map((id, i) => [id, i]));
    const wrong: string[] = [];
    for (const [later, earlier] of AFTER) {
      const l = at.get(later);
      const e = at.get(earlier);
      expect(l, `${later} is in the reading order`).toBeDefined();
      expect(e, `${earlier} is in the reading order`).toBeDefined();
      if (l !== undefined && e !== undefined && l < e) wrong.push(`${later} before ${earlier}`);
    }
    expect(wrong).toEqual([]);
  });
});
