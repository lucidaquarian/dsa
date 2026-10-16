import { plural } from '@/engine/describe';
import { createRng } from '@/engine/random';
import { defineAlgorithm } from '@/engine/registry';
import { TreeTracer } from '@/engine/tracer';

const source = `function huffman(freq: Map<string, number>): Node {
  const heap = new MinHeap(freq.entries().map(leaf));   // ordered by weight
  while (heap.size > 1) {
    const a = heap.pop(), b = heap.pop();               // the two rarest
    heap.push({ weight: a.weight + b.weight, left: a, right: b });
  }
  return heap.pop();                                    // one tree remains
}

function codes(node: Node, prefix = ''): void {
  if (node.symbol) emit(node.symbol, prefix);           // only leaves carry symbols
  else { codes(node.left, prefix + '0'); codes(node.right, prefix + '1'); }
}
`;

export interface HuffmanInput {
  text: string;
}

interface Item {
  id: string;
  weight: number;
  symbol: string | null;
}

export const huffmanTree = defineAlgorithm({
  id: 'huffman-tree',
  name: 'Huffman coding tree',
  category: 'tree',
  structure: 'tree',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)' },
    space: 'O(n)',
  },
  tags: ['greedy', 'compression', 'prefix-code'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'string',
        key: 'text',
        label: 'Text to encode',
        maxLength: 40,
        default: 'abracadabra',
      },
    ],
  },
  generateInput: (seed) => {
    const rng = createRng(seed);
    /**
     * Letters with deliberately uneven frequencies. An alphabet where everything appears the
     * same number of times gives every symbol the same code length, and the whole point of the
     * method — rare symbols paying more so common ones can pay less — disappears.
     */
    const pool = 'abcde';
    const counts = [12, 6, 3, 2, 1].map((base) => base + rng.int(0, 1));
    let text = '';
    pool.split('').forEach((ch, i) => {
      text += ch.repeat(counts[i] ?? 1);
    });
    return { text: rng.shuffle(text.split('')).join('') };
  },
  run(input: HuffmanInput) {
    const freq = new Map<string, number>();
    for (const ch of input.text) freq.set(ch, (freq.get(ch) ?? 0) + 1);
    const symbols = [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

    const t = TreeTracer.empty();
    let counter = 0;
    const items: Item[] = [];
    /**
     * The symbol each leaf stands for, kept beside the tree rather than parsed back out of the
     * display label: a label is `${symbol}:${weight}`, so a text containing ':' cannot be taken
     * apart again, and the displayed listing carries the symbol on the node for the same reason.
     */
    const leafSymbol = new Map<string, string>();

    t.line(2).say(
      'A fixed-length code spends the same number of bits on every symbol, however rare. A ' +
        'prefix code can spend fewer on the common ones — provided no code is a prefix of ' +
        'another, so a decoder always knows where one symbol ends. Every binary tree whose ' +
        'leaves are the symbols gives such a code: read left as 0 and right as 1 down to a leaf.',
    );

    for (const [symbol, weight] of symbols) {
      const id = t.createNode(`${symbol}:${String(weight)}`, `h${String(counter++)}`);
      items.push({ id, weight, symbol });
      leafSymbol.set(id, symbol);
      t.line(2)
        .say(`${symbol} appears ${plural(weight, 'time')}.`)
        .highlightNode([id], 'compare');
    }

    if (items.length === 0) {
      // The step armed above is emitted by the first `createNode` in the loop, and that loop has
      // no body when the text has no characters: `finish()` then refuses the step left pending,
      // by design, so an empty text replaced the whole page with an engine-internal sentence.
      // `{ text: '' }` is legal at both doors — the field declares no minimum length.
      t.note('no symbols');
      t.line(7)
        .say('The text has no characters, so there are no symbols to code and no tree to build.')
        .note('empty');
      t.auxiliary('cost', 'map', {
        symbols: 0,
        'fixed-length bits': 0,
        'Huffman bits': 0,
        saved: '0%',
      });
      return t.finish();
    }
    if (items.length === 1) {
      const only = items[0];
      if (only) {
        t.line(7)
          .say('One distinct symbol needs one bit, since a code of length zero cannot be read.')
          .setRoot(only.id);
      }
      t.auxiliary('codes', 'map', symbols.length === 1 ? { [symbols[0]?.[0] ?? '']: '0' } : {});
      return t.finish();
    }

    let merges = 0;
    // Two phases after the frequency count: the merges that build the tree, then the walk that
    // reads the codes off the finished shape.
    t.line(3)
      .say(
        `${plural(symbols.length, 'symbol')} to code. Take the two lightest things left and ` +
          'join them under a new node, over and over, until one tree is left.',
      )
      .phase('merge');
    /**
     * Rebuilt from the remaining items each round rather than kept in a heap. The page is about
     * which two are chosen and what the merge does to the shape, not about the heap mechanics,
     * which have their own pages.
     */
    while (items.length > 1) {
      items.sort((a, b) => a.weight - b.weight || a.id.localeCompare(b.id));
      const a = items.shift();
      const b = items.shift();
      if (!a || !b) break;
      merges++;

      t.line(4)
        .say(
          `The two smallest weights left are ${String(a.weight)} and ${String(b.weight)}. They ` +
            'are the least costly pair to push one level deeper, because a level costs each ' +
            'symbol under it one extra bit — and these are the symbols that appear least often.',
        )
        .highlightNode([a.id, b.id], 'compare');

      const parent = t.createNode(a.weight + b.weight, `h${String(counter++)}`);
      // Made the root before its children are hung, so the picture never shows a node above
      // the root: the two subtrees stay side by side until the edges actually join them.
      t.setRoot(parent);
      t.line(5)
        .say(`Join them under a node of weight ${String(a.weight + b.weight)}.`)
        .setChild(parent, 'left', a.id);
      t.setChild(parent, 'right', b.id);
      items.push({ id: parent, weight: a.weight + b.weight, symbol: null });
      t.highlightNode([parent], 'active');
    }

    const root = items[0];
    if (!root) return t.finish();
    t.setRoot(root.id);

    /**
     * Walk the finished tree to read each symbol's code off its path, one step per leaf.
     *
     * The walk used to run silently and the codes appeared all at once in the closing frame,
     * which left the sentence describing a pass the animation never showed — and left the
     * 'codes' marker below on a frame with nothing after it rather than on a phase.
     */
    const codes = new Map<string, string>();
    const walk = (id: string, prefix: string): void => {
      const left = t.left(id);
      const right = t.right(id);
      if (left === null && right === null) {
        const symbol = leafSymbol.get(id) ?? String(t.value(id));
        const code = prefix === '' ? '0' : prefix;
        codes.set(symbol, code);
        t.line(11)
          .say(
            `${symbol} is at the end of ${code}: ${plural(code.length, 'bit')} for a symbol ` +
              `that appears ${plural(freq.get(symbol) ?? 0, 'time')}.`,
          )
          .auxiliary('codes', 'map', Object.fromEntries(codes));
        return;
      }
      if (left !== null) walk(left, `${prefix}0`);
      if (right !== null) walk(right, `${prefix}1`);
    };
    t.line(12)
      .say(
        'Now read the codes off the finished shape: left is 0 and right is 1, so the path down ' +
          "to a leaf is that symbol's code.",
      )
      .phase('codes');
    walk(root.id, '');

    const fixedBits = Math.max(1, Math.ceil(Math.log2(symbols.length)));
    // Code points, the unit the weights are counted in: `freq` is filled by `for (const ch of
    // input.text)`. Measuring the same text in UTF-16 units here made the two halves of the
    // comparison count different texts — two astral characters weigh 2 and used to be charged
    // for 4 — and invented a saving that cannot exist, since no prefix code beats one bit per
    // symbol on a two-symbol alphabet.
    const fixed = Array.from(input.text).length * fixedBits;
    const coded = symbols.reduce((sum, [s, w]) => sum + w * (codes.get(s)?.length ?? 0), 0);

    // Nothing is left mid-comparison: the closing frame is about the whole tree, and a pair
    // still lit would claim a merge is in progress.
    t.highlightNode([], 'compare');
    t.highlightNode([], 'active');
    t.line(11)
      .say(
        `No symbol sits on the path to another — leaves have no descendants — so no code is a ` +
          `prefix of any other, and that is what a decoder needs. ` +
          `${plural(merges, 'merge')} built the tree.`,
      )
      .highlightNode(
        items.map((i) => i.id),
        'found',
      );
    // The codes panel is not written again here: the walk above filled it a leaf at a time, and
    // setting it to the same map once more is a step with nothing in it.
    t.auxiliary('cost', 'map', {
      symbols: symbols.length,
      'fixed-length bits': fixed,
      'Huffman bits': coded,
      saved: `${String(Math.round((1 - coded / fixed) * 100))}%`,
    });
    return t.finish();
  },
});
