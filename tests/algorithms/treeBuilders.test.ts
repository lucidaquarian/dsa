import { describe, expect, it } from 'vitest';
import { expressionTree } from '@/algorithms/trees/expressionTree';
import { huffmanTree } from '@/algorithms/trees/huffman';
import { applyOperator, isOperator, tokenize } from '@/algorithms/stackQueue/expression';
import { reachable } from '@/engine/reducers/tree';
import type { Trace, TreeSnapshot } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'tree'>): TreeSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const aux = (trace: Trace<'tree'>, name: string): Record<string, unknown> =>
  (last(trace).auxiliary[name]?.state ?? {}) as Record<string, unknown>;

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);

/** Postfix evaluated with a plain number stack — no tree involved, so it can disagree. */
function evaluatePostfix(expression: string): number {
  const stack: number[] = [];
  for (const token of tokenize(expression)) {
    if (isOperator(token)) {
      const right = stack.pop() ?? 0;
      const left = stack.pop() ?? 0;
      stack.push(applyOperator(token, left, right));
    } else {
      stack.push(Number(token));
    }
  }
  return stack.pop() ?? 0;
}

/** The labels of a tree read in postorder, which for an expression tree is the input again. */
function postorder(snapshot: TreeSnapshot, id: string | null): string[] {
  if (id === null) return [];
  const node = snapshot.nodes[id];
  if (!node) return [];
  return [
    ...postorder(snapshot, node.left),
    ...postorder(snapshot, node.right),
    String(node.value),
  ];
}

describe('Expression tree: build and evaluate', () => {
  it('agrees with an independent postfix evaluation', () => {
    for (const seed of SEEDS) {
      const input = expressionTree.generateInput(seed);
      const trace = expressionTree.run(input);
      expect(aux(trace, 'result').value, `seed ${String(seed)}: ${input.expression}`).toBe(
        evaluatePostfix(input.expression),
      );
      expect(aux(trace, 'result').valid).toBe(true);
    }
  });

  it('builds the shape the expression describes, operands the right way round', () => {
    for (const seed of SEEDS) {
      const input = expressionTree.generateInput(seed);
      const snapshot = last(expressionTree.run(input));
      // Reading the finished tree in postorder must give back the tokens in their original
      // order. Hanging the two popped subtrees the other way round breaks this.
      expect(postorder(snapshot, snapshot.root), `seed ${String(seed)}`).toEqual(
        tokenize(input.expression),
      );
      expect(reachable(snapshot).length).toBe(Object.keys(snapshot.nodes).length);
    }
  });

  it('records each operator node with the value of the subtree under it', () => {
    for (const seed of SEEDS) {
      const input = expressionTree.generateInput(seed);
      const snapshot = last(expressionTree.run(input));
      const check = (id: string | null): number => {
        const node = id === null ? undefined : snapshot.nodes[id];
        if (!node || id === null) return 0;
        const label = String(node.value);
        if (node.left === null || node.right === null || !isOperator(label)) {
          expect(node.meta['']).toBeUndefined();
          return Number(label);
        }
        const value = applyOperator(label, check(node.left), check(node.right));
        expect(node.meta[''], `seed ${String(seed)}, node ${id}`).toBe(value);
        return value;
      };
      check(snapshot.root);
    }
  });

  it('generates expressions whose infix form needs brackets', () => {
    // The point of the page is that the tree fixes an order the string had to spell out. An
    // expression that reads the same with or without brackets would not show it.
    for (const seed of SEEDS) {
      const trace = expressionTree.run(expressionTree.generateInput(seed));
      const infix = String(aux(trace, 'result').infix);
      expect(infix, `seed ${String(seed)}`).toContain('(');
      expect(tokenize(infix.replaceAll('(', ' ').replaceAll(')', ' ')).length).toBeGreaterThan(4);
    }
  });

  it('leaves nothing mid-comparison on either page', () => {
    // A pair still lit on the closing frame claims a step is in progress that has finished.
    const nothingLit = (snapshot: TreeSnapshot, where: string): void => {
      for (const highlight of snapshot.highlights)
        if (highlight.style === 'compare' || highlight.style === 'active')
          expect(highlight.ids, where).toEqual([]);
    };
    for (const seed of [1, 2, 3]) {
      nothingLit(
        last(expressionTree.run(expressionTree.generateInput(seed))),
        `expression ${String(seed)}`,
      );
      nothingLit(last(huffmanTree.run(huffmanTree.generateInput(seed))), `huffman ${String(seed)}`);
    }
  });

  it('rejects input that is not complete postfix', () => {
    expect(aux(expressionTree.run({ expression: '3 +' }), 'result').valid).toBe(false);
    expect(aux(expressionTree.run({ expression: '1 2' }), 'result').valid).toBe(false);
    expect(aux(expressionTree.run({ expression: '1 x +' }), 'result').valid).toBe(false);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const input = expressionTree.generateInput(seed);
      const a = expressionTree.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(expressionTree.run(input).events));
      expectValidLineReferences(expressionTree, a);
    }
  });
});

/** Optimal weighted code length, computed by an ordinary Huffman merge that ignores the page. */
function optimalCost(weights: number[]): number {
  if (weights.length <= 1) return weights.reduce((a, b) => a + b, 0);
  const items = [...weights];
  let cost = 0;
  while (items.length > 1) {
    items.sort((a, b) => a - b);
    const a = items.shift() ?? 0;
    const b = items.shift() ?? 0;
    cost += a + b;
    items.push(a + b);
  }
  return cost;
}

