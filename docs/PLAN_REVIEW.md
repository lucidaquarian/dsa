# AlgoGarden — Spec review and execution plan

Review of `docs/SPEC.md` (the uploaded `DSA_VISUALIZER_PLAN.md`), followed by the
decisions that resolve its open questions and a concrete build order for Phase 1.

Verdict: the spec is sound and should be built as written at the architecture
level. Trace-driven playback, stateless renderers, a registry-generated menu, and
"test traces, not pixels" are all the right calls. The findings below are about
gaps and contradictions inside that architecture, not about replacing it. Most of
them have to be settled before the first engine file is written because they
change the shape of `Trace`, `Tracer`, and the snapshot.

---

## 1. Findings

Ordered by how much they affect the engine. **Blocking** items change the engine
types; **should fix** items are cheap now and expensive later; **scope** items
are about phasing.

### 1.1 Blocking: nobody owns the snapshot (§5.2, §5.3, §6)

The spec says every event stores a full snapshot and that persistent state
(sorted marks, pointers, ranges, visited) is read from the snapshot. But the
`Tracer` only receives `initial` and a stream of events. The algorithm mutates
its own local array, and `markSorted`, `pointer`, and `range` are not part of
that array at all. So there is nothing for `structuredClone` to clone.

Two ways to close the gap:

- **Algorithm-owned state.** Each `emit` takes a `getState()` callback and the
  tracer clones whatever it returns. Pointers and marks then have to be tracked
  by every algorithm by hand, and the tracer cannot validate anything.
- **Tracer-owned model with a reducer.** The tracer holds the canonical state
  for its structure kind. Every event runs through a pure per-kind reducer
  (`applyArrayEvent(state, ev)`) that updates the model, and the snapshot is a
  clone of the model after the event. `swap` and `set` really mutate the model,
  so the algorithm reads values through the tracer (`t.get(j)`) and cannot drift
  from what the user sees.

**Decision: tracer-owned model with a reducer.** It gives three things for free:
backward stepping (already stored), later keyframe-plus-replay memory
optimisation (the reducer is exactly the replay function, so no algorithm file
changes), and correctness (the final snapshot is what the algorithm actually
computed, which is what the acceptance test checks).

Consequence for readability: the low-level `t.emit({ type: 'swap', ... })` API
stays, but each structure kind gets a typed facade so algorithms read cleanly:

```ts
for (let i = 0; i < n - 1; i++) {
  for (let j = 0; j < n - i - 1; j++) {
    t.line(3).compare(j, j + 1);
    if (t.get(j) > t.get(j + 1)) t.line(4).swap(j, j + 1);
  }
  t.line(6).markSorted([n - i - 1]);
}
```

This is still "a normal implementation with trace calls sprinkled in", which is
the spec's stated goal.

### 1.2 Blocking: event unions collide and `snapshot` is optional (§5.1)

- `pointer` appears in both `ArrayEvent` (`index`) and `NodeEvent` (`id`), and
  `clear` and `auxiliary` are structure-agnostic. Narrowing on `type: 'pointer'`
  yields the union of both shapes. Fix: one event union **per structure kind**,
  plus a `CommonEvent` union (`pointer` is per-kind; `auxiliary`, `clear`, and
  `note` are common). `Trace<K extends StructureKind>` carries the kind as a
  generic so `events` and `snapshots` are typed together.
- `BaseEvent.snapshot?: unknown` is optional and untyped, which contradicts §5.3.
  Fix: snapshots live in a parallel typed array, `trace.snapshots: S[]`, one per
  event, with `trace.initial: S` as index −1. Events stay small and serialisable,
  which the Phase 5 shareable-URL feature will want.
- `weight` is described in §5.4 but is not on `BaseEvent`. Add `weight?: number`
  with per-type defaults in one table in `playback.ts`.
- Array elements need **stable ids** for the Motion `layout` swap animation the
  spec asks for in §6, so the array snapshot is `{ id, value }[]`, not
  `number[]`. `swap` moves the two element objects; `set` keeps the id and
  changes the value.
