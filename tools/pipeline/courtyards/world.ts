// Inputs of the courtyards pipeline: buildings (through the same plan/style code the runtime uses, so storeys, doors and
// the galleries that layer already draws are known exactly), streets, plants, props, poles, parked cars.
import fs from 'node:fs';
import { makeBldg, gAt, type Bldg, type Wall } from '../../../src/systems/buildings/bldg.ts';
import { styleOf, type Style } from '../../../src/systems/buildings/style.ts';
import { planOf, bayX, COL, GND, type Plan, type WallPlan } from '../../../src/systems/buildings/plan.ts';
import { FAMILIES, type TileFile, type BuildingsIndex } from '../../../src/systems/buildings/format.ts';
import { REC as VREC, SP, SPECIES, TILE as VT } from '../../../src/systems/vegetation/species.ts';
import { CATALOG, TYPES } from '../../../src/systems/props/catalog.ts';
import { rand01 } from '../../../src/shared/rng.ts';
import { loadTerrain } from '../../lib/terrain.ts';
import { loadRoads } from '../roads/lib.ts';
import { districtAt } from '../gazetteer/lib.ts';

export { gAt, bayX, COL, GND }; export type { Bldg, Wall, Style, Plan, WallPlan };
export const t0 = Date.now(); export const log = (...a: any[]) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
export const T = loadTerrain();
export const J = <V = any>(f: string): V => JSON.parse(fs.readFileSync(f, 'utf8'));
export const bidx = J<BuildingsIndex>('public/data/buildings/index.json');

/** hash grid of points / boxes */
export class Grid<V> { m = new Map<number, V[]>(); constructor(readonly c: number) {} k(a: number, b: number) { return (a + 4096) * 8192 + b + 4096; }
  add(v: V, x0: number, z0: number, x1 = x0, z1 = z0) { for (let b = Math.floor(z0 / this.c); b <= Math.floor(z1 / this.c); b++) for (let a = Math.floor(x0 / this.c); a <= Math.floor(x1 / this.c); a++) { const k = this.k(a, b), l = this.m.get(k); if (l) l.push(v); else this.m.set(k, [v]); } }
  near(x0: number, z0: number, x1: number, z1: number): V[] { const s = new Set<V>(); for (let b = Math.floor(z0 / this.c); b <= Math.floor(z1 / this.c); b++) for (let a = Math.floor(x0 / this.c); a <= Math.floor(x1 / this.c); a++) for (const v of this.m.get(this.k(a, b)) ?? []) s.add(v); return [...s]; } }

