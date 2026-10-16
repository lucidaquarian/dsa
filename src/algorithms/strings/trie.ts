import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { cleanQuery, cleanWords, generateTrieInput, trieSchema, type TrieInput } from './trieInput';

const source = `function insert(root, word) {
  let node = root;
  for (const c of word) {
    let next = node.children.get(c);
    if (!next) node.children.set(c, (next = emptyNode()));  // only when it is missing
    node = next;                                            // otherwise reuse the branch
  }
  node.isWord = true;                       // the mark that turns a path into a word
}

function find(root, s) {                    // the node spelling s, or null
  let node = root;
  for (const c of s) {
    node = node.children.get(c);
    if (!node) return null;                 // the path runs out part way
  }
  return node;
}

const hasWord = (root, w) => {
  const node = find(root, w);
  return node !== null && node.isWord;      // a prefix hit is not a word hit
};
const hasPrefix = (root, p) => find(root, p) !== null;

function complete(root, prefix) {           // every word under the prefix node, a to z
  const start = find(root, prefix), out = [];
  const walk = (node, spelt) => {
    if (node.isWord) out.push(spelt);
    for (const c of [...node.children.keys()].sort()) walk(node.children.get(c), spelt + c);
  };
  if (start) walk(start, prefix);
  return out;
}

function remove(root, word) {
  const trail = [root];                     // every node passed on the way down
  for (const c of word) {
    const next = trail[trail.length - 1].children.get(c);
    if (!next) return false;                // not stored, so nothing to undo
    trail.push(next);
  }
  const last = trail[trail.length - 1];
  if (!last.isWord) return false;           // only a prefix here, not a word
  last.isWord = false;                      // unmark: the word is already gone
  for (let i = trail.length - 1; i > 0; i--) {
    const node = trail[i];
    if (node.isWord || node.children.size > 0) break;  // still needed: stop pruning
    trail[i - 1].children.delete(word[i - 1]);         // otherwise it is dead weight
  }
  return true;
}
`;

const ROOT = 'n';
const ROOT_LABEL = '.';
const nodeId = (path: string): string => ROOT + path;
const edgeId = (path: string, c: string): string => `e:${path}>${c}`;

export interface TrieNode {
  path: string;
  depth: number;
  /** Character to the full path of the child spelling it. */
  children: Map<string, string>;
  /** Set when some word ends exactly here. This is the only thing separating a word from a prefix. */
  isWord: boolean;
}

/**
 * The trie as plain data, keyed by the string each node spells. Building it up front lets the
 * layout be worked out before anything is drawn, and keeps the shape testable on its own.
 */
export function buildTrie(words: readonly string[]): Map<string, TrieNode> {
  const nodes = new Map<string, TrieNode>([
    ['', { path: '', depth: 0, children: new Map(), isWord: false }],
  ]);
  for (const word of words) {
    if (word.length === 0) continue;
    let path = '';
    for (const c of word) {
      const next = path + c;
      if (!nodes.has(next))
        nodes.set(next, { path: next, depth: next.length, children: new Map(), isWord: false });
      nodes.get(path)?.children.set(c, next);
      path = next;
    }
    const node = nodes.get(path);
    if (node) node.isWord = true;
  }
  return nodes;
}

/** Children in alphabetical order, which is the order the drawing and the autocomplete use. */
function childrenOf(nodes: Map<string, TrieNode>, path: string): string[] {
  const node = nodes.get(path);
  if (!node) return [];
  return [...node.children.keys()].sort().map((c) => node.children.get(c) ?? '');
}

/** Every word at or under `prefix`, in alphabetical order. Empty when the prefix is not a path. */
export function completionsUnder(nodes: Map<string, TrieNode>, prefix: string): string[] {
  if (!nodes.has(prefix)) return [];
  const out: string[] = [];
  const walk = (path: string): void => {
    if (nodes.get(path)?.isWord === true) out.push(path);
    for (const child of childrenOf(nodes, path)) walk(child);
  };
  walk(prefix);
  return out;
}