- Merge sort is required to "show the auxiliary array" (Appendix C) but
  `ArrayEvent` has no way to express one. The `auxiliary` event moves to
  `CommonEvent` and the array snapshot gets an optional named `aux` array.

### 1.3 Blocking: `InputSchema` is undefined (§5.5)

`InputPanel` is "driven by" `inputSchema`, but the type is never given. Linear
and binary search need a `target` in Phase 1, so this cannot wait. Decision: a
small discriminated union of fields, not JSON Schema:

```ts
type InputField =
  | { kind: 'intArray'; key: string; label: string; size: { min: number; max: number; default: number }; range: [number, number]; sorted?: boolean; distinct?: boolean }
  | { kind: 'int'; key: string; label: string; range: [number, number]; default: number }
  | { kind: 'string'; key: string; label: string; maxLength: number; default: string }
  | { kind: 'select'; key: string; label: string; options: string[]; default: string };
type InputSchema = { fields: InputField[] };
```

Graph and grid field kinds are added in Phase 3. `size.max` is per algorithm so
that O(n²) sorts cap at ~100 while merge sort can allow 200.

### 1.4 Should fix: `source` is `string` here and `Record<language,string>` there (§5.5 vs §11)

§11 explicitly asks for `source` to be designed as a per-language record from
the start. Decision: `source: { ts: string } & Partial<Record<Lang, string>>`
with `ts` required. The `line` numbers refer to the `ts` source. The proposed
test ("every `line` ≤ line count") is too weak to catch drift; add a second
test that every referenced line is non-blank and not a closing brace, and a
per-algorithm snapshot test of `line → source text` so a shifted line shows up
in review.

### 1.5 Should fix: playback wall-clock for O(n²) inputs (§5.4)

Bubble sort on 200 elements emits roughly 40 000 events (a compare per inner
iteration plus swaps, pointers, and marks). At the maximum speed of ×8 the base
delay is 75 ms, so a full run takes about 50 minutes. Two fixes, both cheap:

- Per-algorithm `size.max` (see 1.3) with a default of 16–24 elements. This is
  a teaching tool; 24 bars is the right size anyway.
- The `weight` table already lets `pointer` be short. Add a "fast-forward"
  toggle (a ×32 multiplier without per-frame rendering; only snapshot every Nth
  frame) so a user can skip ahead without losing the scrubber.

Also: `requestAnimationFrame` is throttled in background tabs. Treat that as a
pause, not a bug; the controller compares timestamps so no drift accumulates.

### 1.6 Should fix: state is described twice (§3, §5.4)

The spec asks for a pure `PlaybackController` with `subscribe`, and also for a
Zustand `playbackStore`. That is the same state in two places. Decision: the
controller is the source of truth and React reads it through
`useSyncExternalStore`. Zustand is used for the session store only (selected
algorithm, input, trace). If the session store turns out to be trivial, drop
Zustand entirely; do not add it for symmetry.

### 1.7 Should fix: heaps need two views in Phase 2, but `CompositeRenderer` is Phase 6

Appendix I requires "array ↔ tree correspondence shown live" in Phase 2. The
cleanest engine-level answer is to allow a trace to declare multiple views:
`structure: 'composite'` with a snapshot of `{ panels: { name, kind, state }[] }`
and a `CompositeRenderer` that lays out one renderer per panel. The graph
"auxiliary panel" (queue, stack, PQ, distance table) is the same mechanism, so
build it once in Phase 2, not Phase 6.

### 1.8 Should fix: `GridRenderer` is needed earlier than scheduled

Flood fill and the adjacency-matrix view are Phase 3a, but `GridRenderer` is
listed for 3b/4. It is the simplest renderer (a table of coloured cells) and it
unlocks all of DP. Build a minimal version in Phase 1 alongside `ArrayRenderer`;
add dependency arrows and path reconstruction in Phase 4 as the spec says.

### 1.9 Should fix: dependency choices

