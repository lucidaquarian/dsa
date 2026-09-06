# Skip list

## Intuition

Searching a sorted linked list means walking every node, because a list cannot jump. A skip list keeps that list as level 0 and stacks express lanes over it: each key tosses a coin to decide how tall its tower is, so about half appear on level 1, a quarter on level 2, and so on.

A search starts in the top lane at the head and only ever goes right or down. Look at the next node in this lane; if its key is still at or below the target, move to it. If it overshoots, the answer lies between where you stand and that node, so drop a level — where the steps are shorter — and look again from the same place. You never look left: everything there was ruled out on the way in.

The keys halve with each lane up, so there are about log n lanes and a constant expected number of steps in each. That is a balanced tree's behaviour with no rotations and no case analysis: the balance comes from the coins.

Because it is probabilistic, the bound is expected, not guaranteed. A very unlucky set of flips gives every key a tower of height one, and the search degrades to walking the plain list.

## Pseudocode

```text
procedure SEARCH(list, target)
  node ← list.head
  for level ← list.height − 1 down to 0
    while node.next[level] ≠ nil and node.next[level].key ≤ target
      node ← node.next[level]              // still short: move right
  return node if node.key = target else nil

procedure INSERT(list, key)
  height ← 1
  while COIN() and height < maxHeight
    height ← height + 1                    // expected height 2
  splice key into levels 0 … height − 1
```

## Complexity

Expected O(log n) for search, insert and delete; O(n) in the worst case, when the towers come out flat. Space is O(n) expected, since the expected tower height is 1/(1−p), which is 2 for a fair coin.

## When to use

As a simpler alternative to a balanced tree, especially under concurrency: a skip list updates with local, lock-free splices where a tree needs rotations. Redis sorted sets and LevelDB's memtable use one.

## Pitfalls

Every level must be a subsequence of the one below, so an insert has to splice into every level of its tower, not just the top. And the guarantee is expected only: a run of unlucky flips gives no bound at all.
