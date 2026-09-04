# Spiral traversal

## Intuition

Read a matrix in a spiral: top row left to right, right column down, bottom row backwards, left column up, then inwards and repeat.

The tempting approach tracks a direction and a set of cells already seen, turning right whenever the next step would leave the matrix or revisit something. It works, and costs O(n) memory to remember where it has been.

Four boundaries do the same job with four integers. Keep a top, a bottom, a left and a right. Read the top row, then pull `top` down by one. Read the right column, then pull `right` in. Read the bottom row backwards, pull `bottom` up. Read the left column upwards, pull `left` in. Each edge read shrinks the rectangle, so nothing is ever visited twice and nothing needs remembering.

The subtlety is the last rectangle. When it is a single row, the top-row pass reads it and the bottom-row pass would then read it straight back in reverse. The same happens to a single column. Two guards — `top ≤ bottom` before the backwards pass, `left ≤ right` before the upwards one — are all that stands between a correct walk and a duplicated line, and no square input will show the difference.

## Pseudocode

```text
procedure SPIRAL(m)
  top ← 0; bottom ← rows − 1; left ← 0; right ← cols − 1
  while top ≤ bottom and left ≤ right
    for c ← left to right      output m[top][c]
    top ← top + 1
    for r ← top to bottom      output m[r][right]
    right ← right − 1
    if top ≤ bottom then                    // or a single row is read twice
      for c ← right down to left  output m[bottom][c]
    bottom ← bottom − 1
    if left ≤ right then                    // or a single column is
      for r ← bottom down to top  output m[r][left]
    left ← left + 1
```

## Complexity

Every cell is output exactly once, so O(rows × cols) time — linear in the input. Space is O(1) beyond the output: four integers, no visited set.

## When to use

Reading or filling a grid outside-in: spiral matrix generation, ring-by-ring image processing, and board-game scans that work from the edges towards the centre.

## Pitfalls

The two guards are the whole test suite for this function; a matrix one row or one column thick is the case to check. Reversing a loop bound by mistake reads a line backwards, which looks plausible in the middle of a long output.
