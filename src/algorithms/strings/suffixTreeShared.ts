/**
 * The suffix trie and the suffix tree as plain data, shared by the page that draws them and by
 * the input generator that has to know whether a text is worth drawing.
 *
 * Both are built from the definition: the trie holds one node per distinct substring, and the
 * tree is that trie with every run of single-child nodes collapsed onto one edge. Nothing here
 * is Ukkonen's algorithm — see `suffixTree.ts` for what that costs and why the page says so.
 */

/** The character appended so that no suffix is a prefix of another, which puts every one on a leaf. */
export const TERMINAL = '$';

export interface SuffixTrieNode {
  /** The substring spelt from the root to here; the root spells the empty string. */
  path: string;
  /** First character of a child's label to that child's path. */
  children: Map<string, string>;
  /** Start position of the suffix ending here, or -1 when this is not the end of one. */
  suffix: number;
}

/**
 * One node per distinct substring of `text`, plus the root. Insert every suffix, character by
 * character, reusing whatever is already there — the same loop as an ordinary trie, with the
 * suffixes as its dictionary.
 */
export function buildSuffixTrie(text: string): Map<string, SuffixTrieNode> {
  const nodes = new Map<string, SuffixTrieNode>([
    ['', { path: '', children: new Map(), suffix: -1 }],
  ]);
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i++) {
    let path = '';
    for (let j = i; j < chars.length; j++) {
      const c = chars[j] ?? '';
      const next = path + c;
      if (!nodes.has(next)) nodes.set(next, { path: next, children: new Map(), suffix: -1 });
      nodes.get(path)?.children.set(c, next);
      path = next;
    }
    const end = nodes.get(path);
    if (end) end.suffix = i;
  }
  return nodes;
}

export interface SuffixTreeNode {
  /** The substring spelt from the root to here. */
  path: string;
  /** The whole run of characters on the edge coming in. Empty at the root. */
  label: string;
  /** Steps from the root, which is edges rather than characters. */
  depth: number;
  /** First character of a child's label to that child's path. */
  children: Map<string, string>;
  /** Start position of the suffix this leaf spells, or -1 for the root and internal nodes. */
  suffix: number;
}

/**
 * The suffix trie with every chain of single-child nodes collapsed onto the edge below it.
 * Because the text ends in a terminal that occurs nowhere else, a node that ends a suffix can
 * never have children, so "one child" is the only test the collapse needs.
 */
export function compressSuffixTrie(
  trie: ReadonlyMap<string, SuffixTrieNode>,
): Map<string, SuffixTreeNode> {
  const out = new Map<string, SuffixTreeNode>([
    ['', { path: '', label: '', depth: 0, children: new Map(), suffix: -1 }],
  ]);
  const walk = (from: string, depth: number): void => {
    const node = trie.get(from);
    if (!node) return;
    for (const c of [...node.children.keys()].sort()) {
      let end = node.children.get(c) ?? '';
      let label = c;
      for (;;) {
        const here = trie.get(end);
        if (here?.children.size !== 1) break;
        const only = [...here.children.keys()][0] ?? '';
        label += only;
        end = here.children.get(only) ?? '';
      }
      out.set(end, {
        path: end,
        label,
        depth: depth + 1,
        children: new Map(),
        suffix: trie.get(end)?.suffix ?? -1,
      });
      out.get(from)?.children.set(c, end);
      walk(end, depth + 1);
    }
  };
  walk('', 0);
  return out;
}

/** Both structures in one call, which is what every caller here actually wants. */
export function suffixStructures(text: string): {
  trie: Map<string, SuffixTrieNode>;
  tree: Map<string, SuffixTreeNode>;
} {
  const trie = buildSuffixTrie(text);
  return { trie, tree: compressSuffixTrie(trie) };
}

/**
 * Suffix links between internal nodes: the node spelling `xα` links to the node spelling `α`.
 * They exist for free in a built tree and are what Ukkonen's construction walks to move from one
 * extension to the next without descending from the root again.
 */
export function suffixLinks(tree: ReadonlyMap<string, SuffixTreeNode>): Map<string, string> {
  const links = new Map<string, string>();
  for (const node of tree.values()) {
    if (node.path === '' || node.children.size === 0) continue;
    const target = node.path.slice(1);
    if (tree.has(target)) links.set(node.path, target);
  }
  return links;
}

/** Every leaf under `path`, which is every place the string that path spells occurs. */
export function leavesUnder(tree: ReadonlyMap<string, SuffixTreeNode>, path: string): number[] {
  const out: number[] = [];
  const walk = (at: string): void => {
    const node = tree.get(at);
    if (!node) return;
    if (node.children.size === 0 && node.suffix >= 0) out.push(node.suffix);
    for (const child of [...node.children.keys()].sort()) walk(node.children.get(child) ?? '');
  };
  walk(path);
  return out.sort((a, b) => a - b);
}
