# AlgoGarden

Watch data structures and algorithms run, one step at a time, with the code
line and a plain explanation for every move. 76 algorithms across ten
categories, each with playback controls, an editable input, a written
explainer, and a quiz that pauses to ask what happens next.

![Quick sort part way through a run: bars, pointers, the highlighted code line, and the narration for the current step](docs/images/algorithm-light.png)

## What it does

- **Step through anything.** Play, pause, scrub, and step backwards. Every
  step highlights the line of code it is running and says in words what it
  did. Speed runs from ×0.25 to ×8.
- **Change the input.** Type your own values, resize the array, pick a graph
  shape, or take a new random one. The run regenerates immediately.
- **Learn tab.** A written explainer per algorithm: the intuition,
  pseudocode, where the complexity comes from, when to use it, and the
  mistakes people make.
- **Quiz mode.** Playback stops before a decisive step and asks what happens
  next — will this pair swap, which node is visited, what value goes in this
  cell — then marks the answer and explains it.
- **Sorting race.** Five sorts on the same input under one clock, with
  comparison, swap and write counters and a finishing order.
- **Curriculum.** All 76 pages in reading order, in thirteen stages from the
  first quadratic sort to Knuth-Morris-Pratt.
- **Shareable links.** The seed, any hand-edited input, and the step you are
  on travel in the URL.
- **Light and dark, keyboard and screen reader.** Every page passes axe-core
  with no violations; the canvas carries a text description of what it is
  drawing, and playback is fully keyboard driven.

<img src="docs/images/algorithm-dark.png" width="49%" alt="Dijkstra's algorithm in dark mode, with distances on the nodes and the priority queue below the graph"/> <img src="docs/images/race.png" width="49%" alt="Five sorting algorithms racing the same input, each lane with its own counters"/>

## Quick start

```sh
pnpm install
pnpm dev
```

Node 22 and pnpm 10. Then open the address Vite prints.

| Script | What it does |
|---|---|
| `pnpm dev` | Development server |
| `pnpm build` | Type-check and build to `dist/` |
| `pnpm test` | Run the test suite once (`pnpm test:watch` to watch) |
| `pnpm typecheck` | `tsc` with no emit |
| `pnpm lint` | ESLint over the repository |
| `pnpm format` | Prettier write (`pnpm format:check` to verify) |
| `pnpm check:layout` | Geometry assertions in Chromium at four widths — what jsdom cannot see |
| `pnpm evidence <category>/<id>` | Screenshots, a playback GIF, and check output for one algorithm page |

Set `BASE_PATH` when building for a sub-path, for example
`BASE_PATH=/dsa/ pnpm build` for GitHub Pages.

## How it works

An algorithm is written once as ordinary instrumented code that emits an
event trace. Nothing in an algorithm file knows about animation.

```
input ──▶ algorithm (instrumented) ──▶ trace: events + one snapshot each
                                              │
                                    playback controller (a cursor)
                                              │
                    ┌─────────────────────────┼─────────────────────────┐
                    ▼                         ▼                         ▼
            structure renderer           code panel             explanation panel
      (array, tree, graph, grid, …)   (highlights the line)   (narration for the step)
```

The tracer owns the model: an algorithm reads values back through it
(`t.get(j)`) and emits events (`t.compare(i, j)`, `t.swap(i, j)`), and a
reducer folds each event into the next immutable snapshot. Playback is then
just a cursor over an array — stepping backwards is a subtraction, not an
inverse operation. Everything is deterministic given a seed, so a link
reproduces a run exactly.

```
src/
├── engine/         trace types, tracers, reducers, playback, quiz, race, curriculum
├── algorithms/     one file per algorithm, grouped by category
├── renderers/      array, linked, tree, graph, grid, hash, composite
├── components/     playback controls, panels, canvas
├── pages/          home, curriculum, algorithm, race, gallery
└── theme/          colour tokens shared by CSS and renderers
content/            one markdown explainer per algorithm
docs/               SPEC.md, PLAN_REVIEW.md, ADDING_AN_ALGORITHM.md
```

## The catalogue

| Category | Count | Algorithms |
|---|---:|---|
| Sorting | 6 | Bubble, insertion, selection, merge, quick (Lomuto), heap sort |
| Searching | 2 | Linear search, binary search |
| Linked lists | 5 | Traverse, search, insert, delete, reverse |
| Stacks and queues | 4 | Stack, queue, deque, balanced brackets |
| Trees | 5 | BST insert, search, delete, traversals, AVL insert with rotations |
| Heaps | 3 | Sift up, sift down, heapify |
| Graphs | 22 | BFS, DFS, components, cycles, bipartite check, topological sort, shortest paths (BFS, DAG, Dijkstra, 0-1 BFS, Bellman-Ford, A\*, Floyd-Warshall), union-find, Kruskal, Prim, Borůvka, flood fill, count islands |
| Dynamic programming | 16 | Fibonacci four ways, stairs, house robber, coin change, LIS, knapsacks, minimum cost path, LCS, edit distance |
| Hashing | 10 | Three hash functions, chaining, linear, quadratic and double probing, two-sum, anagram groups, word frequencies |
| Strings | 3 | Naive matching, Knuth-Morris-Pratt, Rabin-Karp |

## Adding an algorithm

Read [`docs/ADDING_AN_ALGORITHM.md`](docs/ADDING_AN_ALGORITHM.md). In short:
write the file under `src/algorithms/<category>/`, register it, add its
explainer in `content/`, place it in a curriculum stage, and add a test. A
new algorithm is usually about thirty lines of instrumented code and no
animation code at all.

[`docs/SPEC.md`](docs/SPEC.md) is the full specification and
[`docs/PLAN_REVIEW.md`](docs/PLAN_REVIEW.md) records the decisions that
supersede parts of it, along with the phased build order.

## Tests and conventions

`pnpm test` runs 1,942 tests in 140 files: reducers and the tracer per event
type, playback under a fake clock, property-based checks on every algorithm
with `fast-check`, snapshot invariants (a BST stays ordered, an AVL tree stays
balanced), the quiz and race engines, colour contrast computed from the
palette, and smoke tests for the renderers. CI runs lint, format, types,
tests and the build on every pull request.

`pnpm check:layout` covers what jsdom cannot: it builds the app, serves it, and
reads boxes out of Chromium at 390, 768, 1280 and 1920px — 690 assertions over
all seven routes plus one algorithm page per renderer. How much of the window
the drawing gets, whether the sentence sits under it, whether the panel stacks
or sits beside, whether the transport is pinned, whether the catalogue sheet
leaves the page behind it visible, and whether a finger can hit the controls.
It asserts geometry rather than pixels, so there are no baseline images to go
stale. `--only <route>` narrows it to one; `--no-build` skips the build when
you know `dist` is fresh. It is not part of CI: it needs a browser, and it is
run before a change to the layout.

Strict TypeScript with no `any`, algorithms deterministic given a seed,
snapshots never mutated after they are emitted, and every engine or
algorithm change ships with tests. Branches are `feature/`, `fix/`, `arch/`
or `chore/`, and commits follow conventional commits.
