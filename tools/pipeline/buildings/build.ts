// OSM buildings -> public/data/buildings (see src/systems/buildings/format.ts and docs/contracts/buildings.md)
//   pnpm exec tsx tools/pipeline/buildings/build.ts
import { makeBldg } from '../../../src/systems/buildings/bldg.ts';
import { planOf } from '../../../src/systems/buildings/plan.ts';
import { styleOf } from '../../../src/systems/buildings/style.ts';
import { learn, signName } from './brands.ts';
import fs from 'node:fs';
import path from 'node:path';
import { loadOsm, toPolygons, project, parseLength, writeJson, type OsmNode, type OsmWay, type Tags } from '../../lib/osm.ts';
import { ringArea, ringBounds, ringCentroid, distToSegSq, pointInRing } from '../../../src/shared/geom.ts';
import { rand01 } from '../../../src/shared/rng.ts';
import { FAM, FAMILIES, FAR_MAGIC, FAR_TILE, ROOFS, TILE, idKey, type TileBuilding, type TileFile, type TileEntrance, type TileShop, type TilePassage } from '../../../src/systems/buildings/format.ts';
import { Grid, inPoly, obb } from './spatial.ts';
import { KINDS, loadDistricts, inOldCity, type Kind } from './district.ts';
import { cutWalkways } from './walkways.ts';
import { aprons } from './aprons.ts';
import { loadTerrain } from '../../lib/terrain.ts';
import { classify, hintOf, parseLevels, type Feat, type Look } from './classify.ts';

const T0 = Date.now();
const log = (...a: any[]) => console.log(`[${((Date.now() - T0) / 1000).toFixed(1)}s]`, ...a);
const OUT = path.resolve(process.env.BLD_OUT ?? 'public/data/buildings');

interface Bld {
  key: string; id: number; t: Tags; outer: number[]; holes: number[][]; area: number; x: number; z: number;
  bb: ReturnType<typeof ringBounds>; nodes: number[] | null; part: boolean; owner?: Bld; parts?: Bld[]; hidden?: boolean; /** same house mapped a second time: everything belongs to this one */ twin?: Bld;
  feat?: Feat; look?: Look; cls: string[]; nh: Map<number, number>[]; minH: number;
  streets: Map<number, number>; ent: { x: number; z: number; k: string; r?: string }[]; shops: { x: number; z: number; n: string; k: string }[]; pass: TilePassage[] | null; passRaw: { pts: number[]; w: number }[];
  addrSt?: number; /** piece of a footprint that was cut in two: key of the original */ cutOf?: string;
}

// ───────────────────────── load
const all: Bld[] = [];
const isB = (t: Tags) => (t.building && t.building !== 'no' && t.building !== 'entrance') || (t['building:part'] && t['building:part'] !== 'no');
const inRelation = new Set<number>();
for (const el of loadOsm('buildings')) {
  if (el.type === 'node') continue;
  const t = el.tags ?? {};
  if (!isB(t) || t.location === 'underground' || t.building === 'bridge' || Number(t.layer) < 0 && !t.building) continue;
  if (el.type === 'relation' && t.type !== 'multipolygon') continue;
  if (el.type === 'relation') for (const m of el.members) if (m.type === 'way' && m.role !== 'inner') inRelation.add(m.ref);
  for (const p of toPolygons(el)) {
    const outer = clean(p.outer); if (outer.length < 6) continue;
    const area = Math.abs(ringArea(outer)) - p.holes.reduce((s, h) => s + Math.abs(ringArea(h)), 0);
    if (area < 3) continue;
    const c = ringCentroid(outer);
    all.push({ key: (el.type === 'way' ? 'w' : 'r') + el.id, id: el.id, t, outer, holes: p.holes.map(clean).filter((h) => h.length >= 6 && Math.abs(ringArea(h)) > 4), area, x: c.x, z: c.z, bb: ringBounds(outer), nodes: el.type === 'way' ? el.nodes : null, part: !t.building && !!t['building:part'], cls: [], nh: [], minH: 0, streets: new Map(), ent: [], shops: [], pass: null, passRaw: [] });
  }
}
function clean(r: number[]): number[] { // drop duplicates, spikes and near-collinear points
  let o: number[] = [];
  for (let i = 0; i < r.length; i += 2) { const n = o.length; if (n && Math.hypot(r[i] - o[n - 2], r[i + 1] - o[n - 1]) < 0.08) continue; o.push(r[i], r[i + 1]); }
  if (o.length > 4 && Math.hypot(o[0] - o[o.length - 2], o[1] - o[o.length - 1]) < 0.08) o.length -= 2;
  for (let pass = 0; pass < 3; pass++) {
    const q: number[] = []; const n = o.length;
    for (let i = 0; i < n; i += 2) {
      const a = (i - 2 + n) % n, b = (i + 2) % n;
      const ux = o[i] - o[a], uz = o[i + 1] - o[a + 1], vx = o[b] - o[i], vz = o[b + 1] - o[i + 1];
      const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz), cr = Math.abs(ux * vz - uz * vx), dt = ux * vx + uz * vz;
      if (cr / Math.max(1e-6, lu + lv) < 0.035 && (dt > 0 || cr < 0.02)) continue;
      q.push(o[i], o[i + 1]);
    }
    if (q.length === o.length || q.length < 6) break; o = q;
  }
  return o;
}
log('polygons', all.length);
// ───────────────────────── nothing may stand on a walkway
const extraPass = cutWalkways(all, (b, rings, n) => { const outer = clean(rings.outer); if (outer.length < 6) return null; const c = ringCentroid(outer), holes = rings.holes.map(clean).filter((h) => h.length >= 6 && Math.abs(ringArea(h)) > 4); return { ...b, key: n ? `${b.key}~${n + 1}` : b.key, outer, holes, area: Math.abs(ringArea(outer)) - holes.reduce((s, h) => s + Math.abs(ringArea(h)), 0), x: c.x, z: c.z, bb: ringBounds(outer), nodes: n ? null : b.nodes, cutOf: n ? b.key : undefined, cls: [], nh: [], streets: new Map(), ent: [], shops: [], passRaw: [] }; }, log);

