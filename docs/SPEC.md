# AlgoGarden — Animated Data Structures & Algorithms Visualizer

> Implementation spec. Read this entire file before writing code. Work phase by phase; do not skip ahead. Confirm each phase's acceptance criteria before starting the next.

## 1. Goal

Build a browser-based, interactive, animated teaching tool for data structures and algorithms. Users pick an algorithm, supply or randomize input, and watch it execute step by step with synchronized code highlighting and plain-language explanations. They can play, pause, step forward/backward, scrub, and change speed.

Long-term scope is "every common DSA topic". Short-term scope is a rock-solid engine plus a small set of algorithms that prove the architecture. **Breadth comes from architecture, not from hand-animating each algorithm.**

## 2. Core architectural principle

**Algorithms are written once as plain instrumented code that emits an event trace. Renderers replay traces as animation.**

Never hardcode animation into an algorithm. An algorithm file should be readable as a normal implementation with `trace.emit(...)` calls sprinkled in. Adding a new sorting algorithm should take ~30 lines and zero animation code.

```
User input ──▶ Algorithm (instrumented) ──▶ Trace (array of events + snapshots)
                                                    │
                                     Playback controller (cursor into trace)
                                                    │
                        ┌───────────────────────────┼───────────────────────────┐
                        ▼                           ▼                           ▼
               Structure renderer            Code panel               Explanation panel
           (array / tree / graph / grid)  (highlight current line)  (narration for current event)
```

## 3. Tech stack

| Concern | Choice | Notes |
|---|---|---|
| Language | TypeScript (strict) | No `any`. |
| UI | React 18 + Vite | Function components, hooks only. |
| Styling | Tailwind CSS | Keep a small design-token file for colors used by renderers. |
| Animation | Motion (`motion/react`, formerly Framer Motion) | For SVG node/edge transitions. Use CSS transitions for simple bar-height changes. |
| Rendering | SVG by default | Canvas only for arrays > 500 elements (defer; not in v1). |
| Layout libs | `d3-hierarchy` (trees), `dagre` or `elkjs` (DAGs), `d3-force` (undirected graphs) | Do not hand-roll layout. |
| Code display | `shiki` or `prism-react-renderer` | Line-level highlighting must be supported. |
| State | Zustand | One store for playback, one for the active algorithm session. |
| Routing | React Router | `/`, `/gallery`, `/race`, `/:category/:algorithmId`. |
| Testing | Vitest + React Testing Library | Test traces, not pixels. |
| Lint/format | ESLint + Prettier | Pre-commit via `lint-staged`. |
| Hosting | Static (Cloudflare Pages / Vercel / GitHub Pages) | No backend in v1. |

Package manager: `pnpm`.

## 4. Repository layout

```
algogarden/
├── CLAUDE.md                     # short pointer to this file + conventions
├── package.json
├── vite.config.ts
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── engine/
│   │   ├── trace.ts              # Trace, Tracer, Event types
│   │   ├── snapshot.ts           # structural cloning helpers
│   │   ├── playback.ts           # PlaybackController (pure, no React)
│   │   └── registry.ts           # algorithm registry + metadata types
│   ├── algorithms/
│   │   ├── sorting/
│   │   │   ├── bubbleSort.ts
│   │   │   ├── insertionSort.ts
│   │   │   ├── selectionSort.ts
│   │   │   ├── mergeSort.ts
│   │   │   ├── quickSort.ts
│   │   │   └── index.ts
│   │   ├── searching/
│   │   ├── linkedList/
│   │   ├── stackQueue/
│   │   ├── trees/
│   │   ├── heaps/
│   │   ├── graphs/
│   │   ├── dp/
│   │   ├── hashing/
│   │   └── index.ts              # aggregates all registries
│   ├── renderers/
│   │   ├── ArrayRenderer.tsx
│   │   ├── LinkedRenderer.tsx    # linked lists, stacks, queues
│   │   ├── TreeRenderer.tsx
│   │   ├── GraphRenderer.tsx
│   │   ├── GridRenderer.tsx      # 2D tables for DP, matrices
│   │   ├── HashTableRenderer.tsx
│   │   └── index.ts              # maps structure kind → renderer
│   ├── components/
│   │   ├── PlaybackControls.tsx
│   │   ├── SpeedSlider.tsx
│   │   ├── Scrubber.tsx
│   │   ├── CodePanel.tsx
│   │   ├── CodePane.tsx          # the listing beside the drawing; the live line on a phone
│   │   ├── StepBand.tsx          # the sentence, the step number, the line that ran
│   │   ├── StepAxis.tsx          # phase labels under the scrubber, from `phase` events
│   │   ├── LearnDrawer.tsx       # explainer, complexity, tags — the algorithm, not the step
│   │   ├── InputButton.tsx       # the input popover: typed fields stage, Run commits
│   │   ├── InputPanel.tsx        # random / custom input per algorithm
│   │   ├── ComplexityBadge.tsx
│   │   ├── AlgorithmSidebar.tsx
│   │   └── Layout.tsx
│   ├── store/
│   │   └── sessionStore.ts       # the playback cursor lives in engine/playback.ts,
│   │                             # read through hooks/usePlayback.ts
│   ├── content/
│   │   └── <algorithmId>.md      # long-form explanation, complexity, use cases
│   ├── theme/
│   │   └── tokens.ts             # colors for states: default, active, compare, swap, sorted, visited, path
│   └── utils/
├── tests/
│   ├── engine/
│   └── algorithms/
└── docs/
    └── ADDING_AN_ALGORITHM.md
```

