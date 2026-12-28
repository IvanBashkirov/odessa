// Shared inputs of the props pipeline: raster, land-use lookup, buildings, roads, rails; plus the output store.
import fs from 'node:fs';
import { loadOsm, project, toPolygons, writeJson, type OsmNode, type OsmWay, type Tags } from '../../lib/osm.ts';
import { lonToX, latToZ } from '../../../src/shared/coords.ts';
import { ringArea } from '../../../src/shared/geom.ts';
import { hash3, hashStr, mulberry32, type Rng } from '../../../src/shared/rng.ts';
import { TYPES, type PropType } from '../../../src/systems/props/catalog.ts';
import { SUB, TILE, type BarrierRow, type ChunkData, type FountainRow, type GateRow, type PropRow } from '../../../src/systems/props/format.ts';
import { FAMILIES, type TileBuilding } from '../../../src/systems/buildings/format.ts';
import { districtAt } from '../gazetteer/lib.ts';
import { archAt, cleared, FENCE_GAPS, hung, inCrown, poleClash, Pts, inYard, isTaken, onStreet, onTram, roads, solidR, spanInStreet, suppressed, taken, YARD_LIFE, zoneRings } from './guard.ts';
import { decodeTile } from '../../../src/systems/infra/format.ts';
import { ART } from '../../../src/systems/infra/art.ts';
import { REC as VREC, SP, TILE as VT } from '../../../src/systems/vegetation/species.ts';
import { F, HARD, Polys, Raster, Segs } from './raster.ts';

export const t0 = Date.now(); export const log = (...a: any[]) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
export const R = new Raster();
log('masks', R.loadMasks());

export interface Bld { id: string; fam: string; ring: number[]; cls: string; open: boolean[]; L: number; num?: string; E?: { e: number; t: number; k: string }[]; cx: number; cz: number; area: number; kind: string }
export const blds: Bld[] = [];
const bmap = new Map<string, Bld[]>();
for (const f of fs.readdirSync('public/data/buildings/t')) {
  const j = JSON.parse(fs.readFileSync('public/data/buildings/t/' + f, 'utf8')) as { tx: number; tz: number; b: TileBuilding[] };
  for (const b of j.b) {
    const ox = j.tx * 512, oz = j.tz * 512, w = (r: number[]) => r.map((v, i) => v / 100 + (i % 2 ? oz : ox)), ring = w(b.r); if ((b.m ?? 0) > 25) continue;
    R.poly([ring, ...(b.h ?? []).map(w)], F.BLD);
    let sx = 0, sz = 0; for (let i = 0; i < ring.length; i += 2) { sx += ring[i]; sz += ring[i + 1]; } const n = ring.length / 2;
    const o: Bld = { id: b.i, fam: FAMILIES[b.f], ring, cls: b.c, open: Array.from({ length: n }, (_, i) => b.n?.[i] === undefined), L: b.L, num: b.a, E: b.E, cx: sx / n, cz: sz / n, area: Math.abs(ringArea(ring)), kind: '' };
    blds.push(o); const k = Math.floor(o.cx / 64) + '_' + Math.floor(o.cz / 64), l = bmap.get(k); if (l) l.push(o); else bmap.set(k, [o]);
  }
}
/** passages stay open */
for (const p of JSON.parse(fs.readFileSync('public/data/roads/passages.json', 'utf8')).passages) { for (let i = 0; i + 3 < p.pts.length; i += 2) { const l = Math.hypot(p.pts[i + 2] - p.pts[i], p.pts[i + 3] - p.pts[i + 1]); for (let s = 0; s <= l; s += 0.5) { const x = p.pts[i] + ((p.pts[i + 2] - p.pts[i]) * s) / l, z = p.pts[i + 1] + ((p.pts[i + 3] - p.pts[i + 1]) * s) / l; R.or(x, z, F.PATH); } } }
log('buildings', blds.length);
export function bldNear(x: number, z: number, r: number, ok?: (b: Bld) => boolean) { let best: Bld | null = null, bd = r; for (let b = Math.floor((z - r) / 64); b <= Math.floor((z + r) / 64); b++) for (let a = Math.floor((x - r) / 64); a <= Math.floor((x + r) / 64); a++) for (const o of bmap.get(a + '_' + b) ?? []) { const d = Math.hypot(o.cx - x, o.cz - z); if (d < bd && (!ok || ok(o))) { bd = d; best = o; } } return best; }