/**
 * Leaves take evenly spaced columns left to right in alphabetical order, and a parent sits above
 * the middle of its children, so no branch crosses another. Every node gets a position, which is
 * what stops the renderer running a force layout over a tree it already knows the shape of.
 */
function layoutTrie(nodes: Map<string, TrieNode>): Map<string, { x: number; y: number }> {
  const columns = new Map<string, number>();
  let nextColumn = 0;
  const assign = (path: string): number => {
    const kids = childrenOf(nodes, path);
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
  const deepest = Math.max(...[...nodes.values()].map((n) => n.depth));
  const out = new Map<string, { x: number; y: number }>();
  for (const node of nodes.values()) {
    const column = columns.get(node.path) ?? 0;
    out.set(node.path, {
      x: leaves <= 1 ? 0.5 : 0.08 + (column / (leaves - 1)) * 0.84,
      y: deepest === 0 ? 0.5 : 0.1 + (node.depth / deepest) * 0.8,
    });
  }
  return out;
}

const where = (path: string): string => (path === '' ? 'the root' : `"${path}"`);

export const trie = defineAlgorithm({
  id: 'trie',
  name: 'Trie: insert, search and prefix',
  category: 'string',
  structure: 'graph',
  complexity: {
    time: { best: 'O(k)', average: 'O(k)', worst: 'O(k)' },
    space: 'O(total length of the words)',
  },
  tags: ['trie', 'prefix-tree', 'dictionary', 'autocomplete'],
  source: { ts: source },
  inputSchema: trieSchema('car,card,care,cat,dog,do', 'car', 'car', 'card'),
  generateInput: generateTrieInput,
  run(input: TrieInput) {
    const words = cleanWords(input.words);
    const wordQuery = cleanQuery(input.word);
    const prefixQuery = cleanQuery(input.prefix);
    const removeQuery = cleanQuery(input.remove);
    const nodes = buildTrie(words);
    const positions = layoutTrie(nodes);

    const t = GraphTracer.fromSpec({
      directed: true,
      weighted: false,
      nodes: [{ id: nodeId(''), label: ROOT_LABEL, pos: positions.get('') ?? { x: 0.5, y: 0.1 } }],
      edges: [],
    });

    // Deliberately short. The strip below the drawing is capped, and every line it takes is a
    // line the tree loses — on a phone the difference is between a readable tree and a huddle.
    // The dictionary and the three queries are already on screen in the input panel, so the
    // answers are all this needs to carry.
    const result: Record<string, string | number> = {};

    if (words.length === 0) {
      t.line(2)
        .say('There are no words to insert, so the trie is only its root and every search fails.')
        .auxiliary('result', 'map', { ...result });
      return t.finish();
    }

    // Phase one: insert. One node per character, shared wherever two words start alike.
    t.line(1)
      .say(
        `Inserting ${plural(words.length, 'word')}, one node per character. A node is not a ` +
          'word: it is a position in the spelling, and the words that share a start share the ' +
          'nodes for it.',
      )
      .auxiliary('result', 'map', { ...result });
    // The five phases below, named for the scrubber. Each note stands on its own rather than
    // closing the chain that introduces its phase, because a note is an emit: a chained one
    // takes the line and the sentence for itself and leaves the step that draws the change
    // silent. This first one is also emitted after the opening step rather than on it: a note on
    // the very first step marks where the axis already starts, and is dropped.
    t.phase('insert');

    const drawn = new Set<string>(['']);
    const ends: string[] = [];
    let reuses = 0;
    for (const word of words) {
      let path = '';
      for (const c of word) {
        const next = path + c;
        if (drawn.has(next)) {
          reuses++;
          t.line(6).say(
            `Inserting "${word}": ${where(path)} already has a link for '${c}', so it is reused ` +
              `rather than duplicated.${
                reuses > 1
                  ? ''
                  : ' Two words that start alike share every node of that shared start, which is ' +
                    'why a trie costs the distinct prefixes of the dictionary rather than the sum ' +
                    'of the word lengths.'
              }`,
          );
          t.highlightEdge([edgeId(path, c)], 'compare');
        } else {
          drawn.add(next);
          t.line(5).say(
            `Inserting "${word}": ${where(path)} has no link for '${c}', so a node spelling ` +
              `"${next}" is added.`,
          );
          t.addNode(nodeId(next), c, positions.get(next) ?? null);
          t.line(5).addEdge(edgeId(path, c), nodeId(path), nodeId(next));
        }
        path = next;
      }
      ends.push(nodeId(path));
      t.line(8).say(
        `"${word}" ends exactly here, so this node gets the end-of-word mark.${
          ends.length > 1
            ? ''
            : ' Nothing about the shape changes — that mark is the only record that this ' +
              'particular path is a word and not merely part of one.'
        }`,
      );
      t.setNodeMeta(nodeId(path), 'w', word);
      // Highlights replace the whole group per style, so every marked node has to be re-sent.
      t.line(8).highlightNode([...ends], 'found');
    }

    /** Spells `query` out one character at a time; returns the node reached, or null. */
    let deadEnd = false;
    const descend = (query: string): string | null => {
      const walked = [nodeId('')];
      let path = '';
      // Drop the mark left by an earlier walk that ran out, so only the live one is on screen.
      if (deadEnd) {
        t.line(12).highlightNode([], 'error');
        deadEnd = false;
      }
      t.line(12).say('Start at the root, which spells nothing at all.');
      t.highlightNode([...walked], 'active');
      for (let i = 0; i < query.length; i++) {
        const c = query[i] ?? '';
        t.line(13).say(`Reading '${c}' at position ${i} of "${query}".`);
        t.auxiliary('query', 'map', { text: query, index: i });
        const next = path + c;
        if (!drawn.has(next)) {
          t.line(15).say(
            `${where(path)} has no link for '${c}', so no word in the dictionary spells ` +
              `"${next}". The walk stops after ${plural(i + 1, 'character')}, without ever ` +
              'comparing the query against a whole word.',
          );
          t.highlightNode([nodeId(path)], 'error');
          deadEnd = true;
          return null;
        }
        path = next;
        walked.push(nodeId(path));
        t.line(14).say(`The link for '${c}' leads to the node spelling "${path}".`);
        t.highlightNode([...walked], 'active');
      }
      return path;
    };

    // Phase two: is the query a whole word?
    t.phase('word?');
    t.line(11)
      .say(
        `The trie now holds ${plural(words.length, 'word')} in ${plural(nodes.size, 'node')}. ` +
          `Looking "${wordQuery}" up walks one node per character, so the work depends on the ` +
          'length of the query and not on how many words the dictionary holds.',
      )
      .auxiliary('query', 'map', { text: wordQuery, index: 0 });
    const wordPath = descend(wordQuery);
    const isWord = wordPath !== null && nodes.get(wordPath)?.isWord === true;
    result['is a word'] = isWord ? 'yes' : 'no';

    if (wordPath === null) {
      t.line(22)
        .say(
          `So "${wordQuery}" is not a word here: the walk ran out of links before the query ran ` +
            'out of characters, which settles it without comparing against any word in full.',
        )
        .auxiliary('result', 'map', { ...result });
    } else if (isWord) {
      t.line(22)
        .say(
          `The node spelling "${wordQuery}" carries the end-of-word mark, so "${wordQuery}" is ` +
            'in the dictionary.',
        )
        .auxiliary('result', 'map', { ...result });
      t.line(22).setNodeMeta(nodeId(wordPath), 'hit', 'yes');
    } else {
      t.line(22)
        .say(
          `The walk reached the node spelling "${wordQuery}" without ever failing, and the answer ` +
            'is still no. Arriving at a node only proves the path exists; the end-of-word mark is ' +
            `missing, so "${wordQuery}" is the start of longer words here and is not one itself.`,
        )
        .auxiliary('result', 'map', { ...result });
      t.line(22).setNodeMeta(nodeId(wordPath), 'hit', 'no');
    }

    // Phase three: the same walk, asked a weaker question.
    t.phase('prefix?');
    t.line(24)
      .say(
        `Now the same walk for the prefix "${prefixQuery}". The steps are identical; the ` +
          'difference is the last line. A prefix search returns as soon as the node exists and ' +
          'never reads the end-of-word mark, which is why a prefix hit is not a word hit.',
      )
      .auxiliary('query', 'map', { text: prefixQuery, index: 0 });
    const prefixPath = descend(prefixQuery);
    result['is a prefix'] = prefixPath === null ? 'no' : 'yes';

    if (prefixPath === null) {
      t.line(24)
        .say(
          `No node spells "${prefixQuery}", so no word starts with it either — this time the ` +
            'weaker question fails as well.',
        )
        .auxiliary('result', 'map', { ...result });
    } else {
      t.line(24)
        .say(
          `A node spells "${prefixQuery}", so at least one word starts with it. Whether that ` +
            `node is marked as ending a word is not asked${
              isWord || wordQuery !== prefixQuery
                ? ''
                : ' — and here it is not marked, which is exactly how the two answers came apart'
            }.`,
        )
        .auxiliary('result', 'map', { ...result });
      t.line(24).setNodeMeta(nodeId(prefixPath), 'pre', 'yes');
    }

    // Phase four: autocomplete, which is the whole subtree under the prefix node.
    const completions: string[] = [];
    // Ahead of the branch, not once in each arm: both arms open with a step either way, so the
    // note lands on the same event whichever is taken and the tick does not move with the input.
    t.phase('complete');
    if (prefixPath === null) {
      t.line(26)
        .say(
          `With no node for "${prefixQuery}" there is no subtree to walk, so the autocomplete ` +
            'list is empty.',
        )
        .auxiliary('result', 'map', { ...result });
    } else {
      t.line(26)
        .say(
          'Autocomplete is now just everything under that node. The prefix is already spelt by ' +
            'the path taken to reach it, so each step down adds one character and every ' +
            'end-of-word mark met on the way is a suggestion.',
        )
        .highlightNode([nodeId(prefixPath)], 'path');
      const subtree = [nodeId(prefixPath)];
      const collected: string[] = [];
      const gather = (path: string): void => {
        if (nodes.get(path)?.isWord === true) {
          completions.push(path);
          collected.push(nodeId(path));
          t.line(29).say(
            `The node spelling "${path}" is marked as ending a word, so "${path}" joins the list.`,
          );
          t.highlightNode([...collected], 'visited');
        }
        for (const child of childrenOf(nodes, path)) {
          subtree.push(nodeId(child));
          t.line(30).say(`Walking down to "${child}", one character longer than its parent.`);
          t.highlightNode([...subtree], 'path');
          gather(child);
        }
      };
      gather(prefixPath);
    }

    result.completions = completions.length === 0 ? 'none' : completions.join(' ');
    t.line(33)
      .say(
        `Under "${prefixQuery}" the trie holds ${plural(completions.length, 'word')}` +
          `${completions.length === 0 ? '' : `: ${completions.join(', ')}`}. ` +
          `The whole-word search for "${wordQuery}" answered ${isWord ? 'yes' : 'no'} and the ` +
          `prefix search for "${prefixQuery}" answered ${prefixPath === null ? 'no' : 'yes'} — ` +
          'the same walk, read against the end-of-word mark or not.',
      )
      .auxiliary('result', 'map', { ...result });

    // Phase five: delete. Unmarking is the easy half; the work is pruning back up afterwards.
    t.phase('delete');
    t.line(36)
      .say(
        `Finally, deleting "${removeQuery}". The walk down is the one already seen. The work is ` +
          'on the way back up, because the nodes that spell a deleted word are often carrying ' +
          'other words as well.',
      )
      .auxiliary('query', 'map', { text: removeQuery, index: 0 });
    const removePath = descend(removeQuery);
    const stored = removePath !== null && nodes.get(removePath)?.isWord === true;
    result.deleted = stored ? 'yes' : 'no';

    let pruned = 0;
    if (removePath === null) {
      t.line(40)
        .say(
          `No node spells "${removeQuery}", so it was never stored and there is nothing to undo.`,
        )
        .auxiliary('result', 'map', { ...result });
    } else if (!stored) {
      t.line(44)
        .say(
          `The node spelling "${removeQuery}" exists but carries no end-of-word mark, so ` +
            `"${removeQuery}" is only a prefix here and there is no word to delete. Cutting the ` +
            'path anyway would take the longer words hanging off it with it.',
        )
        .auxiliary('result', 'map', { ...result });
    } else {
      // Unmarking alone already removes the word: the path stays, the claim on it goes.
      t.line(45).say(
        `The end-of-word mark comes off the node spelling "${removeQuery}". That by itself is ` +
          'the deletion — a search for it now walks the same path and finds no mark. What is ' +
          'left is tidying: nodes that exist only to spell a word nobody asks for any more.',
      );
      t.setNodeMeta(nodeId(removePath), 'w', null);
      const gone = ends.indexOf(nodeId(removePath));
      if (gone >= 0) ends.splice(gone, 1);
      t.line(45).highlightNode([...ends], 'found');
      const target = nodes.get(removePath);
      if (target) target.isWord = false;

      // Walk back up the trail, dropping nodes until one is still needed by something else.
      const trail = [''];
      for (let k = 1; k <= removePath.length; k++) trail.push(removePath.slice(0, k));
      for (let i = trail.length - 1; i > 0; i--) {
        const path = trail[i] ?? '';
        const node = nodes.get(path);
        if (!node) break;
        if (node.isWord || node.children.size > 0) {
          const carried = completionsUnder(nodes, path);
          t.line(48).say(
            node.isWord
              ? `"${path}" is a word in its own right, so it stays and the pruning stops here.`
              : `"${path}" still has ${plural(node.children.size, 'child', 'children')} below ` +
                  `it — ${carried.map((w) => `"${w}"`).join(', ')} still ${
                    carried.length === 1 ? 'runs' : 'run'
                  } through it — so it stays and the pruning stops here. A delete that cut the ` +
                  'whole path instead would have taken those words with it.',
          );
          t.highlightNode([nodeId(path)], 'sorted');
          // Two or three characters: a graph node's meta label sits beside the node, and a value
          // long enough to be a phrase runs across the edges around it. The narration carries the
          // sentence; the label only has to say which of the two reasons applied.
          t.line(48).setNodeMeta(nodeId(path), 'kept', node.isWord ? 'word' : 'kids');
          break;
        }
        t.line(49).say(
          `"${path}" marks no word and has nothing below it, so nothing needs it any more: it ` +
            'goes, and the walk continues up to its parent.',
        );
        t.removeNode(nodeId(path));
        nodes.delete(path);
        drawn.delete(path);
        nodes.get(trail[i - 1] ?? '')?.children.delete(path.slice(-1));
        pruned++;
      }
    }

    const left = [...nodes.values()]
      .filter((n) => n.isWord)
      .map((n) => n.path)
      .sort();
    result.pruned = pruned;
    result.nodes = nodes.size;
    result['words left'] = left.length === 0 ? 'none' : left.join(' ');
    t.line(51)
      .say(
        `${
          stored
            ? `"${removeQuery}" is gone, and ${plural(pruned, 'node')} went with it`
            : `"${removeQuery}" was not stored, so nothing was removed`
        }. The trie now holds ${plural(left.length, 'word')} in ${plural(nodes.size, 'node')}. ` +
          'Pruning stops at the first node something else still needs, which is why deleting a ' +
          'word that other words are built on changes nothing but a mark.',
      )
      .auxiliary('result', 'map', { ...result });
    return t.finish();
  },
});