// ───────────────────────── parts -> owners
const grid = new Grid<Bld>(32);
for (const b of all) grid.add(b, b.bb.minX - 1, b.bb.minZ - 1, b.bb.maxX + 1, b.bb.maxZ + 1);
let nParts = 0, nReplaced = 0;
for (const p of all) if (p.part) {
  let best: Bld | null = null;
  const tx = p.x, tz = p.z;
  for (const o of grid.near(tx, tz, 1)) if (!o.part && o !== p && (inPoly(tx, tz, o.outer) || inPoly((p.outer[0] + tx) / 2, (p.outer[1] + tz) / 2, o.outer)) && o.area > p.area * 0.5 && (!best || o.area < best.area)) best = o;
  if (best) { p.owner = best; (best.parts ??= []).push(p); nParts++; }
}
for (const o of all) if (o.parts) {
  // coverage by ground-reaching parts
  let cov = 0; for (const p of o.parts) if (!(parseLength(p.t.min_height) ?? 0) && !(Number(p.t['building:min_level']) > 0)) cov += p.area;
  if (cov > o.area * 0.6) { o.hidden = true; nReplaced++; }
}
log(`parts ${nParts} attached, ${nReplaced} outlines replaced by their parts`);
// exact duplicates / buildings lying inside another one
let dup = 0; const twice: string[] = [];
const covered = (b: Bld, o: Bld) => { let n = 0, k = 0; const B = b.bb, st = Math.max(0.7, Math.sqrt(b.area) / 14); for (let x = B.minX + st / 2; x < B.maxX; x += st) for (let z = B.minZ + st / 2; z < B.maxZ; z += st) { if (!inPoly(x, z, b.outer, b.holes)) continue; n++; if (inPoly(x, z, o.outer, o.holes)) k++; } return n ? k / n : 0; };
for (const b of all) {
  if (b.hidden || b.part) continue;
  for (const o of grid.at(b.x, b.z)) if (o !== b && !o.hidden && !o.part && o.area >= b.area && (o.area > b.area || o.id < b.id) && o.t.building !== 'roof' && b.t.building !== 'roof') {
    if (!inPoly(b.x, b.z, o.outer, o.holes)) continue;
    let inside = 0; const n = b.outer.length / 2;
    for (let i = 0; i < n; i++) if (inPoly(b.outer[i * 2] * 0.98 + b.x * 0.02, b.outer[i * 2 + 1] * 0.98 + b.z * 0.02, o.outer, o.holes)) inside++;
    if (inside === n) { b.hidden = true; dup++; break; }
    // the same house mapped twice (way + relation, or redrawn): the vertices need not match
    if (b.area > 12 && covered(b, o) > 0.93 && !((parseLength(b.t.height) ?? 0) > (parseLength(o.t.height) ?? 1e9) + 3 || Number(b.t['building:levels']) > (Number(o.t['building:levels']) || 1e9))) { for (const k of Object.keys(b.t)) if (o.t[k] === undefined && b.area > o.area * 0.8) o.t[k] = b.t[k]; b.hidden = true; b.twin = o; dup++; twice.push(b.key + '=' + o.key); break; }
  }
}
log('nested duplicates hidden', dup, 'mapped twice', twice.length, twice.slice(0, 12).join(' '));
const vis = all.filter((b) => !b.hidden);

// ───────────────────────── roads
const STREET = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'pedestrian', 'trunk', 'primary_link', 'secondary_link', 'tertiary_link']);
interface Seg { ax: number; az: number; bx: number; bz: number; st: number; street: boolean; hw: number }
const segs = new Grid<Seg>(32);
const streets: string[] = []; const stIdx = new Map<string, number>();
const street = (n: string) => { let i = stIdx.get(n); if (i === undefined) { stIdx.set(n, (i = streets.length)); streets.push(n); } return i; };
const passages: { pts: number[]; w: number }[] = [];
for (const w of loadOsm('highways') as OsmWay[]) {
  const t = w.tags; if (!t?.highway || !w.geometry) continue;
  const pts = project(w.geometry);
  if (t.tunnel === 'building_passage' || (t.covered === 'yes' && (t.highway === 'service' || t.highway === 'footway') && t.layer === undefined)) {
    const foot = t.highway !== 'service' && t.highway !== 'residential';
    passages.push({ pts, w: Math.min(6, parseLength(t.width) ?? (foot ? 2.2 : 3.0)) });
  }
  const isStreet = STREET.has(t.highway) && t.area !== 'yes';
  const isYard = t.highway === 'service';
  if (!isStreet && !isYard) continue;
  const name = t.name; const hw = parseLength(t.width) ? parseLength(t.width)! / 2 : t.lanes ? Number(t.lanes) * 1.6 : 3.5;
  for (let i = 2; i < pts.length; i += 2) {
    const s: Seg = { ax: pts[i - 2], az: pts[i - 1], bx: pts[i], bz: pts[i + 1], st: name ? street(name) : -1, street: isStreet, hw };
    segs.add(s, Math.min(s.ax, s.bx), Math.min(s.az, s.bz), Math.max(s.ax, s.bx), Math.max(s.az, s.bz));
  }
}
if (fs.existsSync('public/data/roads/passages.json')) try {
  const pj = JSON.parse(fs.readFileSync('public/data/roads/passages.json', 'utf8')).passages;
  if (pj?.length > 500) { passages.length = 0; for (const p of pj) passages.push({ pts: p.pts, w: Math.max(2.2, Math.min(6, p.width ?? 3)) }); log('passages.json used', pj.length); }
} catch { /* keep highways */ }
passages.push(...extraPass); log('streets', streets.length, 'passages', passages.length);

