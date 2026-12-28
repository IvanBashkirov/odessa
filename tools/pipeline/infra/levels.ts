// Which surface does a thing stand on? Bridge decks and ramps (roads: decks.json) against the terrain below them, landmark clear
// rings, and views that stay free. Callers name the way they are working along (`onWay` / `onIds`); every pole, wire end and plate
// placed until `offWay()` belongs to the level of that way.
import fs from 'node:fs';
import Flatbush from 'flatbush';
import { loadTerrain } from '../../lib/terrain.ts';
import { pointInRing, distToSegSq } from '../../../src/shared/geom.ts';

const T = loadTerrain();
export const terr = (x: number, z: number) => T.heightAt(x, z);
export interface Deck { id: number; kind: string; bridge: boolean; width: number; cls: string; pts: number[]; ys: (number | null)[]; half: number; thick: number }
export const decks: Deck[] = [];
const seg: { d: Deck; i: number }[] = [];
const F = 'public/data/roads/decks.json';
if (fs.existsSync(F)) for (const d of JSON.parse(fs.readFileSync(F, 'utf8')).decks) {
  // same rule as src/systems/roads/decks.ts
  d.half = d.width / 2 + (d.kind === 'car' && d.bridge ? (d.cls === 'service' ? 0.3 : 1.6) : d.kind === 'rail' ? 0.9 : 0.1); d.thick = d.kind === 'car' ? 0.85 : d.kind === 'rail' ? 1.3 : 0.38;
  d.ys = d.ys.map((y: number | null, i: number) => y ?? terr(d.pts[i * 2], d.pts[i * 2 + 1])); decks.push(d); for (let i = 1; i < d.ys.length; i++) seg.push({ d, i });
}
const fb = new Flatbush(Math.max(1, seg.length)); if (!seg.length) fb.add(1e9, 1e9, 1e9, 1e9);
for (const { d, i } of seg) { const p = d.pts, h = d.half + 3; fb.add(Math.min(p[i * 2], p[i * 2 - 2]) - h, Math.min(p[i * 2 + 1], p[i * 2 - 1]) - h, Math.max(p[i * 2], p[i * 2 - 2]) + h, Math.max(p[i * 2 + 1], p[i * 2 - 1]) + h); }
fb.finish();
export interface Hit { d: Deck; y: number; off: number }
export const RAISED = 0.5;
/** raised deck surfaces (> 0.5 m above the terrain) over this point; `pad` widens the slabs */
export function decksAt(x: number, z: number, pad = 0): Hit[] {
  const best = new Map<Deck, Hit>();
  for (const k of fb.search(x, z, x, z)) {
    const { d, i } = seg[k], p = d.pts, q = distToSegSq(x, z, p[i * 2 - 2], p[i * 2 - 1], p[i * 2], p[i * 2 + 1]), off = Math.sqrt(q.d2); if (off > d.half + pad) continue;
    // no round cap beyond the two ends of the slab
    if ((i === 1 && q.t <= 0) || (i === d.ys.length - 1 && q.t >= 1)) { const e = q.t <= 0 ? i * 2 - 2 : i * 2, dx = p[i * 2] - p[i * 2 - 2], dz = p[i * 2 + 1] - p[i * 2 - 1], l = Math.hypot(dx, dz) || 1; if (Math.abs(((x - p[e]) * dx + (z - p[e + 1]) * dz) / l) > pad + 0.02) continue; }
    const y = (d.ys[i - 1] as number) + ((d.ys[i] as number) - (d.ys[i - 1] as number)) * q.t + 0.055 + (d.kind === 'car' && d.bridge && d.cls !== 'service' && off > d.width / 2 ? 0.14 : 0), h = best.get(d); if (!h || off < h.off) best.set(d, { d, y, off });
  }
  if (!best.size) return []; const g = terr(x, z); return [...best.values()].filter((h) => h.y - g > RAISED);
}

// ── current level
let lvl: number | null = null;
type Finder = (x: number, z: number, tx: number, tz: number) => Set<number>;
let finder: Finder = () => new Set();
export const setFinder = (f: Finder) => { finder = f; };
export const level = () => lvl;
export const offWay = () => { lvl = null; };
export const setLevel = (y: number | null) => { lvl = y; };
/** level of these OSM ways at a point: deck height, or null = on the ground */
export function levelOf(ids: Set<number>, x: number, z: number, pad = 0.6): number | null { let b: Hit | null = null; for (const h of decksAt(x, z, pad)) if (ids.has(h.d.id) && (!b || h.off < b.off)) b = h; return b ? b.y : null; }
export function onIds(ids: Set<number>, x: number, z: number) { lvl = levelOf(ids, x, z); }
/** work at a point on a road axis: the way is recognised by position and direction, so a road over another one is no riddle */
export function onWay(x: number, z: number, tx: number, tz: number) { lvl = decksAt(x, z, 1).length ? levelOf(finder(x, z, tx, tz), x, z) : null; }