function frequencies(text: string): Map<string, number> {
  const freq = new Map<string, number>();
  for (const ch of text) freq.set(ch, (freq.get(ch) ?? 0) + 1);
  return freq;
}

describe('Huffman coding tree', () => {
  it('produces a prefix code covering every symbol', () => {
    for (const seed of SEEDS) {
      const input = huffmanTree.generateInput(seed);
      const codes = aux(huffmanTree.run(input), 'codes') as Record<string, string>;
      const symbols = [...frequencies(input.text).keys()].sort();
      expect(Object.keys(codes).sort()).toEqual(symbols);
      for (const a of Object.values(codes))
        for (const b of Object.values(codes))
          if (a !== b) expect(b.startsWith(a), `${a} is a prefix of ${b}`).toBe(false);
    }
  });

  it('costs exactly what an independent Huffman merge costs', () => {
    for (const seed of SEEDS) {
      const input = huffmanTree.generateInput(seed);
      const freq = frequencies(input.text);
      const codes = aux(huffmanTree.run(input), 'codes') as Record<string, string>;
      const cost = [...freq.entries()].reduce(
        (sum, [symbol, weight]) => sum + weight * (codes[symbol]?.length ?? 0),
        0,
      );
      expect(cost, `seed ${String(seed)}`).toBe(optimalCost([...freq.values()]));
    }
  });

  it('leaves one tree whose internal nodes carry the weight below them', () => {
    for (const seed of SEEDS) {
      const snapshot = last(huffmanTree.run(huffmanTree.generateInput(seed)));
      expect(reachable(snapshot).length).toBe(Object.keys(snapshot.nodes).length);
      const weigh = (id: string | null): number => {
        const node = id === null ? undefined : snapshot.nodes[id];
        if (!node) return 0;
        const label = String(node.value);
        if (node.left === null && node.right === null) return Number(label.split(':')[1] ?? 0);
        const total = weigh(node.left) + weigh(node.right);
        expect(Number(label), `seed ${String(seed)}`).toBe(total);
        return total;
      };
      weigh(snapshot.root);
    }
  });

  it('generates text skewed enough for the code lengths to spread', () => {
    /**
     * Equal frequencies still give codes of two different lengths whenever the alphabet is not
     * a power of two, so "the lengths differ" would pass on a flat distribution and prove
     * nothing. A spread of two or more is what a genuinely skewed input looks like.
     */
    for (const seed of SEEDS) {
      const input = huffmanTree.generateInput(seed);
      const trace = huffmanTree.run(input);
      const codes = aux(trace, 'codes') as Record<string, string>;
      const lengths = Object.values(codes).map((c) => c.length);
      expect(Math.max(...lengths) - Math.min(...lengths), `seed ${String(seed)}`).toBeGreaterThan(
        1,
      );
      const cost = aux(trace, 'cost');
      expect(Number(cost['Huffman bits'])).toBeLessThan(Number(cost['fixed-length bits']));

      // And the codes are the right way round: a symbol that appears strictly more often is
      // never given a longer code than a rarer one. Symbols of equal weight may sit at
      // different depths, so only strict pairs are compared.
      const byWeight = [...frequencies(input.text).entries()];
      for (const [heavy, heavyWeight] of byWeight)
        for (const [light, lightWeight] of byWeight)
          if (heavyWeight > lightWeight)
            expect(
              (codes[heavy] ?? '').length,
              `seed ${String(seed)}: ${heavy} is commoner than ${light}`,
            ).toBeLessThanOrEqual((codes[light] ?? '').length);
    }
  });

  it('handles one distinct symbol and two', () => {
    expect(aux(huffmanTree.run({ text: 'aaaa' }), 'codes')).toEqual({ a: '0' });
    const two = aux(huffmanTree.run({ text: 'aab' }), 'codes') as Record<string, string>;
    expect(new Set(Object.values(two))).toEqual(new Set(['0', '1']));
  });

  it('codes a symbol that is also the label separator', () => {
    /**
     * A leaf is labelled `${symbol}:${weight}`, so a text containing ':' produces a leaf
     * labelled `::3` that the symbol cannot be taken back out of. Recovering the symbol from
     * the label filed that leaf's code under the empty string and left the symbol out of the
     * cost altogether. No generated seed reaches this — generateInput draws only from 'abcde' —
     * so the texts here are hand-made, and the expected numbers come from the merge above.
     */
    for (const text of ['a:b', 'aa:b:::ccc', 'ab:cab:ca']) {
      const trace = huffmanTree.run({ text });
      const codes = aux(trace, 'codes') as Record<string, string>;
      const freq = frequencies(text);
      expect(new Set(Object.keys(codes)), text).toEqual(new Set(freq.keys()));

      const coded = [...freq.entries()].reduce(
        (sum, [symbol, weight]) => sum + weight * (codes[symbol]?.length ?? 0),
        0,
      );
      expect(coded, text).toBe(optimalCost([...freq.values()]));

      const fixed = text.length * Math.max(1, Math.ceil(Math.log2(freq.size)));
      const cost = aux(trace, 'cost');
      expect(Number(cost['Huffman bits']), text).toBe(coded);
      expect(Number(cost['fixed-length bits']), text).toBe(fixed);
      expect(cost.saved, text).toBe(`${String(Math.round((1 - coded / fixed) * 100))}%`);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const input = huffmanTree.generateInput(seed);
      const a = huffmanTree.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(huffmanTree.run(input).events));
      expectValidLineReferences(huffmanTree, a);
    }
  });
});
