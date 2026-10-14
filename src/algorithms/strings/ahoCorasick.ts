import { plural } from '@/engine/describe';
import { createArraySnapshot } from '@/engine/reducers/array';
import { createGraphSnapshot } from '@/engine/reducers/graph';
import { defineAlgorithm } from '@/engine/registry';
import { codePoints, CompositeTracer } from '@/engine/tracer';
import type { EventMap, PanelEvent } from '@/engine/trace';
import {
  ahoSchema,
  cleanPatterns,
  generateAhoInput,
  MAX_AHO_TEXT,
  type AhoInput,
} from './ahoInput';

const source = `function ahoCorasick(text: string, patterns: string[]): Match[] {
  const root = node();
  for (const p of patterns) {
    let cur = root;
    for (const c of p) cur = cur.next[c] ??= node();   // one branch per pattern
    cur.out.push(p);
  }
  const queue = [];
  for (const c in root.next) { root.next[c].fail = root; queue.push(root.next[c]); }
  while (queue.length) {
    const n = queue.shift();
    for (const c in n.next) {
      let f = n.fail;
      while (f !== root && !f.next[c]) f = f.fail;     // follow the parent's failure chain
      n.next[c].fail = f.next[c] ?? root;
      n.next[c].out.push(...n.next[c].fail.out);       // inherit the shorter matches
      queue.push(n.next[c]);
    }
  }
  let cur = root, found = [];
  for (let i = 0; i < text.length; i++) {
    while (cur !== root && !cur.next[text[i]]) cur = cur.fail;
    cur = cur.next[text[i]] ?? root;
    for (const p of cur.out) found.push({ end: i, pattern: p });
  }
  return found;
}
`;

const TRIE = 'trie';
const TXT = 'text';
const trie = (event: EventMap['graph']): PanelEvent => ({ name: TRIE, kind: 'graph', event });
const txt = (event: EventMap['array']): PanelEvent => ({ name: TXT, kind: 'array', event });

const ROOT = 'n';
const nodeId = (path: string): string => ROOT + path;
const gotoEdge = (path: string, c: string): string => `g:${path}>${c}`;
const failEdge = (path: string): string => `f:${path}`;

interface TrieNode {
  path: string;
  depth: number;
  children: Map<string, string>;
  ends: string[];
}

/** The trie as plain data, so the layout can be worked out before anything is drawn. */
export function buildTrie(patterns: readonly string[]): Map<string, TrieNode> {
  const nodes = new Map<string, TrieNode>([
    ['', { path: '', depth: 0, children: new Map(), ends: [] }],
  ]);
  for (const pattern of patterns) {
    let path = '';
    for (const c of pattern) {
      const next = path + c;
      if (!nodes.has(next))
        nodes.set(next, { path: next, depth: next.length, children: new Map(), ends: [] });
      nodes.get(path)?.children.set(c, next);
      path = next;
    }
    nodes.get(path)?.ends.push(pattern);
  }
  return nodes;
}

/**
 * Failure links and output sets, in breadth-first order. A node's failure target is the longest
 * proper suffix of its path that is also a path in the trie, which is found by following the
 * parent's own failure chain until a step on the same character exists.
 */
export function buildFailures(nodes: Map<string, TrieNode>): {
  fail: Map<string, string>;
  out: Map<string, string[]>;
  order: string[];
} {
  const fail = new Map<string, string>();
  const out = new Map<string, string[]>([['', []]]);
  const queue: string[] = [];
  const order: string[] = [];
  for (const child of nodes.get('')?.children.values() ?? []) {
    fail.set(child, '');
    out.set(child, [...(nodes.get(child)?.ends ?? [])]);
    queue.push(child);
    order.push(child);
  }
  while (queue.length > 0) {
    const path = queue.shift() ?? '';
    for (const [c, child] of nodes.get(path)?.children ?? []) {
      let f = fail.get(path) ?? '';
      while (f !== '' && !nodes.get(f)?.children.has(c)) f = fail.get(f) ?? '';
      const target = nodes.get(f)?.children.get(c) ?? '';
      fail.set(child, target);
      // A node reports its own patterns and everything its failure target reports, which is how a
      // pattern ending inside another one still gets found.
      out.set(child, [...(nodes.get(child)?.ends ?? []), ...(out.get(target) ?? [])]);
      queue.push(child);
      order.push(child);
    }
  }
  return { fail, out, order };
}

