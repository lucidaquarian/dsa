import { describe, expect, it } from 'vitest';
import { compressTrie, radixTree, storedWords } from '@/algorithms/strings/radixTree';
import { buildTrie, completionsUnder, trie } from '@/algorithms/strings/trie';
import {
  cleanQuery,
  cleanWords,
  generateRadixInput,
  generateTrieInput,
  type RadixInput,
  type TrieInput,
} from '@/algorithms/strings/trieInput';
import { sourceLines } from '@/engine/registry';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);

const lastSnapshot = (trace: Trace<'graph'>): GraphSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const asStrings = (state: unknown): Record<string, string> =>
  Object.fromEntries(
    Object.entries((state ?? {}) as Record<string, unknown>).map(([k, v]) => [k, String(v)]),
  );

const listed = (value: string | undefined): string[] =>
  value === undefined || value === 'none' ? [] : value.split(' ').sort();

/** The trie page's four queries, with the ones a test does not care about left empty. */
type Query = Partial<TrieInput> & { words: string };
const full = (input: Query): TrieInput => ({ word: '', prefix: '', remove: '', ...input });

/** What the trie page reports at the end, as plain strings. */
const reported = (input: Query): Record<string, string> =>
  asStrings(lastSnapshot(trie.run(full(input))).auxiliary.result?.state);

/**
 * The independent reference: the dictionary as a plain array, a whole-word search as `Set.has`,
 * a prefix search as `String.startsWith`, a delete as `Set.delete`. Nothing here consults a trie.
 */
const byHand = (raw: Query) => {
  const input = full(raw);
  const words = cleanWords(input.words);
  const word = cleanQuery(input.word);
  const prefix = cleanQuery(input.prefix);
  const removed = cleanQuery(input.remove);
  const dictionary = new Set(words);
  const left = new Set(words);
  if (dictionary.has(removed)) left.delete(removed);
  return {
    words,
    word,
    prefix,
    removed,
    isWord: dictionary.has(word),
    /** The whole-word query is still spelt by a node when some word extends it. */
    wordPathExists: words.some((w) => w.startsWith(word)),
    isPrefix: words.some((w) => w.startsWith(prefix)),
    completions: words.filter((w) => w.startsWith(prefix)).sort(),
    deleted: dictionary.has(removed),
    left: [...left].sort(),
  };
};