/** arch mouths, doorways and the strip along street fronts stay free */
export function keepClear() {
  for (const r of zoneRings) R.poly([r], F.OCC); for (const [x, z, r] of taken) R.disc(x, z, r, F.OCC);
  for (const p of JSON.parse(fs.readFileSync('public/data/roads/passages.json', 'utf8')).passages) { const q: number[] = p.pts, n = q.length; if (n < 4) continue; for (const [x, z, bx, bz] of [[q[0], q[1], q[2], q[3]], [q[n - 2], q[n - 1], q[n - 4], q[n - 3]]]) { const l = Math.hypot(x - bx, z - bz) || 1, ux = (x - bx) / l, uz = (z - bz) / l; R.line([x - ux, z - uz, x + ux * 3.6, z + uz * 3.6], Math.max(1.6, (p.width ?? 3) / 2 + 0.2), F.OCC); } }
  for (const b of blds) { const p = b.ring, n = p.length; for (const e of b.E ?? []) { const i = e.e * 2, j = (i + 2) % n, l = Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1]); if (!(l > 0)) continue; const tx = (p[j] - p[i]) / l, tz = (p[j + 1] - p[i + 1]) / l; R.disc(p[i] + tx * e.t + tz * 0.9, p[i + 1] + tz * e.t - tx * 0.9, 1.05, F.OCC); }
    if (!/^(historic|retail_box|office|stalinka|kiosk)$/.test(b.fam)) continue; for (let i = 0; i < n; i += 2) if (b.cls[i / 2] === 'S') { const j = (i + 2) % n, dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], l = Math.hypot(dx, dz); if (l > 2) R.line([p[i] + (dz / l) * 0.6, p[i + 1] - (dx / l) * 0.6, p[j] + (dz / l) * 0.6, p[j + 1] - (dx / l) * 0.6], 0.8, F.OCC); } }
}

export const areas = loadOsm('areas'), nodes = loadOsm('nodes') as OsmNode[], highways = loadOsm('highways') as OsmWay[], rail = loadOsm('rail') as OsmWay[];
export const nx = (n: { lon: number }) => lonToX(n.lon), nz = (n: { lat: number }) => latToZ(n.lat);
export { roads };
export interface HW { c: string; hw: number; id: number; nodes: number[]; priv: boolean; bridge: boolean; foot: boolean; pass: boolean; name?: string }
const CW: Record<string, number> = { motorway: 7, trunk: 7, primary: 6.5, secondary: 5.5, tertiary: 4.2, residential: 3.2, unclassified: 3.2, living_street: 3, service: 2, track: 1.7 };
export const hwSegs = new Segs<HW>(), hwPts: { p: number[]; v: HW }[] = [];
export const hwNode = new Map<number, HW[]>();
for (const w of highways) { if (!w.geometry) continue; const t = w.tags ?? {}, c = (t.highway ?? '').replace('_link', ''); if (!t.highway || t.area === 'yes' || t['area:highway'] || ['proposed', 'construction', 'corridor', 'platform', 'elevator'].includes(c)) continue; const foot = ['footway', 'path', 'steps', 'pedestrian', 'cycleway', 'bridleway'].includes(c); const v: HW = { c, hw: foot ? 1 : CW[c] ?? 2.5, id: w.id, nodes: w.nodes, priv: /private|no/.test(t.access ?? ''), bridge: !!t.bridge || (!!t.tunnel && t.tunnel !== 'building_passage') || (!!t.layer && t.layer !== '0'), foot, pass: t.tunnel === 'building_passage', name: t.name }; const p = project(w.geometry); hwSegs.add(p, v); hwPts.push({ p, v }); for (const n of w.nodes) { const l = hwNode.get(n); if (l) l.push(v); else hwNode.set(n, [v]); } }
export const railSegs = new Segs<{ tram: boolean; id: number }>(); for (const w of rail) { if (!w.geometry) continue; const k = w.tags?.railway; if (k === 'tram' || k === 'rail') railSegs.add(project(w.geometry), { tram: k === 'tram', id: w.id }); }

