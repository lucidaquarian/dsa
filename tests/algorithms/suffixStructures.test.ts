import { describe, expect, it } from 'vitest';
import { rope } from '@/algorithms/strings/rope';
import { suffixAutomaton } from '@/algorithms/strings/suffixAutomaton';
import { drawnLabel, suffixTree } from '@/algorithms/strings/suffixTree';
import {
  generateAutomatonInput,
  generateRopeInput,
  generateSuffixTreeInput,
  interestingSplits,
  pieceStarts,
  ropePieces,
} from '@/algorithms/strings/suffixStructuresInput';
import type { GraphSnapshot, GridSnapshot, Trace, TreeSnapshot } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = Array.from({ length: 16 }, (_, i) => i);
const FIVE = [1, 2, 3, 4, 5];

const lastAux = (trace: Trace, name: string): Record<string, unknown> => {
  const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
  return (snapshot.auxiliary[name]?.state ?? {}) as Record<string, unknown>;
};

const numbers = (value: unknown): number[] =>
  String(value)
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((n) => !Number.isNaN(n));

// ---------------------------------------------------------------------------
// References, all written from the definitions rather than from the pages.
// ---------------------------------------------------------------------------

/** Every substring, by taking every slice. */
const substringsOf = (text: string): Set<string> => {
  const out = new Set<string>();
  for (let i = 0; i < text.length; i++)
    for (let j = i + 1; j <= text.length; j++) out.add(text.slice(i, j));
  return out;
};

const suffixesOf = (text: string): string[] =>
  Array.from({ length: text.length }, (_, i) => text.slice(i));

/**
 * The nodes a suffix tree must have, straight from the characterisation: the root, every suffix
 * (each of which is a leaf once a terminal is appended), and every substring that can be extended
 * two different ways — the branch points. Nothing here builds a trie or compresses one.
 */
const suffixTreeNodes = (text: string): Set<string> => {
  const inside = substringsOf(text);
  const out = new Set<string>(['']);
  for (const suffix of suffixesOf(text)) out.add(suffix);
  for (const s of inside) {
    const followers = new Set<string>();
    for (const c of inside) if (c.length === s.length + 1 && c.startsWith(s)) followers.add(c);
    if (followers.size >= 2) out.add(s);
  }
  return out;
};

const occurrencesOf = (hay: string, needle: string): number[] => {
  const out: number[] = [];
  if (needle.length === 0) return out;
  for (let i = 0; i + needle.length <= hay.length; i++)
    if (hay.slice(i, i + needle.length) === needle) out.push(i);
  return out;
};

// ---------------------------------------------------------------------------
// Reading the drawn structures back out.
// ---------------------------------------------------------------------------

const lastGraph = (trace: Trace<'graph'>): GraphSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

/** Paths of the nodes actually on the canvas, and the parent of each, from the drawn edges. */
const drawnTree = (
  snapshot: GraphSnapshot,
): { paths: Set<string>; parent: Map<string, string>; links: Map<string, string> } => {
  const paths = new Set<string>();
  for (const id of Object.keys(snapshot.nodes)) paths.add(id.slice(1));
  const parent = new Map<string, string>();
  const links = new Map<string, string>();
  for (const edge of Object.values(snapshot.edges)) {
    if (edge.id.startsWith('e:')) parent.set(edge.to.slice(1), edge.from.slice(1));
    if (edge.id.startsWith('l:')) links.set(edge.from.slice(1), edge.to.slice(1));
  }
  return { paths, parent, links };
};

const panel = <K extends 'graph' | 'grid'>(
  trace: Trace<'composite'>,
  name: string,
  kind: K,
): K extends 'graph' ? GraphSnapshot : GridSnapshot => {
  const snapshot = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
  const found = snapshot.panels.find((p) => p.name === name);
  if (found?.kind !== kind) throw new Error(`no ${kind} panel ${name}`);
  // The union is narrowed by the kind check above; the cast-free way out is a conditional return.
  return found.state as never;
};