describe('Trie: insert, search and prefix', () => {
  it('answers whole-word, prefix and autocomplete queries the way a plain word list does', () => {
    for (const seed of SEEDS) {
      const input = generateTrieInput(seed);
      const want = byHand(input);
      const got = reported(input);
      const at = `seed ${seed}`;
      expect(got['is a word'], `${at}: "${want.word}" as a word`).toBe(want.isWord ? 'yes' : 'no');
      expect(got['is a prefix'], `${at}: "${want.prefix}" as a prefix`).toBe(
        want.isPrefix ? 'yes' : 'no',
      );
      expect(listed(got.completions), `${at}: completions of "${want.prefix}"`).toEqual(
        want.completions,
      );
    }
  });

  it('separates a prefix hit from a word hit', () => {
    // "car" is spelt by a node (card and care hang off it) but no word ends there, so the prefix
    // search says yes and the whole-word search says no. This is the distinction the page exists
    // for, and the only thing separating the two answers is the end-of-word mark.
    const split = reported({ words: 'cat,card,care,dog,do,doe', word: 'car', prefix: 'car' });
    expect(split['is a prefix']).toBe('yes');
    expect(split['is a word']).toBe('no');
    // The same dictionary plus the word "car" flips only the whole-word answer.
    const both = reported({ words: 'car,cat,card,care,dog,do', word: 'car', prefix: 'car' });
    expect(both['is a prefix']).toBe('yes');
    expect(both['is a word']).toBe('yes');
    // A path that runs out part way fails both.
    const neither = reported({ words: 'ant,and,ape,apt,arc', word: 'zip', prefix: 'zip' });
    expect(neither['is a prefix']).toBe('no');
    expect(neither['is a word']).toBe('no');
    // A word that is also a proper prefix of longer words is both at once.
    const nested = reported({ words: 'sun,sung,sunk,sum,sit', word: 'sun', prefix: 'sun' });
    expect(nested['is a word']).toBe('yes');
    expect(listed(nested.completions)).toEqual(['sun', 'sung', 'sunk']);
  });

  it('autocompletes with exactly the words under the prefix node, and no others', () => {
    const cases: [string, string][] = [
      ['car,card,care,cat,dog,do', 'ca'],
      ['car,card,care,cat,dog,do', 'do'],
      ['car,card,care,cat,dog,do', ''],
      ['to,tea,ted,ten,inn,in', 'te'],
      ['hi,his,hit,her,here', 'her'],
      ['low,lot,lots,log,lo', 'lo'],
      ['ant,and,ape,apt,arc', 'zz'],
    ];
    for (const [words, prefix] of cases) {
      const want = cleanWords(words)
        .filter((w) => w.startsWith(prefix))
        .sort();
      const got = listed(reported({ words, word: prefix, prefix }).completions);
      expect(got, `completions of "${prefix}" in ${words}`).toEqual(want);
      // Nothing outside the subtree may leak in: every suggestion starts with the prefix, and
      // every suggestion is a word in the dictionary.
      for (const suggestion of got) {
        expect(suggestion.startsWith(prefix), `${suggestion} starts with ${prefix}`).toBe(true);
        expect(cleanWords(words)).toContain(suggestion);
      }
    }
  });

  it('marks a node as ending a word exactly when some word ends there', () => {
    // Checked against the definition rather than the construction: a node is a word if and only
    // if its own spelling is in the dictionary.
    for (const seed of SEEDS) {
      const words = cleanWords(generateTrieInput(seed).words);
      const dictionary = new Set(words);
      const nodes = buildTrie(words);
      for (const [path, node] of nodes)
        expect(node.isWord, `seed ${seed}: node "${path}"`).toBe(dictionary.has(path));
      // Every prefix of every word is a node, and nothing else is.
      const paths = new Set<string>(['']);
      for (const word of words) for (let k = 1; k <= word.length; k++) paths.add(word.slice(0, k));
      expect([...nodes.keys()].sort()).toEqual([...paths].sort());
      // And the completions helper agrees with filtering the word list.
      for (const path of paths)
        expect(completionsUnder(nodes, path).sort()).toEqual(
          words.filter((w) => w.startsWith(path)).sort(),
        );
    }
  });

  it('reuses a shared branch instead of adding a second one', () => {
    // Six words over four distinct first characters: if a link were overwritten or duplicated
    // rather than reused, the node count would move and a word would be lost.
    const words = ['car', 'card', 'care', 'cat', 'dog', 'do'];
    const nodes = buildTrie(words);
    expect(nodes.size).toBe(10);
    const trace = trie.run(full({ words: words.join(','), word: 'car', prefix: 'c' }));
    const last = lastSnapshot(trace);
    expect(Object.keys(last.nodes).length).toBe(10);
    // A trie is a tree: every node but the root has exactly one incoming edge.
    expect(Object.keys(last.edges).length).toBe(9);
    // Every word survives, so nothing was overwritten on the way in.
    expect(
      listed(reported({ words: words.join(','), word: 'car', prefix: '' }).completions),
    ).toEqual([...words].sort());
  });

  it('ends with the trie drawn and the end-of-word marks left in place', () => {
    const trace = trie.run(full({ words: 'car,card,care,cat,dog,do', word: 'car', prefix: 'car' }));
    const last = lastSnapshot(trace);
    expect(Object.keys(last.nodes).length).toBeGreaterThan(Object.keys(trace.initial.nodes).length);
    const marked = Object.values(last.nodes)
      .filter((n) => typeof n.meta.w === 'string')
      .map((n) => String(n.meta.w))
      .sort();
    expect(marked).toEqual(['car', 'card', 'care', 'cat', 'do', 'dog']);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of SEEDS) {
      const input = generateTrieInput(seed);
      const first = trie.run(input);
      expect(JSON.stringify(first.events), `seed ${seed}`).toBe(
        JSON.stringify(trie.run(input).events),
      );
      expectValidLineReferences(trie, first);
    }
    for (const input of [
      { words: '', word: '', prefix: '', remove: '' },
      { words: 'a', word: '', prefix: '', remove: 'a' },
      { words: 'a,ab,abc', word: 'abcd', prefix: 'ab', remove: 'abc' },
      { words: 'ant,and,ape', word: 'zip', prefix: 'zip', remove: 'zip' },
      { words: 'CAR, card ; care!', word: 'Car', prefix: 'CA', remove: 'Card' },
      { words: 'do,dog', word: 'do', prefix: 'do', remove: 'do' },
    ])
      expectValidLineReferences(trie, trie.run(input));
  });

  it('generates dictionaries that reach all three outcomes', () => {
    // A generator that only ever produced a word hit would never show the distinction, and a
    // generator that never failed a walk would never show a search stopping early.
    const outcomes = new Set<string>();
    for (const seed of SEEDS) {
      const want = byHand(generateTrieInput(seed));
      outcomes.add(want.isWord ? 'word' : want.wordPathExists ? 'prefix-only' : 'absent');
      expect(want.words.length, `seed ${seed}`).toBeGreaterThan(1);
    }
    expect([...outcomes].sort()).toEqual(['absent', 'prefix-only', 'word']);
  });
});