export const land = new Polys<{ k: string; t: Tags; id: string }>();
export interface AreaE { t: Tags; id: string; rings: number[][]; area: number; cx: number; cz: number }
export const polyAreas: AreaE[] = [];
for (const e of areas) { const t = e.tags; if (!t) continue; const k = t.landuse || t.leisure || t.amenity || t.natural || (t.historic ? 'historic' : '') || t.tourism || (t.aeroway ? 'aeroway' : '') || (t.military ? 'military' : ''); if (!k) continue; const id = (e.type === 'way' ? 'w' : 'r') + e.id; for (const p of toPolygons(e)) { const a = Math.abs(ringArea(p.outer)), rings = [p.outer, ...p.holes]; land.add(rings, { k, t, id }, a); let sx = 0, sz = 0; for (let i = 0; i < p.outer.length; i += 2) { sx += p.outer[i]; sz += p.outer[i + 1]; } const n = p.outer.length / 2; polyAreas.push({ t, id, rings, area: a, cx: sx / n, cz: sz / n }); if (t.natural === 'water' || t.leisure === 'swimming_pool') R.poly(rings, F.WATER); if (t.leisure === 'pitch' || t.leisure === 'track' || t.leisure === 'playground') R.poly(rings, F.SPORT); } }
const kc = new Map<string, string>();
export function kindAt(x: number, z: number): string { const k = Math.floor(x / 24) + '_' + Math.floor(z / 24); let v = kc.get(k); if (v === undefined) kc.set(k, (v = districtAt(x, z)?.kind ?? 'village')); return v; }
export const landAt = (x: number, z: number) => land.at(x, z).sort((a, b) => a.a - b.a);
for (const b of blds) b.kind = kindAt(b.cx, b.cz);
log('areas', polyAreas.length, 'highways', hwPts.length);

// ───────────────────────── output
const chunks = new Map<string, ChunkData>();
export const chunk = (cx: number, cz: number) => { const k = cx + '_' + cz; let c = chunks.get(k); if (!c) chunks.set(k, (c = {})); return c; };
export const counts: Record<string, number> = {};
const cnt = (k: string, n = 1) => { counts[k] = (counts[k] ?? 0) + n; };
export const cm = (v: number) => Math.round(v * 100);
export const deg = (r: number) => { const d = Math.round((r * 180) / Math.PI * 10) / 10; return ((d % 360) + 360) % 360; };
export const yawTo = (dx: number, dz: number) => Math.atan2(dx, dz);
export const seedOf = (a: number | string, b = 0) => hash3(typeof a === 'string' ? hashStr(a) : a, b) >>> 0;
export const rng = (a: number | string, b = 0): Rng => mulberry32(seedOf(a, b));