const lastTree = (trace: Trace<'tree'>): TreeSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

/** Leaves of the drawn rope, left to right, which must spell whatever the rope claims to hold. */
const ropeReads = (snapshot: TreeSnapshot, id: string | null): string => {
  if (id === null) return '';
  const node = snapshot.nodes[id];
  if (!node) return '';
  if (node.left === null && node.right === null) return String(node.value);
  return ropeReads(snapshot, node.left) + ropeReads(snapshot, node.right);
};

const subtreeSize = (snapshot: TreeSnapshot, id: string | null): number =>
  ropeReads(snapshot, id).length;

describe('Suffix trie and suffix tree', () => {
  it('draws exactly the nodes a suffix tree must have, on five generated texts', () => {
    for (const seed of FIVE) {
      const { text, query } = generateSuffixTreeInput(seed);
      const { paths, parent } = drawnTree(lastGraph(suffixTree.run({ text, query })));
      expect(paths, `seed ${String(seed)}: ${text}`).toEqual(suffixTreeNodes(`${text}$`));
      // And each node hangs off the longest proper prefix that is also a node, which is what
      // makes the label between them the run of characters the compression swallowed.
      for (const path of paths) {
        if (path === '') continue;
        let expected = '';
        for (let k = path.length - 1; k >= 0; k--) {
          const prefix = path.slice(0, k);
          if (paths.has(prefix)) {
            expected = prefix;
            break;
          }
        }
        expect(parent.get(path), `${text}: parent of ${path}`).toBe(expected);
      }
    }
  });

  it('gives every suffix a leaf of its own, marked with where it starts', () => {
    for (const seed of FIVE) {
      const { text, query } = generateSuffixTreeInput(seed);
      const snapshot = lastGraph(suffixTree.run({ text, query }));
      const { paths, parent } = drawnTree(snapshot);
      const internal = new Set([...parent.values()]);
      const leaves = [...paths].filter((p) => !internal.has(p)).sort();
      expect(leaves, `seed ${String(seed)}: ${text}`).toEqual(suffixesOf(`${text}$`).sort());
      for (const leaf of leaves) {
        expect(snapshot.nodes[`n${leaf}`]?.meta.i, `${text}: leaf ${leaf}`).toBe(
          `${text}$`.length - leaf.length,
        );
      }
    }
  });

  it('counts the trie it replaced and the tree it built, both independently checked', () => {
    // The two node counts are the claim of the page: a trie with a node per distinct substring
    // against a tree bounded by twice the text. A compression that compressed nothing would draw
    // the same suffixes and answer the same queries, and only these numbers would move.
    for (const seed of SEEDS) {
      const { text, query } = generateSuffixTreeInput(seed);
      const padded = `${text}$`;
      const stats = lastAux(suffixTree.run({ text, query }), 'sizes');
      expect(Number(stats['trie nodes']), `seed ${String(seed)}: ${text}`).toBe(
        substringsOf(padded).size + 1,
      );
      expect(Number(stats['tree nodes'])).toBe(suffixTreeNodes(padded).size);
      expect(Number(stats.leaves)).toBe(padded.length);
      expect(Number(stats['tree nodes'])).toBeLessThanOrEqual(2 * padded.length - 1);
      // And the saving is real on every generated text, not merely possible in principle.
      expect(Number(stats['trie nodes']) - Number(stats['tree nodes'])).toBeGreaterThanOrEqual(6);
    }
  });

  it('links each branch point to the branch point one character shorter', () => {
    for (const seed of FIVE) {
      const { text, query } = generateSuffixTreeInput(seed);
      const { paths, parent, links } = drawnTree(lastGraph(suffixTree.run({ text, query })));
      const internal = [...new Set([...parent.values()])].filter((p) => p !== '');
      expect(internal.length, `seed ${String(seed)}: ${text}`).toBeGreaterThan(0);
      for (const node of internal) {
        const target = node.slice(1);
        expect(paths, `${text}: ${target} must be a node too`).toContain(target);
        expect(links.get(node), `${text}: link of ${node}`).toBe(target);
      }
      // Leaves and the root carry no suffix link.
      expect([...links.keys()].sort()).toEqual([...internal].sort());
    }
  });

  it('finds every occurrence of the query, and refuses strings the text does not hold', () => {
    for (const seed of SEEDS) {
      const { text, query } = generateSuffixTreeInput(seed);
      const stats = lastAux(suffixTree.run({ text, query }), 'sizes');
      const expected = occurrencesOf(`${text}$`, query);
      expect(numbers(stats['occurs at']), `seed ${String(seed)}: ${text} / ${query}`).toEqual(
        expected,
      );
      expect(expected.length).toBeGreaterThanOrEqual(2);
    }
    for (const [text, query, at] of [
      ['banana', 'an', '1, 3'],
      ['banana', 'ana', '1, 3'],
      ['banana', 'nana', '2'],
      ['banana', 'bn', 'nowhere'],
      ['banana', 'nb', 'nowhere'],
      ['mississ', 'iss', '1, 4'],
    ] as const) {
      expect(String(lastAux(suffixTree.run({ text, query }), 'sizes')['occurs at']), query).toBe(
        at,
      );
    }
  });

  it('never draws a node label wider than the circle holding it', () => {
    for (const seed of SEEDS) {
      const { text, query } = generateSuffixTreeInput(seed);
      const snapshot = lastGraph(suffixTree.run({ text, query }));
      for (const node of Object.values(snapshot.nodes))
        expect(Array.from(node.label).length, `${text}: ${node.label}`).toBeLessThanOrEqual(4);
    }
    expect(drawnLabel('na')).toBe('na');
    expect(drawnLabel('nana')).toBe('nana');
    expect(drawnLabel('banana$')).toBe('ba…$');
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of FIVE) {
      const input = generateSuffixTreeInput(seed);
      const a = suffixTree.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(suffixTree.run(input).events));
      expectValidLineReferences(suffixTree, a);
    }
    for (const text of ['', 'a', 'aa', 'abcdefgh'])
      expectValidLineReferences(suffixTree, suffixTree.run({ text, query: 'ab' }));
  });
});

