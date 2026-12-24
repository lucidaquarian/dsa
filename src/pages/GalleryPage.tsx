import { applyArrayEvent, createArraySnapshot } from '@/engine/reducers/array';
import { applyGridEvent, createGridSnapshot } from '@/engine/reducers/grid';
import { applyLinkedEvent, createLinkedSnapshot } from '@/engine/reducers/linked';
import { applyTreeEvent, buildBst } from '@/engine/reducers/tree';
import { applyGraphEvent, createGraphSnapshot } from '@/engine/reducers/graph';
import { applyHashEvent, createHashSnapshot } from '@/engine/reducers/hash';
import { PRESETS } from '@/algorithms/graphs/generate';
import type { SnapshotMap, TraceEvent } from '@/engine/trace';
import {
  ArrayRenderer,
  GraphRenderer,
  HashTableRenderer,
  GridRenderer,
  LinkedRenderer,
  TreeRenderer,
} from '@/renderers';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { STATE_TOKENS, stateColor } from '@/theme/tokens';

function arraySample(): { snapshot: SnapshotMap['array']; event: TraceEvent<'array'> } {
  let s = createArraySnapshot([34, 8, 77, 21, 55, 13, 89, 2, 46, 60]);
  s = applyArrayEvent(s, { type: 'range', name: 'unsorted', from: 0, to: 7 });
  s = applyArrayEvent(s, { type: 'pointer', name: 'i', index: 2 });
  s = applyArrayEvent(s, { type: 'pointer', name: 'j', index: 3 });
  s = applyArrayEvent(s, { type: 'markSorted', indices: [8, 9] });
  s = applyArrayEvent(s, { type: 'highlight', indices: [0], style: 'found' });
  s = applyArrayEvent(s, { type: 'aux', values: [8, 21, 34] });
  return { snapshot: s, event: { type: 'swap', indices: [2, 3] } };
}

function gridSample(): { snapshot: SnapshotMap['grid']; event: TraceEvent<'grid'> } {
  const word = ['', 'k', 'i', 't', 't', 'e', 'n'];
  const other = ['', 's', 'i', 't', 't', 'i', 'n', 'g'];
  let s = createGridSnapshot(7, 8, { rowLabels: word, colLabels: other, fill: null });
  for (let r = 0; r < 7; r++) s = applyGridEvent(s, { type: 'setCell', row: r, col: 0, value: r });
  for (let c = 0; c < 8; c++) s = applyGridEvent(s, { type: 'setCell', row: 0, col: c, value: c });
  const filled: [number, number, number][] = [
    [1, 1, 1],
    [1, 2, 2],
    [1, 3, 3],
    [2, 1, 2],
    [2, 2, 1],
    [2, 3, 2],
    [3, 1, 3],
    [3, 2, 2],
    [3, 3, 1],
  ];
  for (const [r, c, v] of filled)
    s = applyGridEvent(s, { type: 'setCell', row: r, col: c, value: v });
  s = applyGridEvent(s, {
    type: 'highlightCell',
    cells: [
      [1, 1],
      [2, 2],
    ],
    style: 'visited',
  });
  s = applyGridEvent(s, {
    type: 'pathCell',
    cells: [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ],
  });
  s = applyGridEvent(s, { type: 'pointer', name: 'i', cell: [3, 0] });
  s = applyGridEvent(s, { type: 'pointer', name: 'j', cell: [0, 4] });
  return {
    snapshot: s,
    event: {
      type: 'dependency',
      target: [3, 4],
      sources: [
        [2, 3],
        [2, 4],
        [3, 3],
      ],
    },
  };
}

function linkedSample(): { snapshot: SnapshotMap['linked']; event: TraceEvent<'linked'> } {
  let s = createLinkedSnapshot([12, 7, 30, 4]);
  s = applyLinkedEvent(s, { type: 'createNode', id: 'x', value: 19 });
  s = applyLinkedEvent(s, { type: 'pointer', name: 'prev', id: 'n1' });
  s = applyLinkedEvent(s, { type: 'pointer', name: 'cur', id: 'n2' });
  s = applyLinkedEvent(s, { type: 'visit', id: 'n0' });
  s = applyLinkedEvent(s, { type: 'visit', id: 'n1' });
  s = applyLinkedEvent(s, { type: 'highlightNode', ids: ['x'], style: 'active' });
  s = applyLinkedEvent(s, { type: 'link', from: 'x', to: 'n2' });
  return { snapshot: s, event: { type: 'link', from: 'x', to: 'n2' } };
}

