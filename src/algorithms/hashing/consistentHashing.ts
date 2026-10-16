import { plural } from '@/engine/describe';
import { createRng } from '@/engine/random';
import { defineAlgorithm } from '@/engine/registry';
import type { GraphSpec } from '@/engine/reducers/graph';
import { GraphTracer } from '@/engine/tracer';

const source = `class Ring {
  points: { pos: number; server: string }[] = [];  // kept sorted by pos
  add(server: string, replicas: number): void {
    for (let r = 0; r < replicas; r++) {
      this.points.push({ pos: hash(server + '#' + r), server });
    }
    this.points.sort((a, b) => a.pos - b.pos);
  }
  remove(server: string): void {
    this.points = this.points.filter((p) => p.server !== server);
  }
  owner(key: string): string {
    const h = hash(key);
    for (const p of this.points) if (p.pos >= h) return p.server;
    return this.points[0].server;          // past the top of the ring, wrap to the first
  }
}
`;

const L = { place: 5, sort: 7, drop: 10, hash: 13, walk: 14, wrap: 15 };

export interface RingInput {
  servers: number;
  replicas: number;
  keys: number;
}

/** Positions on the ring, 0 .. RING - 1. */
const RING = 360;
const LETTERS = ['A', 'B', 'C', 'D', 'E'];
/** Names the joining server can take. The first one that lands on a key is used. */
const JOINERS = ['F', 'G', 'H', 'J', 'K', 'L', 'M', 'N'];
const MISSING = '?';

/** FNV-1a over the name, folded onto the ring. */
export function ringHash(name: string): number {
  let h = 2166136261 >>> 0;
  for (const ch of name) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 16777619) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) % RING;
}

export interface RingPoint {
  id: string;
  label: string;
  pos: number;
  server: string;
}

/** The `replicas` ring points a server owns, one per virtual node. */
export function pointsOf(server: string, replicas: number): RingPoint[] {
  return Array.from({ length: replicas }, (_, r) => ({
    id: `v${server}${r}`,
    label: `${server}${r}`,
    pos: ringHash(`${server}#${r}`),
    server,
  }));
}

/** The first ring point at or after the key's position, wrapping past the top. */
export function ownerOf(key: string, points: readonly RingPoint[]): string {
  if (points.length === 0) return MISSING;
  const h = ringHash(key);
  const sorted = [...points].sort((a, b) => a.pos - b.pos || (a.id < b.id ? -1 : 1));
  const first = sorted[0];
  return (sorted.find((p) => p.pos >= h) ?? first ?? { server: MISSING }).server;
}

/** Plain `hash(key) % n` over the server list, for the comparison the technique exists to win. */
export function moduloOwner(key: string, servers: readonly string[]): string {
  if (servers.length === 0) return MISSING;
  return servers[ringHash(key) % servers.length] ?? MISSING;
}

const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, Math.floor(v)));

export function generateRingInput(seed: number): RingInput {
  const rng = createRng(seed);
  return { servers: rng.int(4, 5), replicas: rng.int(3, 4), keys: rng.int(8, 10) };
}