// ───────────────────────── walls: party / street / yard / court
function rayHit(ox: number, oz: number, dx: number, dz: number, maxD: number, self: Bld): { st: number; street: boolean; d: number } | null {
  let best: { st: number; street: boolean; d: number } | null = null, yard: { st: number; street: boolean; d: number } | null = null;
  const seen = new Set<Seg>();
  for (let d = 1; d <= maxD; d += 3) {
    const px = ox + dx * d, pz = oz + dz * d;
    if (d > 1.5) for (const b of grid.at(px, pz)) if (b !== self && !b.hidden && b.owner !== self.owner && b.area > 45 && px >= b.bb.minX && px <= b.bb.maxX && pz >= b.bb.minZ && pz <= b.bb.maxZ && inPoly(px, pz, b.outer, b.holes)) return best ?? yard;
    for (const s of segs.near(px, pz, 4)) {
      if (seen.has(s)) continue; seen.add(s);
      const ex = s.bx - s.ax, ez = s.bz - s.az, den = dx * ez - dz * ex, len = Math.hypot(ex, ez);
      if (Math.abs(den) < 0.35 * len) continue; // road must run across the ray
      const u = ((s.ax - ox) * ez - (s.az - oz) * ex) / den, v = ((s.ax - ox) * dz - (s.az - oz) * dx) / den;
      if (u < 0 || u > maxD || v < -0.05 || v > 1.05) continue;
      if (s.street) { if (!best || u < best.d) best = { st: s.st, street: true, d: u }; } else if (u < 22 && (!yard || u < yard.d)) yard = { st: s.st, street: false, d: u };
    }
    if (best && best.d < d) return best;
  }
  return best ?? yard;
}
/** neighbour covering a point just outside a wall */
function neighbourAt(px: number, pz: number, self: Bld): Bld | null {
  let r: Bld | null = null;
  for (const b of grid.at(px, pz)) {
    if (b === self || b.hidden || b === self.owner || self.parts?.includes(b)) continue;
    if (b.t.building === 'roof' || b.t.building === 'carport' || b.t.amenity === 'shelter') continue;
    if (px < b.bb.minX || px > b.bb.maxX || pz < b.bb.minZ || pz > b.bb.maxZ) continue;
    if (inPoly(px, pz, b.outer, b.holes) && (!r || b.area > r.area)) r = b;
  }
  return r;
}
const nbOf = new Map<Bld, (Bld | null)[][]>();
function splitRing(b: Bld, ring: number[]): { ring: number[]; nb: (Bld | null)[] } {
  const out: number[] = [], nbs: (Bld | null)[] = [];
  const n = ring.length;
  for (let i = 0; i < n; i += 2) {
    const ax = ring[i], az = ring[i + 1], bx = ring[(i + 2) % n], bz = ring[(i + 3) % n];
    const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len, nx = dz, nz = -dx; // outward for signed area > 0
    const probe = (t: number) => neighbourAt(ax + dx * t + nx * 0.45, az + dz * t + nz * 0.45, b);
    const steps = Math.max(1, Math.ceil(len / 1.2)), marks: { t: number; nb: Bld | null }[] = [];
    let prevT = Math.min(0.25, len / 2), prev = probe(prevT);
    marks.push({ t: 0, nb: prev });
    for (let s = 1; s <= steps; s++) {
      const t = s === steps ? len - Math.min(0.25, len / 2) : (s / steps) * len;
      if (t <= prevT) continue;
      const cur = probe(t);
      if (cur !== prev) { let lo = prevT, hi = t; for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; if (probe(m) === prev) lo = m; else hi = m; } marks.push({ t: hi, nb: cur }); }
      prev = cur; prevT = t;
    }
    // drop slivers
    for (let k = marks.length - 1; k > 0; k--) { const end = k + 1 < marks.length ? marks[k + 1].t : len; if (end - marks[k].t < 0.7) { marks.splice(k, 1); } }
    if (marks.length > 1 && marks[1].t < 0.7) { marks[0].nb = marks[1].nb; marks.splice(1, 1); }
    for (let k = marks.length - 1; k > 0; k--) if (marks[k].nb === marks[k - 1].nb) marks.splice(k, 1);
    for (const m of marks) { out.push(ax + dx * m.t, az + dz * m.t); nbs.push(m.nb); }
  }
  return { ring: out, nb: nbs };
}
for (const b of vis) {
  const rings = [b.outer, ...b.holes]; const nb: (Bld | null)[][] = [];
  rings.forEach((r, ri) => {
    const s = splitRing(b, r);
    if (ri === 0) b.outer = s.ring; else b.holes[ri - 1] = s.ring;
    nb.push(s.nb);
    const n = s.ring.length; let c = '';
    for (let i = 0; i < n; i += 2) {
      const ax = s.ring[i], az = s.ring[i + 1], bx = s.ring[(i + 2) % n], bz = s.ring[(i + 3) % n];
      if (s.nb[i / 2]) { c += 'P'; continue; }
      if (ri > 0) { c += 'C'; continue; }
      const len = Math.hypot(bx - ax, bz - az), nx = (bz - az) / len, nz = -(bx - ax) / len;
      let h = rayHit((ax + bx) / 2, (az + bz) / 2, nx, nz, 42, b);
      if (len > 24 && !(h?.street)) for (const f of [0.2, 0.8]) { const q = rayHit(ax + (bx - ax) * f, az + (bz - az) * f, nx, nz, 42, b); if (q && (!h || (q.street && !h.street))) h = q; }
      if (h?.street) { c += 'S'; if (h.st >= 0) b.streets.set(h.st, (b.streets.get(h.st) ?? 0) + len / (4 + h.d)); }
      else c += h ? 'Y' : 'C';
    }
    b.cls.push(c);
  });
  nbOf.set(b, nb);
}
log('walls classified');

// ───────────────────────── landuse / grounds context
interface AreaRec { k: string; ring: number[]; bb: ReturnType<typeof ringBounds>; a: number }
const landG = new Grid<AreaRec>(256), groundG = new Grid<AreaRec>(256);
for (const el of loadOsm('areas')) {
  if (el.type === 'node' || !el.tags) continue;
  const t = el.tags;
  const lu = t.landuse === 'harbour' || t.industrial === 'port' || t.landuse === 'port' ? 'port' : t.landuse;
  const gr = ['school', 'kindergarten', 'hospital', 'college', 'university', 'clinic'].includes(t.amenity) ? (t.amenity === 'clinic' ? 'hospital' : t.amenity === 'college' || t.amenity === 'university' ? 'school' : t.amenity) : null;
  if (!gr && !(lu && ['industrial', 'port', 'railway', 'retail', 'commercial', 'residential', 'garages', 'allotments', 'construction', 'cemetery', 'military'].includes(lu))) continue;
  for (const p of toPolygons(el)) { const rec = { k: gr ?? lu!, ring: p.outer, bb: ringBounds(p.outer), a: Math.abs(ringArea(p.outer)) }; (gr ? groundG : landG).add(rec, rec.bb.minX, rec.bb.minZ, rec.bb.maxX, rec.bb.maxZ); }
}
const areaAt = (g: Grid<AreaRec>, x: number, z: number) => { let r: AreaRec | null = null; for (const a of g.at(x, z)) if ((!r || a.a < r.a) && x >= a.bb.minX && x <= a.bb.maxX && z >= a.bb.minZ && z <= a.bb.maxZ && pointInRing(x, z, a.ring)) r = a; return r?.k ?? ''; };

