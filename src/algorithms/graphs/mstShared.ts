import type { HighlightStyle } from '@/engine/trace';
import type { GraphTracer } from '@/engine/tracer';

/** Plain union-find without narration, for MST algorithms. */
export class Dsu {
  private readonly parent = new Map<string, string>();
  private readonly rank = new Map<string, number>();

  constructor(ids: readonly string[]) {
    for (const id of ids) {
      this.parent.set(id, id);
      this.rank.set(id, 0);
    }
  }

  find(x: string): string {
    const p = this.parent.get(x) ?? x;
    if (p === x) return x;
    const root = this.find(p);
    this.parent.set(x, root);
    return root;
  }

  union(a: string, b: string): boolean {
    let ra = this.find(a);
    let rb = this.find(b);
    if (ra === rb) return false;
    if ((this.rank.get(ra) ?? 0) < (this.rank.get(rb) ?? 0)) [ra, rb] = [rb, ra];
    this.parent.set(rb, ra);
    if (this.rank.get(ra) === this.rank.get(rb)) this.rank.set(ra, (this.rank.get(ra) ?? 0) + 1);
    return true;
  }

  /** Members grouped by root. */
  groups(ids: readonly string[]): string[][] {
    const map = new Map<string, string[]>();
    for (const id of ids) {
      const r = this.find(id);
      map.set(r, [...(map.get(r) ?? []), id]);
    }
    return [...map.values()];
  }
}

const STYLES: HighlightStyle[] = [
  'sorted',
  'visited',
  'path',
  'compare',
  'swap',
  'active',
  'found',
];

/** Colours nodes by their current component, merging groups that share a style. */
export function paintComponents(t: GraphTracer, groups: string[][]): void {
  const byStyle = new Map<HighlightStyle, string[]>();
  groups.forEach((members, k) => {
    const style = STYLES[k % STYLES.length] ?? 'visited';
    byStyle.set(style, [...(byStyle.get(style) ?? []), ...members]);
  });
  for (const style of STYLES) t.highlightNode(byStyle.get(style) ?? [], style);
}

/** Orders edge ids `e<i>` by index, so ties resolve in insertion order like the displayed code. */
export const byEdgeIndex = (a: string, b: string): number =>
  Number(a.slice(1)) - Number(b.slice(1)) || (a < b ? -1 : a > b ? 1 : 0);

export const edgeLabel = (t: GraphTracer, id: string): string => {
  const e = t.state.edges[id];
  return e ? `${t.label(e.from)}–${t.label(e.to)} (${e.weight ?? 1})` : id;
};
