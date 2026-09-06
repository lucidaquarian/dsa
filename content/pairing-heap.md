# Pairing heap

## Intuition

A node holds a key and a list of children, each a heap in its own right. Merging two heaps is one comparison: the larger root becomes the newest child of the smaller. Insert is a merge with a one-node heap, decrease-key a cut and a merge. None of them look at more than two keys.

All the work is deferred to delete-min, which throws away the root and has to fold its children back into one heap. The obvious way — sweep left to right accumulating — is a disaster: it never shortens the child list, so a heap built by inserting n keys stays flat and every delete-min pays for the whole row again.

The fix is two passes. First, take the children two at a time and merge each pair, which halves the list and doubles the height of each piece. Then fold the results back together from the right. That single change is what buys the O(log n) amortised bound, and no simpler rule is known to.

The bound is amortised, so on a small heap the two folds cost the same and either can win. The gap opens over a long run.

## Pseudocode

```text
procedure MERGE(a, b)                       // one comparison
  if a.key ≤ b.key then a.children.append(b); return a
  b.children.append(a); return b

procedure DELETE_MIN(root)
  kids ← root.children
  paired ← [ ]
  for i ← 0, 2, 4, … while i + 1 < |kids|   // first pass, left to right
    paired.append(MERGE(kids[i], kids[i+1]))
  if |kids| is odd then paired.append(last kid)
  acc ← paired[last]                        // second pass, right to left
  for i ← |paired| − 2 down to 0
    acc ← MERGE(paired[i], acc)
  return acc
```

## Complexity

Merge, insert and find-min are O(1) worst case. Delete-min costs one comparison per child bar the first — O(k) for a root of degree k, and O(log n) amortised over any sequence. Decrease-key is O(1) worst case, and O(log log n) amortised at best. Space is O(n).

## When to use

When you want most of a Fibonacci heap's behaviour with a tenth of the code; the constant factors are tiny enough that it usually wins in practice.

## Pitfalls

Folding in one pass instead of two destroys the bound while returning every answer correctly, so a test that checks only the keys will not notice. And decrease-key needs parent pointers, which a plain merge does not maintain.