export interface House { b: Bldg; key: string; fam: string; num?: string; street?: string; bb: [number, number, number, number]; ref: [number, number, number]; _s?: Style; _P?: Plan }
export const houses: House[] = []; export const hgrid = new Grid<House>(32);
for (const f of fs.readdirSync('public/data/buildings/t')) {
  const j = J<TileFile>('public/data/buildings/t/' + f), ox = j.tx * 512, oz = j.tz * 512;
  for (const r of j.b) {
    const g: number[] = []; let gx = 0, gz = 0, gm = Infinity; for (const ring of [r.r, ...(r.h ?? [])]) for (let i = 0; i < ring.length; i += 2) { const x = ring[i] / 100 + ox, z = ring[i + 1] / 100 + oz, h = T.heightAt(x, z); g.push(h); if (h < gm) { gm = h; gx = x; gz = z; } }
    const b = makeBldg(r, ox, oz, g, 0, bidx.districtKinds); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < b.outer.length; i += 2) { x0 = Math.min(x0, b.outer[i]); x1 = Math.max(x1, b.outer[i]); z0 = Math.min(z0, b.outer[i + 1]); z1 = Math.max(z1, b.outer[i + 1]); }
    const h: House = { b, key: r.i, fam: FAMILIES[r.f], num: r.a, street: r.st !== undefined ? bidx.streets[r.st] : undefined, bb: [x0, z0, x1, z1], ref: [gx, gz, b.base - gm] }; houses.push(h); hgrid.add(h, x0, z0, x1, z1);
  }
}
/** plan in world coordinates */
export const planFor = (h: House): Plan => { if (!h._P) { h._s = styleOf(h.b); const cx = h.bb; void cx; const r = h.b.rec; const tx = Math.round((h.b.outer[0] - r.r[0] / 100) / 512) * 512, tz = Math.round((h.b.outer[1] - r.r[1] / 100) / 512) * 512; h._P = planOf(h.b, h._s, tx, tz); } return h._P; };
/** the hash the near builder uses (src/systems/buildings/near.ts) */
export const bh = (b: Bldg, a: number, c = 0, d = 0) => rand01(b.seed % 99991 + a * 7.13, c + 0.37, d + 1.7);
/** does the buildings layer itself draw a gallery on wall i? Mirrors families/moldavanka.ts and historic.ts */
export function builtGallery(h: House, i: number): { glazed: boolean } | null {
  const P = planFor(h), p = P.walls[i], w = p.w, L = w.f.len, b = h.b; if (w.nh >= 0 || w.cls === 'S' || L - 0.5 < 3 || P.L < 2) return null;
  if (h.fam === 'moldavanka') { if (L > 5 && bh(b, i, 95) < 0.6) return { glazed: bh(b, i, 96) < 0.6 }; return L > 6 && !p.col.includes(COL.BALC) && bh(b, i, 95) < 0.22 ? { glazed: true } : null; }
  if (h.fam === 'historic') return L > 6 && bh(b, i, 95) < 0.22 && !p.col.includes(COL.BALC) ? { glazed: true } : null;
  return null;
}

// ── streets: everything a stranger may walk along. Service roads and footways inside a block do not count.
export const roads = loadRoads();
export interface Seg { ax: number; az: number; bx: number; bz: number; hw: number; svc: boolean }
export const segs = new Grid<Seg>(32);
{ const G = roads.graph; for (let i = 0; i < G.edgeCount; i++) { const e = G.edge(i) as any; if (e.bridge || e.tunnel || e.passage || e.layer > 0) continue; const svc = /service|track|path|foot|driveway/.test(String(e.cls)); const hw = e.width / 2 + (svc ? 0 : Math.max(1.2, Math.min(3, Math.max(e.walkL ?? 0, e.walkR ?? 0)))); const p = e.pts; for (let k = 0; k + 3 < p.length; k += 2) { const s: Seg = { ax: p[k], az: p[k + 1], bx: p[k + 2], bz: p[k + 3], hw, svc }; segs.add(s, Math.min(s.ax, s.bx) - hw, Math.min(s.az, s.bz) - hw, Math.max(s.ax, s.bx) + hw, Math.max(s.az, s.bz) + hw); } } }

