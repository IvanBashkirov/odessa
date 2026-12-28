// Solid things a parked car must not touch: fences, walls, gates, posts, street furniture and yard items, with their real footprints.
// Shared by build.ts (placement) and check.ts (count of what still collides).
import fs from 'node:fs';
import path from 'node:path';
import { CATALOG as PROPS, B_THICK } from '../../../src/systems/props/catalog.ts';
import { TILE as YT } from '../../../src/systems/courtyards/format.ts';
import { TILE as BT } from '../../../src/systems/buildings/format.ts';
import { ITEMS } from '../../../src/systems/courtyards/items.ts';

export interface Solid { ax: number; az: number; bx: number; bz: number; r: number; what: string }
const C = 16, key = (i: number, j: number) => (i + 5000) * 10007 + j + 5000;
export class Solids {
  private m = new Map<number, Solid[]>(); n: Record<string, number> = {};
  /** a thick line; a circle is a line of no length */
  add(ax: number, az: number, bx: number, bz: number, r: number, what: string) {
    const s: Solid = { ax, az, bx, bz, r, what }; this.n[what] = (this.n[what] ?? 0) + 1; const x0 = Math.min(ax, bx) - r, x1 = Math.max(ax, bx) + r, z0 = Math.min(az, bz) - r, z1 = Math.max(az, bz) + r;
    for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) { const k = key(i, j), a = this.m.get(k); if (a) a.push(s); else this.m.set(k, [s]); }
  }
  box(x: number, z: number, yaw: number, w: number, d: number, what: string) { // local +Z -> (sin, cos); medial line of the longer side
    const s = Math.sin(yaw), c = Math.cos(yaw), long = w >= d, L = Math.abs(w - d) / 2, dx = long ? c : s, dz = long ? -s : c; this.add(x - dx * L, z - dz * L, x + dx * L, z + dz * L, Math.min(w, d) / 2, what);
  }
  /** first solid closer than `gap` to the rectangle (heading h, half length hl, half width hw) */
  hit(x: number, z: number, h: number, hl: number, hw: number, gap = 0): Solid | null {
    const s = Math.sin(h), c = Math.cos(h), R = Math.hypot(hl, hw) + gap, seen = new Set<Solid>();
    for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++) for (const q of this.m.get(key(i, j)) ?? []) {
      if (seen.has(q)) continue; seen.add(q); const ax = q.ax - x, az = q.az - z, bx = q.bx - x, bz = q.bz - z; let t0 = 0, t1 = 1, ok = true;
      for (const [a, b, e] of [[ax * s - az * c, bx * s - bz * c, hl + q.r + gap], [ax * c + az * s, bx * c + bz * s, hw + q.r + gap]]) { const d = b - a; if (Math.abs(d) < 1e-9) { if (Math.abs(a) > e) { ok = false; break; } continue; } let u = (-e - a) / d, v = (e - a) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) { ok = false; break; } }
      if (ok) return q;
    }
    return null;
  }
}
const read = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8'));
export function loadSolids(): Solids {
  const S = new Solids(), D = Math.PI / 180;
  try { const T = read('public/data/props/index.json').types as string[], dir = 'public/data/props/t';
    for (const f of fs.readdirSync(dir)) { if (!f.endsWith('.json')) continue; for (const [k, c] of Object.entries<any>(read(path.join(dir, f)).c)) { const [cx, cz] = k.split('_').map((v) => Number(v) * 128);
      for (const b of c.b ?? []) { const q = b[5] as number[]; for (let i = 0; i + 3 < q.length; i += 2) S.add(cx + q[i] / 100, cz + q[i + 1] / 100, cx + q[i + 2] / 100, cz + q[i + 3] / 100, Math.max(0.2, (B_THICK[b[0]] ?? 0.2) / 2 + 0.08), 'fence'); }
      for (const g of c.g ?? []) S.box(cx + g[1] / 100, cz + g[2] / 100, g[3] * D, g[4] / 100 + 0.3, 0.3, 'gate');
      for (const o of c.f ?? []) S.add(cx + o[0] / 100, cz + o[1] / 100, cx + o[0] / 100, cz + o[1] / 100, o[2] / 100, 'fountain');
      for (const p of c.p ?? []) { const d = (PROPS as any)[T[p[0]]]; if (!d) continue; const yaw = p[4] * D, s = Math.sin(yaw), co = Math.cos(yaw), x = cx + p[2] / 100, z = cz + p[3] / 100; for (const o of d.col ?? []) { if ((o.y0 ?? 0) > 1.9) continue; const a = o.x ?? 0, b = o.z ?? 0, X = x + a * co + b * s, Z = z - a * s + b * co; if (o.k === 'c') S.add(X, Z, X, Z, o.r, 'prop'); else S.box(X, Z, yaw, o.w, o.d, 'prop'); } }
    } } } catch (e) { console.log('no props', String(e).slice(0, 90)); }
  try { const names = read('public/data/courtyards/index.json').items as string[], dir = 'public/data/courtyards/t';
    for (const f of fs.readdirSync(dir)) { if (!f.endsWith('.json')) continue; const [tx, tz] = f.replace('.json', '').split('_').map(Number); for (const y of read(path.join(dir, f)).y) for (const o of y.o ?? []) { const d = (ITEMS as any)[names[o[0]]]?.col; if (!d || o[9] >= 0 && o[3] > 190) continue; const yaw = (o[4] / 10) * D, x = tx * YT + o[1] / 100 + Math.sin(yaw) * (d[3] ?? 0), z = tz * YT + o[2] / 100 + Math.cos(yaw) * (d[3] ?? 0); S.box(x, z, yaw, d[0] * 2, d[1] * 2, 'yard item'); } }
  } catch (e) { console.log('no courtyards', String(e).slice(0, 90)); }
  try { const dir = 'public/data/buildings/a'; // paving strips between the footway and the facades
    for (const f of fs.readdirSync(dir)) { if (!f.endsWith('.json')) continue; const [tx, tz] = f.replace('.json', '').split('_').map((v) => Number(v) * BT); for (const a of read(path.join(dir, f)).a) { const p = a.p as number[], nx = a.n[0] / 1000, nz = a.n[1] / 1000, at = (i: number, w: number) => [tx + p[i] / 100 + nx * w / 2, tz + p[i + 1] / 100 + nz * w / 2];
      for (let i = 0; i + 5 < p.length; i += 3) { const w = Math.min(p[i + 2], p[i + 5]) / 100, [ax, az] = at(i, w), [bx, bz] = at(i + 3, w); if (w > 0.1) S.add(ax, az, bx, bz, w / 2, 'apron'); } } } } catch (e) { console.log('no aprons', String(e).slice(0, 90)); }
  try { const b = fs.readFileSync('public/data/infra/poles.bin'), f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); for (let i = 0; i + 1 < f.length; i += 2) S.add(f[i], f[i + 1], f[i], f[i + 1], 0.16, 'pole'); } catch { /* */ }
  return S;
}
