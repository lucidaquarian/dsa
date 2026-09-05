# N-queens

## Intuition

Place n queens on an n×n board so that no two share a row, a column or a diagonal. Two queens on one row always attack each other, so every solution holds exactly one queen per row, and the problem shrinks to choosing a column for each row.

That is still nⁿ choices, far too many to try. What rescues it is that a partial arrangement can be refuted long before it is finished: if the queens already placed conflict, nothing put below them can help, so the whole subtree under that partial arrangement is discarded unexamined.

So the search walks down the rows. In each row it tries the columns no earlier queen covers, commits to one, and descends. When a row offers nothing, it hands the failure back up: the queen above was wrong, and she moves on. That is backtracking — guess, carry on as though the guess were right, and undo it the moment the rest of the board says otherwise.

The board and the tree answer different questions. The board holds the one guess being tried now. The tree keeps every guess ever made, so the dead branches stay on screen as the parts of the space that have been ruled out.

## Pseudocode

```text
procedure SOLVE(cols, row, n)
  if row = n then return true              // every row holds a queen
  for col ← 0 to n − 1
    if ATTACKED(cols, row, col) then continue
    cols[row] ← col                        // commit to the guess
    if SOLVE(cols, row + 1, n) then return true
    cols[row] ← −1                         // it led nowhere: take her back
  return false                             // no column fits, so an earlier row is wrong
```

## Complexity

The tree has n branches at each of n levels, so a blind walk is O(nⁿ), and testing a square against the rows above costs O(n). Refusing to extend an attacked position prunes it to roughly O(n!), since no two queens may share a column. Space is O(n): one column per row, plus the recursion.

## When to use

As the model for constraint problems where a partial answer can be tested — sudoku, graph colouring, timetabling.

## Pitfalls

Forgetting the anti-diagonal, or testing only one of the two, gives arrangements that look plausible and are wrong. Undoing a guess must restore every piece of state it touched. And a first solution is not all solutions: stopping early answers a different question from counting.
