import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import {
  cleanText,
  generateSuffixTreeInput,
  MAX_QUERY,
  suffixTextSchema,
  type SuffixTextInput,
} from './suffixStructuresInput';
import {
  leavesUnder,
  suffixLinks,
  suffixStructures,
  TERMINAL,
  type SuffixTreeNode,
} from './suffixTreeShared';

const source = `function suffixTrie(s: string): Node {       // s ends in a terminal character
  const root = node();
  for (let i = 0; i < s.length; i++) {
    let at = root;
    for (const c of s.slice(i)) at = at.next[c] ??= node();  // a node per substring
    at.suffix = i;                             // this leaf spells the suffix from i
  }
  return root;
}

function compress(node) {                      // the trie becomes the suffix tree
  for (const [c, child] of node.next) {
    let label = c, end = child;
    while (end.next.size === 1) {              // one way on: the node decides nothing
      const [d, only] = [...end.next][0];
      label += d; end = only;
    }
    node.edges.set(label, compress(end));      // the whole run rides on one edge
  }
  return node;
}

function linkUp(tree) {                        // suffix links, Ukkonen's shortcut
  for (const v of tree.internal())
    v.link = tree.node(v.path.slice(1));       // drop the first character of the path
}

function contains(tree, q) {                   // is q a substring of s?
  let at = tree.root, rest = q;
  while (rest.length > 0) {
    const e = at.edgeStartingWith(rest[0]);
    if (!e) return null;                       // nothing starts with this character
    const k = Math.min(e.label.length, rest.length);
    if (e.label.slice(0, k) !== rest.slice(0, k)) return null;
    if (rest.length <= e.label.length) return e;   // stopping mid-label is still a hit
    rest = rest.slice(e.label.length);
    at = e.to;
  }
  return at;
}
`;

const ROOT_LABEL = '.';
const nodeId = (path: string): string => `n${path}`;
const edgeId = (from: string, to: string): string => `e:${from}>${to}`;
const linkId = (from: string): string => `l:${from}`;

/**
 * A graph node is a 32px circle in a 12px monospace face, so about four characters fit inside it.
 * Longer edge labels keep their first two characters and their last — the last is the one that
 * says whether the edge ends at a leaf — with the full label spelt out in the narration.
 */
export function drawnLabel(label: string): string {
  return label.length <= 4 ? label : `${label.slice(0, 2)}…${label.slice(-1)}`;
}

/** Children in label order, which is the order the drawing and the walks use. */
function childrenOf(tree: ReadonlyMap<string, SuffixTreeNode>, path: string): string[] {
  const node = tree.get(path);
  if (!node) return [];
  return [...node.children.keys()].sort().map((c) => node.children.get(c) ?? '');
}

/**
 * Leaves take evenly spaced columns left to right and a parent sits above the middle of its
 * children, so no branch crosses another. Every node gets a position, which is what stops the
 * renderer running a force layout over a tree whose shape is already known.
 */
function layoutTree(tree: ReadonlyMap<string, SuffixTreeNode>): Map<string, XY> {
  const columns = new Map<string, number>();
  let nextColumn = 0;
  const assign = (path: string): number => {
    const kids = childrenOf(tree, path);
    if (kids.length === 0) {
      const column = nextColumn++;
      columns.set(path, column);
      return column;
    }
    const spread = kids.map(assign);
    const column = (Math.min(...spread) + Math.max(...spread)) / 2;
    columns.set(path, column);
    return column;
  };
  assign('');
  const leaves = Math.max(1, nextColumn);
  const deepest = Math.max(...[...tree.values()].map((n) => n.depth));
  const out = new Map<string, XY>();
  for (const node of tree.values()) {
    const column = columns.get(node.path) ?? 0;
    out.set(node.path, {
      x: leaves <= 1 ? 0.5 : 0.08 + (column / (leaves - 1)) * 0.84,
      y: deepest === 0 ? 0.5 : 0.1 + (node.depth / deepest) * 0.8,
    });
  }
  return out;
}

