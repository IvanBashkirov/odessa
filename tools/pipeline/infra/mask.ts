// Reader for the roads pipeline's area masks (public/data/roads/mask/<cx>_<cz>.json, 256 m tiles), rasterised to 0.25 m bits.
import fs from 'node:fs';
const S = 256, N = 1024, R = S / N;
export class RoadMaskLite {
  dir = 'public/data/roads/mask';
  ok = fs.existsSync(this.dir) && fs.readdirSync(this.dir).length > 0;
  private c = new Map<string, Uint8Array | null>();
  private tile(cx: number, cz: number) {
    const k = cx + '_' + cz; let t = this.c.get(k);
    if (t !== undefined) return t;
    const f = `${this.dir}/${k}.json`;
    if (!fs.existsSync(f)) { this.c.set(k, null); return null; }
    t = new Uint8Array(N * N);
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const [key, val] of [['p', 4], ['s', 2], ['c', 1]] as const) for (const poly of j[key] ?? []) fill(t, poly, cx * S, cz * S, val);
    if (this.c.size > 900) this.c.delete(this.c.keys().next().value!);
    this.c.set(k, t); return t;
  }
  has(x: number, z: number) { return !!this.tile(Math.floor(x / S), Math.floor(z / S)); }
  at(x: number, z: number): number {
    const cx = Math.floor(x / S), cz = Math.floor(z / S), t = this.tile(cx, cz);
    if (!t) return 0;
    return t[Math.min(N - 1, Math.floor((z - cz * S) / R)) * N + Math.min(N - 1, Math.floor((x - cx * S) / R))];
  }
  isC(x: number, z: number) { return this.at(x, z) === 1; }
}
function fill(t: Uint8Array, rings: number[][], x0: number, z0: number, val: number) {
  let mn = 1e9, mx = -1e9;
  for (let i = 1; i < rings[0].length; i += 2) { mn = Math.min(mn, rings[0][i]); mx = Math.max(mx, rings[0][i]); }
  const r0 = Math.max(0, Math.floor((mn - z0) / R)), r1 = Math.min(N - 1, Math.ceil((mx - z0) / R));
  for (let r = r0; r <= r1; r++) {
    const z = z0 + (r + 0.5) * R, xs: number[] = [];
    for (const g of rings) for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2)
      if ((g[i + 1] > z) !== (g[j + 1] > z)) xs.push(((g[j] - g[i]) * (z - g[i + 1])) / (g[j + 1] - g[i + 1]) + g[i]);
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const a = Math.max(0, Math.ceil((xs[k] - x0) / R - 0.5)), b = Math.min(N - 1, Math.floor((xs[k + 1] - x0) / R - 0.5));
      for (let c = a; c <= b; c++) t[r * N + c] = val;
    }
  }
}