## 5. Engine specification

### 5.1 Event model (`src/engine/trace.ts`)

```ts
export type StructureKind = 'array' | 'linked' | 'tree' | 'graph' | 'grid' | 'hash';

export interface BaseEvent {
  type: string;
  line?: number;          // 1-based line in the displayed source
  message?: string;       // human-readable narration for this step
  snapshot?: unknown;     // optional full state after this event (see 5.3)
}

// Array events
export type ArrayEvent =
  | { type: 'compare'; indices: [number, number] }
  | { type: 'swap'; indices: [number, number] }
  | { type: 'set'; index: number; value: number }
  | { type: 'highlight'; indices: number[]; style: HighlightStyle }
  | { type: 'markSorted'; indices: number[] }
  | { type: 'pointer'; name: string; index: number | null }   // i, j, pivot, low, high…
  | { type: 'range'; name: string; from: number; to: number } // subarray under consideration
  | { type: 'clear' };

// Linked / tree / graph events use stable node ids, never array positions
export type NodeEvent =
  | { type: 'createNode'; id: string; value: number | string }
  | { type: 'deleteNode'; id: string }
  | { type: 'link'; from: string; to: string; label?: string }
  | { type: 'unlink'; from: string; to: string }
  | { type: 'visit'; id: string }
  | { type: 'highlightNode'; ids: string[]; style: HighlightStyle }
  | { type: 'highlightEdge'; edges: [string, string][]; style: HighlightStyle }
  | { type: 'setNodeValue'; id: string; value: number | string }
  | { type: 'pointer'; name: string; id: string | null }
  | { type: 'rotate'; pivot: string; direction: 'left' | 'right' }
  | { type: 'auxiliary'; name: string; kind: 'queue' | 'stack' | 'set' | 'map'; state: unknown }; // show BFS queue, DFS stack, distance map, etc.

// Grid events (DP tables, matrices, grid graphs)
export type GridEvent =
  | { type: 'setCell'; row: number; col: number; value: number | string }
  | { type: 'highlightCell'; cells: [number, number][]; style: HighlightStyle }
  | { type: 'dependency'; target: [number, number]; sources: [number, number][] } // draw arrows from sources → target
  | { type: 'pathCell'; cells: [number, number][] };

export type HighlightStyle = 'active' | 'compare' | 'swap' | 'sorted' | 'visited' | 'path' | 'found' | 'error' | 'muted';

export type TraceEvent = (ArrayEvent | NodeEvent | GridEvent) & BaseEvent;

export interface Trace {
  structure: StructureKind;
  initial: unknown;       // initial state snapshot
  events: TraceEvent[];
}
```

### 5.2 Tracer API

```ts
export class Tracer {
  private events: TraceEvent[] = [];
  constructor(private structure: StructureKind, private initial: unknown) {}

  emit(event: TraceEvent): void;              // pushes event; auto-attaches snapshot if snapshot mode is 'every'
  line(n: number): this;                      // sets line for the next emit (chainable helper)
  say(message: string): this;                 // sets message for the next emit
  finish(): Trace;
}
```

Usage inside an algorithm:

```ts
t.line(4).say(`Comparing ${a[j]} and ${a[j + 1]}`).emit({ type: 'compare', indices: [j, j + 1] });
```

### 5.3 Snapshots and backward stepping

Decide this now, not later: **every event stores a full snapshot of the structure state after the event.** For v1 this is simplest and correct. Snapshots are structural clones (use `structuredClone`). Memory is fine for teaching-sized inputs (arrays ≤ 200, graphs ≤ 50 nodes). If memory becomes a problem later, switch to keyframe snapshots every N events + replay. Do not implement inverse events.

The playback controller therefore never re-runs the algorithm; it just moves a cursor and hands `events[cursor].snapshot` plus the event itself to the renderer.

### 5.4 Playback controller (`src/engine/playback.ts`)

Pure TypeScript class, no React dependency, fully unit-tested.

```ts
interface PlaybackState { cursor: number; playing: boolean; speed: number; /* 0.25–8 */ }

class PlaybackController {
  load(trace: Trace): void;
  play(): void; pause(): void; toggle(): void;
  stepForward(): void; stepBack(): void;
  seek(index: number): void;
  restart(): void;
  setSpeed(multiplier: number): void;
  subscribe(listener: (state: PlaybackState) => void): () => void;
}
```

Timing: base delay per event = 600 ms / speed. Events may declare `duration` (e.g. `swap` = 1.5, `compare` = 1, `pointer` = 0.4) so visually significant steps last longer. Use `requestAnimationFrame` + timestamps, not `setInterval`, so pausing is exact.