- **`shiki` vs `prism-react-renderer`**: `shiki` ships WASM plus grammars
  (megabytes) and would put the Lighthouse ≥ 90 target at risk on a static
  page. Use `prism-react-renderer` in v1. It supports line-level rendering
  natively.
- **`motion/react`**: fine. Wrap the app in `<MotionConfig reducedMotion="user">`
  from day one; reduced-motion support (Phase 5) then costs nothing.
- **Layout libs**: `d3-hierarchy` and `d3-force` are fine. Between `dagre` and
  `elkjs`, choose `dagre` (small, synchronous). `elkjs` is a web-worker-sized
  bundle and only pays off for very large DAGs, which are out of scope.
- **Router**: for GitHub Pages hosting use a `basename` from `import.meta.env.BASE_URL`
  and a `404.html` SPA fallback, or use hash routing. Decide when the hosting
  target is chosen; the code is one line either way.

### 1.10 Scope: Phase 3 is larger than Phases 1, 2, and 4 combined

Phase 3 lists roughly 40 graph algorithms, a synchronised three-way
representation view with two-way editing, and an interactive graph editor.
Phase 3c alone (Dinic, Hopcroft-Karp, Johnson's, Held-Karp, Hierholzer) is
several weeks of work and serves a narrower audience than the DP, hashing, and
string topics in Phase 4, or the dark mode, accessibility, and shareable URLs in
Phase 5.

Recommended reorder (renumbered below in §3):

1. Engine + sorting + searching (unchanged)
2. Linked, stacks/queues, trees, heaps (unchanged)
3. Graphs: 3a traversal and 3b shortest paths/MST only. Random and curated
   graphs, read-only representation views. No editor yet.
4. DP, hashing, strings (unchanged)
5. Pedagogy and polish (unchanged), plus the interactive graph editor
6. Advanced graphs (the old 3c) as the first block of the ongoing breadth phase

The "editing one representation updates all" feature is really an editor
feature, so it moves with the editor.

### 1.12 Resolved: there is no SpatialRenderer, and none is needed

Appendix A of the spec lists a `SpatialRenderer` for geometry, the k-d tree, the
quad tree and the closest pair. It was never built, and the pages for those rows
were written without it. Two substitutes carry the whole section between them,
and both are already in the repo:

- **Points as a graph with fixed positions.** `GraphRenderer` uses a node's
  `pos` as-is when every node has one, so a point set is a graph whose nodes sit
  where the points are. The hull pages use this (`geometry/points.ts`).
- **The grid renderer as a map of the plane.** One cell per lattice site, the
  point's letter written in the cell it occupies, and every rectangle the
  algorithm reasons about drawn as a highlighted block of cells. This is what
  the four index pages use (`geometry/spatial.ts`). It is the only one of the
  two that can show a *region*, which is the thing a k-d tree, a quad tree and
  a range query are actually about: a splitting plane is then the boundary
  between two coloured blocks rather than a claim in the narration, and a query
  window is drawn as an outline so the decisions taken inside it stay visible.

Anything spatial that has to draw an area belongs on the grid; anything that
only has to draw points and segments between them belongs on the graph. Do not
add a renderer for it.

### 1.11 Minor

- Repo layout names the root `algogarden/`; this repo is `dsa`. The app lives at
  the repo root; "AlgoGarden" is the product name shown in the UI.
- `Tracer.line()` and `say()` hold pending state until the next `emit`. Add a
  test that pending state is cleared after every emit, and a dev-mode warning
  if `finish()` is called with pending line/message.
- Seeded RNG (`mulberry32`) belongs in `engine/random.ts` and is the only RNG
  any algorithm or generator may use. Shareable URLs in Phase 5 depend on it.
- The acceptance test "stepping backward then forward reproduces identical
  snapshots" is trivially true with stored snapshots. Keep it as a regression
  guard for the future keyframe optimisation, but do not treat it as evidence.
- Add `fast-check` property tests for sorting and searching. It is one
  dependency and catches off-by-one bugs the fixed-seed tests miss.
- "Step" currently means one event, including a 0.4-weight `pointer` update.
  Users will find that granular. Not for v1, but reserve `minor?: boolean` on
  `BaseEvent` so stepping can later skip minor events while scrubbing still
  reaches them.

---

## 2. Resolved engine types

The shapes below supersede §5.1–5.5 of the spec where they differ. Everything
not mentioned stays as the spec has it.

```ts
// engine/trace.ts
export type StructureKind = 'array' | 'linked' | 'tree' | 'graph' | 'grid' | 'hash' | 'composite';
export type HighlightStyle = 'active' | 'compare' | 'swap' | 'sorted' | 'visited' | 'path' | 'found' | 'error' | 'muted';

export interface BaseEvent {
  line?: number;      // 1-based line in source.ts
  message?: string;   // narration
  duration?: number;  // playback duration multiplier, default per type
  minor?: boolean;    // reserved: skippable when stepping
}

export type CommonEvent =
  | { type: 'auxiliary'; name: string; kind: 'queue' | 'stack' | 'set' | 'map' | 'array'; state: unknown }
  | { type: 'note'; text: string }
  | { type: 'clear' };

export type ArrayEvent =
  | { type: 'compare'; indices: [number, number] }
  | { type: 'swap'; indices: [number, number] }
  | { type: 'set'; index: number; value: number }
  | { type: 'highlight'; indices: number[]; style: HighlightStyle }
  | { type: 'markSorted'; indices: number[] }
  | { type: 'pointer'; name: string; index: number | null }
  | { type: 'range'; name: string; from: number; to: number }
  | { type: 'aux'; values: number[] | null }          // named auxiliary array (merge sort)
  | CommonEvent;

export interface ArrayElement { id: string; value: number }
export interface ArraySnapshot {
  elements: ArrayElement[];
  aux: number[] | null;
  pointers: Record<string, number | null>;
  ranges: Record<string, [number, number]>;
  sorted: number[];                     // indices
  highlights: { indices: number[]; style: HighlightStyle }[];
  auxiliary: Record<string, { kind: string; state: unknown }>;
}

export interface EventMap { array: ArrayEvent; /* linked, tree, graph, grid, hash, composite added per phase */ }
export interface SnapshotMap { array: ArraySnapshot; /* ... */ }

export type TraceEvent<K extends StructureKind> = EventMap[K] & BaseEvent;

export interface Trace<K extends StructureKind = StructureKind> {
  structure: K;
  initial: SnapshotMap[K];
  events: TraceEvent<K>[];
  snapshots: SnapshotMap[K][];   // snapshots[i] is the state after events[i]
}

// engine/reducers/array.ts
export function applyArrayEvent(state: ArraySnapshot, ev: ArrayEvent): ArraySnapshot; // pure, returns new object

// engine/tracer.ts
export class Tracer<K extends StructureKind> {
  constructor(structure: K, initial: SnapshotMap[K]);
  line(n: number): this;
  say(message: string): this;
  emit(ev: EventMap[K]): void;   // reduce, clone, push
  get state(): Readonly<SnapshotMap[K]>;
  finish(): Trace<K>;
}
export class ArrayTracer extends Tracer<'array'> {
  static fromValues(values: number[]): ArrayTracer;
  get(i: number): number;
  size(): number;
  compare(i: number, j: number): void;
  swap(i: number, j: number): void;
  set(i: number, v: number): void;
  pointer(name: string, i: number | null): void;
  range(name: string, from: number, to: number): void;
  markSorted(indices: number[]): void;
  // ...one method per ArrayEvent type
}

// engine/registry.ts
export type Lang = 'ts' | 'python' | 'java';
export interface AlgorithmMeta<K extends StructureKind = StructureKind, I = unknown> {
  id: string;
  name: string;
  category: Category;
  structure: K;
  complexity: { time: { best: string; average: string; worst: string }; space: string };
  tags: string[];
  source: { ts: string } & Partial<Record<Lang, string>>;
  inputSchema: InputSchema;
  generateInput(seed: number): I;
  run(input: I): Trace<K>;
  contentPath?: string;
}
```

Playback is unchanged from §5.4 except that `stepForward`/`stepBack` and `seek`
index into `trace.snapshots` and the controller exposes `getSnapshot()` for
`useSyncExternalStore`. Default weights: `swap` 1.5, `set` 1.2, `compare` 1,
`markSorted` 1, `highlight` 1, `range` 0.6, `pointer` 0.4, `note` 1,
`auxiliary` 0.8, `clear` 0.3.

### 2.1 Toolchain pins

Checked against the npm registry on 2026-09-02. Two of the spec's pins are no
longer compatible with current tooling, so these supersede §3 of the spec.

| Tool | Spec | Pin | Reason |
|------|------|-----|--------|
| Node / pnpm | pnpm | Node 22, pnpm 10 | Installed in the dev environment |
| React | 18 | 19.2 | `react-router` 8 requires React ≥ 19.2.7; `motion` and RTL support both |
| TypeScript | strict | 6.0.x | `typescript-eslint` 8 requires TS < 6.1; TS 7 is out until it catches up |
| Vite | — | 8 | Current; `@vitejs/plugin-react` 6 and `@tailwindcss/vite` 4 target it |
| Tailwind | — | 4 (CSS-first config via `@tailwindcss/vite`) | No `tailwind.config.js`; tokens go in `@theme` in CSS, which suits `theme/tokens.ts` mirroring |
| Motion | `motion/react` | 13 | Supports React 19 |
| Router | React Router | `react-router` 8 (single package, no `react-router-dom`) | Current packaging |
| Zustand | — | 5 | Session store only (see 1.6) |
| Vitest / RTL | — | 4 / 16, `jsdom` | Current |
| ESLint | — | 10 flat config + `typescript-eslint` 8 strict + `eslint-plugin-react-hooks` | Current |
| Code display | shiki or prism | `prism-react-renderer` 2 | See 1.9 |
| Layout | d3 / dagre | `d3-hierarchy` 3, `d3-force` 3, `dagre` 0.8 (+ `@types/dagre`) | See 1.9; not needed until Phase 2/3 |
| Property tests | — | `fast-check` 4 | See 1.11 |
| Hooks | lint-staged | `husky` 9 + `lint-staged` 17 | As spec |

`Category` in `AlgorithmMeta` is the union from spec §5.5. Hosting target is
undecided and only affects step 10.

---

## 3. Execution plan

### Phase 1 — engine, array renderer, sorting and searching

Build order is chosen so that each step is testable without the next one, and
so that bubble sort runs in the browser as early as possible (the spec's
"stop and report" checkpoint in §12).

| # | Step | Produces | Done when |
|---|------|----------|-----------|
| 1 | Scaffold | `package.json` (pnpm), Vite 8 + React 19 + TS 6 strict, Tailwind 4 (see 2.1), ESLint (typescript-eslint strict, react-hooks), Prettier, Vitest + RTL, `lint-staged` + husky, `.github/workflows/ci.yml` (lint, typecheck, test, build) | `pnpm lint && pnpm typecheck && pnpm test && pnpm build` all pass on an empty app |
| 2 | Engine core | `engine/trace.ts`, `engine/reducers/array.ts`, `engine/tracer.ts` (+ `ArrayTracer`), `engine/random.ts` | Reducer unit tests per event type; tracer tests (pending line/say cleared; snapshots immutable; `finish()` returns `events.length === snapshots.length`) |
| 3 | Playback | `engine/playback.ts` | Tests with a fake clock: play/pause/toggle, step both ways at bounds, seek clamps, speed change mid-play re-times the next tick, weights respected, subscribe/unsubscribe |
| 4 | Registry + first algorithm | `engine/registry.ts`, `algorithms/sorting/bubbleSort.ts`, `algorithms/index.ts`, `tests/algorithms/sorting.test.ts` (shared harness: final snapshot equals sorted input; `fast-check` on random arrays; line references valid) | Bubble sort trace passes the harness |
| 5 | Theme + ArrayRenderer | `theme/tokens.ts` (light/dark CSS variables), `renderers/ArrayRenderer.tsx` (bars keyed by element id, Motion layout for swaps, pointer labels, range brackets, sorted tint), `renderers/index.ts` | Smoke test renders a snapshot with pointers and ranges without throwing; storybook-free visual check in the dev server |
| 6 | Playback UI | `store/sessionStore.ts`, `hooks/usePlayback.ts` (useSyncExternalStore), `PlaybackControls`, `Scrubber`, `SpeedSlider`, `CodePanel` (prism-react-renderer, line highlight), `ExplanationPanel`, `ComplexityBadge`, `Layout`, keyboard shortcuts | Bubble sort plays end to end in the browser with synchronised code and narration |
| 7 | **Checkpoint** (spec §12 step 5) | Demo, test output, list of ambiguities hit | User reviews before the rest of Phase 1 |
| 8 | Remaining algorithms | insertion, selection, merge (with aux), quick (Lomuto), linear search, binary search; `InputPanel` driven by `InputSchema`; `AlgorithmSidebar` and routes generated from the registry | All pass the shared harness; merge sort shows aux; search shows `found`/`error` |
| 9 | Minimal GridRenderer | `renderers/GridRenderer.tsx` (cells, `setCell`, `highlightCell`), `engine/reducers/grid.ts` | Reducer tests; smoke test. No algorithm uses it yet (see 1.8) |
| 10 | Docs + polish | `docs/ADDING_AN_ALGORITHM.md`, mobile layout, Lighthouse run, deploy config | Phase 1 acceptance criteria in spec §8 all green |

Phase 1 acceptance criteria are the spec's, plus: every algorithm's referenced
lines are non-blank (1.4), and default input sizes give a full run under
60 seconds at ×1 speed (1.5).

### Phase 2 — linked structures, trees, heaps

Add `linked`, `tree`, and `composite` kinds with reducers and typed tracers
first, then `LinkedRenderer`, `TreeRenderer` (d3-hierarchy), `CompositeRenderer`
(1.7). Algorithms in the spec's order: singly linked list ops, stack and queue,
balanced brackets, BST insert/search/delete/traversals, binary heap with the
array+tree composite view, heap sort, AVL with rotations. Acceptance tests as
spec §8 Phase 2 (BST invariant, AVL balance factors) written as snapshot
invariants that run over every snapshot in the trace.

### Phase 3 — graphs, traversal and shortest paths only

Graph model, reducer, tracer, `GraphRenderer` (d3-force once on load, then
frozen; dagre for DAGs), auxiliary panels via the composite mechanism. Curated
and seeded random generators (connected, DAG, bipartite, grid). Algorithms: BFS,
DFS, components, cycle detection, bipartite check, flood fill, topological sort,
BFS shortest path, Dijkstra, Bellman-Ford, Floyd-Warshall, 0-1 BFS, A*, DAG
shortest path, union-find, Kruskal, Prim, Borůvka. Acceptance: reference
comparisons on 100 seeded graphs as spec §8.

### Phase 4 — DP, hashing, strings

Unchanged from the spec. `GridRenderer` gains dependency arrows and path
reconstruction; `HashTableRenderer`; string mode of `ArrayRenderer`.

### Phase 5 — pedagogy, polish, graph editor

Unchanged from the spec, plus the interactive graph editor and synchronised
representation editing moved here from 3a.

### Phase 6 — breadth, starting with advanced graphs

The old 3c (SCC, bridges, Euler, Hamiltonian, flows, matching, LCA, TSP) first,
then Appendix A in order. `docs/CATALOG_STATUS.md` is generated from Appendix A
and `docs/catalog-map.json` by `node scripts/catalog-status.mjs`; a test keeps it
current and refuses a page that covers no topic.

The 3c list is complete. What is left is Appendix A, tracked in that file.

---

## 4. Immediate next steps

1. Confirm the decisions in §1.1, §1.2, §1.7, and §1.10 (they change engine
   types and phase order). Everything else is a default that can be overridden
   later without rework.
2. Start Phase 1 steps 1–6 on an `arch/` branch and stop at the checkpoint (step 7)
   as the spec asks.
