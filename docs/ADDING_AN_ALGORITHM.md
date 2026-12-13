# Adding an algorithm

An algorithm is one file that exports an `AlgorithmMeta`. It contains the
instrumented implementation, the displayed source, the input schema, and the
input generator. Nothing outside `src/algorithms/` and `tests/algorithms/`
should need to change. If adding an algorithm requires touching a renderer or
the engine, that is a design bug: fix the abstraction, not the algorithm.

## 1. Create the file

`src/algorithms/<category>/<name>.ts`. Categories are the `Category` union in
`src/engine/registry.ts` (`sorting`, `searching`, `linked-list`, ...).

```ts
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSortInput, sortInputSchema } from './input';
import type { SortInput } from './types';

const source = `function selectionSort(a: number[]): number[] {
  const n = a.length;
  for (let i = 0; i < n - 1; i++) {
    let min = i;
    for (let j = i + 1; j < n; j++) {
      if (a[j] < a[min]) min = j;
    }
    if (min !== i) [a[i], a[min]] = [a[min], a[i]];
  }
  return a;
}
`;

export const selectionSort = defineAlgorithm({
  id: 'selection-sort',            // URL-safe, unique
  name: 'Selection sort',
  category: 'sorting',
  structure: 'array',              // picks the renderer and the tracer facade
  complexity: {
    time: { best: 'O(n²)', average: 'O(n²)', worst: 'O(n²)' },
    space: 'O(1)',
  },
  tags: ['comparison', 'in-place', 'unstable'],
  source: { ts: source },
  inputSchema: sortInputSchema(),
  generateInput: (seed) => generateSortInput(seed),
  run(input: SortInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    for (let i = 0; i < n - 1; i++) {
      t.line(3).say(`Find the smallest value in ${i}..${n - 1}.`).range('unsorted', i, n - 1);
      let min = i;
      t.line(4).pointer('min', min);
      for (let j = i + 1; j < n; j++) {
        t.line(6).say(`Is ${t.get(j)} smaller than ${t.get(min)}?`).compare(j, min);
        if (t.get(j) < t.get(min)) {
          min = j;
          t.line(6).pointer('min', min);
        }
      }
      if (min !== i) t.line(8).say(`Swap ${t.get(min)} into index ${i}.`).swap(i, min);
      t.line(3).markSorted([i]);
    }
    t.line(10).clear();
    if (n > 0) t.line(10).say('Done.').markSorted([n - 1]);
    return t.finish();
  },
});
```

## 2. Write the instrumented implementation

The tracer owns the data. Read through it (`t.get(i)`, `t.size()`,
`t.cell(r, c)`) and mutate through it (`t.swap`, `t.set`, `t.setCell`). Every
call emits one event and records one frozen snapshot, so the trace cannot
drift from what the algorithm computed.

- `t.line(n)` sets the source line for the next event. `t.say(text)` sets its
  narration. Both are cleared after one emit; `finish()` throws if either is
  left dangling.
- Narration persists in the UI until the next event that carries one, so
  pointer moves and clears do not need a message.
- Every referenced line must exist in `source.ts` and be executable: not
  blank, not a lone brace. The test harness enforces this.
- Arrays passed into events (`aux`, `highlight`) are cloned; keep mutating
  your own copy freely.
- Use `createRng(seed)` from `src/engine/random.ts` for any randomness, in
  both `generateInput` and `run`. Traces must be identical for the same input.
- Keep default input sizes small (16–24 for O(n²) algorithms). Every event is
  one playback step.

### Array events (`ArrayTracer`)

| Method | Meaning | Persisted in snapshot |
| --- | --- | --- |
| `compare(i, j)` | transient compare highlight | no |
| `swap(i, j)` | swaps elements, keeps their ids so bars slide | yes |
| `set(i, v)` | replaces a value in place | yes |
| `highlight(indices, style)` | persistent color until `clear` or replaced by the same style | yes |
| `markSorted(indices)` | final-position tint | yes |
| `pointer(name, i \| null)` | label beneath an index | yes |
| `range(name, from, to)` | bracket above a span | yes |
| `aux(values \| null)` | auxiliary array row | yes |
| `window(values \| null, offset)` | string mode: pattern window under the text starting at `offset` | yes |
| `highlightWindow(indices, style)` | string mode: persistent colour on window positions | yes |
| `auxiliary(name, kind, state)` | named side structure (queue, stack, map) | yes |
| `note(text)` | narration-only step | no |
| `clear()` | drops highlights, ranges, pointers, and window highlights; keeps sorted, aux, and the window | yes |

String mode: `ArrayTracer.fromString(text)` stores one code point per element
and the renderer draws characters instead of bars, with the pattern window
below. `codePoints(s)` and `t.text()` convert both ways.

### Grid events (`GridTracer`)

`setCell`, `highlightCell`, `dependency(target, sources)` (transient arrows),
`pathCell(cells)`, `pointer(name, cell | null)`, `auxiliary`, `note`, `clear`.

### Hash table events (`HashTracer`)

`HashTracer.empty(capacity, mode)` with mode `chaining` (a chain per bucket)
or `open` (one entry per slot, tombstones on removal). The tracer computes
nothing itself: the algorithm hashes and probes, and tells the tracer where
each key lands. Read helpers: `capacity`, `size`, `mode`, `bucket(slot)`,
`isTombstone(slot)`, `find(key)`, `entries()`.

