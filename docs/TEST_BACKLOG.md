# Test backlog

Since PR #33 an algorithm ships with **basic tests** so that catalogue work moves
at a reasonable pace. This file records what that leaves out, per algorithm, so
"later" is a list rather than an intention. Nothing here is a known defect: it is
coverage that has not been written yet.

## What "basic tests" means

Every algorithm still gets, at minimum:

1. **Correctness against an independent reference** on about five seeded inputs —
   a second implementation straight from the definition, never the algorithm
   checking itself.
2. **Determinism**: the same input run twice produces an identical trace.
3. **Valid line references**: every `line` in the trace points at a real,
   executable line of the displayed source.

On top of that, the self-running catalogue invariants cover each new algorithm
with no extra work: unique ids, an explainer with the required sections in the
right order and within the word budget, exactly one curriculum placement,
prerequisites pointing backwards, a describable final snapshot, and a valid
initial input from `generateInput`.

## What is deferred

The layers below were routine up to PR #32 and are skipped from PR #33 onwards.

- **Property-based sweeps.** `fast-check` runs over hundreds of random inputs,
  comparing against the reference and shrinking a failure to its smallest case.
  Basic tests use a handful of fixed seeds instead, so a defect that needs an
  unusual shape can survive.
- **Edge-case batteries.** Empty input, one node, no edges, a disconnected
  graph, self-loops, duplicate keys, already-sorted and reversed arrays.
- **Cross-algorithm agreement.** Two algorithms that answer the same question
  (for example the two SCC methods, or the shortest-path family) checked against
  each other on shared inputs.
- **Intermediate-state invariants.** Assertions at *every* snapshot rather than
  the last one: the heap property after each sift, the BST ordering after each
  rotation, a distance array that never increases.
- **Component and interaction tests.** Rendering the page for the new algorithm,
  driving the controls, and asserting what a user would see.
- **Anti-staleness checks.** That the described state actually changes between
  the first and last snapshot, and that groups stay distinguishable.

## Per-PR record

