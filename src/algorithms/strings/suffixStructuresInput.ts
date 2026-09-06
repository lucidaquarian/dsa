import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';
import {
  buildSuffixAutomaton,
  distinctFromAutomaton,
  type SuffixAutomaton,
} from './suffixAutomatonShared';
import { suffixStructures, TERMINAL, type SuffixTreeNode } from './suffixTreeShared';

/**
 * Eight characters is the ceiling for anything that draws a suffix trie: the trie holds one node
 * per distinct substring, so it grows as the square of the text and nine characters already puts
 * forty circles on the canvas.
 */
export const MAX_TREE_TEXT = 8;
export const MAX_QUERY = 4;

export interface SuffixTextInput {
  text: string;
  query: string;
}

export interface RopeInput {
  text: string;
  at: number;
}

/** Lower-case letters only: the terminal has to occur nowhere else in the text. */
export function cleanText(raw: string, limit = MAX_TREE_TEXT): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .slice(0, limit);
}

export function suffixTextSchema(text: string, query: string, queryLabel: string): InputSchema {
  return {
    fields: [
      { kind: 'string', key: 'text', label: 'Text', maxLength: MAX_TREE_TEXT, default: text },
      { kind: 'string', key: 'query', label: queryLabel, maxLength: MAX_QUERY, default: query },
    ],
  };
}

/** Every substring of `text`, found by taking every slice. The reference the pages are held to. */
export function allSubstrings(text: string): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < text.length; i++)
    for (let j = i + 1; j <= text.length; j++) out.add(text.slice(i, j));
  return out;
}

/** Every start position of `needle` in `hay`, overlaps included. */
export function occurrences(hay: string, needle: string): number[] {
  const out: number[] = [];
  if (needle.length === 0) return out;
  for (let i = 0; i + needle.length <= hay.length; i++)
    if (hay.slice(i, i + needle.length) === needle) out.push(i);
  return out;
}

/**
 * Strings whose walk down the suffix tree stops strictly inside an edge label and still has at
 * least two occurrences. That case is the whole difference between a suffix tree and a dictionary
 * trie — one accepts a query that ends mid-edge, the other must reject it — so the page is worth
 * little on a text where it never comes up.
 */
export function midLabelQueries(text: string): string[] {
  const { tree } = suffixStructures(text + TERMINAL);
  const out: string[] = [];
  for (const node of tree.values()) {
    if (node.path === '' || node.label.length < 2 || node.children.size === 0) continue;
    const parent = node.path.slice(0, node.path.length - node.label.length);
    for (let k = 1; k < node.label.length; k++) {
      const query = parent + node.label.slice(0, k);
      if (query.length <= MAX_QUERY && !query.includes(TERMINAL)) out.push(query);
    }
  }
  return [...new Set(out)].sort((a, b) => b.length - a.length || a.localeCompare(b));
}

/** Internal nodes of the suffix tree, the root excluded: the branch points compression keeps. */
function branchPoints(tree: ReadonlyMap<string, SuffixTreeNode>): number {
  return [...tree.values()].filter((n) => n.path !== '' && n.children.size > 0).length;
}

/**
 * A text is worth drawing when the compression has real work to do: two or more branch points
 * below the root, some edge carrying three characters or more, and at least six trie nodes
 * disappearing into labels. A text failing any of those draws a tree the same size as the trie,
 * which is the one picture that shows nothing.
 */
export function suitableForSuffixTree(text: string): boolean {
  if (text.length < 5) return false;
  const { trie, tree } = suffixStructures(text + TERMINAL);
  const longest = Math.max(0, ...[...tree.values()].map((n) => n.label.length));
  return (
    branchPoints(tree) >= 2 &&
    longest >= 3 &&
    trie.size - tree.size >= 6 &&
    // Above thirty circles the trie stops being a picture and becomes a smudge, and every node
    // is a playback step as well.
    trie.size <= 30 &&
    midLabelQueries(text).some((q) => q.length >= 2)
  );
}

const TREE_TEXTS = ['banana', 'abaaba', 'mississ', 'abcabc', 'aabbab', 'abaabb', 'abbaab'];

export function generateSuffixTreeInput(seed: number): SuffixTextInput {
  const rng = createRng(seed);
  const alphabet = 'abc';
  const candidates: string[] = [];
  if (rng.next() < 0.5) {
    const pick = TREE_TEXTS[rng.int(0, TREE_TEXTS.length - 1)] ?? 'banana';
    candidates.push(pick);
  }
  for (let attempt = 0; attempt < 200; attempt++) {
    const length = rng.int(5, MAX_TREE_TEXT);
    candidates.push(
      Array.from({ length }, () => alphabet[rng.int(0, 2)] ?? 'a').join(''),
      TREE_TEXTS[rng.int(0, TREE_TEXTS.length - 1)] ?? 'banana',
    );
  }
  const text = candidates.find(suitableForSuffixTree) ?? 'banana';
  // A single character stops inside a label too, but it stops one step from the root and shows
  // none of the walk; the longer queries are the ones worth asking.
  const queries = midLabelQueries(text).filter((q) => q.length >= 2);
  return { text, query: queries[rng.int(0, queries.length - 1)] ?? queries[0] ?? text.slice(0, 2) };
}

