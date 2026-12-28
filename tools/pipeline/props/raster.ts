// 1 m occupancy raster of the whole world (≈ 615 M cells, one byte of flags each) + small spatial helpers.
import fs from 'node:fs';
import { WORLD_BOUNDS, CHUNK } from '../../../src/shared/coords.ts';
export const F = { BLD: 1, ROAD: 2, WALK: 4, PATH: 8, RAIL: 16, WATER: 32, SPORT: 64, OCC: 128 } as const;
export const HARD = F.BLD | F.ROAD | F.RAIL | F.WATER | F.OCC;
export class Raster {
  x0 = Math.floor(WORLD_BOUNDS.minX); z0 = Math.floor(WORLD_BOUNDS.minZ);
  w = Math.ceil(WORLD_BOUNDS.maxX) - this.x0; h = Math.ceil(WORLD_BOUNDS.maxZ) - this.z0;
  d = new Uint8Array(this.w * this.h);
  at(x: number, z: number) { const c = Math.floor(x) - this.x0, r = Math.floor(z) - this.z0; return c < 0 || r < 0 || c >= this.w || r >= this.h ? F.WATER : this.d[r * this.w + c]; }
  or(x: number, z: number, f: number) { const c = Math.floor(x) - this.x0, r = Math.floor(z) - this.z0; if (c >= 0 && r >= 0 && c < this.w && r < this.h) this.d[r * this.w + c] |= f; }
  poly(rings: ArrayLike<number>[], f: number) {
    let mn = Infinity, mx = -Infinity; const o = rings[0]; for (let i = 1; i < o.length; i += 2) { mn = Math.min(mn, o[i]); mx = Math.max(mx, o[i]); }
    const r0 = Math.max(0, Math.floor(mn) - this.z0), r1 = Math.min(this.h - 1, Math.floor(mx) - this.z0);
    for (let r = r0; r <= r1; r++) { const z = r + this.z0 + 0.5, xs: number[] = [];
      for (const g of rings) for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) if ((g[i + 1] > z) !== (g[j + 1] > z)) xs.push(((g[j] - g[i]) * (z - g[i + 1])) / (g[j + 1] - g[i + 1]) + g[i]);
      xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) { const a = Math.max(0, Math.round(xs[k]) - this.x0), b = Math.min(this.w - 1, Math.round(xs[k + 1]) - this.x0 - 1); for (let c = a; c <= b; c++) this.d[r * this.w + c] |= f; } }
  }
  line(p: ArrayLike<number>, hw: number, f: number) {
    for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz) || 1e-6, nx = (-dz / l) * hw, nz = (dx / l) * hw; if (hw < 0.8) { for (let s = 0; s <= l; s += 0.5) this.or(p[i] + (dx * s) / l, p[i + 1] + (dz * s) / l, f); } else this.poly([[p[i] + nx, p[i + 1] + nz, p[i + 2] + nx, p[i + 3] + nz, p[i + 2] - nx, p[i + 3] - nz, p[i] - nx, p[i + 1] - nz]], f); }
  }
  disc(x: number, z: number, r: number, f: number) { for (let a = Math.floor(z - r); a <= z + r; a++) for (let b = Math.floor(x - r); b <= x + r; b++) if ((b + 0.5 - x) ** 2 + (a + 0.5 - z) ** 2 <= r * r) this.or(b, a, f); this.or(x, z, f); }
  /** no cell with any of `f` within r */
  free(x: number, z: number, r: number, f: number) { for (let a = Math.floor(z - r); a <= z + r; a++) for (let b = Math.floor(x - r); b <= x + r; b++) if ((b + 0.5 - x) ** 2 + (a + 0.5 - z) ** 2 <= r * r + 0.3 && this.at(b, a) & f) return false; return !(this.at(x, z) & f); }
  /** oriented box w×d, yaw */
  freeBox(x: number, z: number, yaw: number, w: number, d: number, f: number) { const c = Math.cos(yaw), s = Math.sin(yaw); for (let a = -w / 2; a <= w / 2 + 0.01; a += Math.min(0.7, w / 2)) for (let b = -d / 2; b <= d / 2 + 0.01; b += Math.min(0.7, d / 2)) if (this.at(x + a * c + b * s, z - a * s + b * c) & f) return false; return true; }
  markBox(x: number, z: number, yaw: number, w: number, d: number, f: number) { const c = Math.cos(yaw), s = Math.sin(yaw); for (let a = -w / 2; a <= w / 2 + 0.01; a += 0.5) for (let b = -d / 2; b <= d / 2 + 0.01; b += 0.5) this.or(x + a * c + b * s, z - a * s + b * c, f); }
  loadMasks(dir = 'public/data/roads/mask') { let n = 0; for (const f of fs.readdirSync(dir)) { if (!f.endsWith('.json')) continue; let j: any; try { j = JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')); } catch { continue; } for (const [k, v] of [['p', F.PATH], ['s', F.WALK], ['r', F.RAIL], ['c', F.ROAD]] as const) for (const p of j[k] ?? []) this.poly(p, v); n++; } return n; }
  /** kerb/path lift in cm at a point (matches LIFT in src/systems/roads/service.ts) */
  lift(x: number, z: number) { const v = this.at(x, z); return v & F.ROAD ? 5 : v & F.RAIL ? 12 : v & F.WALK ? 20 : v & F.PATH ? 8 : 0; }
}

/** Hash grid of segments with payload. */
export class Segs<T> {
  m = new Map<number, [number, number, number, number, T][]>(); c: number;
  constructor(cell = 32) { this.c = cell; }
  key(a: number, b: number) { return (a + 4096) * 8192 + (b + 4096); }
  add(p: ArrayLike<number>, v: T) { for (let i = 0; i + 3 < p.length; i += 2) { const s: [number, number, number, number, T] = [p[i], p[i + 1], p[i + 2], p[i + 3], v], C = this.c; for (let b = Math.floor(Math.min(s[1], s[3]) / C); b <= Math.floor(Math.max(s[1], s[3]) / C); b++) for (let a = Math.floor(Math.min(s[0], s[2]) / C); a <= Math.floor(Math.max(s[0], s[2]) / C); a++) { const k = this.key(a, b), l = this.m.get(k); if (l) l.push(s); else this.m.set(k, [s]); } } }
  *near(x0: number, z0: number, x1: number, z1: number) { const C = this.c, seen = new Set<any>(); for (let b = Math.floor(z0 / C); b <= Math.floor(z1 / C); b++) for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (const s of this.m.get(this.key(a, b)) ?? []) if (!seen.has(s)) { seen.add(s); yield s; } }
  nearest(x: number, z: number, r: number, ok?: (v: T) => boolean) {
    let best: { d: number; x: number; z: number; tx: number; tz: number; v: T } | null = null;
    for (const s of this.near(x - r, z - r, x + r, z + r)) { if (ok && !ok(s[4])) continue; const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz; if (!l2) continue; const t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2)), px = s[0] + dx * t, pz = s[1] + dz * t, d = Math.hypot(px - x, pz - z); if (d < r && (!best || d < best.d)) { const l = Math.sqrt(l2); best = { d, x: px, z: pz, tx: dx / l, tz: dz / l, v: s[4] }; } }
    return best;
  }
}
/** Polygon index by 256 m cells. */
export class Polys<T> {
  m = new Map<string, { r: number[][]; v: T; a: number }[]>();
  add(r: number[][], v: T, area: number) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; const o = r[0]; for (let i = 0; i < o.length; i += 2) { a = Math.min(a, o[i]); c = Math.max(c, o[i]); b = Math.min(b, o[i + 1]); d = Math.max(d, o[i + 1]); } for (let z = Math.floor(b / CHUNK); z <= Math.floor(d / CHUNK); z++) for (let x = Math.floor(a / CHUNK); x <= Math.floor(c / CHUNK); x++) { const k = x + '_' + z, l = this.m.get(k), e = { r, v, a: area }; if (l) l.push(e); else this.m.set(k, [e]); } }
  at(x: number, z: number): { r: number[][]; v: T; a: number }[] { return (this.m.get(Math.floor(x / CHUNK) + '_' + Math.floor(z / CHUNK)) ?? []).filter((e) => inPoly(x, z, e.r)); }
}
export function inPoly(x: number, z: number, rs: number[][]) { let c = false; for (const r of rs) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; }