function stackSample(): SnapshotMap['linked'] {
  let s = createLinkedSnapshot(['(', '[', '{'], { mode: 'stack' });
  s = applyLinkedEvent(s, { type: 'highlightNode', ids: ['n0'], style: 'compare' });
  return s;
}

function treeSample(): { snapshot: SnapshotMap['tree']; event: TraceEvent<'tree'> } {
  let s = buildBst([50, 30, 70, 20, 40, 60, 80, 35], { showNullSlots: true });
  s = applyTreeEvent(s, { type: 'createNode', id: 'x', value: 65 });
  s = applyTreeEvent(s, { type: 'pointer', name: 'cur', id: 't5' });
  s = applyTreeEvent(s, { type: 'visit', id: 't0' });
  s = applyTreeEvent(s, { type: 'visit', id: 't2' });
  s = applyTreeEvent(s, { type: 'highlightNode', ids: ['t7'], style: 'found' });
  s = applyTreeEvent(s, { type: 'setNodeMeta', id: 't0', key: 'h', value: 4 });
  s = applyTreeEvent(s, {
    type: 'highlightEdge',
    edges: [
      ['t0', 't2'],
      ['t2', 't5'],
    ],
    style: 'path',
  });
  return { snapshot: s, event: { type: 'setChild', parent: 't5', side: 'right', child: 'x' } };
}

function graphSample(): { snapshot: SnapshotMap['graph']; event: TraceEvent<'graph'> } {
  const preset = PRESETS['classic-7'];
  if (!preset) throw new Error('missing preset');
  let s = createGraphSnapshot(preset);
  s = applyGraphEvent(s, { type: 'visit', id: 'n0' });
  s = applyGraphEvent(s, { type: 'visit', id: 'n2' });
  s = applyGraphEvent(s, { type: 'setNodeMeta', id: 'n0', key: 'd', value: 0 });
  s = applyGraphEvent(s, { type: 'setNodeMeta', id: 'n2', key: 'd', value: 3 });
  s = applyGraphEvent(s, { type: 'setNodeMeta', id: 'n3', key: 'd', value: 4 });
  s = applyGraphEvent(s, { type: 'highlightEdge', ids: ['e1', 'e4'], style: 'path' });
  s = applyGraphEvent(s, { type: 'highlightNode', ids: ['n3'], style: 'found' });
  s = applyGraphEvent(s, { type: 'pointer', name: 'u', id: 'n3' });
  s = applyGraphEvent(s, { type: 'auxiliary', name: 'queue', kind: 'queue', state: ['E', 'F'] });
  return { snapshot: s, event: { type: 'visit', id: 'n3' } };
}

function chainingSample(): { snapshot: SnapshotMap['hash']; event: TraceEvent<'hash'> } {
  let s = createHashSnapshot(7, 'chaining');
  for (const [slot, key, value] of [
    [1, '15', 'a'],
    [1, '22', 'b'],
    [3, '10', 'c'],
    [5, '12', 'd'],
    [1, '29', 'e'],
  ] as const) {
    s = applyHashEvent(s, { type: 'insert', slot, key, value });
  }
  s = applyHashEvent(s, { type: 'highlightSlot', slots: [1], style: 'active' });
  s = applyHashEvent(s, { type: 'highlightEntry', keys: ['22'], style: 'found' });
  s = applyHashEvent(s, { type: 'pointer', name: 'h', slot: 1 });
  return { snapshot: s, event: { type: 'insert', slot: 1, key: '29', value: 'e' } };
}

function openSample(): { snapshot: SnapshotMap['hash']; event: TraceEvent<'hash'> } {
  let s = createHashSnapshot(11, 'open');
  for (const [slot, key] of [
    [3, '14'],
    [4, '25'],
    [5, '36'],
    [8, '19'],
    [0, '11'],
  ] as const) {
    s = applyHashEvent(s, { type: 'insert', slot, key });
  }
  s = applyHashEvent(s, { type: 'remove', slot: 4, key: '25' });
  s = applyHashEvent(s, { type: 'highlightSlot', slots: [6], style: 'found' });
  s = applyHashEvent(s, { type: 'pointer', name: 'i', slot: 6 });
  return { snapshot: s, event: { type: 'probe', slots: [3, 4, 5, 6] } };
}

