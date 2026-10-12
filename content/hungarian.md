# Hungarian algorithm (assignment problem)

## Intuition

Five workers, five jobs, one each, cheapest total. Trying every pairing means 120 orderings,
and 10 workers would mean over three million.

The way out is to notice what does not matter. If every job costs one worker three more than it
costs anyone else, subtracting three from that worker's whole row changes every total by the same
three: the cheapest pairing before is the cheapest pairing after. So subtract the smallest number
in each row, then in each column. Now every row and every column holds a zero, and a set of zeros
that uses each row and column once is an assignment costing nothing in the reduced table — which
means it was the cheapest in the original.

Sometimes the zeros are not spread out enough for that. The test is a covering one: if the zeros
can all be struck out with fewer than n lines, there is no such set yet. Then take the smallest
uncovered number, subtract it from every uncovered cell, and add it back wherever two lines
crossed. That is the same as subtracting it from every uncovered row and adding it back to every
covered column, which shifts every assignment's total by the same amount — and it creates a new
zero.

## Pseudocode

```
subtract each row's minimum
subtract each column's minimum
loop:
  cover all zeros with the fewest lines
  if lines == n: read off n independent zeros, done
  d = smallest uncovered value
  uncovered -= d; twice-covered += d
```

## Complexity

Each round creates at least one new zero and the covering test is a bipartite matching over the
zeros, O(n³) by augmenting paths. The number of rounds is O(n), giving O(n³) overall against the
O(n!) of trying every pairing. Space is the n × n table.

## When to use

Any minimum-cost perfect matching on a square cost matrix: crews to shifts, deliveries to vans,
tracks to detections between video frames.

## Pitfalls

Covering with n lines when fewer would do hides that more adjustment is needed. Subtracting
anything larger than the smallest uncovered value makes negative entries and the argument
collapses. And the method minimises; maximising means negating the costs first.
