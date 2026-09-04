# Euler path and circuit (Hierholzer)

## Intuition

An Euler trail uses every edge exactly once; if it ends where it started it is a circuit. The degrees decide whether one exists. Passing through a node uses two of its edges, one in and one out, so every degree must be even — except the two endpoints of an open trail. A connected graph has a circuit when no degree is odd, a trail when exactly two are, and nothing otherwise.

Hierholzer's method turns that promise into a route. Walk from the start, crossing off each edge as you use it, never looking ahead. Because the degrees are even, you can only get stuck where you began. Then retreat: pop that node onto the trail and carry on from the one below, which may still have edges into a side loop. Each retreat splices its loop into place, and the trail read backwards is the route.

On the canvas, watch edges dim as they are used, and the stack drain into the trail when the walk stalls.

## Pseudocode

```text
procedure HIERHOLZER(graph)
  odd ← nodes with odd degree
  if odd is neither empty nor a pair then return none
  start ← an odd node if there is one, else any node with an edge
  stack ← [start]; trail ← []
  while stack is not empty
    u ← top of stack
    e ← an unused edge at u
    if e = none
      pop u onto trail                  // stuck: retreat
    else
      mark e used; push its far end     // walk on
  return reverse(trail) if all edges used
```

## Complexity

Each edge is used once, and skipped a bounded number of times if each node keeps a cursor into its edge list, so time is O(V + E). Space is O(E): used set, stack and trail.

## When to use

- Route problems where the edges are the work: street sweeping, meter reading, drawing a figure without lifting the pen.
- Sequencing overlapping fragments, as in genome assembly on a de Bruijn graph.
- If the requirement is every *node* once, reach for the Hamiltonian search; it is far harder.

## Pitfalls

- The degree test is not enough: every edge must lie in one connected piece, so the trail is checked against the edge count.
- Starting anywhere when two nodes are odd strands you: an open trail has to begin at one of them.
- A naive scan for the next unused edge turns the linear bound quadratic.
