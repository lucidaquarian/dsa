# Bipartite matching (Hopcroft-Karp)

## Intuition

Kuhn takes one augmenting path per search, so a matching of size *m* costs *m* searches. Hopcroft-Karp takes many at once, and the saving rests on a fact about lengths: as the matching grows, the shortest augmenting path never gets shorter.

Each phase has two halves. A breadth-first sweep starts from every unmatched left node at once and works outwards — across an unused edge to the right, back over a matched edge to the left — until it first reaches a free node on the right. That distance is the shortest augmenting path's length. A depth-first pass then takes a *maximal set* of paths of exactly that length, no two sharing a node, and flips them all.

Because every path taken is a shortest one and none that short is left afterwards, the next phase's paths must be strictly longer. After √V phases the matching is within √V of maximum, and at most √V phases remain — so O(√V) phases of O(E) each.

On the canvas, each node carries the layer the sweep gave it; watch them grow deeper as the easy pairings are used up.

## Pseudocode

```text
procedure HOPCROFT-KARP(graph, left)
  match ← empty map
  loop
    layer ← breadth-first sweep from every unmatched left node
      crossing unused edges rightwards and matched edges back
    goal ← the layer at which a free right node first appeared
    if no free right node was reached then return match
    for each unmatched u in left
      take a path of length goal from u, if one is left untouched
```

## Complexity

O(E·√V): each phase is one sweep and one pass, both O(E), and there are O(√V) of them. A right node tried in a phase is never retried, which is what keeps the pass linear. Space is O(V).

## When to use

- Large assignment problems, where Kuhn's O(V·E) starts to hurt.
- Any unit-capacity flow: this is Dinic's algorithm on a network where every capacity is 1.
- For small graphs, Kuhn is shorter to write and just as fast in practice.

## Pitfalls

- A right node rejected in a phase must stay rejected for the rest of it; unmarking it makes the phase quadratic.
- Only paths of exactly the sweep's length count. Taking a longer one breaks the argument that the next phase is strictly deeper.
- The sweep starts from *all* unmatched left nodes at once, not one at a time — that is the whole point.