describe('Trie: delete', () => {
  it('leaves exactly the dictionary with that word taken out', () => {
    for (const seed of SEEDS) {
      const input = generateTrieInput(seed);
      const want = byHand(input);
      const got = reported(input);
      expect(got.deleted, `seed ${seed}: "${want.removed}" was stored`).toBe(
        want.deleted ? 'yes' : 'no',
      );
      expect(listed(got['words left']), `seed ${seed}: what is left`).toEqual(want.left);
    }
  });

  it('keeps a longer word when the word deleted is a prefix of it', () => {
    // The case a delete that cut the whole path would break: "car" and "card" share every node
    // of "car", so removing "car" may only take the mark off.
    const got = reported({ words: 'car,card', remove: 'car', prefix: 'car' });
    expect(got.deleted).toBe('yes');
    expect(listed(got['words left'])).toEqual(['card']);
    expect(got.pruned).toBe('0');
    // "card" is still there to be found afterwards, checked by asking the page for it directly.
    const after = reported({ words: 'card', word: 'card', prefix: 'car' });
    expect(after['is a word']).toBe('yes');
    // Same shape with a branch: deleting "bat" must not disturb "bath", "bad" or "bag".
    const branch = reported({ words: 'bat,bath,bad,bag', remove: 'bat' });
    expect(listed(branch['words left'])).toEqual(['bad', 'bag', 'bath']);
    expect(branch.pruned).toBe('0');
  });

  it('leaves the shared prefix intact when the deleted word branches off it', () => {
    // "card" and "care" share "car". Deleting "card" may prune only the "d", because "car" is
    // still carrying "care" underneath it.
    const got = reported({ words: 'card,care', remove: 'card', prefix: 'car' });
    expect(listed(got['words left'])).toEqual(['care']);
    expect(got.pruned).toBe('1');
    // The nodes for "c", "a", "r" and "e" all survive, so "care" is still spelt out in full.
    const trace = trie.run(full({ words: 'card,care', remove: 'card' }));
    const last = lastSnapshot(trace);
    expect(Object.keys(last.nodes).sort()).toEqual(['n', 'nc', 'nca', 'ncar', 'ncare']);
  });

  it('prunes exactly the nodes nothing needs any more', () => {
    // The reference is counted by hand: a node dies when no remaining word runs through it.
    const cases: [string, string][] = [
      ['card,care', 'card'],
      ['car,card', 'car'],
      ['ant,and,ape,apt,arc', 'arc'],
      ['sun,sung,sunk,sum,sit', 'sun'],
      ['in,inn', 'inn'],
      ['hi,his,hit,her,here', 'here'],
      ['low,lot,lots,log,lo', 'lots'],
      ['solo', 'solo'],
      ['solo', 'sol'],
      ['solo', 'zebra'],
    ];
    for (const [words, remove] of cases) {
      const dictionary = cleanWords(words);
      const left = dictionary.filter((w) => w !== remove);
      // Nodes needed afterwards: the root plus every prefix of every remaining word.
      const needed = new Set<string>(['']);
      for (const w of left) for (let k = 1; k <= w.length; k++) needed.add(w.slice(0, k));
      const before = buildTrie(dictionary).size;
      const wasStored = dictionary.includes(remove);
      const got = reported({ words, remove });
      const at = `delete "${remove}" from ${words}`;
      expect(listed(got['words left']), at).toEqual([...left].sort());
      expect(Number(got.nodes), `${at}: nodes left`).toBe(wasStored ? needed.size : before);
      expect(Number(got.pruned), `${at}: nodes pruned`).toBe(wasStored ? before - needed.size : 0);
    }
  });

  it('refuses to delete a path that is only a prefix, and leaves the drawing consistent', () => {
    // Deleting "car" from {card, care} would take both words with it if the path were cut.
    const got = reported({ words: 'card,care', remove: 'car' });
    expect(got.deleted).toBe('no');
    expect(got.pruned).toBe('0');
    expect(listed(got['words left'])).toEqual(['card', 'care']);
    // Deleting the last word empties the dictionary but keeps the root on screen.
    const emptied = reported({ words: 'solo', remove: 'solo' });
    expect(listed(emptied['words left'])).toEqual([]);
    const trace = trie.run(full({ words: 'solo', remove: 'solo' }));
    const last = lastSnapshot(trace);
    expect(Object.keys(last.nodes)).toEqual(['n']);
    expect(Object.keys(last.edges)).toEqual([]);
    // Whatever is drawn stays a tree: one incoming edge for every node but the root.
    for (const [words, remove] of [
      ['card,care', 'card'],
      ['sun,sung,sunk,sum,sit', 'sun'],
      ['ant,and,ape,apt,arc', 'arc'],
    ] as [string, string][]) {
      const snapshot = lastSnapshot(trie.run(full({ words, remove })));
      expect(Object.keys(snapshot.edges).length, `${words} minus ${remove}`).toBe(
        Object.keys(snapshot.nodes).length - 1,
      );
    }
  });
});

