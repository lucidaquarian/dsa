# Minimum vertex cover (König's theorem)

## Intuition

A vertex cover is a set of nodes touching every edge, and the question is how few will do. In a general graph that is NP-hard. In a bipartite graph it is easy, and a duality is why.

One direction is immediate. Take any matching: its edges share no endpoints, so a cover needs a separate node for each, and no cover is smaller than the largest matching. König's theorem says the two are always *equal* here, and its proof hands you the cover.

Start from the left nodes the matching left unpaired and walk out along an alternating path — unmatched edges going right, matched edges coming back — marking what is reachable. Then take the left nodes the walk did **not** reach, together with the right nodes it did. Every edge is covered: an uncovered one would join an unreached left node to an unreached right node, and then either the walk would have crossed it or the matching could have grown. The count is exactly the matching's size.

On the canvas, watch the walk spread from the unmatched nodes, then the cover appear as the complement on one side and the reached set on the other.

## Pseudocode

```text
procedure MIN-COVER(graph, left, right)
  match ← maximum matching
  seen ← the left nodes with no partner
  while there is an unvisited u in seen
    for each v in neighbours(u) not joined to u by a matched edge
      add v to seen
      if v has a holder then add that holder to seen
  return (left nodes not in seen) ∪ (right nodes in seen)
```

## Complexity

The cover itself is one alternating walk, O(V + E). The cost is the matching first: O(V·E) with Kuhn, or O(E·√V) with Hopcroft-Karp. Space is O(V).

## When to use

- Choosing the fewest checkpoints or reviewers that touch every case.
- The complement is a maximum independent set, so this answers that too.
- On a general graph none of this holds: the smallest cover can exceed the largest matching, and finding it is hard.

## Pitfalls

- The walk must alternate: unmatched edges leaving the left, matched edges leaving the right.
- The cover takes the left nodes *not* reached and the right nodes that were. The same rule on both sides gives a set that misses edges.
- The matching must be maximum first. Run the walk on a merely maximal one and the count comes out wrong.
