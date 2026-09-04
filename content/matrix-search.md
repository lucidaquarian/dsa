# Search a sorted matrix

## Intuition

A matrix where every row rises left to right and every column rises top to bottom is only partly ordered. Flattening it does not give a sorted list — the last value of a row can be larger than the first value of the next — so a plain binary search over the whole thing does not apply.

Start instead at the top-right corner. That cell is special: it is the largest in its row and the smallest in its column, so a single comparison against it rules out an entire line.

If it is larger than the target, everything below it in that column is larger still, so the whole column is out — step left. If it is smaller, everything to its left in that row is smaller still, so the whole row is out — step down. If it matches, you are done.

Each step removes one row or one column and never adds anything back, so the walk cannot last longer than rows + columns steps. It descends a staircase from the top-right to the bottom-left, and most of the matrix is never looked at.

The bottom-left corner works identically, with the two moves swapped. The other two corners do not: at the top-left both directions increase, so a comparison rules out nothing.

## Pseudocode

```text
procedure SEARCH(m, target)
  r ← 0; c ← cols − 1                       // the top-right corner
  while r < rows and c ≥ 0
    if m[r][c] = target then return (r, c)
    if m[r][c] > target then c ← c − 1       // its whole column is too big
    else r ← r + 1                           // its whole row is too small
  return not found
```

## Complexity

At most rows + columns steps, so O(rows + cols) — against O(rows × cols) for looking everywhere. Space is O(1). When the rows are also sorted relative to each other, a binary search over the flattened matrix does better at O(log(rows × cols)); this handles the weaker ordering.

## When to use

Range or threshold queries over a table sorted along both axes: scoreboards, tariff tables, and any grid built by two independent increasing keys.

## Pitfalls

Starting at the top-left or bottom-right corner cannot work, and the mistake only shows on some inputs. The matrix must actually be sorted both ways — nearly sorted is not enough, and the walk fails silently rather than looping forever.