| Event | Effect | Persists |
| --- | --- | --- |
| `insert(slot, key, value?)` | appends to the chain, or fills an empty or tombstoned slot | yes |
| `remove(slot, key)` | removes the entry; in open mode leaves a tombstone | yes |
| `setValue(slot, key, value)` | updates a stored value | yes |
| `probe(slots)` | transient arrows along a probe sequence, last slot marked active | no |
| `highlightSlot(slots, style)` / `highlightEntry(keys, style)` | replaces the highlight group of that style | yes |
| `pointer(name, slot \| null)` | label on a slot | yes |
| `resize(capacity)` | replaces the table with an empty one; re-insert to rehash | yes |
| `auxiliary`, `note`, `clear` | as for arrays | see above |

### Graph events (`GraphTracer`)

Build one with `GraphTracer.fromSpec(spec)` where `spec` is a `GraphSpec`
(`{ directed, weighted, nodes: [{ id, label?, pos? }], edges: [{ from, to, weight? }] }`,
edges get ids `e0`, `e1`, ...). Read helpers: `ids()`, `edgeIds()`, `label(id)`,
`neighbors(id)` (respects direction), `edgeBetween(a, b)`, `weight(edgeId)`,
`at(pointer)`, and the `directed` getter.

| Event | Effect | Persists |
| --- | --- | --- |
| `addNode(id, label?, pos?)` / `removeNode(id)` | structure change; removing a node drops its edges and highlights | yes |
| `addEdge(id, from, to, weight?)` / `removeEdge(id)` / `setEdgeWeight(id, w)` | structure change | yes |
| `visit(id)` | marks the node visited | yes |
| `highlightNode(ids, style)` / `highlightEdge(edgeIds, style)` | replaces the highlight group of that style | yes |
| `setNodeMeta(id, key, value \| null)` | small label next to the node (distance, rank, colour) | yes |
| `pointer(name, id \| null)` | label beneath a node | yes |
| `auxiliary`, `note`, `clear` | as for arrays | see above |

Generators live in `graphs/generate.ts` (`generateGraph(kind, seed, n, options)`
for `connected`, `dag`, `bipartite`, `grid`, `complete`, `cycle`, `tree`,
`disconnected`, plus `PRESETS`). Use `graphSchema` and `generateGraphInput`
from `graphs/input.ts` rather than building the field by hand.

## 3. Provide the displayed source

`source.ts` is the code shown in the code panel. It may be a cleaned version
without trace calls, but its line numbers must match the `t.line(n)` calls.
Keep it in the same file so the two are edited together.

## 4. Input schema and generator

`inputSchema.fields` drives the input panel. Field kinds: `intArray` (with
`size`, `range`, optional `sorted` and `distinct`), `int`, `string`, `select`,
and `graph` (`kinds`, optional `presets`, `size`, `directed`, `weighted`,
`weightRange`; the panel offers a kind selector, a node-count slider, and a
"New graph" button).
`generateInput(seed)` must return an input that satisfies the schema.

Shared helpers live next to the category (`sorting/input.ts`,
`searching/input.ts`).

## 5. Register it

Add the export to the category `index.ts`, then run:

```
pnpm gen:algorithms
```

That rewrites `src/algorithms/catalogue.generated.ts` and
`loaders.generated.ts`, which is how the app finds the page: it reads names
from the catalogue and fetches the implementation through a loader, so that one
visitor does not download all 299. Commit both generated files with your page —
`tests/engine/generated.test.ts` runs the generator in `--check` mode and fails
if they are stale, because a page that is only in the barrel passes every other
test in the suite and 404s in the browser.

Nothing outside `src/algorithms/` may import `@/algorithms`; one such import
puts every implementation back in the entry chunk, and
`tests/engine/importGraph.test.ts` is what stops it.

## 6. Write the explainer

Add `content/<id>.md`, shown in the Learn drawer. Use exactly these sections, in
this order, each as a `##` heading: Intuition, Pseudocode (one fenced block),
Complexity (derive the registry's bounds, do not just restate them), When to
use, Pitfalls. Aim for 180 to 320 words. `tests/content.test.ts` checks that
every algorithm has a file with those sections and that every file names an
algorithm. Files starting with `_` are ignored.

## 7. Test it

Add the algorithm to `tests/algorithms/<category>.test.ts`. For sorting, one
line: `describeSortingAlgorithm(meta)`. For a new category, write a harness
that checks the final snapshot against a reference implementation, runs a
`fast-check` property, and calls `expectValidLineReferences`. Add one or two
trace-specific assertions (for example "shows `aux` while merging").

## 8. Capture evidence for the PR

```
pnpm dev
pnpm evidence <category>/<id> --out evidence/<id>
```

`pnpm check:evidence` is the fast half of that: it builds, serves and resolves every
selector the capture drives, in about three seconds and without a dev server. It is
what catches a selector a redesign has moved, which no amount of typechecking can.

Copy the folder to the `chore/evidence` branch under `pr-<number>/` and embed
the images in the PR body. See `CLAUDE.md` for the link format.
