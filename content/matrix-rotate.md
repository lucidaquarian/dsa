# Rotate a matrix 90° in place

## Intuition

A quarter turn clockwise sends row *r* to column n−1−r. Moving each cell straight to its destination means chasing cycles of four — cell A displaces B, which displaces C, which displaces D, which lands where A was. It works, and the index arithmetic is unpleasant enough to get wrong.

There is a much easier route. Reflect the matrix across its main diagonal, then reverse each row. Two passes, both of them things you already know how to do.

Why it works is easiest to see by watching what happens to one row. The transpose sends row *r* into column *r*, reading downwards. The rotation needs it in column n−1−r, still reading downwards. Reversing each row afterwards moves column *r* to column n−1−r and leaves the vertical order alone. Between them, the two passes do exactly the rotation and nothing else.

Anticlockwise is the same two passes in the other order: reverse each row first, then reflect. A half turn is simpler still — reverse the row order, then reverse each row.

## Pseudocode

```text
procedure ROTATE-CLOCKWISE(m)
  n ← number of rows in m
  for r ← 0 to n − 1                        // step one: reflect
    for c ← r + 1 to n − 1
      swap m[r][c], m[c][r]
  for each row in m                         // step two: reverse each row
    i ← 0; j ← n − 1
    while i < j
      swap row[i], row[j]; i ← i + 1; j ← j − 1
  return m
```

## Complexity

Both passes touch every cell a constant number of times: n(n−1)/2 swaps for the reflection and about n²/2 for the reversals. O(n²) time, which is linear in the number of cells, and O(1) space.

## When to use

Rotating images and tile maps without allocating a second buffer, and anywhere memory is tight enough that a copy is not free. Four turns bring the matrix back to itself, which makes it easy to test.

## Pitfalls

Doing the two passes in the wrong order gives an anticlockwise turn — right shape, wrong direction, and easy to miss on a symmetric example. Only square matrices can be rotated in place. And the same `c = r + 1` bound as the transpose applies: reflecting the whole matrix undoes itself.