describe('Suffix automaton', () => {
  /** Reads a string through the drawn transition table, exactly as the picture says to. */
  const runTable = (grid: GridSnapshot, word: string): boolean => {
    const columns = grid.colLabels ?? [];
    let at = 0;
    for (const c of word) {
      const col = columns.indexOf(c);
      if (col < 0) return false;
      const cell = grid.cells[at]?.[col];
      if (cell === null || cell === undefined || cell === '') return false;
      at = Number(cell);
    }
    return true;
  };

  it('accepts exactly the substrings of the text and nothing else', () => {
    // Every string over the alphabet up to the length of the text is fed through the table that
    // the page draws, and checked against the substrings found by slicing.
    for (const seed of FIVE) {
      const { text, query } = generateAutomatonInput(seed);
      const grid = panel(suffixAutomaton.run({ text, query }), 'table', 'grid');
      const alphabet = [...new Set(Array.from(text))].sort();
      const inside = substringsOf(text);
      let words = [''];
      for (let length = 1; length <= text.length; length++) {
        const next: string[] = [];
        for (const prefix of words)
          for (const c of alphabet) {
            const word = prefix + c;
            next.push(word);
            expect(runTable(grid, word), `${text}: ${word}`).toBe(inside.has(word));
          }
        words = next;
      }
    }
  });

  it('needs fewer states than the text has substrings, and stays under the linear bound', () => {
    // This is the whole claim of the structure. Every substring is still accepted whatever the
    // states cost, so only the counts can catch a construction that has stopped sharing.
    for (const seed of SEEDS) {
      const { text, query } = generateAutomatonInput(seed);
      const stats = lastAux(suffixAutomaton.run({ text, query }), 'automaton');
      const n = text.length;
      expect(Number(stats.substrings), `seed ${String(seed)}: ${text}`).toBe(
        substringsOf(text).size,
      );
      expect(Number(stats.states)).toBeLessThanOrEqual(Math.max(2, 2 * n - 1));
      expect(Number(stats.transitions)).toBeLessThanOrEqual(Math.max(1, 3 * n - 4));
      expect(Number(stats.states)).toBeLessThan(Number(stats.substrings));
    }
  });

  it('keeps a suffix link tree whose lengths strictly decrease towards the start state', () => {
    for (const seed of FIVE) {
      const { text, query } = generateAutomatonInput(seed);
      const grid = panel(suffixAutomaton.run({ text, query }), 'table', 'grid');
      const columns = grid.colLabels ?? [];
      const lens = grid.cells.map((row) => Number(row[columns.indexOf('len')]));
      const links = grid.cells.map((row) => String(row[columns.indexOf('link')]));
      expect(links[0], text).toBe('-');
      for (let v = 1; v < lens.length; v++) {
        const link = Number(links[v]);
        expect(Number.isNaN(link), `${text}: state ${String(v)} has no link`).toBe(false);
        expect(lens[link] ?? -1, `${text}: len of link of ${String(v)}`).toBeLessThan(lens[v] ?? 0);
      }
      // The sum over the link tree is the count of distinct substrings, which the slicing
      // reference has to agree with.
      const total = lens.reduce(
        (sum, len, v) => (v === 0 ? sum : sum + len - (lens[Number(links[v])] ?? 0)),
        0,
      );
      expect(total, text).toBe(substringsOf(text).size);
    }
  });

  it('reaches a split on every generated text, and reports both verdicts', () => {
    for (const seed of SEEDS) {
      const { text, query } = generateAutomatonInput(seed);
      const trace = suffixAutomaton.run({ text, query });
      const stats = lastAux(trace, 'automaton');
      expect(String(stats.verdict), `seed ${String(seed)}: ${text} / ${query}`).toBe('accepted');
      expect(substringsOf(text).has(String(stats.rejects))).toBe(false);
      // A text where no class ever splits shows none of the one subtle step in the construction.
      const said = trace.events.map((e) => e.message ?? '').join(' ');
      expect(said, `seed ${String(seed)}: ${text}`).toContain('the class splits');
    }
  });

  it('rejects a string the text does not contain', () => {
    const stats = lastAux(suffixAutomaton.run({ text: 'banana', query: 'nb' }), 'automaton');
    expect(String(stats.verdict)).toBe('rejected');
    expect(Number(stats.states)).toBe(10);
    expect(Number(stats.substrings)).toBe(substringsOf('banana').size);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of FIVE) {
      const input = generateAutomatonInput(seed);
      const a = suffixAutomaton.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(suffixAutomaton.run(input).events));
      expectValidLineReferences(suffixAutomaton, a);
    }
    for (const text of ['', 'a', 'aa', 'abcabcab'])
      expectValidLineReferences(suffixAutomaton, suffixAutomaton.run({ text, query: 'ab' }));
  });
});