/**
 * A text is worth drawing when building the automaton has to split a state at least once. Without
 * a split the construction is a chain of new states and the one subtle step never happens.
 */
export function suitableForAutomaton(text: string): boolean {
  if (text.length < 5) return false;
  const automaton: SuffixAutomaton = buildSuffixAutomaton(text);
  return (
    automaton.clones.length >= 1 &&
    automaton.states.length >= 6 &&
    distinctFromAutomaton(automaton) > automaton.states.length
  );
}

const AUTOMATON_TEXTS = ['banana', 'abcbc', 'aabab', 'abbab', 'aabbab', 'abcbab', 'abaabb'];

export function generateAutomatonInput(seed: number): SuffixTextInput {
  const rng = createRng(seed);
  const alphabet = 'abc';
  const candidates: string[] = [];
  if (rng.next() < 0.5) {
    candidates.push(AUTOMATON_TEXTS[rng.int(0, AUTOMATON_TEXTS.length - 1)] ?? 'banana');
  }
  for (let attempt = 0; attempt < 200; attempt++) {
    const length = rng.int(5, MAX_TREE_TEXT);
    candidates.push(
      Array.from({ length }, () => alphabet[rng.int(0, 2)] ?? 'a').join(''),
      AUTOMATON_TEXTS[rng.int(0, AUTOMATON_TEXTS.length - 1)] ?? 'banana',
    );
  }
  const text = candidates.find(suitableForAutomaton) ?? 'banana';
  // A query that really occurs more than once: the automaton's answer is then a set of end
  // positions rather than a single hit, which is what the suffix links organise.
  const repeated = [...allSubstrings(text)]
    .filter((s) => s.length >= 2 && s.length <= MAX_QUERY && occurrences(text, s).length >= 2)
    .sort((a, b) => b.length - a.length || a.localeCompare(b));
  return {
    text,
    query: repeated[rng.int(0, Math.max(0, repeated.length - 1))] ?? text.slice(0, 2),
  };
}

/** Longest rope text: five pieces of two or three characters is all a small tree can label. */
export const MAX_ROPE_TEXT = 14;
export const ROPE_PIECE = 3;

export function ropeSchema(text: string, at: number): InputSchema {
  return {
    fields: [
      { kind: 'string', key: 'text', label: 'Text', maxLength: MAX_ROPE_TEXT, default: text },
      {
        kind: 'int',
        key: 'at',
        label: 'Split before position',
        range: [1, MAX_ROPE_TEXT - 1],
        default: at,
      },
    ],
  };
}

/**
 * Chops the text into leaves of three characters, folding a leftover single character into the
 * piece before it so no leaf holds one character on its own.
 */
export function ropePieces(text: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += ROPE_PIECE) out.push(text.slice(i, i + ROPE_PIECE));
  const last = out[out.length - 1];
  if (out.length > 1 && last?.length === 1) {
    out.splice(out.length - 2, 2, (out[out.length - 2] ?? '') + last);
  }
  return out;
}

/** Where each piece starts, which is what decides whether a split falls inside one. */
export function pieceStarts(pieces: readonly string[]): number[] {
  const starts: number[] = [];
  let at = 0;
  for (const piece of pieces) {
    starts.push(at);
    at += piece.length;
  }
  return starts;
}

/**
 * A split lands strictly inside a leaf. On a boundary the rope copies nothing at all and the one
 * expensive step — cutting a piece in two — never happens, so the page would claim a saving it
 * had not demonstrated.
 */
export function splitsInsideALeaf(text: string, at: number): boolean {
  if (at <= 0 || at >= text.length) return false;
  const pieces = ropePieces(text);
  return pieces.length >= 3 && !pieceStarts(pieces).includes(at);
}

/**
 * Positions inside a leaf that is neither the first nor the last, so both halves of the split
 * keep a whole leaf of their own and the rebuild has something to rebuild.
 */
export function interestingSplits(text: string): number[] {
  const pieces = ropePieces(text);
  const starts = pieceStarts(pieces);
  const out: number[] = [];
  for (let piece = 1; piece + 1 < pieces.length; piece++) {
    const start = starts[piece] ?? 0;
    for (let k = 1; k < (pieces[piece] ?? '').length; k++) out.push(start + k);
  }
  return out.filter((at) => splitsInsideALeaf(text, at));
}

const ROPE_TEXTS = [
  'ropesarefast',
  'concatenate',
  'stringtrees',
  'immutablebit',
  'editinplace',
  'textbuffers',
  'cutandpaste',
  'balancedrope',
];

export function generateRopeInput(seed: number): RopeInput {
  const rng = createRng(seed);
  const text = (ROPE_TEXTS[rng.int(0, ROPE_TEXTS.length - 1)] ?? 'ropesarefast').slice(
    0,
    MAX_ROPE_TEXT,
  );
  const inside = interestingSplits(text);
  return { text, at: inside[rng.int(0, Math.max(0, inside.length - 1))] ?? 1 };
}
