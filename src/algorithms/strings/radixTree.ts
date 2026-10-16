import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { buildTrie, type TrieNode } from './trie';
import {
  cleanQuery,
  cleanWords,
  generateRadixInput,
  radixSchema,
  type RadixInput,
} from './trieInput';

const source = `function compress(node) {                     // one node per branch point
  for (const [c, child] of node.children) {
    let label = c, end = child;
    while (end.children.size === 1 && !end.isWord) {
      const [d, only] = [...end.children][0];   // a chain that decides nothing
      label += d; end = only;                   // needs no node of its own
    }
    node.edges.set(label, compress(end));       // one edge carries the whole run
  }
  return node;                                  // the word marks come along untouched
}

function find(node, query) {
  let rest = query;
  while (rest.length > 0) {
    const label = node.labelStartingWith(rest[0]);
    if (!label) return null;                    // no edge begins with this character
    if (!rest.startsWith(label)) return null;   // diverges, or stops inside the label
    rest = rest.slice(label.length);            // whole label matched: step over it
    node = node.edges.get(label);
  }
  return node;
}

const hasWord = (root, w) => {
  const node = find(root, w);
  return node !== null && node.isWord;
};
`;

const ROOT_LABEL = '.';
const nodeId = (path: string): string => `n${path}`;
const edgeId = (from: string, to: string): string => `e:${from}>${to}`;

export interface RadixNode {
  /** The whole string this node spells, root to here. */
  path: string;
  /** The run of characters on the edge coming in, which is what the node is drawn with. */
  label: string;
  /** Edges from the parent, keyed by the first character of the label. */
  children: Map<string, string>;
  depth: number;
  isWord: boolean;
}

/**
 * Collapses each maximal run of single-child nodes that marks no word into one edge. The result
 * keeps every word and every branch point, and nothing else: a node survives only when it ends a
 * word, splits two ways, or is the root.
 */
export function compressTrie(nodes: Map<string, TrieNode>): Map<string, RadixNode> {
  const out = new Map<string, RadixNode>([
    [
      '',
      {
        path: '',
        label: ROOT_LABEL,
        children: new Map(),
        depth: 0,
        isWord: nodes.get('')?.isWord ?? false,
      },
    ],
  ]);
  const walk = (from: string, depth: number): void => {
    const node = nodes.get(from);
    if (!node) return;
    for (const c of [...node.children.keys()].sort()) {
      let end = node.children.get(c) ?? '';
      let label = c;
      // Keep swallowing the next character while the node it leads to decides nothing: one
      // child to follow, and no word ending there to be lost.
      for (;;) {
        const here = nodes.get(end);
        if (!here || here.isWord || here.children.size !== 1) break;
        const only = [...here.children.keys()][0] ?? '';
        label += only;
        end = here.children.get(only) ?? '';
      }
      out.set(end, {
        path: end,
        label,
        children: new Map(),
        depth: depth + 1,
        isWord: nodes.get(end)?.isWord ?? false,
      });
      out.get(from)?.children.set(c, end);
      walk(end, depth + 1);
    }
  };
  walk('', 0);
  return out;
}

/** Children in label order, which is the order the drawing and the walks use. */
function childrenOf(radix: Map<string, RadixNode>, path: string): string[] {
  const node = radix.get(path);
  if (!node) return [];
  return [...node.children.keys()].sort().map((c) => node.children.get(c) ?? '');
}

/** Every word the compressed tree still stores, which must be the dictionary it was built from. */
export function storedWords(radix: Map<string, RadixNode>): string[] {
  return [...radix.values()]
    .filter((n) => n.isWord)
    .map((n) => n.path)
    .sort();
}

