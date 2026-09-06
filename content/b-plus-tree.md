# B+ tree (leaves hold the data, and are linked)

## Intuition

A B+ tree splits the two jobs a B-tree does at once. Every key lives in a leaf; the keys above are copies kept only as signposts, and the leaves are strung into one chain, smallest to largest.

Insertion descends to a leaf and drops the key in. When a leaf overflows it splits, the new leaf is spliced into the chain after the old one, and the first key of the right half is copied — not moved — upward, because a leaf may never lose data. An overflowing internal node behaves like a B-tree: its median moves up, since a signpost stores nothing. Only a split reaching the root adds a level.

The chain is the payoff. A range scan descends once to find the lower bound, then reads leaf after leaf along the chain, stopping when the keys pass the upper bound. It never climbs back into an internal node. A B-tree has no such chain, so its scan must walk back up through the nodes it came from.

## Pseudocode

```text
procedure RANGE(tree, lo, hi)
  node = tree.root
  while node is not a leaf
    node = the child whose separators cover lo
  out = empty list
  while node is not null
    for key in node.keys
      if key > hi then return out
      if key >= lo then append key to out
    node = node.next
  return out
```

## Complexity

- The height is O(log_m n), so the descent reads that many nodes.
- The scan then reads one leaf per m − 1 results, giving O(log n + k / m) reads for k results, with no revisits.
- Internal nodes hold no data, so more separators fit per block and the tree is shallower.
- Storage is O(n) plus the copied separators, O(n / m).

## When to use

- Database and file-system indexes, where scans and ordered iteration are common.
- Any workload asking for "every row between these two values".
- Prefer a plain B-tree when single-key lookups dominate and an early hit above the leaves beats the chain.

## Pitfalls

- Moving the separator up on a leaf split instead of copying it, which loses a key.
- Forgetting to splice a new leaf into the chain: every key is still reachable by descending, so only a scan notices.
- Comparing with the wrong strictness, sending a key equal to a separator into the left child.