describe('the code shown beside the trie', () => {
  /**
   * The displayed `complete` walked `node.children` straight through, in whatever order the
   * words happened to arrive, while everything else about the page is alphabetical: `childrenOf`
   * sorts, the layout puts the leaves left to right in that order, and `completionsUnder` is
   * documented a to z. On the dictionary `low,lot,lots,log,lo` the code as shown suggests
   * lo, low, lot, lots, log under "lo" where the page prints and draws lo, log, lot, lots, low —
   * so the listing a reader transcribes produced a different suggestion list, and a different
   * walk, from the one on screen beside it.
   *
   * The pins below judge the listing by what it computes rather than by its text. The walk line
   * is found by text and not by number, so re-wrapping the listing cannot drift them; the child
   * order is read off that line; and the listing's own insert, find and complete, written out
   * here, are then run over the page's dictionary and compared against both the suggestion list
   * the closing sentence names and every child the walk narrates stepping down to. Putting a Map
   * iteration back selects the insertion-order reference and both comparisons fail together.
   */
  const walkLine = sourceLines(trie.source.ts).find((l) => /walk\(.*spelt \+ c\)/.test(l)) ?? '';

  /** A node of the trie the listing builds: one Map per node, keyed as the words arrive. */
  interface Shown {
    children: Map<string, Shown>;
    isWord: boolean;
  }
  /** How the displayed walk orders one node's children before stepping down into them. */
  type ChildOrder = (keys: readonly string[]) => string[];
  const alphabetical: ChildOrder = (keys) => [...keys].sort();
  const asTyped: ChildOrder = (keys) => [...keys];

  /**
   * The listing's `insert`, `find` and `complete` written out, with only the child order left as
   * a parameter — that order is the single thing taken from the displayed line. `descents`
   * records each child the walk steps down to, which is what the walk line narrates one step at
   * a time.
   */
  const asShownBy = (
    order: ChildOrder,
    words: readonly string[],
    prefix: string,
  ): { suggestions: string[]; descents: string[] } => {
    const root: Shown = { children: new Map(), isWord: false };
    for (const word of words) {
      let node = root;
      for (const c of word) {
        let next = node.children.get(c);
        if (next === undefined) {
          next = { children: new Map(), isWord: false };
          node.children.set(c, next);
        }
        node = next;
      }
      node.isWord = true;
    }
    let start: Shown | undefined = root;
    for (const c of prefix) start = start?.children.get(c);
    const suggestions: string[] = [];
    const descents: string[] = [];
    const walk = (node: Shown, spelt: string): void => {
      if (node.isWord) suggestions.push(spelt);
      for (const c of order([...node.children.keys()])) {
        const child = node.children.get(c);
        if (child === undefined) continue;
        descents.push(spelt + c);
        walk(child, spelt + c);
      }
    };
    if (start !== undefined) walk(start, prefix);
    return { suggestions, descents };
  };

  const narration = (input: TrieInput): string[] =>
    trie.run(input).events.flatMap((e) => (typeof e.message === 'string' ? [e.message] : []));

  /** Every child the walk narrates stepping down to, in the order the steps were emitted. */
  const descentsNarrated = (messages: readonly string[]): string[] =>
    messages.flatMap((m) => {
      const step = /^Walking down to "([^"]+)", one character longer than its parent\.$/.exec(m);
      const child = step?.[1];
      return child === undefined ? [] : [child];
    });

  it('walks the children of a node in the order the page completes in', () => {
    expect(walkLine, 'trie: the listing never steps down to a child').not.toBe('');
    expect(walkLine, 'trie: the listing walks the children unordered').toMatch(
      /\[\.\.\.node\.children\.keys\(\)\]\.sort\(\)/,
    );
  });

  it('suggests and walks exactly what the listing beside it would', () => {
    // The order the displayed line puts a node's children in; nothing else is read off it.
    const sorts = walkLine.includes('.sort()');
    const overTheMap = /\bof node\.children(?:\.keys\(\)|\.values\(\)|\.entries\(\))?\)/.test(
      walkLine,
    );
    expect(
      sorts !== overTheMap,
      `trie: cannot tell what order this walks children in: "${walkLine}"`,
    ).toBe(true);
    const shown = sorts ? alphabetical : asTyped;

    const cases: [string, TrieInput][] = [
      ...SEEDS.map((seed): [string, TrieInput] => [`seed ${seed}`, generateTrieInput(seed)]),
      // Under "ba" the words arrive t, h, d, g, n, so insertion order gives bat, bath, bad, bag,
      // ban where alphabetical gives bad, bag, ban, bat, bath. Written out as well as generated,
      // so the guard at the end cannot go slack if the generator's dictionaries change.
      ['bat under ba', { words: 'bat,bath,bad,bag,ban', word: 'bat', prefix: 'ba', remove: 'bat' }],
      // The same disagreement at the root, with an empty prefix walking the whole trie: d before
      // c as the words were typed, c before d in order.
      ['the whole trie', { words: 'dog,do,car,card', word: 'car', prefix: '', remove: 'do' }],
      // And one where the orders part company a level below the prefix node rather than at it.
      ['he under h', { words: 'hi,his,hit,her,here', word: 'he', prefix: 'h', remove: 'here' }],
    ];

    const separating: string[] = [];
    for (const [label, input] of cases) {
      const words = cleanWords(input.words);
      const prefix = cleanQuery(input.prefix);
      const at = `trie: "${prefix}" in ${input.words} (${label})`;
      const inOrder = asShownBy(alphabetical, words, prefix);
      if (JSON.stringify(asShownBy(asTyped, words, prefix)) !== JSON.stringify(inOrder))
        separating.push(label);
      const would = asShownBy(shown, words, prefix);

      const messages = narration(input);
      const sentence = messages.filter((m) => m.startsWith(`Under "${prefix}" the trie holds `));
      expect(sentence, `${at}: the closing sentence`).toHaveLength(1);
      const said = /the trie holds (\d+) words?(?:: ([^.]*))?\./.exec(sentence[0] ?? '');
      const named = said?.[2];
      // Every suggestion the page names, in the order it names them, against the list the code
      // on screen would have collected.
      expect(named === undefined ? [] : named.split(', '), `${at}: the suggestions named`).toEqual(
        would.suggestions,
      );
      expect(Number(said?.[1]), `${at}: the count the sentence opens with`).toBe(
        would.suggestions.length,
      );
      // And every step down, over the whole run: the sentence is said once but the walk line
      // narrates once per child, and an order can only be wrong in the middle of a sequence.
      expect(descentsNarrated(messages), `${at}: the order the children are walked`).toEqual(
        would.descents,
      );
      // The listing agreeing with the page is only worth something because the page is right,
      // so the page's own order is checked against the dictionary filtered and sorted.
      expect(inOrder.suggestions, `${at}: a to z`).toEqual(
        words.filter((w) => w.startsWith(prefix)).sort(),
      );
    }

    // The two orders coincide on most of these — under "sun" the words arrive alphabetically
    // already — so a pin written only against those would pass whichever way the listing walked.
    // These are the dictionaries that tell the two apart, and the written-out ones always do.
    for (const must of ['bat under ba', 'the whole trie', 'he under h'])
      expect(separating, `trie: ${must} no longer separates the two walk orders`).toContain(must);
    expect(
      separating.filter((l) => l.startsWith('seed ')).length,
      'trie: no generated dictionary reaches a node whose children arrive out of order',
    ).toBeGreaterThan(0);
  });
});