/**
 * Leaves take evenly spaced columns in the order they are reached and parents sit above the mean
 * of their children, which keeps the branches from crossing. Every node gets a position, so the
 * renderer draws the trie as a tree rather than running a force layout over it.
 */
function layoutTrie(nodes: Map<string, TrieNode>): Map<string, { x: number; y: number }> {
  const ordered = [...nodes.values()].sort(
    (a, b) => b.depth - a.depth || a.path.localeCompare(b.path),
  );
  const columns = new Map<string, number>();
  let nextColumn = 0;
  const leaves = ordered.filter((n) => n.children.size === 0).length;
  for (const node of ordered) {
    if (node.children.size === 0) {
      columns.set(node.path, nextColumn++);
      continue;
    }
    const kids = [...node.children.values()];
    const total = kids.reduce((sum, path) => sum + (columns.get(path) ?? 0), 0);
    columns.set(node.path, total / kids.length);
  }
  const deepest = Math.max(...[...nodes.values()].map((n) => n.depth));
  const out = new Map<string, { x: number; y: number }>();
  for (const node of nodes.values()) {
    const column = columns.get(node.path) ?? 0;
    out.set(node.path, {
      x: leaves <= 1 ? 0.5 : 0.08 + (column / (leaves - 1)) * 0.84,
      y: deepest === 0 ? 0.5 : 0.12 + (node.depth / deepest) * 0.76,
    });
  }
  return out;
}

