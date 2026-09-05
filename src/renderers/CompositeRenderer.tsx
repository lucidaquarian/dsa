import { panelEventFor } from '@/engine/reducers/composite';
import type { Panel, PanelEvent } from '@/engine/trace';
import { ArrayRenderer } from './ArrayRenderer';
import { GraphRenderer } from './GraphRenderer';
import { GridRenderer } from './GridRenderer';
import { LinkedRenderer } from './LinkedRenderer';
import { TreeRenderer } from './TreeRenderer';
import type { RendererProps } from './types';

const GAP = 16;
const TITLE = 20;

/**
 * Height below which a stacked panel draws nothing worth looking at: a row of cells for an array,
 * room for a few levels of nodes for a tree or a graph. A column composite used to divide whatever
 * height it was handed, so on a narrow screen — where the visualiser card is at its minimum — every
 * panel was crushed to a stripe. It now grows past the box instead and the Canvas scrolls it.
 */
const MIN_PANEL: Record<Panel['kind'], number> = {
  array: 64,
  grid: 96,
  linked: 72,
  tree: 160,
  graph: 200,
};

function renderPanel(panel: Panel, sub: PanelEvent | null, width: number, height: number) {
  const event = sub?.kind === panel.kind ? sub.event : null;
  switch (panel.kind) {
    case 'array':
      return (
        <ArrayRenderer
          snapshot={panel.state}
          event={event as never}
          width={width}
          height={height}
        />
      );
    case 'grid':
      return (
        <GridRenderer snapshot={panel.state} event={event as never} width={width} height={height} />
      );
    case 'linked':
      return (
        <LinkedRenderer
          snapshot={panel.state}
          event={event as never}
          width={width}
          height={height}
        />
      );
    case 'tree':
      return (
        <TreeRenderer snapshot={panel.state} event={event as never} width={width} height={height} />
      );
    case 'graph':
      return (
        <GraphRenderer
          snapshot={panel.state}
          event={event as never}
          width={width}
          height={height}
        />
      );
  }
}

/** Lays out one renderer per panel, side by side or stacked, and routes each panel its own sub-event. */
export function CompositeRenderer({ snapshot, event, width, height }: RendererProps<'composite'>) {
  const { panels, weights, direction } = snapshot;
  if (panels.length === 0 || width <= 0 || height <= 0) return null;
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const row = direction === 'row';
  const free = (row ? width : height) - GAP * (panels.length - 1);
  // Only the axis the panels are stacked along can starve one: across the other they each get the
  // full measure. So the floor applies to a column's heights, and a row keeps the height it is given.
  const shares = panels.map((panel, i) => {
    const share = (free * (weights[i] ?? 1)) / total;
    return row ? share : Math.max(share, MIN_PANEL[panel.kind] + TITLE);
  });
  const boxHeight = row ? height : shares.reduce((a, b) => a + b, 0) + GAP * (panels.length - 1);
  return (
    <div
      className={`flex ${row ? 'flex-row' : 'flex-col'}`}
      style={{ width, height: boxHeight, gap: GAP }}
      data-testid="composite-renderer"
    >
      {panels.map((panel, i) => {
        const share = shares[i] ?? 0;
        const w = row ? share : width;
        const h = row ? height : share;
        return (
          <div
            key={panel.name}
            className="flex flex-col"
            style={{ width: w, height: h }}
            data-testid="panel"
            data-panel={panel.name}
          >
            <div
              className="text-ink-muted text-[11px] font-semibold uppercase tracking-wide"
              style={{ height: TITLE }}
            >
              {panel.title}
            </div>
            <div style={{ width: w, height: h - TITLE }}>
              {renderPanel(panel, panelEventFor(event, panel.name), w, h - TITLE)}
            </div>
          </div>
        );
      })}
    </div>
  );
}
