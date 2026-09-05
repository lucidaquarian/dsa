# Word search

## Intuition

Given a grid of letters and a word, is the word spelled out by some path of neighbouring cells, using no cell twice? The same backtracking shape as a maze, with a different test for progress: a cell may be stepped on only if its letter is the next one needed.

Every cell holding the first letter is a candidate start, and each is tried in turn. From a claimed cell the search looks at the four neighbours for the letter after it. Claiming stops a path doubling back onto itself, and the claim is released on the way out.

Releasing is easy to get wrong, because two different failures look alike. A cell that leads nowhere *for this path* may be essential to another one starting elsewhere, so the mark is not "this cell is useless" but "this cell is in the path I am building", and it lasts exactly as long as that path does.

The letters prune the search hard. Only neighbours holding the right letter are worth entering, so the branching factor is usually well below four and a wrong start dies after a step or two.

## Pseudocode

```text
procedure SEARCH(r, c, i)
  if off the grid, already claimed, or board[r][c] ≠ word[i]
    return false
  claim (r, c)
  if i is the last index
    return true
  for each of the four neighbours
    if SEARCH(neighbour, i + 1) return true
  release (r, c)                       // this path failed; another may need the cell
  return false

for every cell holding word[0]
  if SEARCH(cell, 0) return true
```

## Complexity

O(R·C·4^L) time in the worst case for a word of length L: every cell is a possible start and each step has up to four ways on. O(L) extra space for the call stack and the claims. A grid of one repeated letter is the bad case.

## When to use

The Boggle family of puzzles, and any question of the form "does this sequence appear as a connected path". When one grid is queried with many words, a trie of the whole list searched in a single pass beats running this once per word.

## Pitfalls

Failing to release the claim is the classic bug, and it does not always change the answer: it bites only when a later path needed the cell, so a test has to be built to catch it. Checking the letter before the bounds is the other one — an out-of-range index must be refused first.