function charsSample(): { snapshot: SnapshotMap['array']; event: TraceEvent<'array'> } {
  const codes = Array.from('abracadabra', (c) => c.codePointAt(0) ?? 0);
  let s = createArraySnapshot(codes, { mode: 'chars' });
  s = applyArrayEvent(s, { type: 'window', values: codes.slice(0, 4), offset: 7 });
  s = applyArrayEvent(s, { type: 'highlight', indices: [0, 1, 2, 3], style: 'found' });
  s = applyArrayEvent(s, { type: 'highlightWindow', indices: [0, 1], style: 'compare' });
  s = applyArrayEvent(s, { type: 'highlightWindow', indices: [2], style: 'error' });
  s = applyArrayEvent(s, { type: 'pointer', name: 's', index: 7 });
  s = applyArrayEvent(s, { type: 'aux', values: [0, 0, 0, 1] });
  return { snapshot: s, event: { type: 'compare', indices: [9, 9] } };
}

/** Renders one sample snapshot per renderer so their visual state can be checked without a trace. */
export function GalleryPage() {
  const array = arraySample();
  const grid = gridSample();
  useDocumentTitle('Renderer gallery · AlgoGarden');
  const linked = linkedSample();
  const stack = stackSample();
  const treeS = treeSample();
  const graphS = graphSample();
  const chaining = chainingSample();
  const chars = charsSample();
  const open = openSample();
  return (
    // The page itself is the scroll container, so it has to be reachable from the keyboard.
    <div
      className="scroll-thin flex h-full flex-col gap-8 overflow-y-auto p-6"
      tabIndex={0}
      role="region"
      aria-label="Renderer gallery"
      data-shortcuts="off"
    >
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">Renderer gallery</h1>
        <p className="text-ink-muted mt-1 text-[13px]">
          Every renderer with a hand-built snapshot, for checking states and colours in both themes.
        </p>
      </div>
      <section>
        <h2 className="mb-2 text-[15px] font-semibold">State tokens</h2>
        <div className="flex flex-wrap gap-2">
          {STATE_TOKENS.map((t) => (
            <div key={t} className="flex items-center gap-1 text-[13px]">
              <span
                className="inline-block h-4 w-4 rounded-[3px]"
                style={{ background: stateColor(t) }}
              />
              {t}
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-[15px] font-semibold">
          ArrayRenderer: swap event, range, pointers, sorted, found, aux
        </h2>
        <ArrayRenderer snapshot={array.snapshot} event={array.event} width={640} height={260} />
      </section>
      <section>
        <h2 className="mb-2 text-[15px] font-semibold">
          ArrayRenderer: string mode with a pattern window, found text, compare and error in the
          window, pointer, aux
        </h2>
        <ArrayRenderer snapshot={chars.snapshot} event={chars.event} width={640} height={170} />
      </section>
      <section>
        <h2 className="mb-2 text-[15px] font-semibold">
          LinkedRenderer: list with visited, pointers, a detached node being linked in
        </h2>
        <LinkedRenderer snapshot={linked.snapshot} event={linked.event} width={640} height={170} />
      </section>
      <section>
        <h2 className="mb-2 text-[15px] font-semibold">LinkedRenderer: stack mode</h2>
        <LinkedRenderer snapshot={stack} event={null} width={300} height={220} />
      </section>
      <section>
        <h2 className="mb-2 text-[15px] font-semibold">
          TreeRenderer: BST with null slots, path edges, visited, found, pointer, meta, detached
          node
        </h2>
        <TreeRenderer snapshot={treeS.snapshot} event={treeS.event} width={640} height={300} />
      </section>
      <section>
        <h2 className="mb-2 text-[15px] font-semibold">
          GraphRenderer: weighted preset with visited, distance meta, path edges, found, pointer
        </h2>
        <GraphRenderer snapshot={graphS.snapshot} event={graphS.event} width={640} height={320} />
      </section>
      <section>
        <h2 className="mb-2 text-[15px] font-semibold">
          HashTableRenderer: chaining with an active bucket, a found entry, a pointer, and an insert
        </h2>
        <HashTableRenderer
          snapshot={chaining.snapshot}
          event={chaining.event}
          width={640}
          height={260}
        />
      </section>
      <section>
        <h2 className="mb-2 text-[15px] font-semibold">
          HashTableRenderer: open addressing with a tombstone, a probe sequence, found, pointer
        </h2>
        <HashTableRenderer snapshot={open.snapshot} event={open.event} width={640} height={120} />
      </section>
      <section>
        <h2 className="mb-2 text-[15px] font-semibold">
          GridRenderer: labels, path, visited, pointers, dependency arrows
        </h2>
        <GridRenderer snapshot={grid.snapshot} event={grid.event} width={640} height={400} />
      </section>
    </div>
  );
}
