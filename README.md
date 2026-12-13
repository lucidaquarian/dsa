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
  shape, or take a new random one, from a popover on the Input button. A typed
  value waits for Run — a dot on the button says an edit has not run yet — while
  a slider or a graph shape, which cannot be wrong, takes effect at once.
- **Learn drawer.** A written explainer per algorithm: the intuition,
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
| `pnpm evidence <category>/<id>` | Screenshots, a playback GIF, and check output for one algorithm page |
| `pnpm check:layout` | The layout measured in Chromium at 390, 768, 1024, 1280 and 1920 (needs a build first) |
| `pnpm check:evidence` | Resolves every selector `evidence.mjs` drives against a real page, in about three seconds |
| `pnpm deploy:site` | Build and publish to Cloudflare (`deploy:site`, not `deploy`, which is a pnpm builtin) |
| `bash scripts/strip-trailers.sh` | Removes the tool trailers 58 old commits carry, verifies the rewrite touched only messages, and prints the push command without running it |

## Deploying

The whole app is a static bundle — no server, no database, no secrets — so it is
`dist/` on any static host. It is set up for Cloudflare Workers static assets:

```sh
pnpm deploy:site
```

It publishes to **dsa.abineshsolairaj.com**, named in `wrangler.jsonc` rather
than attached through the Cloudflare dashboard, so the repository says where it
deploys. `wrangler deploy` creates the DNS record itself, since the zone is
already on Cloudflare — it refuses if a CNAME for `dsa` exists already, so
delete that first.

The other line that matters is `not_found_handling:
"single-page-application"`. Routing is client-side, so without it a hard refresh
or a shared link on any page but the root would 404 — the site would look
perfect until somebody sent someone else a link.

There is no `workers.dev` address: a second public copy of the same site is a
duplicate to be indexed, linked to and forgotten.

A subdomain serves from the root, which is already the default: `base` in
`vite.config.ts` falls back to `/`. Set `BASE_PATH` only when building for a
sub-path, as in `BASE_PATH=/dsa/ pnpm build`.

Deployment is a command somebody runs, not something that happens on a merge.
That is the same rule as the rest of the gate — see **No CI** in `CLAUDE.md`.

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
            structure renderer           code pane                 step band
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

`pnpm test` runs 2,485 tests in 174 files: reducers and the tracer per event
type, playback under a fake clock, property-based checks on every algorithm with
`fast-check`, snapshot invariants (a BST stays ordered, an AVL tree stays
balanced), the quiz and race engines, colour contrast computed from the palette,
smoke tests for the renderers, and — the largest group — the claims each page
makes about its own run, checked against the trace it emitted rather than against
its own wording.

There is no CI. `.github/workflows/ci.yml` is `workflow_dispatch` only, so
nothing runs on a push or a pull request: **the gate is the local run**, and
`pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and `pnpm build`
all pass before a commit is made. `pnpm check:layout` is a sixth command for
changes to the layout, because the widths it measures need a browser.

Strict TypeScript with no `any`, algorithms deterministic given a seed,
snapshots never mutated after they are emitted, and every engine or
algorithm change ships with tests. Branches are `feature/`, `fix/`, `arch/`
or `chore/`, and commits follow conventional commits.