interface XY {
  x: number;
  y: number;
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

const where = (path: string): string => (path === '' ? 'the root' : `"${path}"`);

/** How the walk down the tree ended, which is the whole difference from a dictionary lookup. */
type Landing =
  | { kind: 'node'; path: string }
  | { kind: 'inside'; path: string; used: number }
  | { kind: 'miss'; at: string; why: string };

export const suffixTree = defineAlgorithm({
  id: 'suffix-tree',
  name: 'Suffix trie and suffix tree',
  category: 'string',
  structure: 'graph',
  complexity: {
    time: { best: 'O(n²)', average: 'O(n²)', worst: 'O(n²)' },
    space: 'O(n) tree, O(n²) trie',
  },
  tags: ['suffix-tree', 'suffix-trie', 'compression', 'substring', 'suffix-links'],
  source: { ts: source },
  inputSchema: suffixTextSchema('banana', 'an', 'Substring to look for'),
  generateInput: generateSuffixTreeInput,
  run(input: SuffixTextInput) {
    const raw = cleanText(input.text);
    const text = raw + TERMINAL;
    const query = cleanText(input.query, MAX_QUERY);
    const { trie, tree } = suffixStructures(text);
    const positions = layoutTree(tree);
    const links = suffixLinks(tree);

    const t = GraphTracer.fromSpec({
      directed: true,
      weighted: false,
      nodes: [{ id: nodeId(''), label: ROOT_LABEL, pos: positions.get('') ?? { x: 0.5, y: 0.1 } }],
      edges: [],
    });

    const result: Record<string, string | number> = {};
    if (raw.length === 0) {
      t.line(2)
        .say(
          'An empty text has one suffix, the terminal on its own, so the tree is a root and a ' +
            'single leaf and there is nothing to compress.',
        )
        .auxiliary('sizes', 'map', { 'trie nodes': trie.size, 'tree nodes': tree.size });
      return t.finish();
    }

    const leafCount = [...tree.values()].filter((n) => n.children.size === 0).length;
    const branchCount = [...tree.values()].filter(
      (n) => n.path !== '' && n.children.size > 0,
    ).length;

    t.line(1)
      .say(
        `The text is "${raw}" with a terminal appended, so it reads "${text}". The terminal ` +
          'occurs nowhere else, which means no suffix is a prefix of another and every suffix ' +
          'ends on a leaf of its own rather than part way down somebody else’s path. ' +
          'Building the trie of all the suffixes comes first; compressing it into the suffix ' +
          'tree comes second.',
      )
      .auxiliary('sizes', 'map', { ...result });

    // The plain trie is drawn a run at a time, spaced along the edge the run is about to become,
    // and collapsed straight away. Drawing the whole trie first and then moving every survivor
    // would be the same picture twice; this way the saving is watched rather than asserted.
    const leaves: string[] = [];
    let collapsed = 0;

    const place = (from: string): void => {
      const parentPos = positions.get(from) ?? { x: 0.5, y: 0.1 };
      for (const to of childrenOf(tree, from)) {
        const node = tree.get(to);
        if (!node) continue;
        const childPos = positions.get(to) ?? parentPos;
        const label = node.label;
        const chain: string[] = [];
        for (let k = 1; k <= label.length; k++) chain.push(from + label.slice(0, k));

        if (label.length === 1) {
          t.line(12).say(
            `From ${where(from)} the character '${label}' leads somewhere that ` +
              `${node.children.size === 0 ? 'ends a suffix' : 'branches'}, so this node stays as ` +
              'it is. Nothing to merge here.',
          );
          t.addNode(nodeId(to), drawnLabel(label), childPos);
          t.line(12).addEdge(edgeId(from, to), nodeId(from), nodeId(to));
        } else {
          for (const [k, step] of chain.entries()) {
            t.line(5).say(
              k === 0
                ? `Following '${label[0] ?? ''}' out of ${where(from)}. The trie gives this run ` +
                    `${plural(chain.length, 'separate node')}, one per character; watch how many ` +
                    'of them decide anything.'
                : `"${chain[k - 1] ?? ''}" has exactly one way on, so arriving there settles ` +
                    `nothing: the only move is to "${step}".`,
            );
            t.addNode(nodeId(step), step.slice(-1), {
              x: lerp(parentPos.x, childPos.x, (k + 1) / chain.length),
              y: lerp(parentPos.y, childPos.y, (k + 1) / chain.length),
            });
            t.line(5).addEdge(
              edgeId(chain[k - 1] ?? from, step),
              nodeId(chain[k - 1] ?? from),
              nodeId(step),
            );
          }
          t.line(14).say(
            `The run stops at "${to}", which ${
              node.children.size === 0
                ? `ends the suffix starting at ${node.suffix}`
                : `branches ${plural(node.children.size, 'way', 'ways')}`
            }.`,
          );
          t.highlightNode([...chain.map(nodeId)], 'compare');
          // Armed without a line of its own: the removals below arm line 18 anyway, and arming
          // it twice would have thrown this sentence away.
          t.say(
            `The ${plural(chain.length - 1, 'node')} before it carried no decision, so the ` +
              `whole run collapses into one edge labelled "${label}". Nothing about which ` +
              'strings the structure holds has changed; the spelling has moved off the nodes ' +
              'and onto the step between them.',
          );
          for (const step of chain) t.line(18).removeNode(nodeId(step));
          t.line(18).addNode(nodeId(to), drawnLabel(label), childPos);
          t.line(18).addEdge(edgeId(from, to), nodeId(from), nodeId(to));
          collapsed += chain.length - 1;
        }

        if (node.children.size === 0) {
          leaves.push(nodeId(to));
          t.line(6).say(
            `Reading the labels from the root spells "${to}", which is the suffix starting at ` +
              `position ${node.suffix}. Every leaf is one suffix, so the tree has exactly as ` +
              'many leaves as the text has characters.',
          );
          t.setNodeMeta(nodeId(to), 'i', node.suffix);
          // Highlights replace the whole group per style, so every marked leaf goes out again.
          t.line(6).highlightNode([...leaves], 'found');
        }
        place(to);
      }
    };
    place('');
    t.line(20).highlightNode([], 'compare');

    result['trie nodes'] = trie.size;
    result['tree nodes'] = tree.size;
    result.leaves = leafCount;
    t.line(20)
      .say(
        `That is the whole tree. The plain trie needed ${plural(trie.size, 'node')} — one per ` +
          `distinct substring of "${text}", plus the root — and ${String(collapsed)} of them ` +
          `decided nothing and disappeared into a label. What is left is ` +
          `${plural(tree.size, 'node')}: ${plural(leafCount, 'leaf', 'leaves')}, one per suffix, ` +
          `${plural(branchCount, 'branch point')} below the root, and the root. The trie grows ` +
          'as the square of the text because the number of distinct substrings does; the tree is ' +
          'bounded by twice the length, because a tree whose internal nodes all branch has fewer ' +
          'internal nodes than leaves.',
      )
      .auxiliary('sizes', 'map', { ...result });

    // Suffix links. They are free once the tree exists, and they are the reason Ukkonen's
    // construction is linear: the page builds the tree the slow way and says so.
    if (links.size > 0) {
      const drawn: string[] = [];
      t.line(23)
        .say(
          'One thing is missing, and it is the thing that makes the fast construction possible. ' +
            'For a branch point spelling xα there is always another branch point spelling α — ' +
            'the same string with its first character dropped — and the arrow between them is a ' +
            'suffix link.',
        )
        // Emitted, not merely armed: the first link drawn arms its own sentence, so this was
        // discarded unread.
        .note('what a suffix link is');
      for (const [from, to] of [...links].sort()) {
        drawn.push(linkId(from));
        t.line(25).say(
          `"${from}" drops its first character to give "${
            to === '' ? 'the empty string, which is the root' : to
          }", so a suffix link runs from one to the other.`,
        );
        t.addEdge(linkId(from), nodeId(from), nodeId(to));
        t.line(25).highlightEdge([...drawn], 'path');
      }
      t.line(23)
        .say(
          `Ukkonen's algorithm builds the tree left to right, one character at a time, and ` +
            'follows these links to move from one suffix to the next instead of walking down ' +
            'from the root each time; with a few more rules about when an edge splits, that ' +
            'makes the whole construction linear in the length of the text. This page did not ' +
            `do that. It built every suffix into a trie — ${plural(trie.size - 1, 'node')}, ` +
            'quadratic in the text — and then compressed it. The result is the same tree; the ' +
            'cost is not.',
        )
        // Emitted, not merely armed: nothing follows inside this block, so the page's own
        // admission of how it built the tree went unread.
        .note('the honest cost');
    }

    // The search. A suffix tree answers "is this a substring", and a query that ends part way
    // through a label is a hit — which is exactly the case a dictionary trie has to reject.
    t.line(28)
      .say(
        `Now the question the tree exists to answer: does "${raw}" contain "${query}"? The walk ` +
          'takes one whole label at a time, so it costs a step per branch point rather than a ' +
          'step per character.',
      )
      .auxiliary('query', 'map', { looking: query, at: 0 });

    const landing = ((): Landing => {
      const walked = [nodeId('')];
      let path = '';
      let rest = query;
      t.line(29).highlightNode([...walked], 'active');
      while (rest.length > 0) {
        const c = rest[0] ?? '';
        t.line(31).say(`At ${where(path)}, looking for an edge whose label starts with '${c}'.`);
        t.auxiliary('query', 'map', { looking: query, at: query.length - rest.length });
        const to = tree.get(path)?.children.get(c);
        if (to === undefined) {
          t.line(32).say(
            `No edge out of ${where(path)} starts with '${c}', so "${query}" occurs nowhere in ` +
              'the text and the walk stops.',
          );
          t.highlightNode([nodeId(path)], 'error');
          return { kind: 'miss', at: path, why: `no edge starts with '${c}'` };
        }
        const label = tree.get(to)?.label ?? '';
        const k = Math.min(label.length, rest.length);
        if (label.slice(0, k) !== rest.slice(0, k)) {
          let shared = 0;
          while (shared < k && label[shared] === rest[shared]) shared++;
          t.line(34).say(
            `The edge is labelled "${label}" and the query has "${rest}" left. They agree for ` +
              `${plural(shared, 'character')} and then part, so "${query}" is not in the text.`,
          );
          t.highlightNode([nodeId(path)], 'error');
          return { kind: 'miss', at: path, why: 'the label and the query part company' };
        }
        if (rest.length <= label.length) {
          walked.push(nodeId(to));
          t.line(35).say(
            rest.length === label.length
              ? `"${rest}" matches the label exactly, so the walk lands on the node spelling ` +
                  `"${to}" with nothing left to read.`
              : `The label is "${label}" and only "${rest}" is left, so the query runs out ` +
                  `${plural(label.length - rest.length, 'character')} short of the node below. ` +
                  'That is still a hit. A dictionary trie has to reject a query stopping ' +
                  'mid-label, because no node there carries an end-of-word mark; a suffix tree ' +
                  'is asked a weaker question — does this occur at all — and every position ' +
                  'along an edge is a real substring.',
          );
          t.highlightNode([...walked], 'active');
          return rest.length === label.length
            ? { kind: 'node', path: to }
            : { kind: 'inside', path: to, used: rest.length };
        }
        rest = rest.slice(label.length);
        path = to;
        walked.push(nodeId(path));
        t.line(36).say(
          `"${label}" matches the whole label, so the walk steps over ` +
            `${plural(label.length, 'character')} at once and lands on "${path}".`,
        );
        t.highlightNode([...walked], 'active');
      }
      return { kind: 'node', path: '' };
    })();

    const found = landing.kind !== 'miss';
    const arrival = found ? landing.path : '';
    const at = found ? leavesUnder(tree, arrival) : [];
    result.query = query.length === 0 ? '(empty)' : query;
    result['occurs at'] = at.length === 0 ? 'nowhere' : at.join(', ');

    if (found) {
      t.line(39).say(
        `"${query}" is a substring. Every leaf below where the walk stopped is one place it ` +
          `occurs: ${plural(at.length, 'occurrence')}` +
          `${at.length === 0 ? '' : `, starting at ${at.join(' and ')}`}. Counting them costs a ` +
          'walk of that subtree, not another pass over the text.',
      );
      // One green for the answer. The leaves were marked while they were being built; keeping
      // that mark here would put two greens on the same picture, one of them stale.
      t.highlightNode(
        at.map((start) => nodeId([...tree.values()].find((n) => n.suffix === start)?.path ?? '')),
        'found',
      );
    } else {
      t.line(39).highlightNode([], 'found');
      // Armed without a line of its own: the summary below arms line 39 anyway, and arming it
      // twice would have thrown this sentence away.
      t.say(
        `"${query}" is not a substring of "${raw}": ${landing.kind === 'miss' ? landing.why : ''}. ` +
          `The walk settled it in ${plural(query.length, 'character')} or fewer, without ` +
          'touching the text again.',
      );
    }
    t.line(39).auxiliary('query', 'map', { looking: query, at: query.length });
    t.line(39).auxiliary('sizes', 'map', { ...result });
    return t.finish();
  },
});
