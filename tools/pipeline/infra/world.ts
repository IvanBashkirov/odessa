// Spatial context for the infra pipeline: roads, tracks, buildings, zones; fast "may a pole stand here?" queries.
import fs from 'node:fs';
import Flatbush from 'flatbush';
import { loadOsm, project, toPolygons, parseLength, type Tags } from '../../lib/osm.ts';
import { distToSegSq, pointInRing, ringArea, ringCentroid, polylineLength } from '../../../src/shared/geom.ts';
import { geoToWorld } from '../../../src/shared/coords.ts';
import { FAM, FAMILIES, TILE as BTILE, type TileFile } from '../../../src/systems/buildings/format.ts';
import { SPECIES, crownBaseOf } from '../../../src/systems/vegetation/species.ts';
import { RoadMaskLite } from './mask.ts';
import { loadRoads } from '../roads/lib.ts';
import { decksAt, deckEdge, inRing, level, levelOk, setFinder, why } from './levels.ts';

export interface Road { id: number; tags: Tags; nodes: number[]; pts: number[]; cls: string; hw: number; oneway: number; lanes: number; len: number; name?: string }
export interface Track { id: number; tags: Tags; nodes: number[]; pts: number[]; kind: 'tram' | 'rail'; yard: boolean; wired: boolean }
export interface Bldg { id: number; ring: number[]; h: number; levels: number; area: number; cx: number; cz: number; type: string }

const DRIVE = /^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|service|busway)(_link)?$/;
export const MAJOR = /^(motorway|trunk|primary|secondary|tertiary)(_link)?$/;

function lanesOf(t: Tags, cls: string, ow: boolean) {
  const l = parseInt(t.lanes || '');
  if (l > 0 && l < 9) return l;
  if (/motorway|trunk|primary/.test(cls)) return cls.endsWith('_link') ? 1 : ow ? 2 : 4;
  if (/secondary|tertiary/.test(cls)) return cls.endsWith('_link') ? 1 : 2;
  return ow ? 1 : 2;
}
function halfWidth(t: Tags, cls: string, lanes: number, ow: boolean) {
  const w = parseLength(t.width); if (w && w > 2.4 && w < 40) return w / 2;
  if (MAJOR.test(cls)) return (lanes * 3.4 + (cls.startsWith('tertiary') ? 1.2 : 0.6)) / 2;
  if (cls === 'residential') return ow ? 3.2 : 3.6;
  if (cls === 'unclassified') return 3.3;
  if (cls === 'living_street') return 2.9;
  return 1.9;
}

const ways = (n: 'highways' | 'rail' | 'areas') => (loadOsm(n) as any[]).filter((w) => w.type === 'way' && w.geometry && w.nodes && w.tags);

export const roads: Road[] = [];
export const paths: Road[] = []; // footways, pedestrian (lines only)
for (const w of ways('highways')) {
  const cls = w.tags.highway as string;
  if (!cls) continue;
  if (w.tags.area === 'yes') continue;
  const ow = w.tags.oneway === '-1' ? -1 : w.tags.oneway === 'yes' || w.tags.junction === 'roundabout' ? 1 : 0;
  const pts = project(w.geometry);
  if (pts.length < 4) continue;
  const lanes = lanesOf(w.tags, cls, !!ow);
  const r: Road = { id: w.id, tags: w.tags, nodes: w.nodes, pts, cls, hw: halfWidth(w.tags, cls, lanes, !!ow), oneway: ow, lanes, len: polylineLength(pts), name: w.tags.name };
  if (DRIVE.test(cls)) roads.push(r);
  else if (/^(footway|pedestrian|path|steps|cycleway)$/.test(cls)) paths.push(r);
}
export const tracks: Track[] = [];
for (const w of ways('rail')) {
  const k = w.tags.railway;
  if (k !== 'tram' && k !== 'rail') continue;
  tracks.push({ id: w.id, tags: w.tags, nodes: w.nodes, pts: project(w.geometry), kind: k, yard: /yard|spur/.test(w.tags.service || ''), wired: k === 'tram' ? w.tags.electrified !== 'no' : w.tags.electrified === 'contact_line' });
}