// ───────────────────────── features
const districts = loadDistricts();
const tagL = new Map<Bld, number>();
for (const b of vis) { const l = parseLevels(b.t['building:levels']); if (l) tagL.set(b, l); }
// density of single-family houses decides "private" when the gazetteer is silent
const houseG = new Grid<Bld>(128); for (const b of all) if (['house', 'detached'].includes(b.t.building)) houseG.add(b, b.x, b.z, b.x, b.z);
function kindAt(b: Bld): Kind {
  const o = inOldCity(b.x, b.z);
  const k = districts.at(b.x, b.z);
  if (k !== 'none') return k;
  if (o) return o as Kind;
  if (houseG.near(b.x, b.z, 130).size > 14) return 'private';
  return 'none';
}
const levG = new Grid<Bld>(64); for (const b of tagL.keys()) levG.add(b, b.x, b.z, b.x, b.z);
const smallG = new Grid<Bld>(32); for (const b of vis) if (b.area < 48) smallG.add(b, b.x, b.z, b.x, b.z);
const kindN: Record<string, number> = {}, famN: Record<string, number> = {}, famL: Record<string, Record<number, number>> = {};
const order = vis.slice().sort((a, b) => Number(!!a.owner) - Number(!!b.owner));
for (const b of order) {
  const o = b.owner; const A = b.area;
  const bx = obb(b.outer, Math.abs(ringArea(b.outer)));
  let per = 0, party = 0; const n = b.outer.length;
  for (let i = 0; i < n; i += 2) { const l = Math.hypot(b.outer[(i + 2) % n] - b.outer[i], b.outer[(i + 3) % n] - b.outer[i + 1]); per += l; if (b.cls[0][i / 2] === 'P') party += l; }
  let nbLevels: number | null = null;
  if (!tagL.has(b)) {
    let sw = 0, s = 0; const big = A > 250;
    for (const q of levG.near(b.x, b.z, 160)) {
      const d = Math.hypot(q.x - b.x, q.z - b.z); if (d > 190) continue;
      const sim = Math.min(q.area, A) / Math.max(q.area, A); if (big && sim < 0.3) continue;
      const w = (sim * sim) / (15 + d); sw += w; s += w * tagL.get(q)!;
    }
    if (sw > 0.01) nbLevels = s / sw;
  }
  let nbSmall = 0; if (A < 48) for (const q of smallG.near(b.x, b.z, 16)) if (q !== b && Math.hypot(q.x - b.x, q.z - b.z) < 18 && Math.min(q.area, A) / Math.max(q.area, A) > 0.6) nbSmall++;
  const t = o ? { ...pickOwner(o.t), ...b.t, building: b.t['building:part'] !== 'yes' ? b.t['building:part'] : o.t.building } as Tags : b.t;
  const pr = 4 * Math.PI * Math.abs(ringArea(b.outer)) / (per * per);
  const f: Feat = { id: b.id, key: b.key, t, x: b.x, z: b.z, area: o ? Math.max(A, o.area) : A, L: bx.L, W: bx.W, fill: bx.fill, nv: n / 2, round: pr > 0.93 && n >= 16, kind: kindAt(b), land: areaAt(landG, b.x, b.z), ground: areaAt(groundG, b.x, b.z), party: party / per, street: b.cls[0].includes('S'), nbLevels, nbSmall, tagLevels: tagL.get(b) ?? (o ? tagL.get(o) ?? parseLevels(o.t['building:levels']) : null), tagHeight: parseLength(b.t.height) ?? null };
  b.feat = f;
  const rid = o ? o.id : b.id;
  b.look = classify(f, (k) => rand01(rid, k, 7));
  if (o && !b.t['roof:shape']) { if (A < o.area * 0.5 || b.t.height) { /* small parts of complex buildings */ if (b.look.roof !== 'flat' && !['historic', 'moldavanka', 'stalinka', 'private_house', 'church'].includes(b.look.fam)) { b.look.roof = 'flat'; b.look.roofH = 0; } } }
  const ml = Number(b.t['building:min_level']); const mh = parseLength(b.t.min_height);
  b.minH = mh ?? (ml > 0 ? (b.look.H * ml) / Math.max(1, b.look.levels) : 0);
  if (b.minH >= b.look.H - 0.3) b.minH = Math.max(0, b.look.H - 1.2);
  // a part standing on a kept outline starts at the outline's roof
  if (o && !o.hidden && o.look && b.minH < o.look.H && b.look.H > o.look.H + 0.4) b.minH = o.look.H - 0.05;
  else if (o && !o.hidden && o.look && b.look.H <= o.look.H + 0.4) b.hidden = true;
  if (!o) { kindN[f.kind] = (kindN[f.kind] ?? 0) + 1; }
  famN[b.look.fam] = (famN[b.look.fam] ?? 0) + 1; (famL[b.look.fam] ??= {})[b.look.levels] = (famL[b.look.fam][b.look.levels] ?? 0) + 1;
}
function pickOwner(t: Tags): Tags { const o: Tags = {}; for (const k of ['amenity', 'shop', 'tourism', 'religion', 'man_made', 'building:colour', 'roof:colour', 'start_date']) if (t[k]) o[k] = t[k]; return o; }
// volumes that overlap and share a wall plane would flicker against each other: the lower one steps back 7 cm
{ let n = 0; const done = new Set<Bld>(); const ed = (b: Bld) => { const r = b.outer, o: number[][] = []; for (let i = 0; i < r.length; i += 2) { const bx = r[(i + 2) % r.length], bz = r[(i + 3) % r.length], l = Math.hypot(bx - r[i], bz - r[i + 1]); if (l > 0.5) o.push([r[i], r[i + 1], (bx - r[i]) / l, (bz - r[i + 1]) / l, l]); } return o; };
  for (const a of vis) if (!a.hidden) for (const b of grid.near(a.x, a.z, Math.max(a.bb.maxX - a.bb.minX, a.bb.maxZ - a.bb.minZ) / 2 + 4)) { if (b === a || b.hidden || !b.look || b.bb.minX > a.bb.maxX || b.bb.maxX < a.bb.minX || b.bb.minZ > a.bb.maxZ || b.bb.maxZ < a.bb.minZ) continue; if (Math.min(a.look!.H, b.look.H) - Math.max(a.minH, b.minH) < 0.5) continue; const lo = a.look!.H < b.look.H || (a.look!.H === b.look.H && a.area > b.area) ? a : b; if (done.has(lo) || done.has(lo === a ? b : a)) continue;
    const B = ed(b); let hit = false; for (const p of ed(a)) for (const q of B) { if (p[2] * q[2] + p[3] * q[3] < 0.999 || Math.abs((q[0] - p[0]) * p[3] - (q[1] - p[1]) * p[2]) > 0.06) continue; const t = (q[0] - p[0]) * p[2] + (q[1] - p[1]) * p[3]; if (Math.min(p[4], t + q[4]) - Math.max(0, t) > 0.5) hit = true; }
    if (!hit) continue; done.add(lo); n++; const r = lo.outer, m = r.length, w = r.slice(); for (let i = 0; i < m; i += 2) { const px = r[(i + m - 2) % m], pz = r[(i + m - 1) % m], qx = r[(i + 2) % m], qz = r[(i + 3) % m]; const l0 = Math.hypot(r[i] - px, r[i + 1] - pz) || 1, l1 = Math.hypot(qx - r[i], qz - r[i + 1]) || 1; const nx = -(r[i + 1] - pz) / l0 - (qz - r[i + 1]) / l1, nz = (r[i] - px) / l0 + (qx - r[i]) / l1, k = nx * nx + nz * nz; const s = 0.14 / Math.max(k, 0.6); w[i] = r[i] + nx * s; w[i + 1] = r[i + 1] + nz * s; } lo.outer = w; }
  log('coplanar volumes stepped back', n); }
// ── houses under a viaduct end below its deck
{ const T = loadTerrain(); let nLow = 0; const lows: string[] = []; const clear = new Map<Bld, number>(), under = new Map<Bld, number>();
  if (fs.existsSync('public/data/roads/decks.json')) for (const d of JSON.parse(fs.readFileSync('public/data/roads/decks.json', 'utf8')).decks) { const p = d.pts as number[], w = d.width / 2 + 0.3;
    for (let i = 2; i < p.length; i += 2) { const y0 = d.ys[i / 2 - 1], y1 = d.ys[i / 2]; if (y0 == null || y1 == null) continue; const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], l = Math.hypot(dx, dz) || 1, n = Math.ceil(l); for (let q = 0; q < n; q++) for (let o = -w; o <= w; o += 0.9) { const x = p[i - 2] + (dx * q) / n - (dz / l) * o, z = p[i - 1] + (dz * q) / n + (dx / l) * o; for (const b of grid.at(x, z)) if (!b.hidden && b.look && x >= b.bb.minX && x <= b.bb.maxX && z >= b.bb.minZ && z <= b.bb.maxZ && inPoly(x, z, b.outer, b.holes)) { const c = y0 + ((y1 - y0) * q) / n - T.heightAt(b.outer[0], b.outer[1]); clear.set(b, Math.min(clear.get(b) ?? Infinity, c)); under.set(b, (under.get(b) ?? 0) + 0.9); } } } }
  for (const [b, c] of clear) { const L = b.look!, max = c - 1.3; if (c < 4.2 || under.get(b)! < Math.min(12, b.area * 0.08) || L.H + L.roofH <= max) continue; L.roof = 'flat'; L.roofH = 0; L.H = Math.max(2.7, max); while (L.levels > 1 && L.H / L.levels < 2.7) L.levels--; nLow++; lows.push(b.key); } log('lowered under bridge decks', nLow, lows.join(' ')); }