/** As for the plain trie, but the rows are tree depth rather than string length. */
function layoutRadix(radix: Map<string, RadixNode>): Map<string, { x: number; y: number }> {
  const columns = new Map<string, number>();
  let nextColumn = 0;
  const assign = (path: string): number => {
    const kids = childrenOf(radix, path);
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
  const deepest = Math.max(...[...radix.values()].map((n) => n.depth));
  const out = new Map<string, { x: number; y: number }>();
  for (const node of radix.values()) {
    const column = columns.get(node.path) ?? 0;
    out.set(node.path, {
      x: leaves <= 1 ? 0.5 : 0.08 + (column / (leaves - 1)) * 0.84,
      y: deepest === 0 ? 0.5 : 0.1 + (node.depth / deepest) * 0.8,
    });
  }
  return out;
}

const where = (path: string): string => (path === '' ? 'the root' : `"${path}"`);

export const radixTree = defineAlgorithm({
  id: 'radix-tree',
  name: 'Compressed trie (radix tree)',
  category: 'string',
  structure: 'graph',
  complexity: {
    time: { best: 'O(k)', average: 'O(k)', worst: 'O(k)' },
    space: 'O(total length of the words), in O(number of words) nodes',
  },
  tags: ['trie', 'radix-tree', 'patricia', 'compression'],
  source: { ts: source },
  inputSchema: radixSchema('water,wave,wax', 'wave', 'wat'),
  generateInput: generateRadixInput,
  run(input: RadixInput) {
    const words = cleanWords(input.words);
    const wordQuery = cleanQuery(input.word);
    const stubQuery = cleanQuery(input.stub);
    const plain = buildTrie(words);
    const radix = compressTrie(plain);
    const positions = layoutRadix(radix);

    const t = GraphTracer.fromSpec({
      directed: true,
      weighted: false,
      nodes: [{ id: nodeId(''), label: ROOT_LABEL, pos: positions.get('') ?? { x: 0.5, y: 0.1 } }],
      edges: [],
    });

    const result: Record<string, string | number> = {
      dictionary: words.length === 0 ? 'empty' : words.join(' '),
    };

    if (words.length === 0) {
      t.line(10)
        .say('With no words there is nothing to compress: the tree is only its root.')
        .auxiliary('result', 'map', { ...result });
      return t.finish();
    }

    result['trie nodes'] = plain.size;
    result['radix nodes'] = radix.size;
    result.saved = plain.size - radix.size;

    t.line(1)
      .say(
        `A plain trie of these ${plural(words.length, 'word')} needs ` +
          `${plural(plain.size, 'node')}, one per character of every distinct prefix. Most of ` +
          'those nodes decide nothing: they have exactly one child and end no word, so arriving ' +
          'at one leaves no choice to make. Compression removes exactly those, and the ' +
          `${plural(radix.size, 'node')} left are the branch points, the word ends and the root.`,
      )
      .auxiliary('result', 'map', { ...result });
    // Three phases for the scrubber: the tree is built and collapsed, then searched twice. Each
    // note stands on its own rather than closing the chain that introduces its phase, because a
    // note is an emit: a chained one takes the line and the sentence for itself and leaves the
    // step that draws the change silent. This first one is also emitted after the opening step
    // rather than on it, because a note on the very first step marks where the axis already
    // starts and is dropped.
    t.phase('compress');

    // Build the compressed tree in pre-order, drawing each run of plain nodes before it collapses
    // so the saving is watched rather than asserted. A node's children are drawn only afterwards,
    // which is what keeps the collapse a local edit.
    const ends: string[] = [];
    const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
    let collapsed = 0;

    const place = (from: string): void => {
      const parentPos = positions.get(from) ?? { x: 0.5, y: 0.1 };
      for (const to of childrenOf(radix, from)) {
        const node = radix.get(to);
        if (!node) continue;
        const childPos = positions.get(to) ?? parentPos;
        const label = node.label;
        const chain: string[] = [];
        for (let k = 1; k <= label.length; k++) chain.push(from + label.slice(0, k));

        if (label.length === 1) {
          t.line(8).say(
            `${where(from)} branches on '${label}', and ${where(to)} is a real node: it ` +
              `${node.isWord ? 'ends a word' : 'splits further down'}. Nothing to merge here.`,
          );
          t.addNode(nodeId(to), label, childPos);
          t.line(8).addEdge(edgeId(from, to), nodeId(from), nodeId(to));
        } else {
          // Draw the run as the plain trie has it, spaced along the edge it will become.
          for (const [k, step] of chain.entries()) {
            const at = (k + 1) / chain.length;
            t.line(4).say(
              k === 0
                ? `Following '${label[0] ?? ''}' out of ${where(from)}. In the plain trie this ` +
                    `run is ${plural(chain.length, 'separate node')}; watch how many of them ` +
                    'decide anything.'
                : `"${chain[k - 1] ?? ''}" has one child and ends no word, so arriving there ` +
                    `settles nothing: the only move is on to "${step}".`,
            );
            t.addNode(nodeId(step), step.slice(-1), {
              x: lerp(parentPos.x, childPos.x, at),
              y: lerp(parentPos.y, childPos.y, at),
            });
            t.line(6).addEdge(
              edgeId(chain[k - 1] ?? from, step),
              nodeId(chain[k - 1] ?? from),
              nodeId(step),
            );
          }
          t.line(4).say(
            `"${to}" is where the run stops: it ${
              node.isWord
                ? node.children.size > 0
                  ? 'ends a word and branches'
                  : 'ends a word'
                : `branches ${plural(node.children.size, 'way', 'ways')}`
            }, so it has to stay.`,
          );
          t.highlightNode([...chain.map(nodeId)], 'compare');
          // Armed without a line of its own: the removals below arm line 5 anyway, and arming
          // it twice would have thrown this sentence away.
          t.say(
            `The ${plural(chain.length - 1, 'node')} before it carried no decision, so the ` +
              `whole run collapses into one edge labelled "${label}".`,
          );
          for (const step of chain) t.line(5).removeNode(nodeId(step));
          t.line(8).addNode(nodeId(to), label, childPos);
          t.line(8).addEdge(edgeId(from, to), nodeId(from), nodeId(to));
          collapsed += chain.length - 1;
        }

        if (node.isWord) {
          ends.push(nodeId(to));
          t.line(10).say(
            `"${to}" ends a word, and the mark survives the merge: the path spelt by the labels ` +
              'from the root is still exactly this word.',
          );
          t.setNodeMeta(nodeId(to), 'w', to);
          // Highlights replace the whole group per style, so every marked node goes out again.
          t.line(10).highlightNode([...ends], 'found');
        }
        place(to);
      }
    };
    place('');

    /**
     * Walks the compressed tree one whole label at a time. A query that runs out inside a label
     * is a miss: the tree only stores the strings its labels spell end to end.
     */
    const find = (query: string): { path: string | null; why: string } => {
      const walked = [nodeId('')];
      let path = '';
      let rest = query;
      t.line(13).say(
        `Looking up "${query}". The walk now moves one whole label at a time, so it takes one ` +
          'step per branch point rather than one per character.',
      );
      t.highlightNode([...walked], 'active');
      while (rest.length > 0) {
        const c = rest[0] ?? '';
        t.line(16).say(`At ${where(path)}, looking for an edge whose label starts with '${c}'.`);
        t.auxiliary('query', 'map', { text: query, index: query.length - rest.length });
        const to = radix.get(path)?.children.get(c);
        if (to === undefined) {
          t.line(17).say(
            `No edge out of ${where(path)} starts with '${c}', so nothing stored spells ` +
              `"${query}". The walk stops.`,
          );
          t.highlightNode([nodeId(path)], 'error');
          return { path: null, why: 'no edge starts with that character' };
        }
        const label = radix.get(to)?.label ?? '';
        if (!rest.startsWith(label)) {
          // The query running out inside the label is the interesting miss; anything else is an
          // ordinary mismatch, settled by the first character where the two differ.
          const partial = label.startsWith(rest);
          let shared = 0;
          while (shared < label.length && label[shared] === rest[shared]) shared++;
          t.line(18).say(
            partial
              ? `The edge is labelled "${label}", but the query has only "${rest}" left. The ` +
                  'query stops part way through the label, and a label matches whole or not at ' +
                  `all — "${query}" would sit in the middle of an edge, where no node exists to ` +
                  'mark it. So this is a miss, however close it looks.'
              : `The edge is labelled "${label}" but the query continues "${rest}", and they ` +
                  `part at position ${shared} of the label. One comparison against the whole ` +
                  'label settles it.',
          );
          t.highlightNode([nodeId(path)], 'error');
          return {
            path: null,
            why: partial ? 'the query ends inside a label' : 'the label and the query differ',
          };
        }
        rest = rest.slice(label.length);
        path = to;
        walked.push(nodeId(path));
        t.line(19).say(
          `"${label}" matches the whole label, so the walk steps over ` +
            `${plural(label.length, 'character')} at once and lands on "${path}".`,
        );
        t.highlightNode([...walked], 'active');
      }
      return { path, why: 'the labels spell the query exactly' };
    };

    t.phase('lookup');
    t.line(13)
      .say(
        `The compressed tree stores ${plural(storedWords(radix).length, 'word')} in ` +
          `${plural(radix.size, 'node')}, down from ${plural(plain.size, 'node')}. Searching it ` +
          'is the same idea as before, but each step consumes a whole label.',
      )
      .auxiliary('query', 'map', { text: wordQuery, index: 0 });
    const hit = find(wordQuery);
    const isWord = hit.path !== null && radix.get(hit.path)?.isWord === true;
    result.query = wordQuery.length === 0 ? '(empty)' : wordQuery;
    result['is a word'] = isWord ? 'yes' : 'no';
    t.line(27)
      .say(
        isWord
          ? `The walk ended on a node carrying an end-of-word mark, so "${wordQuery}" is stored.`
          : hit.path === null
            ? `"${wordQuery}" is not stored: ${hit.why}.`
            : `The walk ended on a node with no end-of-word mark, so "${wordQuery}" is a prefix ` +
              'of something stored rather than a word in its own right.',
      )
      .auxiliary('result', 'map', { ...result });
    if (hit.path !== null) t.line(27).setNodeMeta(nodeId(hit.path), 'hit', isWord ? 'yes' : 'no');

    t.phase('stub');
    t.line(15)
      .say(
        `Now "${stubQuery}", which is the case compression introduces. A plain trie has a node ` +
          'for every prefix, so any prefix at least lands somewhere. Here whole runs of ' +
          'characters live on an edge with no node in the middle of them.',
      )
      .auxiliary('query', 'map', { text: stubQuery, index: 0 });
    const stubHit = find(stubQuery);
    const stubIsWord = stubHit.path !== null && radix.get(stubHit.path)?.isWord === true;
    result.stub = stubQuery.length === 0 ? '(empty)' : stubQuery;
    result['stub is a word'] = stubIsWord ? 'yes' : 'no';
    result.stored = storedWords(radix).join(' ');
    t.line(22)
      .say(
        stubIsWord
          ? `"${stubQuery}" happens to be stored as well.`
          : `"${stubQuery}" is not stored: ${stubHit.why}. Accepting a partial label match here ` +
              'would report strings the dictionary never contained.',
      )
      .auxiliary('result', 'map', { ...result });
    if (stubHit.path !== null)
      t.line(22).setNodeMeta(nodeId(stubHit.path), 'stub', stubIsWord ? 'yes' : 'no');

    t.line(10)
      .say(
        `${plural(collapsed, 'node')} disappeared into edge labels, taking the tree from ` +
          `${plural(plain.size, 'node')} to ${plural(radix.size, 'node')} while storing the same ` +
          `${plural(words.length, 'word')}. What is left is one node per branch point and one ` +
          'per word end: each surviving node carries the whole run of characters that reaches ' +
          'it, so the shape is the dictionary and the spelling rides on the steps between ' +
          'branches rather than one character at a time.',
      )
      .auxiliary('result', 'map', { ...result });
    return t.finish();
  },
});