describe('Rope', () => {
  it('spells the rotated string, checked by reading the leaves of the drawn tree', () => {
    for (const seed of SEEDS) {
      const { text, at } = generateRopeInput(seed);
      const trace = rope.run({ text, at });
      const expected = text.slice(at) + text.slice(0, at);
      expect(
        String(lastAux(trace, 'rope').reads),
        `seed ${String(seed)}: ${text}@${String(at)}`,
      ).toBe(expected);
      const snapshot = lastTree(trace);
      expect(ropeReads(snapshot, snapshot.root)).toBe(expected);
    }
  });

  it('stores in every internal node the length of its left subtree, and nothing else', () => {
    // The weight is what makes the walk work, and a wrong one still reads back the right string.
    for (const seed of SEEDS) {
      const { text, at } = generateRopeInput(seed);
      const snapshot = lastTree(rope.run({ text, at }));
      for (const node of Object.values(snapshot.nodes)) {
        if (node.left === null && node.right === null) continue;
        expect(Number(node.value), `seed ${String(seed)}: node ${node.id}`).toBe(
          subtreeSize(snapshot, node.left),
        );
      }
    }
  });

  it('answers charAt by walking the weights, checked against the plain string', () => {
    for (const seed of SEEDS) {
      const { text, at } = generateRopeInput(seed);
      const reported = String(lastAux(rope.run({ text, at }), 'rope')['char at']);
      expect(reported, `seed ${String(seed)}: ${text}@${String(at)}`).toBe(
        `${String(at)} = ${text[at] ?? ''}`,
      );
    }
  });

  it('copies one piece, not one string — the reason for the whole structure', () => {
    // Split and concatenate leave the same characters in the same order however they are
    // implemented; a rope that rebuilt the text on every join would answer everything correctly
    // and be worthless. Only the copy count separates the two.
    for (const seed of SEEDS) {
      const { text, at } = generateRopeInput(seed);
      const pieces = ropePieces(text);
      const starts = pieceStarts(pieces);
      let inside = 0;
      for (let k = 0; k < pieces.length; k++) if ((starts[k] ?? 0) < at) inside = k;
      const stats = lastAux(rope.run({ text, at }), 'rope');
      expect(Number(stats.copied), `seed ${String(seed)}: ${text}@${String(at)}`).toBe(
        (pieces[inside] ?? '').length,
      );
      expect(Number(stats['flat copy'])).toBe(text.length);
      expect(Number(stats.copied)).toBeLessThan(text.length);
      expect(Number(stats.copied)).toBeLessThanOrEqual(3);
      // The rope should also not have quietly rebuilt itself: the node count stays near the
      // number of pieces rather than the number of characters.
      expect(Number(stats.nodes)).toBeLessThan(text.length);
    }
  });

  it('splits inside a leaf on every seed, which is the only case that copies anything', () => {
    for (const seed of SEEDS) {
      const { text, at } = generateRopeInput(seed);
      expect(interestingSplits(text), `seed ${String(seed)}: ${text}`).toContain(at);
      expect(pieceStarts(ropePieces(text))).not.toContain(at);
      expect(ropePieces(text).length).toBeGreaterThanOrEqual(3);
    }
  });

  it('copies nothing when the cut lands on a leaf boundary, and still splits there', () => {
    // The seeded inputs deliberately never land on a boundary, so the comparisons that decide
    // which way to walk are only ever asked a strict question. These are the cases where the
    // index equals a subtree's weight exactly, which is where an off-by-one hides.
    for (const [at, reads, char] of [
      [3, 'ingtreesstr', 'i'],
      [6, 'treesstring', 't'],
      [9, 'esstringtre', 'e'],
    ] as const) {
      const stats = lastAux(rope.run({ text: 'stringtrees', at }), 'rope');
      expect(Number(stats.copied), `at ${String(at)}`).toBe(0);
      expect(String(stats.reads), `at ${String(at)}`).toBe(reads);
      expect(String(stats['char at']), `at ${String(at)}`).toBe(`${String(at)} = ${char}`);
    }
    // And one index either side of a boundary, so a walk that drifts by one is seen.
    for (const at of [1, 2, 4, 5, 7, 8, 10]) {
      const stats = lastAux(rope.run({ text: 'stringtrees', at }), 'rope');
      expect(String(stats['char at']), `at ${String(at)}`).toBe(
        `${String(at)} = ${'stringtrees'[at] ?? ''}`,
      );
      expect(String(stats.reads), `at ${String(at)}`).toBe(
        'stringtrees'.slice(at) + 'stringtrees'.slice(0, at),
      );
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of FIVE) {
      const input = generateRopeInput(seed);
      const a = rope.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(rope.run(input).events));
      expectValidLineReferences(rope, a);
    }
    for (const [text, at] of [
      ['', 1],
      ['ab', 1],
      ['abcdefgh', 1],
      ['abcdefgh', 7],
    ] as const)
      expectValidLineReferences(rope, rope.run({ text, at }));
  });
});
