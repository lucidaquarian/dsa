# Bipartite matching (Kuhn)

## Intuition

A matching pairs nodes off so that no node appears in two pairs. When the graph is bipartite — students on one side, projects on the other, an edge for each acceptable assignment — the question is how many pairs can hold at once.

Greedy is not enough. Pair the first student with the first project they like, and you may block a later student who liked only that one. What rescues it is the augmenting path: a route that starts at an unmatched node, alternates between unused and used edges, and ends at another unmatched node. Flipping every edge along it turns *k* pairs into *k + 1*, because the path has one more unused edge than used ones. Kuhn's algorithm looks for such a path from each left node in turn, and a matching with no augmenting path left is as large as one can be.

In the trace this is the polite request: "you are holding the partner I want — can you move somewhere else?" The chain of requests is the augmenting path, and when it reaches someone with a free option, every request along it is granted at once.

## Pseudocode

```text
procedure MATCHING(graph, left)
  match ← empty map from a right node to the node holding it
  for each u in left
    TRY(u, empty set)
  return match

procedure TRY(u, seen)
  for each v in neighbours(u)
    if v in seen then continue           // already asked v on this attempt
    add v to seen
    if v is free, or TRY(holder of v, seen) succeeds
      match[v] ← u                       // take v, moving its holder along
      return true
  return false
```

## Complexity

Each left node costs one search of O(E), so O(V·E) overall. The `seen` set is what keeps each search linear: without it the chain of requests can revisit a node forever. Space is O(V).

## When to use

- Assignment problems: staff to shifts, students to projects, tasks to machines.
- As max flow with every capacity 1, which is the same algorithm wearing a different hat.
- Hopcroft-Karp finds many augmenting paths per pass and reaches O(E·√V), which matters at scale.

## Pitfalls

- The `seen` set belongs to one attempt, not to the whole run; keeping it between left nodes loses matchings.
- Greedy without the rearrangement step quietly returns a matching that is merely maximal, not maximum.
- Bipartite is the assumption, not a detail: general-graph matching needs Blossom.