/** where no tree should be planted: [x, z, r] (for the vegetation pipeline) */
export const keepout: [number, number, number][] = [];
/** why a prop may not stand here (guard.ts), or null */
export const mode = { yardLife: false };
export function refuse(type: PropType, x: number, z: number, yaw: number, id?: string): string | null {
  if (suppressed(id)) return 'suppressed'; if (cleared(x, z)) return 'zone'; if (isTaken(x, z)) return 'taken'; if (mode.yardLife && !id && inYard(x, z)) return 'yard';
  const r = solidR(type); if (r && archAt(x, z, r)) return 'arch';
  if (type === 'lift_gate') return spanInStreet(x + Math.cos(yaw) * 2, z - Math.sin(yaw) * 2, yaw, 4) ? 'street' : null;
  return r && (onStreet(x, z, 0.3, false) || onTram(x, z, 1.1)) ? 'street' : null;
}
/** everything solid that has been put: nothing else within 0.6 m */
const own = new Pts<[number, number, string]>(); export const placed: [number, number, string][] = [];
const clash = (type: PropType, x: number, z: number, yaw: number) => { if (poleClash(type, x, z, yaw)) return 'pole'; for (const o of own.near(x, z, 0.6)) if (!(o[2] === 'lift_gate' || type === 'lift_gate')) return 'twin'; return null; };
/** put a prop; box = [w,d] marks the raster */
export function put(type: PropType, x: number, z: number, yaw: number, v: number, o: { id?: string; text?: string; box?: [number, number]; lift?: number } = {}) {
  const why = refuse(type, x, z, yaw, o.id); if (why) { cnt('dropped_' + why); return false; }
  if (!hung(type, v)) {
    let c = clash(type, x, z, yaw); if (c || inCrown(type, x, z)) { const why0 = c ?? 'crown'; let ok = false; // step aside, first along the street, then across
      for (const d of [0.7, 1.1, 1.6, 2.3, 3.2]) { for (const a of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) { const p = x + Math.cos(yaw + a) * d, q = z - Math.sin(yaw + a) * d; if (c === 'twin' && d > 1.6) break; if (R.at(p, q) & (F.BLD | F.ROAD | F.RAIL | F.WATER) || refuse(type, p, q, yaw, o.id) || clash(type, p, q, yaw) || inCrown(type, p, q)) continue; x = p; z = q; ok = true; break; } if (ok) break; }
      if (ok) cnt('moved_' + why0); else if (c) { cnt('dropped_' + why0); return false; } else cnt('left_in_crown'); }
    own.add([x, z, type]); placed.push([x, z, type]);
  }
  const cx = Math.floor(x / SUB), cz = Math.floor(z / SUB), c = chunk(cx, cz); const row: PropRow = [TYPES.indexOf(type), Math.floor(v) % 1000, cm(x - cx * SUB), cm(z - cz * SUB), deg(yaw), o.lift ?? R.lift(x, z), o.id ?? 0]; if (o.text) row.push(o.text); (c.p ??= []).push(row); cnt(type); if (/^(kiosk|shelter|cafe_set|playset|coffee_van|water_kiosk|parcel|rocket|laundry)/.test(type)) keepout.push([+x.toFixed(1), +z.toFixed(1), type === 'laundry' ? 2.8 : type.startsWith('shelter') ? 3 : 2.2]);
  if (o.box) R.markBox(x, z, yaw, o.box[0], o.box[1], F.OCC); else R.disc(x, z, 0.4, F.OCC); return true;
}
/** put only when the box is free of `f` */
export function tryPut(type: PropType, x: number, z: number, yaw: number, v: number, box: [number, number], f: number = HARD, o: { id?: string; text?: string } = {}) { if (!R.freeBox(x, z, yaw, box[0], box[1], f)) return false; if (mode.yardLife && !o.id && inYard(x, z)) { cnt('dropped_yard'); return true; /* theirs: do not push the piece out of the yard instead */ } return put(type, x, z, yaw, v, { ...o, box }); }
/** move a mapped point out of roads / houses (≤ r m) */
export function nudge(x: number, z: number, r = 5, f: number = F.BLD | F.ROAD | F.RAIL | F.WATER): [number, number] | null { if (!(R.at(x, z) & f)) return [x, z]; for (let d = 0.7; d <= r; d += 0.6) for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832, p = x + Math.cos(a) * d, q = z + Math.sin(a) * d; if (R.free(p, q, 0.6, f)) return [p, q]; } return null; }