// the roads layer rounds tram and rail curves between the OSM nodes: hang the wire over the rails it really lays
{
  const by = new Map<number, number[][]>(); let n = 0;
  try { for (const e of loadRoads().tracks.edges as any[]) { const p = Array.from(e.pts as ArrayLike<number>); const a = by.get(e.osmId); if (a) a.push(p); else by.set(e.osmId, [p]); } } catch (e) { console.log('[world] no roads tracks', e); }
  const d = (a: number[], i: number, b: number[], j: number) => Math.hypot(a[i] - b[j], a[i + 1] - b[j + 1]);
  for (const t of tracks) { const rest = (by.get(t.id) ?? []).slice(); if (!rest.length) continue; let pts = t.pts.slice(0, 2);
    while (rest.length) { let k = -1, rv = false; for (let i = 0; i < rest.length && k < 0; i++) { if (d(pts, pts.length - 2, rest[i], 0) < 0.2) k = i; else if (d(pts, pts.length - 2, rest[i], rest[i].length - 2) < 0.2) { k = i; rv = true; } } if (k < 0) break; let q = rest.splice(k, 1)[0]; if (rv) { const o: number[] = []; for (let i = q.length - 2; i >= 0; i -= 2) o.push(q[i], q[i + 1]); q = o; } pts = pts.concat(q.slice(2)); }
    if (!rest.length && Math.abs(polylineLength(pts) - polylineLength(t.pts)) < 3 + polylineLength(t.pts) * 0.02) { t.pts = pts; n++; } }
  console.log(`[world] tracks ${tracks.length}, smoothed geometry for ${n}`);
}

export const bldgs: Bldg[] = [];
/** carriage arches: centreline of the passage and clear width */
export const arches: { ax: number; az: number; bx: number; bz: number; w: number }[] = [];
const BT = 'public/data/buildings/t';
if (fs.existsSync(BT)) { // the volumes the buildings layer really draws: true eaves height, storeys, arches
  const skip = new Set<number>([FAM.roof, FAM.tank, FAM.greenhouse, FAM.chimney]);
  for (const f of fs.readdirSync(BT).sort()) {
    const t = JSON.parse(fs.readFileSync(`${BT}/${f}`, 'utf8')) as TileFile, ox = t.tx * BTILE, oz = t.tz * BTILE;
    for (const b of t.b) {
      for (const p of b.P ?? []) arches.push({ ax: ox + p.p[0] / 100, az: oz + p.p[1] / 100, bx: ox + p.p[2] / 100, bz: oz + p.p[3] / 100, w: p.w });
      if (skip.has(b.f) || b.m) continue;
      const ring = b.r.map((v, k) => (k & 1 ? oz : ox) + v / 100), area = Math.abs(ringArea(ring)); if (area < 12) continue;
      const c = ringCentroid(ring); bldgs.push({ id: parseInt(b.i.slice(1)), ring, h: b.H / 10, levels: b.L, area, cx: c.x, cz: c.z, type: FAMILIES[b.f] });
    }
  }
} else for (const e of loadOsm('buildings') as any[]) {
  if (!e.tags?.building || /^(roof|no|construction)$/.test(e.tags.building)) continue;
  for (const p of toPolygons(e)) {
    const area = Math.abs(ringArea(p.outer)); if (area < 12) continue;
    let lv = parseFloat(e.tags['building:levels'] || ''); if (!(lv > 0)) lv = area < 260 ? 1 : 2;
    const c = ringCentroid(p.outer); bldgs.push({ id: e.id, ring: p.outer, h: parseLength(e.tags.height) ?? lv * (lv <= 4 && area > 300 ? 3.9 : 2.85) + 0.8, levels: lv, area, cx: c.x, cz: c.z, type: e.tags.building });
  }
}
console.log(`[world] buildings ${bldgs.length} arches ${arches.length}`);