// terraced garage rows share a height; rows of touching garages must not get random roofs
log('classified', famN); log('district kinds', kindN);
for (const f of Object.keys(famL)) console.log('   ', f.padEnd(14), Object.entries(famL[f]).sort((a, b) => b[1] - a[1]).slice(0, 8).map((x) => x.join('st:')).join(' '));
for (const b of vis) {
  if (b.hidden) continue; const nb = nbOf.get(b)!;
  b.nh = nb.map((l) => { const m = new Map<number, number>(); l.forEach((q, i) => { if (q && !q.hidden) m.set(i, q.minH > 1 ? 0 : q.look!.H); }); return m; });
}

// ───────────────────────── nodes: entrances, shops, addresses
const nodeBld = new Map<number, Bld>();
for (const b of all) if (b.nodes && !b.part) for (const n of b.nodes) if (!nodeBld.has(n) || nodeBld.get(n)!.twin) nodeBld.set(n, b.twin ?? b);
const wallDist = (b: Bld, x: number, z: number) => { let d = Infinity; const r = b.outer, n = r.length; for (let i = 0; i < n; i += 2) d = Math.min(d, distToSegSq(x, z, r[i], r[i + 1], r[(i + 2) % n], r[(i + 3) % n]).d2); return Math.sqrt(d); };
function hostOf(x: number, z: number, maxD: number): Bld | null {
  let best: Bld | null = null, bd = maxD;
  for (const b of grid.near(x, z, maxD)) { if (b.twin || b.part || ['roof', 'tank', 'chimney'].includes(b.look?.fam ?? '')) continue; if (inPoly(x, z, b.outer, b.holes)) return b; const d = wallDist(b, x, z); if (d < bd) { bd = d; best = b; } }
  return best;
}
const SHOPK = (t: Tags): string | null => {
  if (t.shop && t.shop !== 'vacant') return t.shop;
  const a = t.amenity; if (a && ['cafe', 'pharmacy', 'restaurant', 'post_office', 'bank', 'fast_food', 'bureau_de_change', 'dentist', 'doctors', 'bar', 'pub', 'clinic', 'library', 'veterinary', 'nightclub', 'theatre', 'cinema', 'police', 'ice_cream', 'arts_centre', 'internet_cafe', 'casino', 'driving_school', 'language_school', 'post_depot', 'money_transfer'].includes(a)) return a;
  if (t.tourism && ['hotel', 'hostel', 'museum', 'gallery', 'guest_house'].includes(t.tourism)) return t.tourism;
  if (t.office && t.office !== 'yes') return 'office:' + t.office; if (t.craft) return 'craft'; if (t.healthcare) return 'healthcare';
  return null;
};
const nodesAll = loadOsm('nodes') as OsmNode[];
learn([...nodesAll.map((n) => n.tags), ...all.map((b) => b.t)].filter((t) => t && t.name && SHOPK(t)).map((t) => t!.name)); let nBrand = 0;
let nEnt = 0, nShop = 0, nShopLost = 0; const addrPts: { x: number; z: number; st: number; h: string }[] = [];
for (const nd of nodesAll) {
  const t = nd.tags; if (!t) continue;
  const g = project([nd])!; const x = g[0], z = g[1];
  if (t.entrance && t.entrance !== 'no') {
    const b = nodeBld.get(nd.id) ?? hostOf(x, z, 2);
    if (b) { b.ent.push({ x, z, k: ({ staircase: 's', main: 'm', garage: 'g', shop: 'h', service: 'v', home: 'y', yes: 'y' } as any)[t.entrance] ?? 'y', r: t.ref || t['addr:flats'] }); nEnt++; }
  }
  const k = SHOPK(t);
  if (k) {
    const n0 = t['name:uk'] || t.name || '', n = signName(t, n0, k, 'n' + nd.id); if (n !== n0) nBrand++; const b = hostOf(x, z, 9);
    if (b) { b.shops.push({ x, z, n, k }); nShop++; } else nShopLost++;
  }
  if (t['addr:housenumber'] && t['addr:street']) addrPts.push({ x, z, st: street(t['addr:street']), h: t['addr:housenumber'] });
}
log(`brand names replaced ${nBrand}`); log(`entrances ${nEnt}, shops attached ${nShop}, free-standing ${nShopLost}`);
for (const p of passages) {
  const mid = p.pts.length / 2 % 2 ? [p.pts[p.pts.length / 2 - 1], p.pts[p.pts.length / 2]] : [(p.pts[0] + p.pts[p.pts.length - 2]) / 2, (p.pts[1] + p.pts[p.pts.length - 1]) / 2];
  const c = new Set<Bld>();
  for (let i = 2; i < p.pts.length; i += 2) for (let f = 0; f <= 1; f += 0.1) for (const b of grid.at(p.pts[i - 2] + (p.pts[i] - p.pts[i - 2]) * f, p.pts[i - 1] + (p.pts[i + 1] - p.pts[i - 1]) * f)) c.add(b);
  void mid;
  for (const b of c) if (!b.hidden && b.minH < 1) b.passRaw.push(p);
}
/** where does a polyline enter and leave a ring? */
function crossings(b: Bld, pts: number[]) {
  const hits: { s: number; ring: number; e: number; x: number; z: number }[] = []; let base = 0;
  // extend both ends a little: passages often stop exactly on the wall
  const q = pts.slice(); const ext = (i: number, j: number) => { const l = Math.hypot(q[i] - q[j], q[i + 1] - q[j + 1]) || 1; q[i] += ((q[i] - q[j]) / l) * 1.6; q[i + 1] += ((q[i + 1] - q[j + 1]) / l) * 1.6; };
  ext(0, 2); ext(q.length - 2, q.length - 4);
  for (let i = 2; i < q.length; i += 2) {
    const ox = q[i - 2], oz = q[i - 1], dx = q[i] - ox, dz = q[i + 1] - oz, l = Math.hypot(dx, dz);
    [b.outer, ...b.holes].forEach((r, ri) => { for (let e = 0; e < r.length; e += 2) {
      const ax = r[e], az = r[e + 1], ex = r[(e + 2) % r.length] - ax, ez = r[(e + 3) % r.length] - az, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-6) continue;
      const u = ((ax - ox) * ez - (az - oz) * ex) / den, v = ((ax - ox) * dz - (az - oz) * dx) / den;
      if (u >= 0 && u < 1 && v >= 0 && v < 1) hits.push({ s: base + u * l, ring: ri, e: e / 2, x: ox + dx * u, z: oz + dz * u });
    } });
    base += l;
  }
  return hits.sort((a, b) => a.s - b.s);
}
let nPass = 0, nSkip = 0;
for (const b of vis) if (b.passRaw.length && !b.hidden) for (const p of b.passRaw) {
  const h = crossings(b, p.pts);
  for (let i = 0; i + 1 < h.length; i++) {
    const a = h[i], c = h[i + 1]; const mx = (a.x + c.x) / 2, mz = (a.z + c.z) / 2, d = Math.hypot(a.x - c.x, a.z - c.z);
    if (d < 1.5 || d > 70 || !inPoly(mx, mz, b.outer, b.holes)) continue;
    // the opening must fit between the corners of both walls: mapped lines often hit a corner
    const wall = (q: typeof a) => { const r = [b.outer, ...b.holes][q.ring], k = q.e * 2; const x = r[k], z = r[k + 1], dx = r[(k + 2) % r.length] - x, dz = r[(k + 3) % r.length] - z, l = Math.hypot(dx, dz); return { x, z, ux: dx / l, uz: dz / l, l }; };
    const wa = wall(a), wc = wall(c); const w = Math.min(p.w, wa.l - 0.24, wc.l - 0.24); if (w < 1.3) { nSkip++; continue; }
    const fit = (q: typeof a, f: ReturnType<typeof wall>) => { const t = Math.max(w / 2 + 0.12, Math.min(f.l - w / 2 - 0.12, (q.x - f.x) * f.ux + (q.z - f.z) * f.uz)); return [f.x + f.ux * t, f.z + f.uz * t]; };
    (b.pass ??= []).push({ p: [...fit(a, wa), ...fit(c, wc)] as any, e: [a.ring * 1000 + a.e, c.ring * 1000 + c.e], w }); nPass++; i++;
  }
}
log('passages cut', nPass, 'too narrow', nSkip);

