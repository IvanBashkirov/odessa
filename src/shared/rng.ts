// Deterministic randomness. NEVER use Math.random() for world generation: the city must be identical on every load.

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 32-bit integer hash of up to three numbers (ints or floats). */
export function hash3(a: number, b = 0, c = 0): number {
  let h = 0x811c9dc5;
  h = Math.imul(h ^ (Math.floor(a * 1000) | 0), 0x01000193);
  h = Math.imul(h ^ (Math.floor(b * 1000) | 0), 0x01000193);
  h = Math.imul(h ^ (Math.floor(c * 1000) | 0), 0x01000193);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12; h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return h >>> 0;
}

export function hashStr(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Stable RNG for a feature, e.g. rngFor(osmId) or rngFor('trees', cx, cz). */
export function rngFor(...keys: (string | number)[]): Rng {
  let h = 0x9e3779b9;
  for (const k of keys) h = hash3(h, typeof k === 'number' ? k : hashStr(k));
  return mulberry32(h);
}

/** Stable float in [0,1) for a position / id. */
export function rand01(a: number, b = 0, c = 0): number { return hash3(a, b, c) / 4294967296; }

export function pick<T>(rng: Rng, arr: readonly T[]): T { return arr[Math.floor(rng() * arr.length)]; }
export function range(rng: Rng, lo: number, hi: number): number { return lo + (hi - lo) * rng(); }
export function weighted<T>(rng: Rng, items: readonly (readonly [T, number])[]): T {
  let total = 0;
  for (const [, w] of items) total += w;
  let r = rng() * total;
  for (const [v, w] of items) { r -= w; if (r <= 0) return v; }
  return items[items.length - 1][0];
}
