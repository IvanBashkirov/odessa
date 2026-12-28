// Per-tile obstacle and land-use rasters.
export class Raster {
  readonly n: number; readonly d: Uint8Array; readonly x0: number; readonly z0: number; readonly cell: number;
  constructor(x0: number, z0: number, size: number, cell: number) { this.x0 = x0; this.z0 = z0; this.cell = cell; this.n = Math.ceil(size / cell); this.d = new Uint8Array(this.n * this.n); }
  at(x: number, z: number): number { const c = Math.floor((x - this.x0) / this.cell), r = Math.floor((z - this.z0) / this.cell); return c < 0 || r < 0 || c >= this.n || r >= this.n ? 0 : this.d[r * this.n + c]; }
  /** scanline fill (even-odd over all rings) with op: or-in a flag, or set a value */
  fill(rings: ArrayLike<number>[], v: number, or: boolean) {
    const { n, cell, x0, z0, d } = this; let lo = Infinity, hi = -Infinity; const o = rings[0]; for (let i = 1; i < o.length; i += 2) { if (o[i] < lo) lo = o[i]; if (o[i] > hi) hi = o[i]; }
    const r0 = Math.max(0, Math.floor((lo - z0) / cell)), r1 = Math.min(n - 1, Math.ceil((hi - z0) / cell)); const xs: number[] = [];
    for (let r = r0; r <= r1; r++) {
      const z = z0 + (r + 0.5) * cell; xs.length = 0;
      for (const g of rings) for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) { const za = g[i + 1], zb = g[j + 1]; if (za > z !== zb > z) xs.push(g[i] + ((z - za) / (zb - za)) * (g[j] - g[i])); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) { const c0 = Math.max(0, Math.ceil((xs[k] - x0) / cell - 0.5)), c1 = Math.min(n - 1, Math.floor((xs[k + 1] - x0) / cell - 0.5)); for (let c = c0, p = r * n + c0; c <= c1; c++, p++) d[p] = or ? d[p] | v : v; }
    }
  }
  /** thick polyline */
  line(p: ArrayLike<number>, half: number, v: number, or = true) {
    const { n, cell, x0, z0, d } = this; const h2 = half * half;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3]; const c0 = Math.max(0, Math.floor((Math.min(ax, bx) - half - x0) / cell)), c1 = Math.min(n - 1, Math.floor((Math.max(ax, bx) + half - x0) / cell)), r0 = Math.max(0, Math.floor((Math.min(az, bz) - half - z0) / cell)), r1 = Math.min(n - 1, Math.floor((Math.max(az, bz) + half - z0) / cell));
      if (c1 < c0 || r1 < r0) continue; const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9;
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const x = x0 + (c + 0.5) * cell - ax, z = z0 + (r + 0.5) * cell - az; let t = (x * dx + z * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - dx * t, ez = z - dz * t; if (ex * ex + ez * ez <= h2) { const q = r * n + c; d[q] = or ? d[q] | v : v; } }
    }
  }
}
/** Features bucketed by tile (with margin). */
export class Buckets<T> {
  private m = new Map<number, T[]>(); private size: number;
  constructor(size: number) { this.size = size; }
  add(minX: number, minZ: number, maxX: number, maxZ: number, v: T) { const s = this.size; for (let r = Math.floor(minZ / s); r <= Math.floor(maxZ / s); r++) for (let c = Math.floor(minX / s); c <= Math.floor(maxX / s); c++) { const k = (c + 500) * 1000 + r + 500; let l = this.m.get(k); if (!l) this.m.set(k, (l = [])); l.push(v); } }
  get(c: number, r: number): T[] { return this.m.get((c + 500) * 1000 + r + 500) ?? []; }
}