// ───────────────────────── addresses
const nearSt = (x: number, z: number, r: number) => { let d = r * r, s = -1; for (const g of segs.near(x, z, r)) if (g.st >= 0 && g.street) { const q = distToSegSq(x, z, g.ax, g.az, g.bx, g.bz); if (q.d2 < d) { d = q.d2; s = g.st; } } return s; };
for (const b of all) {
  const s = b.t['addr:street'];
  if (s) b.addrSt = street(s);
  else if (b.t['addr:housenumber']) { const f = [...b.streets].sort((a, c) => c[1] - a[1])[0]; b.addrSt = f ? f[0] : nearSt(b.x, b.z, 90); if (b.addrSt < 0) b.addrSt = undefined; }
}
const items: any[] = [], namesOut: any[] = [];
const nameOf = (b: Bld) => { const n = b.t['name:uk'] || b.t.name; return n && signName(b.t, n, SHOPK(b.t) ?? b.t.amenity ?? 'office:company', b.key); };
const r1 = (v: number) => Math.round(v * 10) / 10;
for (const b of all) if (!b.part && !b.cutOf) {
  if (b.t['addr:housenumber']) items.push([r1(b.x), r1(b.z), b.addrSt ?? -1, b.t['addr:housenumber'], b.key]);
  const nm = nameOf(b); if (nm) namesOut.push([r1(b.x), r1(b.z), nm, b.key, b.t.shop || b.t.amenity || b.t.tourism || b.t.building]);
}
for (const p of addrPts) items.push([r1(p.x), r1(p.z), p.st, p.h, '']);

