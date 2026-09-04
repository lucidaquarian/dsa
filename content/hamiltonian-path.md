# Hamiltonian path (backtracking)

## Intuition

A Hamiltonian path visits every node exactly once. It sounds like the Euler trail's twin, but the two are nothing alike: Euler asks about edges and is settled by counting degrees, while this asks about nodes and has no such test. Deciding it is NP-complete, so the honest answer is to search.

The search is plain backtracking. Grow a path one node at a time, stepping only to a neighbour not already on it. If it reaches every node, it is the answer. If a node has no usable neighbour left, that prefix is dead: take the node off and try the next option one level up. Because any node may start a path, the search repeats from each in turn.

Backtracking is not quick; it is simply never wrong. What it saves is the orders it never enumerates, since a bad prefix is dropped the moment it is stuck. On the canvas, watch the path grow and unwind, and note the step counter: the run stops after a fixed budget, since on a slightly larger graph it would not finish.

## Pseudocode

```text
procedure HAMILTONIAN(graph)
  path ← []; onPath ← {}
  procedure EXTEND(u)
    append u to path; add u to onPath
    if size(path) = node count then return true   // all used
    for each v in neighbours(u)
      if v in onPath then continue
      if EXTEND(v) then return true
    remove u from path and onPath                 // dead end
    return false
  for each s in nodes
    if EXTEND(s) then return path
  return none
```

## Complexity

Every ordering may be tried, so the worst case is O(V!), and the average is no better in general. A lucky graph answers in O(V) steps. Space is O(V): the path, the membership set and the recursion.

## When to use

- Small instances, or as the honest baseline for a heuristic.
- With a dynamic-programming rewrite over subsets when V is near twenty: O(2^V · V^2) beats O(V!) by a huge margin.
- If the route must use every edge instead, use the Euler trail: that one is linear.

## Pitfalls

- Forgetting to undo the membership mark leaves nodes blocked for good, so the search reports failure on graphs that do have a path.
- A path and a cycle differ: for a Hamiltonian cycle the last node must also be adjacent to the first.
- Growth is factorial: two more nodes can mean a hundred times the work, which is why the step budget exists.
