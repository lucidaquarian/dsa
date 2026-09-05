/**
 * Tarjan's strongly connected components over a plain adjacency function.
 *
 * `tarjanScc.ts` and `kosarajuScc.ts` both keep the search inside their own `run`, wired to a
 * tracer, and neither exports it: a page that only wants the answer has nothing to import. This
 * is that missing export — the same low-link search with no tracer in it, in one place so the
 * next page needing components does not write a fourth copy.
 *
 * Components come back in the order the search finishes them, which is a reverse topological
 * order of the condensation: component 0 has no arc leaving it to any later component. That is
 * exactly the order 2-SAT reads an assignment off, so it is part of the contract, not an
 * accident of the implementation.
 */
export function stronglyConnected(nodes: string[], out: (u: string) => string[]): string[][] {
  const disc = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const components: string[][] = [];
  let time = 0;

  const walk = (u: string): void => {
    disc.set(u, time);
    low.set(u, time);
    time += 1;
    stack.push(u);
    onStack.add(u);
    for (const v of out(u)) {
      if (!disc.has(v)) {
        walk(v);
        low.set(u, Math.min(low.get(u) ?? 0, low.get(v) ?? 0));
      } else if (onStack.has(v)) {
        low.set(u, Math.min(low.get(u) ?? 0, disc.get(v) ?? 0));
      }
    }
    if (low.get(u) !== disc.get(u)) return;
    const group: string[] = [];
    for (;;) {
      const popped = stack.pop();
      if (popped === undefined) break;
      onStack.delete(popped);
      group.push(popped);
      if (popped === u) break;
    }
    components.push(group);
  };

  for (const s of nodes) if (!disc.has(s)) walk(s);
  return components;
}

/** Which component each node landed in, numbered in the order the components were finished. */
export function componentIndex(components: string[][]): Map<string, number> {
  const index = new Map<string, number>();
  components.forEach((group, k) => {
    for (const id of group) index.set(id, k);
  });
  return index;
}