// ───────────────────────── emit tiles
fs.rmSync(OUT + '.tmp', { recursive: true, force: true }); fs.mkdirSync(OUT + '.tmp/t', { recursive: true }); fs.mkdirSync(OUT + '.tmp/far', { recursive: true });
const tiles = new Map<string, TileFile>(), far = new Map<string, Bld[]>();
const project1 = (b: Bld, x: number, z: number, prefer: string): { e: number; t: number; d: number } => {
  const r = b.outer, n = r.length; let best = { e: 0, t: 0, d: Infinity }, bs = Infinity;
  for (let i = 0; i < n; i += 2) {
    const len = Math.hypot(r[(i + 2) % n] - r[i], r[(i + 3) % n] - r[i + 1]); const c = b.cls[0][i / 2]; if (c === 'P' || len < 1.6) continue;
    const q = distToSegSq(x, z, r[i], r[i + 1], r[(i + 2) % n], r[(i + 3) % n]); const d = Math.sqrt(q.d2);
    const pen = prefer.includes(c) ? 0 : 9; if (d + pen < bs) { bs = d + pen; best = { e: i / 2, t: q.t * len, d }; }
  }
  return best;
};
// ── hints for the generators
const pitches: { x: number; z: number }[] = []; { for (const el of loadOsm('areas')) if (el.type !== 'node' && (el.tags?.leisure === 'pitch' || el.tags?.leisure === 'track')) for (const p of toPolygons(el)) pitches.push(ringCentroid(p.outer)); }
/** wall of a stand that looks at the nearest pitch: a long one */
function pitchEdge(b: Bld): number { const p = pitches.map((q) => ({ q, d: Math.hypot(q.x - b.x, q.z - b.z) })).sort((a, c) => a.d - c.d)[0]; const r = b.outer, n = r.length; let best = 0, bs = -Infinity; for (let i = 0; i < n; i += 2) { const dx = r[(i + 2) % n] - r[i], dz = r[(i + 3) % n] - r[i + 1], l = Math.hypot(dx, dz) || 1; const mx = p && p.d < 150 ? p.q.x - b.x : 0, mz = p && p.d < 150 ? p.q.z - b.z : 0, m = Math.hypot(mx, mz) || 1; const s = l * (0.15 + Math.max(0, (dz / l) * (mx / m) - (dx / l) * (mz / m))); if (s > bs) { bs = s; best = i / 2; } } return best; }
const cloisters: { x: number; z: number }[] = all.filter((b) => /монастир|monaster|дзвіниц|лавра/i.test([b.t.name, b.t['name:en'], b.t.amenity].join(' '))).map((b) => ({ x: b.x, z: b.z }));
const nearMonastery = (b: Bld) => cloisters.some((c) => Math.hypot(c.x - b.x, c.z - b.z) < 160);
let nOut = 0;
for (const b of vis) {
  if (b.hidden) continue;
  const o = b.owner; const L = b.look!; const src = o ?? b;
  const tx = Math.floor(b.x / TILE), tz = Math.floor(b.z / TILE), ox = tx * TILE, oz = tz * TILE;
  const cm = (r: number[]) => r.map((v, i) => Math.round((v - (i & 1 ? oz : ox)) * 100));
  const rec: TileBuilding = { i: b.key, f: FAM[L.fam], r: cm(b.outer), c: b.cls[0], L: L.levels, H: Math.round(L.H * 10), s: ROOFS.indexOf(L.roof), R: Math.round(L.roofH * 10), d: KINDS.indexOf(b.feat!.kind) };
  if (o) rec.o = o.key; else if (b.cutOf) rec.o = b.cutOf;
  const g = L.fam === 'grandstand' ? pitchEdge(b) : hintOf(src.t, L.fam); if (g) rec.g = g; if (L.fam === 'church' && nearMonastery(b)) rec.wc ??= '#F4F0E6';
  if (b.holes.length) { rec.h = b.holes.map(cm); rec.hc = b.cls.slice(1); }
  if (b.nh[0].size) rec.n = Object.fromEntries([...b.nh[0]].map(([k, v]) => [k, Math.round(v * 10)]));
  if (b.minH > 0.05) rec.m = Math.round(b.minH * 10);
  const wc = b.t['building:colour'] || o?.t['building:colour'], rc = b.t['roof:colour'] || o?.t['roof:colour'];
  if (wc) rec.wc = wc; if (rc) rec.rc = rc;
  if (src.t['addr:housenumber']) rec.a = src.t['addr:housenumber'];
  if (src.addrSt !== undefined && src.addrSt >= 0) rec.st = src.addrSt;
  const fs0 = [...b.streets].sort((a, c) => c[1] - a[1])[0]; if (fs0) rec.fs = fs0[0];
  const nm = nameOf(src); if (nm) rec.nm = nm;
  const tg = src.t.shop || src.t.amenity || src.t.tourism || (['yes', 'apartments', 'house', 'residential', 'garage', 'garages', 'roof'].includes(src.t.building) ? '' : src.t.building); if (tg) rec.t = tg;
  const y = /(\d{4})/.exec(src.t.start_date ?? ''); if (y) rec.y = Number(y[1]);
  // entrances and shops go to the volume that owns the nearest wall
  const near = (p: { x: number; z: number }) => !o || (o.parts ?? []).filter((q) => !q.hidden && q.minH < 1).every((q) => q === b || wallDist(q, p.x, p.z) >= wallDist(b, p.x, p.z) - (q.id > b.id ? 0 : 1e-4));
  const ground = b.minH < 1;
  if (ground && src.ent.length) { const E: TileEntrance[] = []; for (const e of src.ent) if (near(e)) { const q = project1(b, e.x, e.z, 'SYC'); if (q.d < 3) E.push({ e: q.e, t: r1(q.t), k: e.k, ...(e.r ? { r: e.r } : {}) }); } if (E.length) rec.E = E; }
  if (ground && src.shops.length) { const B: TileShop[] = []; for (const s of src.shops) if (near(s)) { const q = project1(b, s.x, s.z, 'S'); if (isFinite(q.d)) B.push({ e: q.e, t: r1(q.t), n: s.n, k: s.k }); } if (B.length) rec.B = B; }
  if (ground) { // building itself is a named shop / café
    const k = SHOPK(src.t); if (k && nm && !(rec.B ?? []).some((s) => s.n === nm)) { let e = 0, bl = 0; const r = b.outer, n = r.length; for (let i = 0; i < n; i += 2) { const l = Math.hypot(r[(i + 2) % n] - r[i], r[(i + 3) % n] - r[i + 1]) * ({ S: 3, Y: 1.5, C: 1, P: 0 } as any)[b.cls[0][i / 2]]; if (l > bl) { bl = l; e = i / 2; } } if (bl > 0 && (!o || near({ x: b.x, z: b.z }))) (rec.B ??= []).unshift({ e, t: r1(Math.hypot(r[(e * 2 + 2) % n] - r[e * 2], r[(e * 2 + 3) % n] - r[e * 2 + 1]) / 2), n: nm, k }); }
  }
  if (b.pass) rec.P = b.pass.map((p) => ({ p: cm(p.p as any) as any, e: p.e, w: Math.floor(p.w * 20) / 20 }));
  const key = tx + '_' + tz; let tf = tiles.get(key); if (!tf) tiles.set(key, (tf = { v: 1, tx, tz, b: [] })); tf.b.push(rec); nOut++;
  const fk = Math.floor(b.x / FAR_TILE) + '_' + Math.floor(b.z / FAR_TILE); let fl = far.get(fk); if (!fl) far.set(fk, (fl = [])); fl.push(b);
}
// arch mouths in front of a neighbour's wall: that neighbour must keep its pipes, stairs and boxes off them
{ const G = new Map<string, { r: TileBuilding; ox: number; oz: number }[]>(); const C = 16; const put = (x: number, z: number, v: any) => { const k = Math.floor(x / C) + '_' + Math.floor(z / C), l = G.get(k); if (!l) G.set(k, [v]); else if (!l.includes(v)) l.push(v); };
  const M: { key: string; ax: number; az: number; ux: number; uz: number; w: number }[] = [];
  for (const [k, tf] of tiles) { const [tx, tz] = k.split('_').map(Number), ox = tx * TILE, oz = tz * TILE; for (const r of tf.b) { const v = { r, ox, oz }; const n = r.r.length; for (let i = 0; i < n; i += 2) { const ax = r.r[i] / 100 + ox, az = r.r[i + 1] / 100 + oz, bx = r.r[(i + 2) % n] / 100 + ox, bz = r.r[(i + 3) % n] / 100 + oz, m = Math.ceil(Math.hypot(bx - ax, bz - az) / 4) || 1; for (let q = 0; q <= m; q++) put(ax + ((bx - ax) * q) / m, az + ((bz - az) * q) / m, v); }
    for (const p of r.P ?? []) p.e.forEach((code, e) => { const ring = code >= 1000 ? r.h![Math.floor(code / 1000) - 1] : r.r, i = (code % 1000) * 2, m = ring.length; const ax = ring[i] / 100 + ox, az = ring[i + 1] / 100 + oz, bx = ring[(i + 2) % m] / 100 + ox, bz = ring[(i + 3) % m] / 100 + oz, l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l; const hw = Math.min(p.w / 2, l / 2 - 0.1), t = Math.max(hw + 0.08, Math.min(l - hw - 0.08, (p.p[e * 2] / 100 + ox - ax) * ux + (p.p[e * 2 + 1] / 100 + oz - az) * uz)); M.push({ key: r.i, ax: ax + ux * (t - hw), az: az + uz * (t - hw), ux, uz, w: hw * 2 }); }); } }
  let nq = 0; for (const m of M) { const mx = m.ax + (m.ux * m.w) / 2, mz = m.az + (m.uz * m.w) / 2, seen = new Set<TileBuilding>(); const nx = m.uz, nz = -m.ux;
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const v of G.get(Math.floor(mx / C) + a + '_' + (Math.floor(mz / C) + c)) ?? []) { if (v.r.i === m.key || seen.has(v.r)) continue; seen.add(v.r); const n = v.r.r.length; let hit = false;
      for (let i = 0; i < n && !hit; i += 2) { const ax = v.r.r[i] / 100 + v.ox, az = v.r.r[i + 1] / 100 + v.oz, bx = v.r.r[(i + 2) % n] / 100 + v.ox, bz = v.r.r[(i + 3) % n] / 100 + v.oz, s = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4) || 1; for (let q = 0; q <= s && !hit; q++) { const dx = ax + ((bx - ax) * q) / s - m.ax, dz = az + ((bz - az) * q) / s - m.az, d = dx * nx + dz * nz, u = dx * m.ux + dz * m.uz; hit = d > -2.4 && d < 4.8 && u > -2.4 && u < m.w + 2.4; } }
      if (hit) { const R = (x: number, o: number) => Math.round((x - o) * 100); (v.r.Q ??= []).push([R(m.ax, v.ox), R(m.az, v.oz), R(m.ax + m.ux * m.w, v.ox), R(m.az + m.uz * m.w, v.oz)]); nq++; } } }
  log(`arch mouths beside neighbours ${nq}`); }