/** What the radix page reports at the end. */
const radixReported = (input: RadixInput): Record<string, string> =>
  asStrings(lastSnapshot(radixTree.run(input)).auxiliary.result?.state);

describe('Compressed trie (radix tree)', () => {
  it('stores exactly the words the plain trie stores', () => {
    for (const seed of SEEDS) {
      const input = generateRadixInput(seed);
      const words = cleanWords(input.words);
      // Reference: the word list itself, and the plain trie's own marked nodes.
      const fromTrie = [...buildTrie(words).values()]
        .filter((n) => n.isWord)
        .map((n) => n.path)
        .sort();
      expect(fromTrie, `seed ${seed}: the plain trie`).toEqual([...words].sort());
      expect(storedWords(compressTrie(buildTrie(words))), `seed ${seed}: compressed`).toEqual(
        [...words].sort(),
      );
      expect(listed(radixReported(input).stored), `seed ${seed}: reported`).toEqual(
        [...words].sort(),
      );
    }
  });

  it('needs strictly fewer nodes than the plain trie when prefixes run together', () => {
    for (const seed of SEEDS) {
      const input = generateRadixInput(seed);
      const words = cleanWords(input.words);
      const plain = buildTrie(words);
      const compressed = compressTrie(plain);
      const at = `seed ${seed}: ${input.words}`;
      expect(compressed.size, at).toBeLessThan(plain.size);
      const got = radixReported(input);
      expect(Number(got['trie nodes']), at).toBe(plain.size);
      expect(Number(got['radix nodes']), at).toBe(compressed.size);
      expect(Number(got.saved), at).toBe(plain.size - compressed.size);
      // The drawing agrees with the count, and is still a tree.
      const last = lastSnapshot(radixTree.run(input));
      expect(Object.keys(last.nodes).length, at).toBe(compressed.size);
      expect(Object.keys(last.edges).length, at).toBe(compressed.size - 1);
    }
  });

  it('keeps only the nodes a dictionary actually needs', () => {
    // The definition, checked independently: a node survives compression exactly when it is the
    // root, ends a word, or is a branch point of the plain trie.
    for (const seed of SEEDS) {
      const words = cleanWords(generateRadixInput(seed).words);
      const plain = buildTrie(words);
      const want = [...plain.values()]
        .filter((n) => n.path === '' || n.isWord || n.children.size > 1)
        .map((n) => n.path)
        .sort();
      expect([...compressTrie(plain).keys()].sort(), `seed ${seed}`).toEqual(want);
      // And every label is the run of characters between a node and its parent.
      for (const node of compressTrie(plain).values()) {
        if (node.path === '') continue;
        expect(node.path.endsWith(node.label), `seed ${seed}: ${node.path}`).toBe(true);
        const parent = node.path.slice(0, node.path.length - node.label.length);
        expect(compressTrie(plain).has(parent), `parent of ${node.path}`).toBe(true);
      }
    }
  });

  it('reports a query that stops part way through a label as a miss', () => {
    for (const seed of SEEDS) {
      const input = generateRadixInput(seed);
      const words = cleanWords(input.words);
      const got = radixReported(input);
      const at = `seed ${seed}: ${input.words}`;
      // The whole-word query is checked against a plain Set, and the stub against the same.
      expect(got['is a word'], `${at}: "${input.word}"`).toBe(
        words.includes(cleanQuery(input.word)) ? 'yes' : 'no',
      );
      expect(got['stub is a word'], `${at}: "${input.stub}"`).toBe(
        words.includes(cleanQuery(input.stub)) ? 'yes' : 'no',
      );
      // Every generated stub is a real prefix of some word, so a trie would have a node for it —
      // and yet it is not stored, which is exactly the case whole-label matching has to reject.
      const stub = cleanQuery(input.stub);
      expect(
        words.some((w) => w.startsWith(stub)),
        `${at}: "${stub}" is a live prefix`,
      ).toBe(true);
      expect(words.includes(stub), `${at}: "${stub}" is not a word`).toBe(false);
      expect(got['stub is a word'], at).toBe('no');
    }
  });

  it('misses in every way a whole-label match can, and hits when the labels spell the query', () => {
    const cases: [string, string, string][] = [
      // words, query, expected answer
      ['water,wave,wax', 'wave', 'yes'],
      ['water,wave,wax', 'water', 'yes'],
      ['water,wave,wax', 'wat', 'no'], // stops inside the label "ter"
      ['water,wave,wax', 'wate', 'no'], // stops inside the label "ter"
      ['water,wave,wax', 'waters', 'no'], // runs past the end of the tree
      ['water,wave,wax', 'wale', 'no'], // no edge starts with 'l'
      ['water,wave,wax', 'wa', 'no'], // a real node, but no word ends there
      ['water,wave,wax', 'q', 'no'], // nothing starts with 'q'
      ['in,inn,inner', 'in', 'yes'],
      ['in,inn,inner', 'inne', 'no'], // stops inside the label "er"
      ['in,inn,inner', 'inner', 'yes'],
    ];
    for (const [words, query, want] of cases) {
      const got = radixReported({ words, word: query, stub: query });
      expect(got['is a word'], `"${query}" in ${words}`).toBe(want);
      // The plain word list is the reference for every one of them.
      expect(want).toBe(cleanWords(words).includes(cleanQuery(query)) ? 'yes' : 'no');
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of SEEDS) {
      const input = generateRadixInput(seed);
      const first = radixTree.run(input);
      expect(JSON.stringify(first.events), `seed ${seed}`).toBe(
        JSON.stringify(radixTree.run(input).events),
      );
      expectValidLineReferences(radixTree, first);
    }
    for (const input of [
      { words: '', word: '', stub: '' },
      { words: 'a', word: 'a', stub: '' },
      { words: 'solo', word: 'sol', stub: 'so' },
      { words: 'ab,ac', word: 'ab', stub: 'a' },
      { words: 'WATER, wave ; wax!', word: 'Wave', stub: 'wat' },
    ])
      expectValidLineReferences(radixTree, radixTree.run(input));
  });
});
