# Kinds of edge

## Intuition

Before any graph algorithm makes sense, it is worth being precise about what an edge may be — every variation changes what the code has to do.

**Direction.** An undirected edge is recorded at both ends: A gets B in its list and B gets A. A directed edge is recorded only at its tail, and following it backwards is simply not something an adjacency list can do. That asymmetry is why a directed graph needs a *transpose* to answer "who points at me?", and why it has two degrees per node rather than one.

**Weight.** A weight rides along with the entry, not with the node. It changes nothing structural — the list has the same shape — but it turns "fewest edges" into "cheapest total", which is the difference between a breadth-first search and Dijkstra's.

**Repeats.** A multigraph allows several edges between the same pair. The list keeps both, because they are genuinely two edges: two roads between the same towns can carry different tolls. Code that deduplicates while building the list has changed the problem.

**Loops.** An edge from a node to itself appears once in that node's list, but contributes **two** to its degree, because it touches the node at both ends. This is the case that catches a degree implemented as "length of the neighbour list", and it is why the handshake lemma — the degrees sum to twice the edge count — keeps working.

Every edge adds two to the total degree, so the total is always even — a graph with an odd number of odd-degree nodes cannot exist.

## Pseudocode

```text
for each edge (from, to)
  list[from].append(to)
  degree[from] += (from = to) ? 2 : 1
  if from = to: continue          // a loop has no other end
  if undirected: list[to].append(from)
  degree[to] += 1
```

## Complexity

O(V + E) to build, O(V + E) to store. Looking up one node's neighbours is O(1) plus the length of its list; asking "is there an edge from A to B?" is O(degree of A) — a matrix answers that in O(1) instead, at O(V²) space.

## When to use

An adjacency list is the default for anything sparse, which most real graphs are. Reach for a matrix when the graph is dense or the edge test must be constant time.

## Pitfalls

Deduplicating a multigraph while reading it. Counting a loop once in the degree. And assuming a directed list can answer questions about incoming edges.