### 5.5 Algorithm registry (`src/engine/registry.ts`)

```ts
export interface AlgorithmMeta {
  id: string;                      // 'bubble-sort'
  name: string;                    // 'Bubble sort'
  category: 'sorting' | 'searching' | 'linked-list' | 'stack-queue' | 'tree' | 'heap' | 'graph' | 'dp' | 'hashing' | 'string';
  structure: StructureKind;
  complexity: { time: { best: string; average: string; worst: string }; space: string };
  tags: string[];                  // 'stable', 'in-place', 'comparison', 'divide-and-conquer'
  source: string;                  // the exact code string displayed in CodePanel (line numbers must match trace.line calls)
  inputSchema: InputSchema;        // drives InputPanel: array size/range, graph node count, target value, etc.
  generateInput(seed?: number): unknown;
  run(input: unknown): Trace;
  contentPath?: string;            // markdown explainer
}
```

Each algorithm file exports one `AlgorithmMeta`. `algorithms/index.ts` aggregates them into `ALGORITHMS: AlgorithmMeta[]`. The sidebar and router are generated from this list — never hand-maintain a menu.

**Important:** `source` should be the *displayed* code, which may be a cleaned version without `trace` calls. Keep the instrumented implementation and the displayed source in the same file, and add a test asserting that every `line` referenced in the trace is ≤ the number of lines in `source`.

## 6. Renderer contracts

Every renderer is a React component with this signature:

```ts
interface RendererProps<S> {
  snapshot: S;                 // current state
  event: TraceEvent | null;    // the event that produced this snapshot (for transient highlights)
  width: number; height: number;
}
```

Renderers are **stateless with respect to the algorithm** — they derive everything from `snapshot` + `event`. Transient highlights (compare, swap) come from `event`; persistent state (sorted, visited) comes from `snapshot`.

Renderer-specific notes:

- **ArrayRenderer** — bars with values, pointer labels beneath (`i`, `j`, `pivot`), range brackets above. Bar height animates via CSS transition; swaps animate horizontally via Motion `layout` on keyed elements (key by a stable element id, not index, so a swap visibly moves two bars).
- **LinkedRenderer** — horizontal nodes with arrows; supports singly/doubly/circular flags in snapshot; head/tail/current pointers. Stacks render vertically; queues horizontally with front/rear.
- **TreeRenderer** — compute layout with `d3-hierarchy` `tree()` on each snapshot; nodes keyed by id so rotations and insertions animate smoothly. Render null-child placeholders faintly for BST insert demos.
- **GraphRenderer** — accept explicit `positions` in snapshot when provided (for curated examples), otherwise run `d3-force` once on load and freeze positions. Weighted edges show labels. Directed edges have arrowheads. Side panel shows the auxiliary structure (queue/stack/priority queue/distance table) from `auxiliary` events.
- **GridRenderer** — table of cells; `dependency` events draw temporary arrows from source cells to the target; `pathCell` traces the reconstructed solution.
- **HashTableRenderer** — buckets with chains (chaining) or a flat array with probe sequence arrows (open addressing).

Color tokens (`theme/tokens.ts`) — one source of truth used by all renderers:

```
default, active, compare, swap, sorted, visited, path, found, error, muted, pointer
```

Must be legible in both light and dark mode.

## 7. UI layout

A step is three things — what moved, which line moved it, and why — so they
share one card and the sentence spans the other two. Everything that is true of
the algorithm rather than of this step is a drawer underneath.

Desktop (≥ 1024 px):

```
┌───────────────┬────────────────────────────────────────────────────────────┐
│ Sidebar       │ Topics › Sorting · Bubble sort · Stage 1 · O(n²) average   │
│ (categories → │                        Input ▾   Quiz   Learn   Share   ?  │
│  algorithms)  ├──────────────────────────────────────────┬─────────────────┤
│               │ Visualization canvas                     │ Running now     │
│               │                                          │ (line highlight)│
│               │ legend                                   │                 │
│               ├──────────────────────────────────────────┴─────────────────┤
│               │ Step 12 of 48                                      line 7  │
│               │ The sentence for this step, spanning the drawing and the    │
│               │ listing it explains.                                       │
│               ├────────────────────────────────────────────────────────────┤
│               │ ⏮ ◀ ▶ ▶▶ [==scrubber, phase ticks==] ×1                    │
│               ├────────────────────────────────────────────────────────────┤
│               │ Learn drawer — explainer, complexity grid, tags (when open) │
└───────────────┴────────────────────────────────────────────────────────────┘
```

Mobile: the drawing and the sentence are the one card that must never be
scrolled apart; under them the live line of code, tappable to open the whole
listing; the transport is pinned to the foot of the screen so play is always
under a thumb. The input is a popover on its own button at both sizes, where the
difference between *edited* and *run* can be said: typed fields stage and Run is
the only commit, with a dot on the button while an edit is waiting.

Keyboard: `Space` play/pause, `←`/`→` step, `Home`/`End` restart/finish, `R` new random input.

## 8. Phased delivery