/** polyline barrier: joints every `pitch`, split over chunks with ghost joints */
export const bar = new Segs<number>(32); let runs = 0;
/** both ends of every open run, looked at once everything stands (closeEnds) */
export interface End { x: number; z: number; ox: number; oz: number; row: BarrierRow; run: number; kind: number; h: number; pitch: number; seed: number; id: string | 0; first: boolean }
export const ends: End[] = []; export const gateList: { x: number; z: number; yaw: number; w: number }[] = [];
/** does a fence stand between the two points? */
export function fenced(x0: number, z0: number, x1: number, z1: number) { const ax = x1 - x0, az = z1 - z0; for (const s of bar.near(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1))) { const bx = s[2] - s[0], bz = s[3] - s[1], D = ax * bz - az * bx; if (Math.abs(D) < 1e-9) continue; const t = ((s[0] - x0) * bz - (s[1] - z0) * bx) / D, u = ((s[0] - x0) * az - (s[1] - z0) * ax) / D; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return true; } return false; }
/** street poles (infra) and trees (vegetation): nothing of ours may stand in them. Stop-sign poles are kept for the name plates. */
export const signPoles: { x: number; z: number; used: boolean }[] = [];
export function obstacles() {
  let np = 0, nt = 0; try { const b = fs.readFileSync('public/data/infra/poles.bin'); for (let i = 0; i + 7 < b.length; i += 8) { R.disc(b.readFloatLE(i), b.readFloatLE(i + 4), 0.55, F.OCC); np++; } } catch { log('no infra poles yet'); }
  try { const stopArt = new Set(['tram', 'bus', 'trolley'].map((a) => ART[a])); for (const f of fs.readdirSync('public/data/infra/tiles')) { const [cx, cz] = f.split('.')[0].split('_').map(Number), b = fs.readFileSync('public/data/infra/tiles/' + f), t = decodeTile(cx, cz, b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); for (const q of t?.faces ?? []) if (stopArt.has(q.art)) signPoles.push({ x: q.x, z: q.z, used: false }); } } catch (e) { log('no infra signs', String(e)); }
  try { for (const f of fs.readdirSync('public/data/vegetation/n')) { const [cx, cz] = f.split('.')[0].split('_').map(Number), b = fs.readFileSync('public/data/vegetation/n/' + f), n = b.readUInt32LE(4); for (let i = 0; i < n; i++) { const o = 8 + i * VREC, x = cx * VT + (b.readUInt16LE(o) + 0.5) * (VT / 65536), z = cz * VT + (b.readUInt16LE(o + 2) + 0.5) * (VT / 65536); R.disc(x, z, b.readUInt8(o + 4) === SP.hedge ? 0.9 : 0.6, F.OCC); nt++; } } } catch { log('no vegetation yet'); }
  log('poles', np, 'stop signs', signPoles.length, 'plants', nt);
}
export interface WayS { cls: string; road: boolean; w: number }
export const wayS = new Segs<WayS>(32); for (const [n, at, road] of [[roads.graph.edgeCount, (i: number) => roads.graph.edge(i) as any, true], [roads.walk.edgeCount, (i: number) => roads.walk.edge(i) as any, false]] as const) for (let i = 0; i < n; i++) { const e = at(i); if (!e.bridge && !e.tunnel) wayS.add(e.pts, { cls: String(e.cls ?? e.kind), road, w: e.width }); }
const ways = new Segs<number>(32); { const add = (n: number, at: (i: number) => any, road: boolean) => { for (let i = 0; i < n; i++) { const e = at(i); if (e.bridge || e.tunnel || e.passage || e.restricted) continue; ways.add(e.pts, road ? e.width / 2 + 0.2 : 0.95); } }; add(roads.graph.edgeCount, (i) => roads.graph.edge(i), true); add(roads.walk.edgeCount, (i) => roads.walk.edge(i), false); }
/** a barrier is opened wherever a street or walkway of the game's graphs runs through it, and never stands on a carriageway, tram track, in a yard arch or in a landmark's clear ring */
export function barrier(kind: number, h: number, pts: number[], pitch: number, seed: number, id: string | 0, mark = true) {
  if (suppressed(id)) { cnt('dropped_suppressed'); return; }
  const cum = [0], holes: [number, number][] = []; for (let i = 2; i < pts.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1])); const len = cum[cum.length - 1]; if (!(len > 0.12)) return;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const x0 = pts[i], z0 = pts[i + 1], ax = pts[i + 2] - x0, az = pts[i + 3] - z0, L = Math.hypot(ax, az), S = cum[i / 2]; if (L < 1e-6) continue;
    for (const s of ways.near(Math.min(x0, x0 + ax) - 0.5, Math.min(z0, z0 + az) - 0.5, Math.max(x0, x0 + ax) + 0.5, Math.max(z0, z0 + az) + 0.5)) { const bx = s[2] - s[0], bz = s[3] - s[1], D = ax * bz - az * bx; if (Math.abs(D) < 1e-9) continue; const t = ((s[0] - x0) * bz - (s[1] - z0) * bx) / D, u = ((s[0] - x0) * az - (s[1] - z0) * ax) / D; const et = 0.4 / L, eu = 0.3 / Math.hypot(bx, bz); if (t < -et || t > 1 + et || u < -eu || u > 1 + eu) continue; const w = s[4] / Math.max(0.4, Math.abs(D) / (L * Math.hypot(bx, bz))); holes.push([S + t * L - w, S + t * L + w]); }
    const m = Math.max(1, Math.ceil(L / 0.4)), e = L / m / 2 + 0.05; for (let k = 0; k < m; k++) { const q = (k + 0.5) / m, x = x0 + ax * q, z = z0 + az * q; if (cleared(x, z)) cnt('barrier_zone_m', L / m); else if (FENCE_GAPS.some((g) => g[0] === id && Math.hypot(g[1] - x, g[2] - z) < g[3])) cnt('barrier_gap_m', L / m); else if (archAt(x, z)) cnt('barrier_arch_m', L / m); else if (onStreet(x, z, 0.4, false) || onTram(x, z, 1.1)) cnt('barrier_street_m', L / m); else continue; holes.push([S + q * L - e, S + q * L + e]); }
  }
  if (!holes.length) return emitBarrier(kind, h, pts, pitch, seed, id, mark); cnt('barrier_opened');
  const at = (v: number) => { let i = 1; while (i < cum.length - 1 && cum[i] < v) i++; const t = (v - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); return [pts[i * 2 - 2] + (pts[i * 2] - pts[i * 2 - 2]) * t, pts[i * 2 - 1] + (pts[i * 2 + 1] - pts[i * 2 - 1]) * t]; };
  const run = (a: number, b: number) => { if (b - a < 0.35) return; const o = at(a); for (let i = 1; i < cum.length - 1; i++) if (cum[i] > a + 0.13 && cum[i] < b - 0.13) o.push(pts[i * 2], pts[i * 2 + 1]); o.push(...at(b)); let x = false; for (let i = 0; i + 3 < o.length && !x; i += 2) for (const s of ways.near(Math.min(o[i], o[i + 2]), Math.min(o[i + 1], o[i + 3]), Math.max(o[i], o[i + 2]), Math.max(o[i + 1], o[i + 3]))) if (cross(o[i], o[i + 1], o[i + 2], o[i + 3], s)) { x = true; break; } if (x) { cnt('barrier_dropped_crossing'); return; } emitBarrier(kind, h, o, pitch, seed, id, mark); };
  holes.sort((a, b) => a[0] - b[0]); let s0 = 0; for (const [a, b] of holes) { run(s0, Math.min(a, len)); s0 = Math.max(s0, b); } run(s0, len);
}
export function cross(x0: number, z0: number, x1: number, z1: number, s: ArrayLike<any>) { const ax = x1 - x0, az = z1 - z0, bx = s[2] - s[0], bz = s[3] - s[1], D = ax * bz - az * bx; if (Math.abs(D) < 1e-9) return false; const t = ((s[0] - x0) * bz - (s[1] - z0) * bx) / D, u = ((s[0] - x0) * az - (s[1] - z0) * ax) / D; return t >= 0 && t <= 1 && u >= 0 && u <= 1; }
export function emitBarrier(kind: number, h: number, pts: number[], pitch: number, seed: number, id: string | 0, mark: boolean) {
  const p: number[] = []; for (let i = 0; i < pts.length; i += 2) { const n = p.length; if (n && Math.hypot(pts[i] - p[n - 2], pts[i + 1] - p[n - 1]) < 0.12) continue; p.push(pts[i], pts[i + 1]); } if (p.length < 4) return;
  const j: number[] = [p[0], p[1]]; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz), n = Math.max(1, Math.round(l / pitch)); for (let k = 1; k <= n; k++) j.push(p[i] + (dx * k) / n, p[i + 1] + (dz * k) / n); cnt('barrier_m', l); }
  const N = j.length / 2, own = (i: number) => Math.floor((j[i * 2] + j[i * 2 + 2]) / 2 / SUB) + '_' + Math.floor((j[i * 2 + 1] + j[i * 2 + 3]) / 2 / SUB);
  const run = ++runs; let r0: BarrierRow | null = null, r1: BarrierRow | null = null;
  for (let a = 0; a < N - 1;) { const k = own(a); let b = a; while (b < N - 1 && own(b) === k) b++; const g0 = a > 0, g1 = b < N - 1, [cx, cz] = k.split('_').map(Number); const out: number[] = []; for (let i = a - (g0 ? 1 : 0); i <= b + (g1 ? 1 : 0); i++) out.push(cm(j[i * 2] - cx * SUB), cm(j[i * 2 + 1] - cz * SUB)); const row = [kind, cm(h), seed, (g0 ? 1 : 0) | (g1 ? 2 : 0), id, out] as BarrierRow; (chunk(cx, cz).b ??= []).push(row); r0 ??= row; r1 = row; a = b; }
  cnt('barrier_' + kind); bar.add(p, run); { const m = p.length, o = { run, kind, h, pitch, seed, id }; if (Math.hypot(p[0] - p[m - 2], p[1] - p[m - 1]) > 0.3) { const l0 = Math.hypot(p[0] - p[2], p[1] - p[3]), l1 = Math.hypot(p[m - 2] - p[m - 4], p[m - 1] - p[m - 3]); ends.push({ x: p[0], z: p[1], ox: (p[0] - p[2]) / l0, oz: (p[1] - p[3]) / l0, row: r0!, first: true, ...o }, { x: p[m - 2], z: p[m - 1], ox: (p[m - 2] - p[m - 4]) / l1, oz: (p[m - 1] - p[m - 3]) / l1, row: r1!, first: false, ...o }); } } if (mark) R.line(p, 0.3, F.OCC);
}
export function gate(k: number, x: number, z: number, yaw: number, w: number, h: number, seed: number, open: number, id: string | 0, num?: string, note?: string) {
  if (suppressed(id)) { cnt('dropped_suppressed'); return false; } if (cleared(x, z)) { cnt('dropped_gate_zone'); return false; } if (spanInStreet(x, z, yaw, w)) { cnt('dropped_gate_street'); return false; }
  const arch = archAt(x, z, 0.3); if (arch) { // in a yard arch only the open wrought-iron pair, square to the passage and as wide as it is
    const dx = arch.bx - arch.ax, dz = arch.bz - arch.az, l = Math.hypot(dx, dz), t = ((x - arch.ax) * dx + (z - arch.az) * dz) / (l * l); if (Math.abs((Math.cos(yaw) * dx - Math.sin(yaw) * dz) / l) > 0.6) { cnt('dropped_gate_arch'); return false; }
    x = arch.ax + dx * t; z = arch.az + dz * t; yaw = Math.atan2(-dx, -dz) + Math.PI; w = arch.h * 2 - 0.1; k = 3; h = Math.max(h, 2.3); open = 0.95; num = note = undefined; cnt('gate_arch'); }
  gateList.push({ x, z, yaw, w });
  const cx = Math.floor(x / SUB), cz = Math.floor(z / SUB); const row: GateRow = [k, cm(x - cx * SUB), cm(z - cz * SUB), deg(yaw), cm(w), cm(h), seed, Math.round(open * 100), id]; if (num || note) row.push(num ?? 0); if (note) row.push(note); (chunk(cx, cz).g ??= []).push(row); cnt('gate'); cnt('gate_' + k); return true; }