export interface Obst { x: number; z: number; r: number; kind: string; /** half extents + yaw for boxes */ w?: number; d?: number; yaw?: number; h?: number }
export const obst = new Grid<Obst>(16); const ob = (o: Obst) => obst.add(o, o.x, o.z);
const spName = Object.fromEntries(SPECIES.map((s) => [s.id, s]));
export interface Plant { x: number; z: number; sp: string; r: number; h: number }
export const plants = new Grid<Plant>(16);
for (const f of fs.readdirSync('public/data/vegetation/n')) { const [cx, cz] = f.split('.')[0].split('_').map(Number), b = fs.readFileSync('public/data/vegetation/n/' + f), n = b.readUInt32LE(0); for (let i = 0; i < n; i++) { const o = 8 + i * VREC, x = cx * VT + (b.readUInt16LE(o) + 0.5) * (VT / 65536), z = cz * VT + (b.readUInt16LE(o + 2) + 0.5) * (VT / 65536), s = spName[b.readUInt8(o + 4)]; if (!s) continue; const k = 0.35 + (b.readUInt8(o + 6) / 255) * 1.3; plants.add({ x, z, sp: s.name, r: s.r * k, h: s.h * k }, x, z); ob({ x, z, r: s.id === SP.pergola ? 0.2 : s.cls === 'tree' ? 0.45 : s.cls === 'shrub' ? 0.9 : 0.35, kind: 'plant:' + s.name }); } }
for (const f of fs.readdirSync('public/data/props/t')) { const c = J('public/data/props/t/' + f).c as Record<string, any>, types = PT(); for (const [k, d] of Object.entries(c)) { const [cx, cz] = k.split('_').map(Number), ox = cx * 128, oz = cz * 128;
  for (const q of d.p ?? []) { const ty = types[q[0]], def = (CATALOG as any)[ty]; if (!def) continue; let w = 0.8, dd = 0.8; for (const o of def.col ?? []) if (o.k === 'b') { w = Math.max(w, o.w + Math.abs(o.x ?? 0) * 2); dd = Math.max(dd, o.d + Math.abs(o.z ?? 0) * 2); } else { w = Math.max(w, (Math.abs(o.x ?? 0) + o.r) * 2); dd = Math.max(dd, (Math.abs(o.z ?? 0) + o.r) * 2); } ob({ x: ox + q[2] / 100, z: oz + q[3] / 100, r: Math.hypot(w, dd) / 2, w, d: dd, yaw: (q[4] * Math.PI) / 180, kind: 'prop:' + ty }); }
  for (const q of d.b ?? []) { const p = q[5]; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i] / 100, az = p[i + 1] / 100, bx = p[i + 2] / 100, bz = p[i + 3] / 100, l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 0.5)); for (let k2 = 0; k2 <= n; k2++) ob({ x: ox + ax + ((bx - ax) * k2) / n, z: oz + az + ((bz - az) * k2) / n, r: 0.3, kind: 'fence', h: q[1] / 100 }); } }
  for (const q of d.g ?? []) ob({ x: ox + q[1] / 100, z: oz + q[2] / 100, r: Math.max(1, q[4] / 200), kind: 'gate' }); } }
function PT(): string[] { return (PT as any).c ??= J('public/data/props/index.json').types; } void TYPES;
try { const b = fs.readFileSync('public/data/infra/poles.bin'); for (let i = 0; i + 7 < b.length; i += 8) ob({ x: b.readFloatLE(i), z: b.readFloatLE(i + 4), r: 0.35, kind: 'pole' }); } catch { log('no poles'); }
try { const cars = J('public/data/vehicles/parked/index.json'); for (const f of fs.readdirSync('public/data/vehicles/parked')) { if (!f.endsWith('.bin')) continue; const [cx, cz] = f.split('.')[0].split('_').map(Number), v = fs.readFileSync('public/data/vehicles/parked/' + f); for (let o = 0; o + 11 < v.length; o += 12) { const h = (v.readUInt16LE(o + 4) / 65536) * Math.PI * 2; ob({ x: (cx + v.readUInt16LE(o) / 65536) * 256, z: (cz + v.readUInt16LE(o + 2) / 65536) * 256, r: 2.4, w: 1.9, d: 4.4, yaw: Math.PI - h, kind: 'car:' + cars.types[v.readUInt8(o + 6)] }); } } } catch { log('no cars'); }
export const passages = J('public/data/roads/passages.json').passages as { osmId: number; cls: string; width: number; height: number; pts: number[] }[];
export const pgrid = new Grid<(typeof passages)[0]>(64); for (const p of passages) for (let i = 0; i < p.pts.length; i += 2) pgrid.add(p, p.pts[i], p.pts[i + 1]);
const kc = new Map<number, string>(); export const kindAt = (x: number, z: number) => { const k = Math.floor(x / 24) * 100003 + Math.floor(z / 24); let v = kc.get(k); if (v === undefined) kc.set(k, (v = districtAt(x, z)?.kind ?? 'village')); return v; };
log('houses', houses.length, 'passages', passages.length);