### Phase 1 — Engine + sorting (target: working demo)

Deliverables:
1. Project scaffold (Vite, TS strict, Tailwind, ESLint, Prettier, Vitest).
2. `trace.ts`, `playback.ts`, `registry.ts` with unit tests.
3. `ArrayRenderer`.
4. `PlaybackControls`, `Scrubber`, `SpeedSlider`, `CodePanel`, `ExplanationPanel`, `InputPanel`. (`ExplanationPanel` was later split into `StepBand` and `LearnDrawer`, and `InputPanel` moved into `InputButton`'s popover — see §7 for the layout that replaced this one.)
5. Algorithms: bubble, insertion, selection, merge, quick (Lomuto), plus linear and binary search.
6. `docs/ADDING_AN_ALGORITHM.md`.

Acceptance criteria:
- Every sorting algorithm's trace, when its final snapshot is read, equals `[...input].sort((a,b)=>a-b)` (test).
- Stepping backward from the end to the start and forward again reproduces identical snapshots (test).
- Code line highlighting matches the executing step for bubble sort (manual check).
- Speed changes take effect mid-playback without restart.
- Lighthouse performance ≥ 90 on the demo page.

### Phase 2 — Linked structures and trees

Algorithms: singly linked list (insert/delete/reverse), stack (push/pop, balanced-brackets demo), queue (enqueue/dequeue), BST (insert, search, delete, in/pre/post-order traversal), binary heap (insert, extract-min, heapify, heap sort), AVL (insert with rotations).

Deliverables: `LinkedRenderer`, `TreeRenderer`, rotation animation, traversal order strip beneath tree.

Acceptance: BST invariant holds in every snapshot (test); AVL balance factor ∈ {−1,0,1} in every post-rotation snapshot (test).

### Phase 3 — Graphs (full coverage)

Graphs are the largest category, so this phase is split into 3a/3b/3c. The full list is in Appendix A §G; the highlights are below.

**3a — Representations and traversal**
- Graph model in `snapshot`: `{ directed: boolean; weighted: boolean; nodes: {id, label, pos?}[]; edges: {from, to, weight?}[] }`. Support flags for multigraph and self-loops.
- Representation switcher: the same graph shown simultaneously as drawing + adjacency list + adjacency matrix (GridRenderer). Editing one updates all.
- Graph types users can generate or pick from presets: undirected, directed, weighted, unweighted, DAG, tree, complete, bipartite, cyclic, disconnected, grid graph (maze), sparse/dense.
- Algorithms: BFS, DFS (recursive + iterative), connected components, cycle detection (undirected via DFS/union-find; directed via colors), bipartite check (2-coloring), flood fill on a grid, topological sort (Kahn + DFS).

**3b — Shortest paths and MST**
- Dijkstra (with visible priority queue), Bellman-Ford (with negative-cycle detection), Floyd-Warshall (GridRenderer, show k-loop), 0-1 BFS, A* on grid mazes (show heuristic), BFS shortest path on unweighted graphs, shortest path in DAG.
- Union-find (union by rank + path compression, animated forest), Kruskal, Prim (with PQ), Borůvka.

**3c — Advanced**
- Tarjan and Kosaraju SCC, articulation points and bridges (low-link values shown on nodes), Euler path/circuit (Hierholzer), Hamiltonian path (backtracking, small n), Ford-Fulkerson / Edmonds-Karp max flow (residual graph shown side by side), Dinic, bipartite matching (Hopcroft-Karp or Kuhn), LCA (binary lifting on trees), tree diameter, minimum vertex cover on trees, Johnson's algorithm, Kahn-based longest path in DAG, graph coloring (greedy), traveling salesman (DP over subsets, n ≤ 8, GridRenderer for the bitmask table).

Deliverables: `GraphRenderer` with directed/undirected/weighted modes, editable graph (add/remove node/edge by clicking), auxiliary panel (queue / stack / PQ / distance table / parent table / low-link table), residual-graph view, curated example graphs plus random generators (connected, DAG, bipartite, grid) with seeds.

Acceptance: Dijkstra, Bellman-Ford, Floyd-Warshall distances and Kruskal/Prim MST weights match reference implementations on 100 random seeded graphs (test); SCC count matches reference (test); max-flow value matches reference (test).

### Phase 4 — Dynamic programming, hashing, strings

Algorithms: Fibonacci (memo vs tab), 0/1 knapsack, LCS, edit distance, coin change, LIS; hash table with chaining and linear probing; KMP, Rabin-Karp.

Deliverables: `GridRenderer` with dependency arrows and path reconstruction; `HashTableRenderer`; string renderer (reuse ArrayRenderer with character cells and pattern window).

### Phase 5 — Pedagogy and polish

- Per-algorithm markdown explainer (`content/`) rendered in a "Learn" tab: intuition, pseudocode, complexity derivation, when to use, common pitfalls.
- "Predict the next step" quiz mode: pause before a `swap`/`visit` and ask the user to click what happens next.
- Side-by-side race mode for sorting algorithms on the same input.
- Shareable URLs encoding algorithm + input seed + cursor.
- Dark mode, accessibility (ARIA live region announcing `message` of each step, reduced-motion support).
- Curriculum page ordering topics from beginner to advanced.

### Phase 6 — Full breadth (ongoing)

Work through Appendix A in the order given until every entry is implemented. Each entry is a single file following `ADDING_AN_ALGORITHM.md`. Track progress in `docs/CATALOG_STATUS.md` (a checklist generated from Appendix A). When a new renderer is genuinely required (marked ★ in the appendix), build it once and reuse it.

## 9. Adding an algorithm (the contract)

1. Create `src/algorithms/<category>/<name>.ts`.
2. Write the instrumented implementation using a `Tracer`.
3. Provide `source` (displayed code) with line numbers matching `t.line(n)` calls.
4. Provide `generateInput`, `inputSchema`, `complexity`, `tags`.
5. Export the `AlgorithmMeta` and add it to the category `index.ts`.
6. Add a test in `tests/algorithms/` asserting correctness of the final snapshot against a reference.
7. Add `content/<id>.md`.

Nothing else should need to change. If adding an algorithm requires touching a renderer or the engine, that is a design bug — fix the abstraction, not the algorithm.

## 10. Coding conventions

- Strict TypeScript; no `any`; prefer discriminated unions.
- Algorithms must be deterministic given input (seeded RNG for randomized algorithms such as quick sort with random pivot).
- Never mutate a snapshot after emitting it.
- Keep each renderer under ~300 lines; extract sub-components.
- Every engine change ships with tests; an algorithm ships with the basic tests described in `docs/TEST_BACKLOG.md`. Renderers get smoke tests only.
- Commit messages: conventional commits (`feat(sorting): add heap sort`).
- Do not add a backend, auth, or database in v1–v5.

## 11. Non-goals for v1

- Users writing arbitrary code (Monaco editor) — later.
- Canvas/WebGL rendering — later, only if arrays > 500.
- Multi-language code panels (Python, Java) — later; design `source` as `Record<language, string>` from the start so it's cheap to add.
- Accounts and any backend. Progress tracking did ship, in Phase 5 — watched pages, stage progress and quiz scores — but entirely in `localStorage`, with no account and nothing sent anywhere.

## 12. First tasks

1. Scaffold the repo per §4 with pnpm, Vite, React, TS strict, Tailwind, Vitest, ESLint, Prettier.
2. Implement `engine/trace.ts` and `engine/playback.ts` with tests.
3. Implement `ArrayRenderer` and the playback UI.
4. Implement bubble sort end-to-end and run it in the browser.
5. Stop and report: show the running demo, test results, and any places where the spec was ambiguous, before continuing to the remaining Phase 1 algorithms.

---

## Appendix A — Complete catalog

Legend: **R** = renderer used. ★ = needs a new renderer or a significant renderer extension. Phase numbers refer to §8. Everything not assigned to Phases 1–5 belongs to Phase 6, in the order listed.

### A. Arrays and basic techniques — R: array
| Topic | Phase |
|---|---|
| Static array (read, write, insert, delete with shifting) | 1 |
| Dynamic array (growth/doubling, amortized resize) | 6 |
| Two pointers (pair sum, remove duplicates, container with most water) | 6 |
| Sliding window (fixed and variable: max sum, longest substring without repeats) | 6 |
| Prefix sums, difference array | 6 |
| Kadane's maximum subarray | 6 |
| Dutch national flag (3-way partition) | 6 |
| Array rotation (reversal method), cyclic replacement | 6 |
| Boyer-Moore majority vote | 6 |
| Matrix: transpose, rotate 90°, spiral traversal, search sorted matrix — R: grid | 6 |

### B. Searching — R: array
| Topic | Phase |
|---|---|
| Linear search | 1 |
| Binary search (iterative, recursive, lower/upper bound) | 1 |
| Binary search on answer (e.g. minimum capacity) | 6 |
| Ternary search (unimodal) | 6 |
| Jump search, interpolation search, exponential search | 6 |
| Search in rotated sorted array | 6 |

### C. Sorting — R: array
| Topic | Phase |
|---|---|
| Bubble, insertion, selection | 1 |
| Merge sort (top-down; show auxiliary array) | 1 |
| Quick sort (Lomuto, Hoare, randomized pivot, 3-way) | 1 / 6 |
| Heap sort (link to heap renderer) | 2 |
| Shell sort, cocktail shaker, comb, gnome | 6 |
| Counting sort, radix sort (LSD/MSD), bucket sort ★ (buckets sub-view) | 6 |
| Tim sort (runs + galloping, simplified), intro sort | 6 |
| Bogo sort (as a joke/complexity lesson, capped) | 6 |
| Stability demo (same input through stable vs unstable sort) | 5 |
| Race mode (side-by-side) | 5 |

### D. Linked lists — R: linked
| Topic | Phase |
|---|---|
| Singly linked list: traverse, insert (head/tail/index), delete, search | 2 |
| Doubly linked list, circular linked list | 2 |
| Reverse (iterative + recursive), reverse in k-groups | 2 / 6 |
| Floyd's cycle detection, find cycle start | 6 |
| Middle of list, nth from end, merge two sorted lists, merge sort on list | 6 |
| Remove duplicates, palindrome check, intersection of two lists | 6 |
| Skip list ★ (multi-level linked renderer) | 6 |
| XOR linked list (conceptual) | 6 |

### E. Stacks and queues — R: linked (vertical / horizontal modes)
| Topic | Phase |
|---|---|
| Stack (array-based and linked-based), push/pop/peek | 2 |
| Queue, circular queue (array with wrap-around) | 2 |
| Deque | 2 |
| Balanced brackets, infix→postfix (shunting-yard), postfix evaluation | 2 / 6 |
| Min-stack, stack using two queues, queue using two stacks | 6 |
| Monotonic stack (next greater element, largest rectangle in histogram) | 6 |
| Monotonic deque (sliding window maximum) | 6 |
| Priority queue (see Heaps) | 2 |
| LRU cache ★ (hash map + doubly linked list composite renderer) | 6 |
| LFU cache | 6 |

### F. Hashing — R: hash
| Topic | Phase |
|---|---|
| Hash functions (division, multiplication, string polynomial hashing) | 4 |
| Separate chaining: insert/search/delete, load factor, rehash | 4 |
| Open addressing: linear probing, quadratic probing, double hashing, tombstones | 4 |
| Hash set / hash map applications (two-sum, anagram grouping, frequency count) | 4 |
| Bloom filter ★ (bit-array renderer with k hash arrows) | 6 |
| Consistent hashing (ring) ★ | 6 |
| Cuckoo hashing | 6 |

### G. Graphs — R: graph (+ grid for matrix forms)
**Representations**
| Topic | Phase |
|---|---|
| Adjacency list, adjacency matrix, edge list — synchronized views | 3a |
| Directed / undirected / weighted / unweighted / multigraph / self-loop | 3a |
| Graph types: DAG, tree, forest, complete, bipartite, cyclic, disconnected, grid/maze, sparse vs dense | 3a |
| Interactive graph editor (add/remove/drag nodes, add/remove/weight edges) | 3a |

**Traversal and structure**
| Topic | Phase |
|---|---|
| BFS (level order, distance layers) | 3a |
| DFS recursive and iterative (discovery/finish times, edge classification: tree/back/forward/cross) | 3a |
| Connected components (undirected) | 3a |
| Cycle detection: undirected (DFS parent check, union-find), directed (white/gray/black) | 3a |
| Bipartite check / 2-coloring | 3a |
| Topological sort: Kahn's (in-degree queue) and DFS-based | 3a |
| Flood fill / islands count on grid | 3a |
| Transitive closure (Floyd-Warshall boolean) | 6 |
| Graph transpose, degree sequences | 6 |

**Shortest paths**
| Topic | Phase |
|---|---|
| Unweighted shortest path (BFS + parent reconstruction) | 3b |
| Dijkstra (lazy PQ and decrease-key variants; show PQ) | 3b |
| Bellman-Ford (edge relaxation rounds, negative cycle detection) | 3b |
| SPFA | 6 |
| Floyd-Warshall (all pairs; grid renderer, animate k) | 3b |
| Johnson's algorithm (reweighting) | 3c |
| 0-1 BFS (deque) | 3b |
| A* on grid mazes (Manhattan/Euclidean heuristics, open/closed sets) | 3b |
| Shortest path in DAG (topological relaxation) | 3b |
| Bidirectional BFS | 6 |
| k-shortest paths (Yen's, conceptual) | 6 |

**Minimum spanning tree and disjoint sets**
| Topic | Phase |
|---|---|
| Union-find: naive, union by rank/size, path compression (animated forest) ★ (forest sub-view) | 3b |
| Kruskal | 3b |
| Prim (PQ-based, and O(V²) dense variant) | 3b |
| Borůvka | 3b |
| Second-best MST, MST verification | 6 |

**Connectivity and advanced structure**
| Topic | Phase |
|---|---|
| Strongly connected components: Kosaraju, Tarjan (low-link) | 3c |
| Articulation points and bridges (Tarjan low-link) | 3c |
| Biconnected components | 6 |
| 2-SAT via SCC | 6 |
| Euler path / circuit (Fleury, Hierholzer) | 3c |
| Hamiltonian path / cycle (backtracking, n ≤ 8) | 3c |
| Traveling salesman: brute force, Held-Karp DP over bitmask (grid), nearest-neighbor heuristic | 3c |
| Graph coloring (greedy, backtracking m-coloring) | 3c |
| Clique finding (Bron-Kerbosch, small n) | 6 |
| Planarity check (conceptual only) | 6 |

**Flows and matching**
| Topic | Phase |
|---|---|
| Max flow: Ford-Fulkerson (DFS augmenting paths), Edmonds-Karp (BFS), residual graph view | 3c |
| Dinic (level graph + blocking flow) | 3c |
| Min cut (from max flow) | 3c |
| Minimum vertex cover on bipartite graphs (König's theorem) | 3c |
| Bipartite matching: Kuhn's augmenting paths, Hopcroft-Karp | 3c |
| Min-cost max-flow (SPFA-based) | 6 |
| Assignment problem / Hungarian algorithm (grid) | 6 |

**Trees as graphs**
| Topic | Phase |
|---|---|
| Tree diameter (double BFS), tree center | 3c |
| LCA: naive, binary lifting, Euler tour + RMQ | 3c / 6 |
| Rerooting DP on trees | 6 |
| Centroid decomposition | 6 |
| Heavy-light decomposition | 6 |
| Prüfer code | 6 |

### H. Trees — R: tree
| Topic | Phase |
|---|---|
| Binary tree: traversals (pre/in/post/level, iterative with explicit stack, Morris) | 2 / 6 |
| Height, size, diameter, mirror, lowest common ancestor, path sum, serialize/deserialize | 2 / 6 |
| Binary search tree: insert, search, delete (0/1/2 children), min/max, successor/predecessor, validate | 2 |
| AVL tree: insert/delete with LL/RR/LR/RL rotations, balance factors displayed | 2 |
| Red-black tree: insert/delete with recoloring and rotations | 6 |
| Splay tree (splaying on access) | 6 |
| Treap (rotations by priority) | 6 |
| B-tree ★ (multi-key node renderer), B+ tree | 6 |
| 2-3 tree, 2-3-4 tree | 6 |
| Trie: insert, search, prefix, delete, autocomplete; compressed trie / radix tree | 6 |
| Suffix trie / suffix tree (Ukkonen — conceptual/simplified), suffix array + LCP (array renderer) | 6 |
| Segment tree: build, point update, range query, lazy propagation | 6 |
| Fenwick / binary indexed tree ★ (array + implicit tree dual view) | 6 |
| Sparse table (RMQ) — R: grid | 6 |
| K-d tree (2D points) ★ (spatial renderer) | 6 |
| Interval tree, merge sort tree | 6 |
| Cartesian tree | 6 |
| Huffman coding tree (build from frequencies) | 6 |
| Expression tree (build + evaluate) | 6 |
| Decision tree / game tree with minimax and alpha-beta pruning | 6 |
| Threaded binary tree (conceptual) | 6 |

### I. Heaps and priority queues — R: tree + array dual view
| Topic | Phase |
|---|---|
| Binary min/max heap: insert (sift-up), extract (sift-down), build-heap O(n), heap sort | 2 |
| Array ↔ tree correspondence shown live | 2 |
| Top-k, k-way merge, median of stream (two heaps) | 6 |
| d-ary heap | 6 |
| Binomial heap, Fibonacci heap (conceptual/simplified), pairing heap | 6 |
| Indexed priority queue (decrease-key) | 6 |

### J. Recursion, backtracking, divide and conquer — R: tree (recursion tree) ★ + problem-specific
| Topic | Phase |
|---|---|
| Recursion tree visualizer (call stack + tree of calls) for factorial, Fibonacci, power | 6 |
| Tower of Hanoi ★ (pegs renderer) | 6 |
| Permutations, subsets, combinations (recursion tree + output list) | 6 |
| N-queens (grid + backtracking tree) | 6 |
| Sudoku solver (grid) | 6 |
| Rat in a maze, word search (grid) | 6 |
| Subset sum, partition (backtracking then DP comparison) | 6 |
| Binary exponentiation, Karatsuba (conceptual), Strassen (conceptual) | 6 |
| Closest pair of points ★ (spatial) | 6 |
| Count inversions (merge sort variant) | 6 |
| Master theorem cases (static explainer + recursion tree) | 5 |

### K. Greedy — R: array / graph / grid
| Topic | Phase |
|---|---|
| Activity selection / interval scheduling ★ (timeline renderer) | 6 |
| Fractional knapsack | 6 |
| Coin change (greedy vs DP contrast) | 6 |
| Huffman coding (see trees) | 6 |
| Job sequencing with deadlines | 6 |
| Interval merging, minimum platforms / meeting rooms | 6 |
| Gas station, jump game | 6 |
| Kruskal / Prim / Dijkstra (cross-listed from graphs) | 3b |

### L. Dynamic programming — R: grid (1D shown as a row) with dependency arrows
| Topic | Phase |
|---|---|
| Fibonacci: naive recursion tree vs memoization vs tabulation vs space-optimized | 4 |
| Climbing stairs, house robber, min cost path | 4 |
| 0/1 knapsack (2D → 1D optimization), unbounded knapsack | 4 |
| Coin change (count ways, min coins) | 4 |
| Longest common subsequence + reconstruction | 4 |
| Edit distance | 4 |
| Longest increasing subsequence (O(n²) and O(n log n) patience) | 4 |
| Longest palindromic subsequence / substring | 6 |
| Matrix chain multiplication (interval DP) | 6 |
| Rod cutting, partition equal subset sum, target sum | 6 |
| Unique paths, minimum path sum, triangle | 6 |
| Word break, palindrome partitioning | 6 |
| Egg drop | 6 |
| Longest common substring, shortest common supersequence | 6 |
| Bitmask DP (TSP, assignment) | 3c / 6 |
| Digit DP (conceptual) | 6 |
| DP on trees (max independent set, tree diameter DP) | 6 |
| Kadane (cross-listed) | 6 |
| Knuth optimization / convex hull trick (advanced, conceptual) | 6 |

### M. Strings — R: array (character cells) with pattern window
| Topic | Phase |
|---|---|
| Naive pattern matching | 4 |
| KMP (LPS/failure table build shown first) | 4 |
| Rabin-Karp (rolling hash) | 4 |
| Z-algorithm | 6 |
| Boyer-Moore (bad character + good suffix) | 6 |
| Aho-Corasick (trie + failure links, graph renderer) | 6 |
| Manacher's algorithm | 6 |
| Suffix array construction (prefix doubling), LCP (Kasai) | 6 |
| Longest repeated substring, palindrome checks | 6 |
| Anagram, string compression, run-length encoding | 6 |
| Levenshtein (cross-listed from DP) | 4 |

### N. Bit manipulation — R: array (bit cells) ★
| Topic | Phase |
|---|---|
| Binary representation, AND/OR/XOR/NOT/shifts | 6 |
| Set/clear/toggle/check bit, count set bits (Brian Kernighan) | 6 |
| Power of two, single number (XOR), swap without temp | 6 |
| Subset enumeration via bitmask, Gray code | 6 |
| Bitset operations | 6 |

### O. Mathematical algorithms — R: array / grid
| Topic | Phase |
|---|---|
| GCD (Euclid, extended Euclid), LCM | 6 |
| Sieve of Eratosthenes (array), segmented sieve | 6 |
| Primality tests (trial division, Miller-Rabin conceptual) | 6 |
| Fast exponentiation, modular inverse | 6 |
| Prime factorization | 6 |
| Pascal's triangle, binomial coefficients (grid) | 6 |
| Matrix exponentiation (Fibonacci) | 6 |
| Fast Fourier transform (conceptual, butterfly diagram) ★ | 6 |
| Catalan numbers, permutations/combinations counting | 6 |

### P. Geometry — R: spatial ★ (2D point/segment renderer)
| Topic | Phase |
|---|---|
| Points, orientation test (cross product) | 6 |
| Convex hull: Graham scan, Andrew's monotone chain, Jarvis march | 6 |
| Line segment intersection, sweep line (conceptual) | 6 |
| Closest pair of points | 6 |
| Point in polygon | 6 |
| Range trees / k-d tree queries (cross-listed) | 6 |

### Q. Advanced and specialized structures
| Topic | R | Phase |
|---|---|---|
| Disjoint set (cross-listed) | forest | 3b |
| Sparse table | grid | 6 |
| Segment tree with lazy propagation | tree | 6 |
| Persistent segment tree (conceptual) | tree | 6 |
| Sqrt decomposition, Mo's algorithm | array | 6 |
| Suffix automaton (conceptual) | graph | 6 |
| Rope (string tree) | tree | 6 |
| Order-statistics tree | tree | 6 |
| Van Emde Boas tree (conceptual) | tree | 6 |
| Quad tree, octree (2D only) | spatial | 6 |
| Cache-oblivious layouts (conceptual) | array | 6 |

### R. Complexity and foundations — static explainers + interactive plots
| Topic | Phase |
|---|---|
| Big-O, Ω, Θ; growth-rate plot with sliders | 5 |
| Best/average/worst case with live counters (comparisons, swaps, memory) | 5 |
| Amortized analysis (dynamic array, union-find) | 5 |
| Recurrence relations and the master theorem | 5 |
| P vs NP, NP-completeness (static, with reductions as graph) | 6 |

### Renderers required across the full catalog

| Renderer | Introduced in | Reused by |
|---|---|---|
| ArrayRenderer | Phase 1 | Sorting, searching, arrays, strings, bits, prefix sums, DP 1D, sieve |
| LinkedRenderer | Phase 2 | Linked lists, stacks, queues, deques, LRU |
| TreeRenderer | Phase 2 | All trees, heaps, tries, recursion trees, segment trees, Huffman, minimax |
| GraphRenderer | Phase 3 | All graphs, Aho-Corasick, suffix automaton, union-find forest |
| GridRenderer | Phase 3b/4 | Adjacency matrix, Floyd-Warshall, DP 2D, matrices, N-queens, sudoku, mazes, Pascal |
| HashTableRenderer | Phase 4 | Hashing, Bloom filter, consistent hashing |
| SpatialRenderer ★ | Phase 6 | Geometry, k-d tree, quad tree, closest pair |
| TimelineRenderer ★ | Phase 6 | Interval scheduling, meeting rooms |
| PegsRenderer ★ | Phase 6 | Tower of Hanoi |
| BitRenderer ★ | Phase 6 | Bit manipulation (a thin ArrayRenderer variant) |
| CompositeRenderer ★ | Phase 6 | Side-by-side structures (LRU cache, heap array+tree, graph+aux tables) |

Eleven renderers cover roughly 300 topics. That is the whole point of the architecture in §2.