// walls and galleries of neighbours in front of a gallery wall (inner yard corners): the outside stair must miss them
{ interface W { r: TileBuilding; a: number[]; gal: boolean; nx: number; nz: number; l: number } const G = new Grid<W>(16), own: W[] = [];
  const wallsOf = (r: TileBuilding, ox: number, oz: number): W[] => { const b = makeBldg(r, ox, oz, new Float32Array(2000), 0, KINDS); const old = b.fam === 'historic' || b.fam === 'moldavanka'; const P = old ? planOf(b, styleOf(b), ox, oz) : null; return b.walls.filter((w) => w.f.len > 0.05).map((w) => { const f = w.f, i = b.walls.indexOf(w); return { r, a: [f.X(f.len, 0), f.Z(f.len, 0), f.X(0, 0), f.Z(0, 0)], gal: !!P?.gal[i], nx: f.nx, nz: f.nz, l: f.len }; }); };
  for (const [k, tf] of tiles) { const [tx, tz] = k.split('_').map(Number); for (const r of tf.b) { if (r.m && r.m > 25) continue; for (const w of wallsOf(r, tx * TILE, tz * TILE)) { const [ax, az, bx, bz] = w.a; G.add(w, Math.min(ax, bx) - 1.5, Math.min(az, bz) - 1.5, Math.max(ax, bx) + 1.5, Math.max(az, bz) + 1.5); if (w.gal) { own.push(w); } } } }
  const org = new Map<TileBuilding, [number, number]>(); for (const [k, tf] of tiles) { const [tx, tz] = k.split('_').map(Number); for (const r of tf.b) org.set(r, [tx * TILE, tz * TILE]); }
  let nj = 0; for (const w of own) { const [ax, az, bx, bz] = w.a, ux = (bx - ax) / w.l, uz = (bz - az) / w.l, seen = new Set<W>(); const [ox, oz] = org.get(w.r)!;
    for (let t = 0; t <= w.l; t += Math.min(4, w.l || 1)) for (const q of G.near(ax + ux * t, az + uz * t, 4)) { if (q.r === w.r || seen.has(q)) continue; seen.add(q); let hit = false; const n = Math.max(1, Math.ceil(q.l / 0.3)); for (let i = 0; i <= n && !hit; i++) for (const d of q.gal ? [0, 0.7, 1.4] : [0]) { const x = q.a[0] + ((q.a[2] - q.a[0]) * i) / n + q.nx * d - ax, z = q.a[1] + ((q.a[3] - q.a[1]) * i) / n + q.nz * d - az, u = x * ux + z * uz, o = x * w.nx + z * w.nz; if (o > 0.1 && o < 2.5 && u > -0.1 && u < w.l + 0.1) hit = true; }
      if (!hit) continue; const R = (v: number, o: number) => Math.round((v - o) * 100); const e: [number, number, number, number, number] = [R(q.a[0], ox), R(q.a[1], oz), R(q.a[2], ox), R(q.a[3], oz), q.gal ? 135 : 0]; if (!(w.r.J ??= []).some((v) => v.join() === e.join())) { w.r.J!.push(e); nj++; } } }
  log(`gallery walls ${own.length}, neighbour walls and galleries beside them ${nj}`); }
let bytes = 0;
for (const [k, tf] of tiles) { const s = JSON.stringify(tf); bytes += s.length; fs.writeFileSync(`${OUT}.tmp/t/${k}.json`, s); }
let fbytes = 0;
for (const [k, list0] of far) {
  const [tx, tz] = k.split('_').map(Number); const cx = (tx + 0.5) * FAR_TILE, cz = (tz + 0.5) * FAR_TILE;
  const list = list0.filter((b) => b.area >= 28 || b.look!.H > 5);
  const rings = list.map((b) => b.outer); const nc = rings.reduce((s, r) => s + r.length / 2, 0), n = list.length;
  const size = 16 + n * 4 + (n + 1) * 4 + nc * 4 + ((nc + 3) & ~3) + n * 8; const buf = new ArrayBuffer(size), dv = new DataView(buf); let o = 0;
  for (const v of [FAR_MAGIC, n, nc, 0]) { dv.setUint32(o, v, true); o += 4; }
  for (const b of list) { dv.setUint32(o, idKey(b.key), true); o += 4; }
  let s = 0; for (const r of rings) { dv.setUint32(o, s, true); o += 4; s += r.length / 2; } dv.setUint32(o, s, true); o += 4;
  for (const r of rings) for (let i = 0; i < r.length; i++) { dv.setInt16(o, Math.max(-32767, Math.min(32767, Math.round((r[i] - (i & 1 ? cz : cx)) * 16))), true); o += 2; }
  const c0 = o; list.forEach((b) => { for (let i = 0; i < b.cls[0].length; i++) { const c = b.cls[0][i]; dv.setUint8(o++, c === 'S' ? 0 : c === 'Y' ? 1 : c === 'C' ? 2 : (b.nh[0].get(i) ?? 0) >= b.look!.H - 0.4 ? 3 : 4); } }); o = c0 + ((nc + 3) & ~3);
  for (const b of list) { const L = b.look!, H = Math.round(L.H * 10); for (const v of [FAM[L.fam], ROOFS.indexOf(L.roof), Math.min(255, L.levels), Math.min(255, Math.round(L.roofH * 5)), H & 255, H >> 8, Math.min(255, Math.round(b.minH * 2)), KINDS.indexOf(b.feat!.kind)]) dv.setUint8(o++, v); }
  fs.writeFileSync(`${OUT}.tmp/far/${k}.bin`, Buffer.from(buf)); fbytes += size;
}
writeJson(`${OUT}.tmp/addresses.json`, { streets, items, names: namesOut });
const apr = aprons([...tiles.values()], KINDS);
writeJson(`${OUT}.tmp/index.json`, { aprons: [...apr.keys()], version: Math.floor(T0 / 1000), tile: TILE, farTile: FAR_TILE, families: FAMILIES, roofs: ROOFS, districtKinds: KINDS, streets, tiles: [...tiles.keys()], far: [...far.keys()], count: nOut });
// Other agents read this folder while we write: every file is renamed into place on its own (index last), unchanged files are left alone.
const changed: string[] = []; let nNew = 0; const place = (rel: string) => { const a = `${OUT}.tmp/${rel}`, z = `${OUT}/${rel}`; if (fs.existsSync(z) && fs.readFileSync(a).equals(fs.readFileSync(z))) return; fs.renameSync(a, z); nNew++; changed.push(rel); };
for (const d of ['t', 'far']) { fs.mkdirSync(`${OUT}/${d}`, { recursive: true }); for (const f of fs.readdirSync(`${OUT}.tmp/${d}`)) place(`${d}/${f}`); }
for (const [k, v] of apr) { fs.mkdirSync(OUT + '.tmp/a', { recursive: true }); fs.writeFileSync(`${OUT}.tmp/a/${k}.json`, JSON.stringify(v)); }
if (fs.existsSync(OUT + '.tmp/a')) { fs.mkdirSync(OUT + '/a', { recursive: true }); const l = fs.readdirSync(OUT + '.tmp/a'); for (const f of l) place('a/' + f); for (const f of fs.readdirSync(OUT + '/a')) if (!l.includes(f)) fs.unlinkSync(OUT + '/a/' + f); }
place('addresses.json'); if (nNew || !fs.existsSync(OUT + '/index.json')) place('index.json'); const keep = new Set([...tiles.keys()].map((k) => `t/${k}.json`).concat([...far.keys()].map((k) => `far/${k}.bin`)));
for (const d of ['t', 'far']) for (const f of fs.readdirSync(`${OUT}/${d}`)) if (!keep.has(`${d}/${f}`)) fs.unlinkSync(`${OUT}/${d}/${f}`);
fs.rmSync(OUT + '.tmp', { recursive: true, force: true }); log(`files replaced ${nNew}`); fs.mkdirSync('data/work/buildings', { recursive: true }); fs.writeFileSync('data/work/buildings/changed.json', JSON.stringify(changed)); console.log(changed.filter((f) => f[0] !== 'a' ).join(' '));
log(`written ${nOut} volumes, ${tiles.size} tiles ${(bytes / 1e6).toFixed(1)} MB, far ${far.size} tiles ${(fbytes / 1e6).toFixed(1)} MB, addresses ${items.length}, names ${namesOut.length}`);
