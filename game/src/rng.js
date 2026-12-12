// Seeded randomness for The Ember Atlas.
//
// Every run is fully determined by its seed: the map, the encounters, the
// card rewards and the shop stock all draw from one mulberry32 stream, so
// ?seed=42 always charts the same archipelago and the headless probe can
// replay exact runs. Nothing in the game logic calls Math.random.

/** Hash any seed input (number or string) down to a 32-bit integer. */
export function hashSeed(input) {
  const text = String(input ?? 'ember');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // A numeric seed should also stay recognisable: mix it in directly.
  const asNumber = Number(text);
  if (Number.isFinite(asNumber)) h ^= Math.imul(asNumber | 0, 2654435761);
  return h >>> 0;
}

/**
 * A tiny deterministic generator. `next()` returns [0, 1); the helpers cover
 * the shapes the game actually needs (ints, picks, shuffles, weighted rows).
 */
export class Rng {
  constructor(seed) {
    this.state = hashSeed(seed) || 0x9e3779b9;
  }

  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [min, max], both ends included. */
  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  chance(probability) {
    return this.next() < probability;
  }

  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }

  /** In-place Fisher-Yates; returns the same array for chaining. */
  shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /** Pick a key from { key: weight } rows. */
  weighted(rows) {
    const entries = Object.entries(rows);
    const total = entries.reduce((sum, [, w]) => sum + w, 0);
    let roll = this.next() * total;
    for (const [key, weight] of entries) {
      roll -= weight;
      if (roll <= 0) return key;
    }
    return entries[entries.length - 1][0];
  }

  /** `count` distinct items sampled without replacement. */
  sample(list, count) {
    return this.shuffle([...list]).slice(0, Math.min(count, list.length));
  }
}
