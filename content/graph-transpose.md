# Transpose and degree sequences

## Intuition

The transpose of a directed graph reverses every edge and changes nothing else: same nodes, same edge count, every arrow turned round. It sounds trivial, and answers questions the original cannot.

"Who points at me?" is the obvious one. In the original that needs a scan of every edge; in the transpose it is a walk from a node, as cheap as asking who a node points at. A search on the transpose explores a node's *ancestors* rather than descendants — which is why Kosaraju runs one pass on the graph and one on its transpose.

Degrees are the other half. Out-degree counts the edges leaving a node, in-degree those arriving. Both sums equal the edge count, every edge being counted once at each end — an identity worth checking whenever a graph is built by hand, as it catches most construction errors at once.

Transposing swaps the two exactly: in-degree in the transpose is out-degree in the original, and conversely. That is the quickest way to see that transposing twice gives back the original, and it means the sources of one are the sinks of the other.

Sorted, the degree sequence is a signature of the shape rather than the labels: two graphs drawn differently but built alike share it. It cannot prove two graphs are the same — different graphs share one — but a difference proves they are not, making it a cheap first test.

## Pseudocode

```text
procedure TRANSPOSE(g)
  t ← empty graph, same nodes
  for (from, to) in g.edges
    t.addEdge(to, from)        // every arrow reversed
  return t

out[v] = edges leaving v    in[v] = edges arriving
Σ out = Σ in = |E|          transpose swaps the two
```

## Complexity

O(V + E) to build the transpose, and O(V + E) to count degrees in one pass. On an adjacency matrix the transpose is the matrix transpose, O(V²), often done implicitly by reading columns instead of rows.

## When to use

Kosaraju's strongly connected components; finding predecessors in a dependency graph; reversing a shortest-path tree to ask which nodes reach the target. Degree sequences are the standard first check for isomorphism and underlie the Eulerian conditions.

## Pitfalls

Transposing an undirected graph does nothing, so code assuming a change works on a false premise. On a multigraph the degree counts parallel edges separately, and a self-loop adds one to both in and out. And a shared degree sequence is not proof of isomorphism, only an absence of disproof.