| PR | Algorithms | Basic tests | Deferred |
|---|---|---|---|
| #53 | `list-middle`, `list-nth-from-end`, `floyd-cycle`, `list-merge-two`, `list-merge-sort` | Counting-then-walking as the reference for the middle at every length up to twelve with the slow pointer's moves pinned to half the nodes; counting from the front as the reference for nth-from-end, both ends of the range, and an n longer than the list refused; Floyd checked to find a cycle exactly when one was linked and to report the index it starts at, with a loop back to the head and a single-node loop, and the meeting bounded by the list length; the merge checked against a plain sort on ten seeds, with either list empty, comparisons bounded, and equal fronts taking from the first list; merge sort checked at every length up to twelve with passes bounded by log n; determinism and end-state on all five | Property sweeps; removing the nth node rather than finding it; k-way merge; the recursive split-and-merge variant; cycles inside a longer tail; component tests |
| #52 | `bogo-sort`, `stability-demo` | Bogo sort checked to finish sorted or to say it gave up rather than claim a sort it did not make, to shuffle nothing on input already in order, and to report n factorial correctly at four sizes; the stability demo checked to sort both rows by key while keeping the same values, to never lose arrival order in the stable row over twenty seeds, to actually break it in the unstable row on most of them, and to report which row kept the order in agreement with the rows themselves; determinism and line references on both | Property sweeps; the deterministic permutation variant of bogo sort; merge against quick sort as a second stable/unstable pair; stability under a multi-key sort; component tests |
| #51 | `tim-sort`, `intro-sort` | The shared sorting harness on both, plus Tim sort finding one run in sorted input and several in shuffled, costing less than half as many comparisons on sorted input of the same length, and treating a descending stretch as a run; intro sort falling back to heap sort on the input that makes Lomuto quadratic, not falling back when the pivots hold up, never recursing past twice the log of the length, and finishing small stretches by insertion while quick sort is running | Property sweeps; galloping, which this simplification omits; the real run-stack invariants; a median-of-three pivot; stability of Tim sort demonstrated rather than argued; component tests |
| #50 | `counting-sort`, `radix-sort`, `radix-msd`, `bucket-sort` | The shared sorting harness on counting sort, and for the three composite pages twelve seeds against a plain sort, all-equal, sorted and reversed inputs, a permutation check, determinism and line references; counting sort checked to emit no comparison at all and to keep equal values in order, its counters checked to follow the range rather than the largest value; radix checked to take one pass per digit, to be in order by the digits seen so far after each pass, and to use ten buckets whatever the values; MSD checked to stop early on distinct leading digits and to agree with LSD on the same values; every grid write checked to land inside the grid it was sized for | Property sweeps over the composite pages; negative values through radix and bucket; a deliberately skewed distribution to show bucket sort degrading; stability of radix demonstrated rather than argued; MSD on padded strings; component tests |
| #49 | `cocktail-sort`, `gnome-sort`, `comb-sort`, `shell-sort` | The shared sorting harness on all four (25 seeds, a 200-run property sweep, element identity, sorted marking, empty and single inputs, determinism, line references), plus cocktail and comb measured against bubble sort's own comparison count on a single straggler, comb measured against cocktail on spread-out disorder, Shell measured against insertion sort on reversed input, gnome's backward steps checked to equal the inversion count exactly, comb checked to always end on a clean gap of 1, sorted input costing one walk | Property sweeps over gap sequences; Hibbard and Sedgewick gaps; stability demonstrated rather than asserted; comb's shrink factor varied; component tests |
| #48 | `binary-search-answer`, `ternary-search`, `rotated-search` | Walking every candidate capacity as the reference on eight seeds plus the answer checked from both sides (it fits, one less does not), one day and one day per package, an exhaustive scan for the peak on ten seeds with peaks at either end and sequences of one to three, an index scan for the rotated search on ten seeds and at every rotation of one array for every value in it, the candidate and probe counts checked to grow with a logarithm, the generators checked to be unimodal and to drop exactly once, determinism, line references | Property sweeps; duplicates in the rotated array, where the method degrades to O(n); a plateau handed to ternary search; a non-monotone predicate; continuous ternary search with a tolerance; other answer-space problems; component tests |
| #47 | `jump-search`, `interpolation-search`, `exponential-search` | An index scan as the reference for all three across ten seeds, values at both ends, misses below, above and inside the range, arrays of one and two, jump search's probes bounded by 2√n, interpolation beating binary search's own probe count on evenly spread values, exponential search costing the same for an early target at n = 100, 1000 and 10000, determinism, line references | Property sweeps; clustered values handed to interpolation search to show the degradation; duplicate values; block sizes other than √n; galloping as a merge step; component tests |
| #46 | `matrix-transpose`, `matrix-rotate`, `matrix-spiral`, `matrix-search` | Second-matrix construction as the reference for the reflection and the quarter turn on eight seeds, transposing twice and turning four times as round trips, swap counts checked against pairs above the diagonal, spiral order checked against peel-and-rotate and every cell read exactly once, a single row and a single column read once rather than twice, an exhaustive scan as the reference for the search with both outcomes reached and the step count bounded by rows plus columns, the flat-list folding helpers, determinism, line references | Property sweeps; rectangular transpose; anticlockwise and half turns; a matrix that is not sorted both ways handed to the search; blocked transposes; component tests |
| #45 | `static-array`, `dynamic-array`, `prefix-sums`, `difference-array` | The write-insert-delete round trip checked to restore the array apart from the written slot, shift counts checked against the distance to the end in both directions, the pushed values recovered in order with capacity checked to be a doubling and copies under 2n, a direct summation and a value-by-value application of every update as references on eight seeds, the prefix table checked entry by entry, single-index and whole-array ranges, an update ending on the last index, unparseable updates, determinism, line references | Property sweeps; shrinking a dynamic array; a starting capacity above the push count; overlapping updates that cancel exactly; two-dimensional prefix sums; component tests |
| #44 | `dutch-flag`, `array-rotation`, `cyclic-rotation`, `majority-vote` | Sorting and second-array construction as references on eight seeds, the multiset preserved, the flag's step count checked to stay linear, the cycle count checked against gcd(n, k) with every value written once, a tally per value as the reference for the vote with both outcomes reached, shifts of zero, one, n−1 and a whole turn, determinism, line references | Property sweeps; a flag page given values outside 0–2; rotation of a single value and of an empty array; the vote's generalisation to n/k; that the flag's swap count stays at most n; component tests |
| #43 | `two-pointers`, `sliding-window`, `kadane` | Every-pair and every-run brute force as references on eight seeds, the reported span validated against the values, the sliding window's step count checked to grow linearly, the all-negative case for Kadane, determinism, line references | Property sweeps; unsorted input handed to two pointers; negative values handed to the sliding window; empty and single-value arrays; component tests |
| #41 | `held-karp` | Brute-force permutation reference across seeds and sizes 4–7, the reported order validated as a real tour costing what it claims, trace growth checked to stay exponential rather than factorial, determinism, line references | Property sweeps; a graph with missing roads where no tour exists; asymmetric costs; the reconstruction when several tours tie; component tests |
| #40 | `tree-diameter`, `lca-binary-lifting` | All-pairs eccentricity as the reference for diameter, radius and centre; the reported path's ends checked to be that far apart; LCA against walking both nodes to the root, and against the deepest node on both root-paths; the sweep distances cleared and the LCA depths kept; determinism; line references | Property sweeps over random trees; weighted edges; a graph with a cycle handed to either page; k-th ancestor queries; the Euler-tour LCA as a cross-check; component tests |
| #39 | `hopcroft-karp` | Brute-force reference on five seeds, agreement with Kuhn over 120 graphs, pairs validated as real disjoint edges, the phase count asserted to stay well under the matching size, layer meta cleared at the end, determinism, line references | Property sweeps; that each phase's paths are genuinely vertex-disjoint and all of the sweep's length; that phase lengths strictly increase; graphs from the editor; component tests |
| #36 | `bipartite-matching`, `konig-cover` | Brute-force maximum matching and minimum cover as references on five seeds, pairs validated as real disjoint edges, the cover validated against every edge, the odd-cycle refusal, determinism, line references | Property sweeps over random bipartite graphs; graphs from the editor (a bipartite graph the two-colouring splits differently, isolated nodes, parallel edges); larger sizes where the brute-force reference is too slow; that the alternating walk really only crosses unmatched edges leaving the left; component tests |
| #34 | `ford-fulkerson`, `edmonds-karp`, `min-cut` | Independent BFS-augmenting reference for the flow value, capacity and conservation checks on the final flow, the cut's capacity and that it really separates source from sink, determinism, line references | Property sweeps over random networks; networks from the graph editor (undirected input, antiparallel pairs, parallel edges, a sink unreachable from the source); the round cap asserted rather than assumed unreached; that Edmonds-Karp really takes fewest-arc routes; component tests |
| #33 | `eulerian-path`, `hamiltonian-path` | Degree-and-connectivity reference for Euler, brute-force reference for Hamilton, route validation, determinism, line references | Property sweeps over random graphs; multigraph and self-loop inputs; a graph with no edges; the step-budget path asserted rather than skipped; behaviour on a disconnected graph with an Euler trail in one piece; component tests |

## Clearing the backlog

The intended order when this work is picked up: property sweeps first (they
subsume most of the edge-case battery through shrinking), then intermediate-state
invariants, then cross-algorithm agreement, and component tests last.