// ── indices
class SegIndex<D> {
  fb!: Flatbush; ax: number[] = []; az: number[] = []; bx: number[] = []; bz: number[] = []; d: D[] = [];
  add(ax: number, az: number, bx: number, bz: number, d: D) { this.ax.push(ax); this.az.push(az); this.bx.push(bx); this.bz.push(bz); this.d.push(d); }
  finish(pad = 0) {
    this.fb = new Flatbush(Math.max(1, this.d.length));
    if (!this.d.length) this.fb.add(1e9, 1e9, 1e9, 1e9);
    for (let i = 0; i < this.d.length; i++) this.fb.add(Math.min(this.ax[i], this.bx[i]) - pad, Math.min(this.az[i], this.bz[i]) - pad, Math.max(this.ax[i], this.bx[i]) + pad, Math.max(this.az[i], this.bz[i]) + pad);
    this.fb.finish(); return this;
  }
  /** visit segments within r of a point */
  near(x: number, z: number, r: number, f: (d: D, dist: number, i: number, t: number) => void) {
    if (!this.d.length) return;
    for (const i of this.fb.search(x - r, z - r, x + r, z + r)) {
      const q = distToSegSq(x, z, this.ax[i], this.az[i], this.bx[i], this.bz[i]);
      if (q.d2 <= r * r) f(this.d[i], Math.sqrt(q.d2), i, q.t);
    }
  }
  /** intersections with a segment: param s in [0,1] along it */
  cross(ax: number, az: number, bx: number, bz: number, f: (d: D, s: number, i: number, u: number) => void) {
    if (!this.d.length) return;
    const rx = bx - ax, rz = bz - az;
    for (const i of this.fb.search(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz))) {
      const sx = this.bx[i] - this.ax[i], sz = this.bz[i] - this.az[i], den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-9) continue;
      const qx = this.ax[i] - ax, qz = this.az[i] - az;
      const s = (qx * sz - qz * sx) / den, u = (qx * rz - qz * rx) / den;
      if (s >= 0 && s <= 1 && u >= 0 && u <= 1) f(this.d[i], s, i, u);
    }
  }
}
export { SegIndex };

export const roadSeg = new SegIndex<Road>();
for (const r of roads) for (let i = 2; i < r.pts.length; i += 2) roadSeg.add(r.pts[i - 2], r.pts[i - 1], r.pts[i], r.pts[i + 1], r);
roadSeg.finish();
export const trackSeg = new SegIndex<Track>();
for (const r of tracks) for (let i = 2; i < r.pts.length; i += 2) trackSeg.add(r.pts[i - 2], r.pts[i - 1], r.pts[i], r.pts[i + 1], r);
trackSeg.finish();
export const wallSeg = new SegIndex<Bldg>();
for (const b of bldgs) { const r = b.ring; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) wallSeg.add(r[j], r[j + 1], r[i], r[i + 1], b); }
wallSeg.finish();
const pathSeg = new SegIndex<Road>();
for (const r of paths) for (let i = 2; i < r.pts.length; i += 2) pathSeg.add(r.pts[i - 2], r.pts[i - 1], r.pts[i], r.pts[i + 1], r);
pathSeg.finish();
// a road over another road: the one whose direction matches
setFinder((x, z, tx, tz) => { const o = new Set<number>(); for (const S of [roadSeg, pathSeg]) S.near(x, z, 1.2, (r, _d, i) => { const dx = S.bx[i] - S.ax[i], dz = S.bz[i] - S.az[i], l = Math.hypot(dx, dz) || 1; if (Math.abs(dx * tx + dz * tz) / l > 0.93) o.add(r.id); }); return o; });
const bfb = new Flatbush(bldgs.length);
for (const b of bldgs) { let a = 1e9, c = 1e9, d = -1e9, e = -1e9; for (let i = 0; i < b.ring.length; i += 2) { a = Math.min(a, b.ring[i]); d = Math.max(d, b.ring[i]); c = Math.min(c, b.ring[i + 1]); e = Math.max(e, b.ring[i + 1]); } bfb.add(a, c, d, e); }
bfb.finish();
export function bldgAt(x: number, z: number): Bldg | null { for (const i of bfb.search(x, z, x, z)) if (pointInRing(x, z, bldgs[i].ring)) return bldgs[i]; return null; }
export function bldgsNear(x: number, z: number, r: number): Bldg[] { return bfb.search(x - r, z - r, x + r, z + r).map((i) => bldgs[i]); }