export const consistentHashing = defineAlgorithm({
  id: 'consistent-hashing',
  name: 'Consistent hashing',
  category: 'hashing',
  structure: 'graph',
  complexity: {
    time: { best: 'O(log(nv))', average: 'O(log(nv))', worst: 'O(log(nv))' },
    space: 'O(nv)',
  },
  tags: ['ring', 'virtual-nodes', 'sharding', 'rebalancing', 'distributed'],
  source: { ts: source },
  inputSchema: {
    fields: [
      { kind: 'int', key: 'servers', label: 'Servers', range: [2, 5], default: 4 },
      {
        kind: 'int',
        key: 'replicas',
        label: 'Virtual nodes per server',
        range: [1, 6],
        default: 3,
      },
      { kind: 'int', key: 'keys', label: 'Keys', range: [4, 12], default: 8 },
    ],
  },
  generateInput: (seed) => generateRingInput(seed),
  run(input: RingInput) {
    const nServers = clamp(input.servers, 2, 5);
    const replicas = clamp(input.replicas, 1, 6);
    const nKeys = clamp(input.keys, 4, 12);
    const servers = LETTERS.slice(0, nServers);
    const keys = Array.from({ length: nKeys }, (_, i) => `k${i}`);
    const basePoints = servers.flatMap((s) => pointsOf(s, replicas));
    // A new server whose arcs happen to hold no key at all makes the join step show nothing, so
    // the name is the first candidate that actually takes work off somebody.
    const joiner =
      JOINERS.find((j) => {
        const after = [...basePoints, ...pointsOf(j, replicas)];
        return keys.some((k) => ownerOf(k, after) === j);
      }) ??
      JOINERS[0] ??
      'F';

    // Every point that will ever exist, so an angle can be assigned once and never move again.
    const allPoints = [...servers, joiner].flatMap((s) => pointsOf(s, replicas));
    const items = [
      ...allPoints.map((p) => ({ id: p.id, label: p.label, pos: p.pos })),
      ...keys.map((k) => ({ id: k, label: k, pos: ringHash(k) })),
    ].sort((a, b) => a.pos - b.pos || (a.id < b.id ? -1 : 1));
    // Twenty hashes land arbitrarily close together, and two circles 2px apart are one blob. The
    // drawn angle is the true angle pulled part of the way towards equal spacing: order is exact,
    // a wide arc still looks wider than a narrow one, and no two points can collide.
    const SPREAD = 0.45;
    const angle = (pos: number, rank: number): { x: number; y: number } => {
      const blended =
        SPREAD * ((2 * Math.PI * pos) / RING) +
        (1 - SPREAD) * ((2 * Math.PI * rank) / items.length);
      const a = blended - Math.PI / 2;
      return { x: 0.5 + 0.42 * Math.cos(a), y: 0.5 + 0.42 * Math.sin(a) };
    };
    const place = new Map(items.map((item, rank) => [item.id, angle(item.pos, rank)] as const));
    const at = (id: string): { x: number; y: number } => place.get(id) ?? { x: 0.5, y: 0.5 };

    let live = items.filter((i) => !i.id.startsWith(`v${joiner}`)).map((i) => i.id);
    const spec: GraphSpec = {
      directed: true,
      weighted: false,
      nodes: live.map((id) => {
        const item = items.find((i) => i.id === id);
        return { id, label: item?.label ?? id, pos: at(id) };
      }),
      edges: live.map((id, i) => ({ from: id, to: live[(i + 1) % live.length] ?? id })),
    };
    const t = GraphTracer.fromSpec(spec);
    // Which edge leaves each live point clockwise, so an arc can be split or merged in place.
    const outEdge = new Map<string, string>(live.map((id, i) => [id, `e${i}`]));
    let edgeCounter = live.length;

    let points = [...basePoints];
    let list = [...servers];
    const owner = new Map(keys.map((k) => [k, ownerOf(k, points)] as const));
    const modOwner = new Map(keys.map((k) => [k, moduloOwner(k, list)] as const));

    const vnodeIds = () => points.map((p) => p.id);
    const load = (): Record<string, number> => {
      const counts: Record<string, number> = {};
      for (const s of list) counts[s] = 0;
      for (const k of keys)
        counts[owner.get(k) ?? MISSING] = (counts[owner.get(k) ?? MISSING] ?? 0) + 1;
      return counts;
    };

    t.line(L.sort)
      .say(
        `${plural(nServers, 'server')} and ${plural(keys.length, 'key')} are hashed onto the same ` +
          `ring of ${RING} positions. Each server appears ${plural(replicas, 'time')} — those are ` +
          'its virtual nodes, and they are what stops one server owning one huge arc. Read the picture for order rather than exact spacing: the points are pushed apart so the labels stay legible.',
      )
      .highlightNode(vnodeIds(), 'visited');

    t.line(L.walk)
      .say(
        'A key belongs to the first virtual node clockwise from it. Walk the ring once and label ' +
          'every key with the server it lands on.',
      )
      .note('walk');
    for (const k of keys) {
      const wrapped = ringHash(k) > Math.max(...points.map((p) => p.pos));
      t.line(wrapped ? L.wrap : L.walk)
        .say(
          `${k} hashes to ${ringHash(k)}` +
            (wrapped
              ? `, past the last point on the ring, so it wraps round to the first: server ` +
                `${owner.get(k) ?? MISSING}.`
              : `, and the next virtual node clockwise belongs to server ${owner.get(k) ?? MISSING}.`),
        )
        .setNodeMeta(k, 'to', owner.get(k) ?? MISSING);
    }
    t.auxiliary('load', 'map', load());

    /** Rebuilds the ring after `id` leaves: its two arcs merge into one. */
    const dropPoint = (id: string): void => {
      const i = live.indexOf(id);
      if (i < 0) return;
      const prev = live[(i - 1 + live.length) % live.length] ?? id;
      const next = live[(i + 1) % live.length] ?? id;
      t.removeNode(id);
      live = live.filter((x) => x !== id);
      outEdge.delete(id);
      if (live.length > 1) {
        const edge = `r${edgeCounter++}`;
        t.addEdge(edge, prev, next);
        outEdge.set(prev, edge);
      }
    };

    /** Rebuilds the ring when `id` joins: the arc it lands in splits in two. */
    const addPoint = (id: string, labelText: string): void => {
      const rank = items.findIndex((i) => i.id === id);
      let after = live[live.length - 1] ?? id;
      for (const other of live) {
        if (items.findIndex((i) => i.id === other) < rank) after = other;
      }
      const index = live.indexOf(after);
      const next = live[(index + 1) % live.length] ?? after;
      const old = outEdge.get(after);
      t.addNode(id, labelText, at(id));
      if (old !== undefined) t.removeEdge(old);
      const first = `r${edgeCounter++}`;
      const second = `r${edgeCounter++}`;
      t.addEdge(first, after, id);
      t.addEdge(second, id, next);
      outEdge.set(after, first);
      outEdge.set(id, second);
      live = [...live.slice(0, index + 1), id, ...live.slice(index + 1)];
    };

    /** Re-labels the keys whose owner changed, and counts them against plain modulo hashing. */
    const reassign = (nextPoints: RingPoint[], nextList: string[], what: string): void => {
      const movedKeys: string[] = [];
      const modMoved: string[] = [];
      for (const k of keys) {
        const before = owner.get(k) ?? MISSING;
        const after = ownerOf(k, nextPoints);
        if (before !== after) movedKeys.push(k);
        owner.set(k, after);
        const modBefore = modOwner.get(k) ?? MISSING;
        const modAfter = moduloOwner(k, nextList);
        if (modBefore !== modAfter) modMoved.push(k);
        modOwner.set(k, modAfter);
      }
      points = nextPoints;
      list = nextList;
      // The counts have to be current on the frame that reports the churn, not one step later.
      t.auxiliary('load', 'map', load());
      const shown: string[] = [];
      for (const k of movedKeys) {
        shown.push(k);
        t.line(L.walk)
          .say(
            `${k} now walks clockwise to a different point: it moves to server ${owner.get(k) ?? MISSING}.`,
          )
          .setNodeMeta(k, 'to', owner.get(k) ?? MISSING);
        t.highlightNode([...shown], 'swap');
      }
      t.line(L.hash)
        .say(
          `${what}: ${plural(movedKeys.length, 'key')} of ${keys.length} changed server. ` +
            `Placing the same keys with hash(key) % n would have moved ` +
            `${plural(modMoved.length, 'key')}, because that rule gives a key no home of its ` +
            'own: the server is read out of the list at the position the remainder lands on, so ' +
            'a change in n re-derives every placement rather than leaving settled keys where ' +
            'they are. ' +
            'Only the keys in the arcs that actually changed hands have to move here.',
        )
        .auxiliary('moved', 'map', {
          ring: `${movedKeys.length} of ${keys.length}`,
          'hash % n': `${modMoved.length} of ${keys.length}`,
        });
    };

    // The first server in name order that actually holds something. Picking the busiest would rig
    // the churn comparison in the ring's favour, and picking an empty one would show nothing move.
    const counts = load();
    const leaving = list.find((s) => (counts[s] ?? 0) > 0) ?? list[0] ?? MISSING;
    const leavingPoints = pointsOf(leaving, replicas);
    t.line(L.drop)
      .say(
        `Server ${leaving} goes away. It holds ${plural(counts[leaving] ?? 0, 'key')} across ` +
          `${plural(replicas, 'virtual node')}; every one of those points is deleted and the arcs ` +
          'either side of it merge. No other point on the ring moves, so no other key can change ' +
          'owner: the keys that move are exactly the ones that were on the departing server.',
      )
      // The run walks the ring, then loses a server, then gains one. Those are its three phases,
      // and the departure and the arrival are what the page exists to compare.
      .phase(`${leaving} leaves`);
    t.line(L.drop).highlightNode(
      leavingPoints.map((p) => p.id),
      'swap',
    );
    for (const p of leavingPoints) dropPoint(p.id);
    t.highlightNode([], 'swap');
    t.highlightNode(
      points.filter((p) => p.server !== leaving).map((p) => p.id),
      'visited',
    );
    reassign(
      points.filter((p) => p.server !== leaving),
      list.filter((s) => s !== leaving),
      `Server ${leaving} left`,
    );

    const joinPoints = pointsOf(joiner, replicas);
    t.line(L.place)
      .say(
        `Now server ${joiner} joins, with the same ${plural(replicas, 'virtual node')}. Each new ` +
          'point splits one arc in two and takes the near half of it.',
      )
      .phase(`${joiner} joins`);
    t.line(L.place).highlightNode([], 'swap');
    for (const p of joinPoints) addPoint(p.id, p.label);
    t.line(L.sort)
      .say(`The ring is sorted again, now with ${plural(points.length + replicas, 'point')} on it.`)
      .highlightNode([...points.map((p) => p.id), ...joinPoints.map((p) => p.id)], 'visited');
    reassign([...points, ...joinPoints], [...list, joiner], `Server ${joiner} joined`);

    const final = load();
    const busiest = Math.max(...Object.values(final));
    const quietest = Math.min(...Object.values(final));
    t.line(L.walk)
      .say(
        `${plural(list.length, 'server')}, ${plural(points.length, 'point')} on the ring, ` +
          `${plural(keys.length, 'key')} placed: the busiest holds ${busiest} and the quietest ` +
          `${quietest}. The keys marked red are the ones ${joiner} took over when it joined. ` +
          'Fewer virtual nodes per server would leave that gap wider, because each server would ' +
          'be gambling on the size of a single arc.',
      )
      .auxiliary('load', 'map', final);
    return t.finish();
  },
});