export const ahoCorasick = defineAlgorithm({
  id: 'aho-corasick',
  name: 'Aho-Corasick',
  category: 'string',
  structure: 'composite',
  complexity: {
    time: { best: 'O(n + m + z)', average: 'O(n + m + z)', worst: 'O(n + m + z)' },
    space: 'O(m)',
  },
  tags: ['pattern-matching', 'trie', 'failure-links', 'multiple-patterns'],
  source: { ts: source },
  inputSchema: ahoSchema('ushers', 'he,she,his,hers'),
  generateInput: generateAhoInput,
  run(input: AhoInput) {
    const text = Array.from(input.text).slice(0, MAX_AHO_TEXT);
    /** A pattern's width in the same unit as the text and the trie: drawn cells, not UTF-16. */
    const cpLength = (value: string): number => Array.from(value).length;
    const patterns = cleanPatterns(input.patterns);
    const nodes = buildTrie(patterns);
    const positions = layoutTrie(nodes);

    const t = CompositeTracer.of(
      [
        {
          name: TRIE,
          kind: 'graph',
          title: 'Trie of the patterns, with failure links',
          state: createGraphSnapshot({
            directed: true,
            weighted: false,
            nodes: [{ id: ROOT, label: '.', pos: positions.get('') ?? { x: 0.5, y: 0.12 } }],
            edges: [],
          }),
        },
        {
          name: TXT,
          kind: 'array',
          title: 'Text',
          state: createArraySnapshot(codePoints(text.join('')), { mode: 'chars' }),
        },
      ],
      { weights: [3, 1], direction: 'column' },
    );

    if (patterns.length === 0 || text.length === 0) {
      t.line(2)
        .say('With no patterns or no text there is nothing to search for.')
        .auxiliary('search', 'map', { matches: 'none' });
      return t.finish();
    }

    t.line(2)
      .say(
        `Searching for ${plural(patterns.length, 'pattern')} at once. Running a single-pattern ` +
          'search once per pattern would read the text once per pattern; this reads it once in ' +
          'total, by building every pattern into one trie and walking that trie along the text.',
      )
      // Emitted, not merely armed: the first node inserted arms its own step, so this opening
      // was discarded unread — and so were the two below it, each at the head of a phase.
      .note('one pass for every pattern');

    // Phase one: the trie, one branch per pattern, shared wherever the spellings agree.
    const drawn = new Set<string>(['']);
    const terminal: string[] = [];
    for (const pattern of patterns) {
      let path = '';
      for (const c of pattern) {
        const next = path + c;
        if (!drawn.has(next)) {
          drawn.add(next);
          t.line(5)
            .say(
              `Inserting "${pattern}": there is no step for '${c}' after "${path}", so it becomes ` +
                'a new node.',
            )
            .panels(
              trie({
                type: 'addNode',
                id: nodeId(next),
                label: c,
                pos: positions.get(next) ?? null,
              }),
            );
          t.panels(
            trie({ type: 'addEdge', id: gotoEdge(path, c), from: nodeId(path), to: nodeId(next) }),
          );
        } else {
          t.line(5)
            .say(
              `Inserting "${pattern}": the step for '${c}' after "${path}" already exists, so ` +
                'these two patterns share this much of their spelling and the branch is reused. ' +
                'That sharing is why the trie is the size of the patterns rather than their sum.',
            )
            .panels(trie({ type: 'highlightEdge', ids: [gotoEdge(path, c)], style: 'compare' }));
        }
        path = next;
      }
      terminal.push(nodeId(path));
      t.line(6)
        .say(`"${pattern}" ends here, so this node is marked with it.`)
        .panels(
          trie({ type: 'setNodeMeta', id: nodeId(path), key: 'ends', value: pattern }),
          // Highlights replace per style, so every terminal found so far has to be re-sent.
          trie({ type: 'highlightNode', ids: [...terminal], style: 'found' }),
        );
    }

    // Phase two: failure links, breadth-first, so a node's target is settled before its children.
    const { fail, out, order } = buildFailures(nodes);
    t.line(8)
      .say(
        'A failure link answers the question the walk asks on a mismatch: given that the last ' +
          'few characters spelled out this node, and the next character does not continue it, ' +
          'what is the longest suffix of what we have that is still a live prefix of some ' +
          'pattern? Links that point back at the root are the default and are left undrawn.',
      )
      .note('what a failure link is for');

    const failEdges: string[] = [];
    for (const path of order) {
      const target = fail.get(path) ?? '';
      const inherited = (out.get(path) ?? []).filter(
        (p) => !(nodes.get(path)?.ends ?? []).includes(p),
      );
      if (target === '') {
        // Only the root's own children are settled by the seeding loop on displayed line 9; a
        // deeper node reaches the root through the `?? root` fallback in the BFS body instead.
        const seeded = nodes.get(path)?.depth === 1;
        t.line(seeded ? 9 : 15)
          .say(
            `"${path}" has no proper suffix that is a prefix of any pattern, so its failure link ` +
              'goes back to the root — start again from nothing.' +
              (seeded
                ? ''
                : ' The failure chain above it was followed to the end and no step on this ' +
                  'character was found along it.'),
          )
          .panels(trie({ type: 'highlightNode', ids: [nodeId(path)], style: 'visited' }));
        continue;
      }
      t.line(15)
        .say(
          `"${path}" falls back to "${target}": that is the longest suffix of "${path}" which is ` +
            `also the start of a pattern.${
              inherited.length === 0
                ? ''
                : ` It also inherits ${inherited.map((p) => `"${p}"`).join(', ')} from there — a ` +
                  'pattern that ends inside this one, which would otherwise be missed.'
            }`,
        )
        .panels(
          trie({ type: 'addEdge', id: failEdge(path), from: nodeId(path), to: nodeId(target) }),
        );
      failEdges.push(failEdge(path));
      t.panels(trie({ type: 'highlightEdge', ids: [...failEdges], style: 'path' }));
    }

    // Phase three: one walk along the text.
    let current = '';
    let fallbacks = 0;
    const matches: { end: number; pattern: string }[] = [];
    const matched: number[] = [];

    t.line(20)
      .say(
        'Now one pass along the text. The trie holds the position: each character either steps ' +
          'deeper, or falls back along a failure link until a step exists. The text pointer ' +
          'never goes backwards.',
      )
      .note('one pass along the text');

    for (let i = 0; i < text.length; i++) {
      const c = text[i] ?? '';
      t.line(21)
        .say(`Reading '${c}' at ${String(i)}.`)
        .panels(
          txt({ type: 'pointer', name: 'i', index: i }),
          txt({ type: 'compare', indices: [i, i] }),
        );

      while (current !== '' && !nodes.get(current)?.children.has(c)) {
        const target = fail.get(current) ?? '';
        fallbacks++;
        t.line(22)
          .say(
            `No step for '${c}' from "${current}", so follow its failure link to ` +
              `"${target === '' ? 'the root' : target}" and try again. The text position does not ` +
              'move — this is why the whole scan stays linear.',
          )
          .panels(trie({ type: 'highlightNode', ids: [nodeId(target)], style: 'compare' }));
        current = target;
      }

      const next = nodes.get(current)?.children.get(c);
      current = next ?? '';
      t.line(23)
        .say(
          next === undefined
            ? `The root has no step for '${c}' either, so nothing here can start a pattern: stay ` +
                'at the root.'
            : `Step to "${current}".`,
        )
        .panels(trie({ type: 'highlightNode', ids: [nodeId(current)], style: 'active' }));

      const found = out.get(current) ?? [];
      for (const pattern of found) {
        matches.push({ end: i, pattern });
        // The pattern is measured in code points, like the text and like the trie: `i` counts
        // entries of `Array.from(input.text)` and the trie branches on `for (const c of
        // pattern)`, so `pattern.length` — UTF-16 units — was the one quantity here in a
        // different unit. One astral character is two units for a single drawn cell, so a match
        // ending at cell 0 pushed index -1 and the array reducer refused it outright.
        const width = cpLength(pattern);
        for (let k = 0; k < width; k++) matched.push(i - width + 1 + k);
      }
      if (found.length > 0) {
        t.line(24)
          .say(
            `This node reports ${found.map((p) => `"${p}"`).join(', ')}, ending at ` +
              `${String(i)}.${
                found.length > 1
                  ? ' Both are reported at once, which is what the inherited output set is for.'
                  : ''
              }`,
          )
          .panels(txt({ type: 'highlight', indices: [...new Set(matched)], style: 'found' }));
      }
    }

    t.line(26)
      .say(
        matches.length === 0
          ? `None of the ${plural(patterns.length, 'pattern')} occurs in the text. It still took ` +
              'only one pass: the trie was walked alongside the text and never restarted.'
          : `${plural(matches.length, 'match', 'matches')} in one pass: ` +
              `${matches.map((m) => `"${m.pattern}" ending at ${String(m.end)}`).join(', ')}. The ` +
              `text was read once, ${plural(text.length, 'character')} in all, with ` +
              `${plural(fallbacks, 'fallback')} along failure links — and a fallback never moves ` +
              'the text pointer, so the total work is the length of the text plus the size of the ' +
              'trie plus the number of matches.',
      )
      .panels(txt({ type: 'pointer', name: 'i', index: null }));
    t.auxiliary('search', 'map', {
      patterns: patterns.join(', '),
      'trie nodes': nodes.size,
      matches:
        matches.length === 0
          ? 'none'
          : matches.map((m) => `${m.pattern}@${String(m.end - cpLength(m.pattern) + 1)}`).join(' '),
      'characters read': text.length,
      'failure fallbacks': fallbacks,
    });
    return t.finish();
  },
});
