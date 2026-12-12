// The branching chart: 15 floors across three acts, generated per seed.
//
// Shape guarantees a fair run whatever the seed: a treasure early, shops to
// spend in, elites worth fearing, rests before the boss, and Vesper alone
// on floor 15. Edges run from each room to the nearest rooms one floor up,
// with a repair pass so no room is ever unreachable.

export const NODE_META = {
  combat: { label: 'Combat', icon: '⚔', colour: '#ff8a75' },
  elite: { label: 'Elite', icon: '♛', colour: '#ffb36b' },
  event: { label: 'Event', icon: '?', colour: '#c9a7ff' },
  rest: { label: 'Rest', icon: '☾', colour: '#7fd4c1' },
  shop: { label: 'Shop', icon: '⚖', colour: '#ffd166' },
  treasure: { label: 'Treasure', icon: '⬣', colour: '#6be3ff' },
  boss: { label: 'Vesper', icon: '✺', colour: '#ff5d73' },
};

const FLOORS = 15;

/** Room kinds for one floor, honouring the fixed beats of the crossing. */
function floorKinds(rng, floor) {
  if (floor === 15) return ['boss'];
  if (floor === 14) return ['rest', 'rest', 'rest'];
  if (floor === 1) return ['combat', 'combat', 'combat'];
  const count = rng.int(3, 4);
  const kinds = [];
  const forced = {
    4: 'shop', 5: 'treasure', 6: 'elite', 7: 'rest', 8: 'shop',
    9: 'event', 10: 'elite', 11: 'rest', 12: 'shop', 13: 'elite',
  }[floor];
  if (forced) kinds.push(forced);
  while (kinds.length < count) {
    const roll = rng.next();
    if (roll < 0.52) kinds.push('combat');
    else if (roll < 0.74) kinds.push('event');
    else if (roll < 0.84 && floor >= 3) kinds.push('elite');
    else if (roll < 0.92) kinds.push('rest');
    else kinds.push('shop');
  }
  return rng.shuffle(kinds);
}

/**
 * Build the whole chart. Node coordinates are in map space: x in [0,1]
 * across the shoal, floor 1 at the bottom. art.js projects them to pixels.
 */
export function buildMap(rng) {
  const floors = [];
  let nextId = 0;
  for (let floor = 1; floor <= FLOORS; floor++) {
    const kinds = floorKinds(rng, floor);
    const nodes = kinds.map((kind, i) => {
      const spread = kinds.length === 1 ? 0.5 : 0.14 + (0.72 * i) / (kinds.length - 1);
      return {
        id: nextId++,
        floor,
        kind,
        x: Math.min(0.92, Math.max(0.08, spread + rng.next() * 0.08 - 0.04)),
        edges: [],
        visited: false,
      };
    });
    floors.push(nodes);
  }

  // Wire each room upward to its one or two nearest neighbours.
  for (let f = 0; f < FLOORS - 1; f++) {
    const here = floors[f];
    const above = floors[f + 1];
    for (const node of here) {
      const byDistance = [...above].sort(
        (a, b) => Math.abs(a.x - node.x) - Math.abs(b.x - node.x),
      );
      node.edges.push(byDistance[0].id);
      if (above.length > 1 && rng.chance(0.55)) {
        const second = byDistance[1];
        if (Math.abs(second.x - node.x) < 0.45) node.edges.push(second.id);
      }
    }
    // Repair: every room above needs at least one way in.
    for (const target of above) {
      if (!here.some((n) => n.edges.includes(target.id))) {
        const nearest = [...here].sort(
          (a, b) => Math.abs(a.x - target.x) - Math.abs(b.x - target.x),
        )[0];
        nearest.edges.push(target.id);
      }
    }
  }

  const nodes = floors.flat();
  return { floors, nodes, byId: Object.fromEntries(nodes.map((n) => [n.id, n])) };
}

/** Rooms the cartographer may sail to next from `currentId` (null = start). */
export function reachable(map, currentId) {
  if (currentId === null || currentId === undefined) return map.floors[0];
  const current = map.byId[currentId];
  return current.edges.map((id) => map.byId[id]);
}
