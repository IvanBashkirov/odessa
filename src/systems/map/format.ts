// Compact vector format shared by the map pipeline and the browser. Coordinates are 0.5 m integers, delta + zigzag varints.
export const TILE = 1024;
export const Q = 2; // units per metre
export const L = {
  land: 1, green: 2, wood: 3, beach: 4, water: 5, industry: 6, cemetery: 7, pier: 8, square: 9,
  building: 10, civic: 11,
  primary: 20, secondary: 21, tertiary: 22, minor: 23, pedestrian: 24, service: 25, path: 26, track: 27,
  tram: 30, rail: 31, number: 40,
} as const;
export const isArea = (l: number) => l < 20;
export interface Feature { layer: number; name: number; /** one polyline, or outer ring + holes; flat [x,z,…] metres */ parts: Float32Array[] | number[][] }

export function encode(fs: Feature[]): Uint8Array {
  const o: number[] = [];
  const v = (n: number) => { while (n > 127) { o.push((n & 127) | 128); n = Math.floor(n / 128); } o.push(n); };
  const s = (n: number) => v(n < 0 ? -n * 2 - 1 : n * 2);
  let px = 0, pz = 0;
  for (const f of fs) {
    o.push(f.layer); v(f.name + 1); v(f.parts.length);
    for (const p of f.parts) {
      v(p.length / 2);
      for (let i = 0; i < p.length; i += 2) { const x = Math.round(p[i] * Q), z = Math.round(p[i + 1] * Q); s(x - px); s(z - pz); px = x; pz = z; }
    }
  }
  return Uint8Array.from(o);
}
export function decode(b: Uint8Array): Feature[] {
  const out: Feature[] = [];
  let i = 0, px = 0, pz = 0;
  const v = () => { let r = 0, m = 1, c; do { c = b[i++]; r += (c & 127) * m; m *= 128; } while (c & 128); return r; };
  const s = () => { const n = v(); return n & 1 ? -(n + 1) / 2 : n / 2; };
  while (i < b.length) {
    const layer = b[i++], name = v() - 1, np = v();
    const parts: Float32Array[] = [];
    for (let k = 0; k < np; k++) {
      const n = v(), a = new Float32Array(n * 2);
      for (let j = 0; j < n; j++) { px += s(); pz += s(); a[j * 2] = px / Q; a[j * 2 + 1] = pz / Q; }
      parts.push(a);
    }
    out.push({ layer, name, parts });
  }
  return out;
}