export const mask = new RoadMaskLite();
console.log('[world] road mask', mask.ok ? 'from roads pipeline' : 'MISSING -> own widths');

/** Is this point on a carriageway? `pad` widens it. */
export function onRoad(x: number, z: number, pad = 0): boolean {
  if (mask.ok && mask.has(x, z)) {
    if (mask.isC(x, z)) return true;
    if (pad > 0) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (mask.isC(x + Math.cos(a) * pad, z + Math.sin(a) * pad)) return true; }
    return false;
  }
  let hit = false;
  roadSeg.near(x, z, 16, (r, d) => { if (d < r.hw + pad) hit = true; });
  return hit;
}
export function trackDist(x: number, z: number, r = 6): number { let m = 1e9; trackSeg.near(x, z, r, (_t, d) => { if (d < m) m = d; }); return m; }
export function wallDist(x: number, z: number, r = 2): number { let m = 1e9; wallSeg.near(x, z, r, (_t, d) => { if (d < m) m = d; }); return m; }
/** first wall hit from a point along a unit direction */
export function wallRay(x: number, z: number, dx: number, dz: number, max: number): { d: number; b: Bldg; nx: number; nz: number } | null {
  let best = 2, bi = -1;
  wallSeg.cross(x, z, x + dx * max, z + dz * max, (_b, s, i) => { if (s < best) { best = s; bi = i; } });
  if (bi < 0) return null;
  let nx = -(wallSeg.bz[bi] - wallSeg.az[bi]), nz = wallSeg.bx[bi] - wallSeg.ax[bi];
  const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
  if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; }
  return { d: best * max, b: wallSeg.d[bi], nx, nz };
}

const afb = new Flatbush(Math.max(1, arches.length)); if (!arches.length) afb.add(1e9, 1e9, 1e9, 1e9);
for (const a of arches) afb.add(Math.min(a.ax, a.bx) - 9, Math.min(a.az, a.bz) - 9, Math.max(a.ax, a.bx) + 9, Math.max(a.az, a.bz) + 9);
afb.finish();
/** inside a carriage arch, or on the strip `ext` metres in front of either mouth? */
export function inArch(x: number, z: number, pad: number, ext: number): boolean {
  if (!arches.length) return false;
  for (const i of afb.search(x, z, x, z)) { const a = arches[i], dx = a.bx - a.ax, dz = a.bz - a.az, l = Math.hypot(dx, dz) || 1; const u = ((x - a.ax) * dx + (z - a.az) * dz) / l, v = Math.abs((x - a.ax) * dz - (z - a.az) * dx) / l; if (u > -ext && u < l + ext && v < a.w / 2 + pad) return true; }
  return false;
}
const ARCH_TOP = 4.4; // nothing may be fixed lower than this above an arch
export const wallFree = (x: number, z: number, h: number) => h > ARCH_TOP || !inArch(x, z, 0.5, 2.4);
/** height of the wall band between two storeys that is nearest to h, so brackets never land on a window */
export function bandH(b: Bldg, h: number, min = 0): number {
  const fh = b.h / Math.max(1, b.levels), top = b.h - 0.4; let k = Math.max(1, Math.round(h / fh)); while (k * fh < min && k < b.levels) k++;
  return Math.min(top, k >= b.levels ? top : k * fh);
}

// ── occupancy (everything that stands on the ground)
export class PointGrid<D> {
  private m = new Map<string, { x: number; z: number; d: D }[]>(); private c: number;
  constructor(c = 16) { this.c = c; }
  add(x: number, z: number, d: D) { const k = Math.floor(x / this.c) + '_' + Math.floor(z / this.c); const a = this.m.get(k); if (a) a.push({ x, z, d }); else this.m.set(k, [{ x, z, d }]); }
  near(x: number, z: number, r: number): { x: number; z: number; d: D; dist: number }[] {
    const o: any[] = []; const c = this.c;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++)
      for (const p of this.m.get(i + '_' + j) ?? []) { const d = Math.hypot(p.x - x, p.z - z); if (d <= r) o.push({ ...p, dist: d }); }
    return o.sort((a, b) => a.dist - b.dist);
  }
}
export const occupied = new PointGrid<string>();