export function fountain(x: number, z: number, r: number, seed: number, id: string) { if (suppressed(id) || cleared(x, z)) { cnt('dropped_zone'); return; } const cx = Math.floor(x / SUB), cz = Math.floor(z / SUB); (chunk(cx, cz).f ??= []).push([cm(x - cx * SUB), cm(z - cz * SUB), cm(r), seed, R.lift(x, z), id] as FountainRow); cnt('fountain'); R.disc(x, z, r + 0.6, F.OCC); }

/** Six agents read these files while we write: build aside, check, then swap file by file; stale tiles go after that, the index last. */
export async function write(extra: any) {
  const dir = 'public/data/props/t', tmp = 'data/work/props/next', tiles = new Map<string, Record<string, ChunkData>>(), q = TILE / SUB; fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true }); fs.mkdirSync(dir, { recursive: true });
  for (const [k, c] of chunks) { if (!Object.keys(c).length) continue; const [cx, cz] = k.split('_').map(Number), t = Math.floor(cx / q) + '_' + Math.floor(cz / q); let o = tiles.get(t); if (!o) tiles.set(t, (o = {})); o[k] = c; }
  let size = 0; for (const [t, c] of tiles) { const s = JSON.stringify({ c }); size += s.length; fs.writeFileSync(`${tmp}/${t}.json`, s); }
  const { audit, checkGeometry } = await import('./check.ts'); const a = audit(tmp, TYPES); log('audit', JSON.stringify(a)); const g = checkGeometry(tmp, 12, process.env.PROPS_TILES?.split(',')); log('geometry', JSON.stringify(g)); if (g.badItems || a.rows.bad) throw new Error('NaN / Infinity in props tiles: nothing published');
  if (process.env.PROPS_DRY) { log('dry run: nothing published, tiles left in', tmp); return; }
  const only = process.env.PROPS_TILES?.split(','); if (only) { for (const t of only) if (tiles.has(t)) fs.renameSync(`${tmp}/${t}.json`, `${dir}/${t}.json`); fs.rmSync(tmp, { recursive: true, force: true }); const f = 'public/data/props/index.json', j = JSON.parse(fs.readFileSync(f, 'utf8')); j.types = TYPES; writeJson(f + '.tmp', j); fs.renameSync(f + '.tmp', f); log('test build: only', only.join(' ')); return; }
  for (const t of tiles.keys()) fs.renameSync(`${tmp}/${t}.json`, `${dir}/${t}.json`); fs.rmSync(tmp, { recursive: true, force: true });
  const out = (f: string, v: any) => { writeJson(f + '.tmp', v); fs.renameSync(f + '.tmp', f); }; out('public/data/props/keepout.json', keepout); out('public/data/props/index.json', { version: 1, types: TYPES, tiles: [...tiles.keys()], counts, ...extra });
  for (const f of fs.readdirSync(dir)) if (!tiles.has(f.replace('.json', ''))) fs.rmSync(`${dir}/${f}`); log('tiles', tiles.size, (size / 1e6).toFixed(1), 'MB');
}
