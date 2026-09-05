# Triangle minimum path

## Intuition

A triangle has one number in the top row, two in the next, and so on. From position `c` in row `r` the only steps are to `c` or `c + 1` in row `r + 1`. The cheapest route from the apex to the bottom is wanted.

Working downwards is awkward: a cell's best total from the top says nothing about which child to prefer, so the sweep must keep every partial answer alive. Turn it round. Ask instead what each cell is worth *looking down*: the cheapest total from here to the bottom. Then the bottom row answers itself, since there is nothing below it, and a cell in row `r` is its own value plus the smaller of its two children in row `r + 1`.

That direction has a bonus. A cell is read exactly twice — once by each parent — and after row `r` is built, row `r + 1` is never consulted again. So the answer can be written straight over the input. The triangle is destroyed as it is solved, no second table is allocated, and the apex ends up holding the answer. On the canvas each row is overwritten in turn, upwards.

## Pseudocode

```text
procedure MINIMUM-TOTAL(tri)
  for r := rows - 2 down to 0 do
    for c := 0 to r do
      tri[r][c] := tri[r][c] + min(tri[r + 1][c], tri[r + 1][c + 1])
  return tri[0][0]
```

## Complexity

Row `r` holds `r + 1` cells and each costs one comparison and one addition, so the work is `1 + 2 + ... + n`, which is `n(n + 1)/2` and therefore `O(n²)` in the number of rows. Space beyond the triangle itself is a single accumulator, so `O(1)`.

## When to use

Whenever a layered structure is read backwards from a base case, and the input may be consumed. The same rewrite turns any bottom-up table whose rows depend only on the row beneath into a one-row or in-place computation.

## Pitfalls

Overwriting in the wrong direction: sweeping rows top-down clobbers values that later rows still need. Reconstructing the route afterwards means comparing children in the *rewritten* triangle, not the original — the original values are gone. And if the caller still wants its input, copy first; in-place is a promise to destroy it.