/** street trees the vegetation layer has really planted (small plants are skipped) */
export const trunks = new PointGrid<{ base: number; top: number; r: number }>(8); let nTrunk = 0;
const VEG = 'public/data/vegetation/n';
if (fs.existsSync(VEG)) for (const f of fs.readdirSync(VEG)) {
  const [cx, cz] = f.replace('.bin', '').split('_').map(Number), b = fs.readFileSync(`${VEG}/${f}`), n = b.length >= 8 ? b.readUInt32LE(4) : 0;
  for (let i = 0, o = 8; i < n && o + 10 <= b.length; i++, o += 10) { const sp = SPECIES[b[o + 4]]; if (sp?.cls !== 'tree') continue; const k = 0.35 + b[o + 6] / 255 * 1.3, slim = b[o + 5] >> 2 & 8; trunks.add((cx + b.readUInt16LE(o) / 65536) * 512, (cz + b.readUInt16LE(o + 2) / 65536) * 512, { base: crownBaseOf(sp.id) * k, top: sp.h * k, r: sp.r * k * (slim ? 0.68 : 1) }); nTrunk++; }
}
console.log('[world] tree trunks', nTrunk);

/** highest a lantern may hang here and still be seen from below: under the leaves of every crown over this spot */
export function underCrown(x: number, z: number): number {
  let m = 99; for (const t of trunks.near(x, z, 9.5)) { const q = t.dist / (t.d.r + 0.3); if (q < 1) m = Math.min(m, t.d.base + (t.d.top - t.d.base) * 0.3 * q * q - 0.3); } return m;
}

export function validPole(x: number, z: number, opts: { road?: number; track?: number; wall?: number; occ?: number } = {}): boolean {
  if (occupied.near(x, z, Math.max(1.05, opts.occ ?? 1.1)).length) return false;
  if (trunks.near(x, z, 1.15).length) return false;
  if (inRing(x, z)) { why.ring++; return false; }
  if (!levelOk(x, z)) return false;
  if (level() !== null) { // on a bridge: the footway or the very edge, never the carriageway
    if (trackDist(x, z, 3) < (opts.track ?? 1.75)) return false;
    return !decksAt(x, z).some((h) => h.d.kind === 'car' && h.off < h.d.width / 2 - 0.03);
  }
  if (trackDist(x, z, 3) < (opts.track ?? 1.75)) return false;
  if (onRoad(x, z, opts.road ?? 0.35)) return false;
  if (wallDist(x, z, 1) < (opts.wall ?? 0.35)) return false;
  if (bldgAt(x, z) || inArch(x, z, 0.35, 5)) return false; // keep carriage arches drivable
  return true;
}

/** a pole bolted to the edge of the slab on the ray from (x,z): the only place for one on a ramp without footways */
export function edgePole(x: number, z: number, dx: number, dz: number, max: number, track = 1.7): { x: number; z: number; d: number } | null {
  const e = deckEdge(x, z, dx, dz, max); if (e === null || e + 0.5 >= max) return null; const d = Math.max(0, e - 0.05), px = x + dx * d, pz = z + dz * d;
  if (decksAt(px, pz).some((h) => h.d.kind === 'car' && h.off < h.d.width / 2 - 0.25)) return null;
  if (d < 1.4 || inRing(px, pz) || trackDist(px, pz, 3) < track || occupied.near(px, pz, 1.1).length || decksAt(px, pz, 0.3).some((h) => Math.abs(h.y - level()!) >= 1.2)) return null; return { x: px, z: pz, d };
}

