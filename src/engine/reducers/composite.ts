import type { CompositeEvent, CompositeSnapshot, Panel, PanelEvent } from '../trace';
import { applyArrayEvent } from './array';
import { applyGridEvent } from './grid';
import { applyLinkedEvent } from './linked';
import { applyGraphEvent } from './graph';
import { applyTreeEvent } from './tree';

export function createCompositeSnapshot(
  panels: Panel[],
  options: { direction?: 'row' | 'column'; weights?: number[] } = {},
): CompositeSnapshot {
  const names = new Set<string>();
  for (const p of panels) {
    if (names.has(p.name)) throw new RangeError(`Duplicate panel name: ${p.name}`);
    names.add(p.name);
  }
  const weights = options.weights ?? panels.map(() => 1);
  if (weights.length !== panels.length) throw new RangeError('One weight per panel is required');
  if (weights.some((w) => !Number.isFinite(w) || w <= 0)) {
    throw new RangeError('Panel weights must be finite and positive');
  }
  return {
    direction: options.direction ?? 'row',
    weights: weights.slice(),
    panels: panels.slice(),
    auxiliary: {},
  };
}

function applyPanelEvent(panel: Panel, e: PanelEvent): Panel {
  if (panel.kind !== e.kind) {
    throw new RangeError(`Panel ${panel.name} is ${panel.kind}, but the event is for ${e.kind}`);
  }
  switch (e.kind) {
    case 'array':
      return { ...panel, kind: 'array', state: applyArrayEvent(panel.state as never, e.event) };
    case 'grid':
      return { ...panel, kind: 'grid', state: applyGridEvent(panel.state as never, e.event) };
    case 'linked':
      return { ...panel, kind: 'linked', state: applyLinkedEvent(panel.state as never, e.event) };
    case 'tree':
      return { ...panel, kind: 'tree', state: applyTreeEvent(panel.state as never, e.event) };
    case 'graph':
      return { ...panel, kind: 'graph', state: applyGraphEvent(panel.state as never, e.event) };
  }
}

/** Pure reducer: applies each panel event to its named panel, in order. */
export function applyCompositeEvent(
  state: CompositeSnapshot,
  event: CompositeEvent,
): CompositeSnapshot {
  switch (event.type) {
    case 'panels': {
      let panels = state.panels;
      for (const e of event.events) {
        const index = panels.findIndex((p) => p.name === e.name);
        if (index < 0) throw new RangeError(`Unknown panel: ${e.name}`);
        const current = panels[index];
        if (!current) throw new RangeError(`Unknown panel: ${e.name}`);
        const next = applyPanelEvent(current, e);
        panels = panels.map((p, i) => (i === index ? next : p));
      }
      return { ...state, panels };
    }
    case 'auxiliary':
      return {
        ...state,
        auxiliary: { ...state.auxiliary, [event.name]: { kind: event.kind, state: event.state } },
      };
    case 'note':
      return state;
    case 'clear':
      return state;
  }
}

/** The sub-event addressed to `name` inside a composite event, or null. */
export function panelEventFor(event: CompositeEvent | null, name: string): PanelEvent | null {
  if (event?.type !== 'panels') return null;
  return event.events.find((e) => e.name === name) ?? null;
}