const SAME = 1.2;
/** Absolute height of the surface under a thing placed now; undefined = plain ground, let the runtime seat it (kerbs, paving). */
export function baseAt(x: number, z: number): number | undefined {
  const H = decksAt(x, z, 0.05);
  if (lvl === null) return H.length ? terr(x, z) + 0.05 : undefined;
  let b: number | null = null; for (const h of H) if (Math.abs(h.y - lvl) < SAME && (b === null || Math.abs(h.y - lvl) < Math.abs(b - lvl))) b = h.y;
  return b ?? lvl;
}
export const why = { deck: 0, air: 0, ring: 0, view: 0, wireDeck: 0, wireRing: 0, wireView: 0, garland: 0 };
/** may something stand here at the current level? Under a slab, through it, or on the ground beside a raised way: no. */
export function levelOk(x: number, z: number): boolean {
  const H = decksAt(x, z, lvl === null ? 0.5 : -0.12);
  if (lvl === null) { if (H.length) { why.deck++; return false; } return true; }
  if (!H.some((h) => Math.abs(h.y - lvl!) < SAME)) { if (Math.abs(terr(x, z) - lvl) < RAISED) return true; why.air++; return false; }
  if (H.some((h) => Math.abs(h.y - lvl!) >= SAME)) { why.deck++; return false; }
  return true;
}
/** does a straight span between two points pass over, under or through a raised slab that is not at `y`? */
export function crossesDeck(ax: number, az: number, bx: number, bz: number, y: number | null = null): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5));
  for (let i = 0; i <= n; i++) { const t = i / n; for (const h of decksAt(ax + (bx - ax) * t, az + (bz - az) * t, 0.2)) if (y === null || Math.abs(h.y - y) >= SAME) return true; } return false;
}
/** room for a wire on the ground level under the slabs here: greatest height above the terrain */
export function headroom(x: number, z: number): number { let m = Infinity; const g = terr(x, z); for (const h of decksAt(x, z, 0.4)) if (h.y - h.d.thick - g > 2.5) m = Math.min(m, h.y - h.d.thick - 0.3 - g); return m; }
/** the edge of the slab system at the current level, going out from (x,z): distance to the last point on it, or null */
export function deckEdge(x: number, z: number, dx: number, dz: number, max: number): number | null {
  let last = -1; for (let d = 0; d <= max; d += 0.2) { if (decksAt(x + dx * d, z + dz * d, 0.12).some((h) => Math.abs(h.y - (lvl ?? -1e9)) < SAME)) last = d; else if (d - last > 1) break; } return last < 0 ? null : last;
}

// ── landmark clear rings
export interface Ring { ring: number[]; lm: string; box: number[] }
export const rings: Ring[] = [];
try { const z = JSON.parse(fs.readFileSync('public/data/landmarks/zones.json', 'utf8')); const seen = new Set<string>();
  for (const k of ['infra', 'props', '*']) for (const r of z.clear[k] ?? []) { const key = JSON.stringify(r.ring); if (seen.has(key)) continue; seen.add(key); const xs = r.ring.filter((_: number, i: number) => !(i & 1)), zs = r.ring.filter((_: number, i: number) => i & 1); rings.push({ ring: r.ring, lm: r.landmark, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] }); }
} catch { console.log('[levels] no landmark zones'); }
const rfb = new Flatbush(Math.max(1, rings.length)); if (!rings.length) rfb.add(1e9, 1e9, 1e9, 1e9); for (const r of rings) rfb.add(r.box[0], r.box[1], r.box[2], r.box[3]); rfb.finish();
export const inRing = (x: number, z: number): boolean => rfb.search(x, z, x, z).some((i) => pointInRing(x, z, rings[i].ring));
export function crossesRing(ax: number, az: number, bx: number, bz: number): boolean { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az))); for (let i = 0; i <= n; i++) if (inRing(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return true; return false; }

// ── views and garlands
/** Rishelievska toward the Opera: two blocks with cast-iron lanterns only, nothing across the street */
export const OPERA_VIEW = [-20, 326, 40, 326, 22, 560, -34, 560];
/** the ground right in front of the portico: no sign posts, no street masts */
const OPERA_FRONT = [-9, 326, 38, 326, 38, 362, -9, 362];
export const inView = (x: number, z: number) => pointInRing(x, z, OPERA_VIEW);
export const inFront = (x: number, z: number) => pointInRing(x, z, OPERA_FRONT);
export const crossesView = (ax: number, az: number, bx: number, bz: number) => { for (let i = 0; i <= 12; i++) { const x = ax + (bx - ax) * i / 12, z = az + (bz - az) * i / 12; if (inView(x, z) || inFront(x, z)) return true; } return false; };
export const garlands: number[][] = [];
try { for (const [x, z, tx, tz, n, s] of JSON.parse(fs.readFileSync('src/landmarks/deribasivska/spans.json', 'utf8'))) if (s >= 0 && s <= 21) { const dn = n < 0 || n > 18 ? 9.2 : n; garlands.push([x + tz * dn, z - tx * dn, x - tz * s, z + tx * s]); } } catch { /* landmark not there */ }
const cross = (a: number[], ax: number, az: number, bx: number, bz: number) => { const o = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number) => Math.sign((qx - px) * (rz - pz) - (qz - pz) * (rx - px)); return o(a[0], a[1], a[2], a[3], ax, az) !== o(a[0], a[1], a[2], a[3], bx, bz) && o(ax, az, bx, bz, a[0], a[1]) !== o(ax, az, bx, bz, a[2], a[3]); };
/** crosses a light garland or hangs within 5 m of one */
export const hitsGarland = (ax: number, az: number, bx: number, bz: number) => garlands.some((g) => cross(g, ax, az, bx, bz) || [[ax, az], [bx, bz], [(ax + bx) / 2, (az + bz) / 2]].some(([x, z]) => distToSegSq(x, z, g[0], g[1], g[2], g[3]).d2 < 25));
console.log(`[levels] decks ${decks.length} rings ${rings.length} garlands ${garlands.length}`);