// ── zones
const ll = (a: number[][]) => a.flatMap(([la, lo]) => { const p = geoToWorld(la, lo); return [p.x, p.z]; });
const CENTER = ll([[46.4905, 30.7225], [46.4950, 30.7330], [46.4890, 30.7475], [46.4800, 30.7580], [46.4700, 30.7580], [46.4655, 30.7450], [46.4675, 30.7340], [46.4712, 30.7262], [46.4780, 30.7232]]);
const MOLD = ll([[46.4905, 30.7225], [46.4780, 30.7232], [46.4712, 30.7262], [46.4675, 30.7340], [46.4630, 30.7270], [46.4640, 30.7050], [46.4740, 30.6960], [46.4860, 30.7020]]);
interface Dist { kind: string; ring: number[] }
let dists: Dist[] = [];
try { dists = JSON.parse(fs.readFileSync('public/data/districts.json', 'utf8')).districts; console.log('[world] districts', dists.length); } catch { console.log('[world] no districts.json, heuristics'); }
// building statistics on a 100 m grid
const stat = new Map<string, { low: number; high: number }>();
for (const b of bldgs) { const k = Math.floor(b.cx / 100) + '_' + Math.floor(b.cz / 100); const s = stat.get(k) ?? { low: 0, high: 0 }; if (b.levels <= 2 && b.area < 320) s.low++; else if (b.levels >= 4 && b.area > 250) s.high++; stat.set(k, s); }
export function fabric(x: number, z: number) {
  let low = 0, high = 0; const i = Math.floor(x / 100), j = Math.floor(z / 100);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const s = stat.get((i + a) + '_' + (j + b)); if (s) { low += s.low; high += s.high; } }
  return { low, high };
}
export type Zone = 'center' | 'moldavanka' | 'private' | 'blocks' | 'industrial' | 'village' | 'other';
const boxes = dists.map((d) => { let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (let i = 0; i < d.ring.length; i += 2) { a = Math.min(a, d.ring[i]); c = Math.max(c, d.ring[i]); b = Math.min(b, d.ring[i + 1]); e = Math.max(e, d.ring[i + 1]); } return [a, b, c, e]; });
export function districtKind(x: number, z: number): string | null { for (let i = 0; i < dists.length; i++) { const b = boxes[i]; if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && pointInRing(x, z, dists[i].ring)) return dists[i].kind; } return null; }
const zc = new Map<string, Zone>();
/** settlement character on a 32 m grid: gazetteer district first, then what is actually built there */
export function zoneAt(x: number, z: number): Zone {
  const k = Math.floor(x / 32) + '_' + Math.floor(z / 32); let v = zc.get(k); if (!v) zc.set(k, (v = zone0(x, z))); return v;
}
function zone0(x: number, z: number): Zone {
  const k = districtKind(x, z), f = fabric(x, z);
  if (k === 'historic_center' || (!dists.length && pointInRing(x, z, CENTER))) return 'center';
  if (k === 'moldavanka' || (!dists.length && pointInRing(x, z, MOLD))) return 'moldavanka';
  if (k === 'village') return 'village';
  if (f.low >= 9 && f.low > f.high * 3) return 'private';
  if (k === 'port' || k === 'industrial') return 'industrial';
  if (f.high >= 3 || k === 'panel' || k === 'khrushchyovka' || k === 'modern' || k === 'stalinist') return 'blocks';
  return f.low >= 4 || k === 'private' ? 'private' : 'other';
}

// parks
export const parks: number[][] = [];
for (const e of loadOsm('areas') as any[]) if (/^(park|garden)$/.test(e.tags?.leisure || '')) for (const p of toPolygons(e)) if (Math.abs(ringArea(p.outer)) > 900) parks.push(p.outer);
const pfb = new Flatbush(parks.length);
for (const r of parks) { let a = 1e9, c = 1e9, d = -1e9, e = -1e9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); d = Math.max(d, r[i]); c = Math.min(c, r[i + 1]); e = Math.max(e, r[i + 1]); } pfb.add(a, c, d, e); }
pfb.finish();
export function inPark(x: number, z: number) { for (const i of pfb.search(x, z, x, z)) if (pointInRing(x, z, parks[i])) return true; return false; }
export { polylineLength as polylineLen } from '../../../src/shared/geom.ts';
