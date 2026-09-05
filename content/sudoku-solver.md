# Sudoku solver

## Intuition

A Sudoku has no formula, only a rule: every row, column and three-by-three box holds each digit once. That rule says which digits are *impossible* in a square, never which is right.

So the solver guesses. It takes the first blank square, works out which digits break no rule there, and writes the first of them in. That digit is not an answer, it is an assumption; the solver carries on as though it were true, filling the next blank the same way. If it was wrong, the contradiction shows up later as a square with no legal digit at all, and the failure is handed back up: erase, try the next candidate, and if there are none, hand the failure up again.

Two things make this practical. A wrong guess is usually caught within a few squares rather than at the end, because the rule prunes so aggressively. And the search is complete: every digit is tried in every square, so a report of no solution means there is none.

Human solvers work differently: they hunt for squares with exactly one candidate and never guess. That is constraint propagation, and it would cut this search dramatically. The page leaves it out on purpose, so what stays visible is the guess and the retreat.

## Pseudocode

```text
procedure SOLVE(board)
  cell ← first blank square
  if there is none
    return true                        // the board is full and legal
  for d in 1..9
    if d appears in cell's row, column, or box
      continue
    write d into cell
    if SOLVE(board) return true
    erase cell                         // the guess led nowhere
  return false                         // nothing fits here; back up
```

## Complexity

O(9^b) in the worst case for b blanks, which is wildly pessimistic: the rule check rejects most branches at once, and ordinary puzzles need well under a thousand placements. O(b) space for the call stack. Puzzles built to defeat this method exist and take minutes.

## When to use

Any constraint problem where candidates are cheap to test and there is no better move than guessing: n-queens, graph colouring, cryptarithms.  Picking the most constrained square instead of the first blank makes it far faster.

## Pitfalls

Not erasing a failed guess is the bug the whole method turns on: the board quietly accumulates digits that follow from nothing. Checking the box needs the right arithmetic — its corner is at `r - r % 3`. And an unsolvable board should be reported as such rather than left half-filled.
