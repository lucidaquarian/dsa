# Matrix transpose

## Intuition

Transposing reflects a matrix across its main diagonal: whatever sits at row *r*, column *c* ends up at row *c*, column *r*. Rows become columns and columns become rows.

Building the result in a second matrix is straightforward and costs a second matrix. Doing it in place needs one observation: the reflection pairs every cell with exactly one other, and swapping a pair does both halves of the job at once.

That makes the loop bounds the only real difficulty. The cells on the diagonal have *r* equal to *c*, so they map to themselves and must not be touched. Every other cell belongs to a pair with one member above the diagonal and one below. Walking the whole matrix visits each pair twice, swaps it back, and leaves the matrix exactly as it started — a bug that produces the right answer for a symmetric matrix and silently the wrong one otherwise.

So the inner loop starts at `c = r + 1`: above the diagonal only, each pair once.

A non-square matrix cannot be transposed in place at all, because the result has a different shape. Rectangular transposes either allocate, or perform a much fiddlier cycle-following permutation.

## Pseudocode

```text
procedure TRANSPOSE(m)
  n ← number of rows in m
  for r ← 0 to n − 1
    for c ← r + 1 to n − 1                  // above the diagonal only
      swap m[r][c], m[c][r]
  return m
```

## Complexity

Every pair above the diagonal is swapped once, so n(n−1)/2 swaps and O(n²) time — which is proportional to the number of cells, so it is linear in the size of the input. Space is O(1): no second matrix, and the diagonal is left alone.

## When to use

Switching between row-major and column-major layouts, reflecting an image, or as the first half of an in-place rotation, which is the next page. It also turns a column-wise pass into a row-wise one, which can matter a great deal for cache behaviour on large matrices.

## Pitfalls

Starting the inner loop at `c = 0` undoes the work. Attempting it in place on a rectangular matrix corrupts the data, since the destination cell does not exist. And on very large matrices the naive loop thrashes the cache in one direction; blocked transposes exist for that reason.
