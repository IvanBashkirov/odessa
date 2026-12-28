// Network model: raw OSM ways -> classified ways with true widths, sidewalks, elevations.
import RBush from 'rbush';
import { loadOsm, project, toPolygons, names, parseLength, isClosedWay, type OsmWay, type Tags, type Polygon } from '../../lib/osm.ts';
import { loadTerrain } from '../../lib/terrain.ts';
import { lonToX, latToZ, WORLD_BOUNDS } from '../../../src/shared/coords.ts';
import { pointInRing, ringBounds, polylineLength, pointAlong, distToSegSq } from '../../../src/shared/geom.ts';
import type { RoadClass, SurfaceKind, Names } from '../../../src/systems/roads/api.ts';

export type WKind = 'car' | 'foot' | 'steps' | 'rail';
export interface Way {
  id: number; kind: WKind; cls: RoadClass | 'footway' | 'path' | 'cycleway' | 'crossing' | 'steps' | 'sidewalk' | 'platform' | 'tram' | 'rail' | 'funicular' | 'disused';
  tags: Tags; nodes: number[]; pts: number[]; len: number;
  width: number; surface: SurfaceKind;
  lanesF: number; lanesB: number; oneway: boolean; speed: number;
  bridge: boolean; tunnel: boolean; passage: boolean; layer: number;
  tram: boolean; trolley: boolean; lit: boolean; restricted: boolean;
  parkL: boolean; parkR: boolean; walkL: number; walkR: number;
  /** measured facade distances (m from the centreline), 0 = open */
  facL: number; facR: number; canyon: boolean; urban: boolean;
  names: Names | null; service: string | null;
  bed?: 'street' | 'ballast' | 'grass' | 'plates';
  /** carriageway comes from a mapped area:highway polygon */
  mapped: boolean;
}
export interface AreaPoly { id: string; poly: Polygon; kind: 'carriageway' | 'island' | 'plaza' | 'foot' | 'service' | 'parking' | 'platform'; surface: SurfaceKind; tags: Tags }
export interface PNode { id: number; x: number; z: number; tags: Tags }

export interface Net {
  ways: Way[]; areas: AreaPoly[]; nodes: PNode[];
  nodeXZ: Map<number, [number, number]>;
  T: ReturnType<typeof loadTerrain>;
  /** raw-node absolute deck height, for bridge nodes */
  deckY: Map<number, number>;
  /** raw-node lift above terrain (ramps) */
  lift: Map<number, number>;
  /** nodes a railway may take its lift from (railway bridges and their ramps) */
  railSrc: Set<number>;
  buildings: Tester;
  /** parks, lawns, gardens: keep their own ground */
  greens: Tester;
}

interface Box { minX: number; minY: number; maxX: number; maxY: number }
export class Tester {
  tree = new RBush<Box & { p: Polygon; id: number }>();
  constructor(polys: { p: Polygon; id: number }[]) {
    this.tree.load(polys.map(({ p, id }) => { const b = ringBounds(p.outer); return { minX: b.minX, minY: b.minZ, maxX: b.maxX, maxY: b.maxZ, p, id }; }));
  }
  at(x: number, z: number): boolean {
    for (const q of this.tree.search({ minX: x, minY: z, maxX: x, maxY: z }))
      if (pointInRing(x, z, q.p.outer) && !q.p.holes.some((h) => pointInRing(x, z, h))) return true;
    return false;
  }
  /** distance along (dx,dz) to the first polygon edge, or max */
  cast(x: number, z: number, dx: number, dz: number, max: number): number {
    const ex = x + dx * max, ez = z + dz * max;
    let best = max;
    for (const q of this.tree.search({ minX: Math.min(x, ex), minY: Math.min(z, ez), maxX: Math.max(x, ex), maxY: Math.max(z, ez) })) {
      const r = q.p.outer;
      if (pointInRing(x, z, r)) return 0;
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const ax = r[j], az = r[j + 1], sx = r[i] - ax, sz = r[i + 1] - az;
        const den = dx * sz - dz * sx;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((ax - x) * sz - (az - z) * sx) / den, u = ((ax - x) * dz - (az - z) * dx) / den;
        if (t >= 0 && t < best && u >= 0 && u <= 1) best = t;
      }
    }
    return best;
  }
}

const CAR: Record<string, RoadClass> = {
  trunk: 'trunk', primary: 'primary', secondary: 'secondary', tertiary: 'tertiary', unclassified: 'unclassified',
  residential: 'residential', living_street: 'living_street', service: 'service', track: 'track', busway: 'service',
  trunk_link: 'link', primary_link: 'link', secondary_link: 'link', tertiary_link: 'link', road: 'unclassified',
};
const SPEED: Record<string, number> = { trunk: 70, primary: 60, secondary: 50, tertiary: 50, unclassified: 50, residential: 40, living_street: 20, service: 15, track: 20, pedestrian: 5, link: 40 };
const LANEW: Record<string, number> = { trunk: 3.6, primary: 3.5, secondary: 3.4, tertiary: 3.25, unclassified: 3.0, residential: 2.9, living_street: 2.6, link: 3.8 };

export function surfaceOf(t: Tags): SurfaceKind | null {
  const s = t.surface;
  if (!s) return null;
  if (/^(asphalt|paved|chipseal|metal)$/.test(s)) return 'asphalt';
  if (/^(sett|cobblestone|unhewn_cobblestone|cobblestone:flattened|bricks?)/.test(s)) return 'sett';
  if (/^(paving_stones|tiles|paving_stones:.*|stone)$/.test(s)) return 'tiles';
  if (/^concrete/.test(s) || s === 'wood') return 'concrete';
  if (/^(gravel|fine_gravel|pebblestone|compacted)$/.test(s)) return 'gravel';
  if (/^(ground|dirt|earth|unpaved|sand|mud|clay|woodchips)$/.test(s)) return 'dirt';
  if (/^grass/.test(s)) return 'grass';
  return 'asphalt';
}

const yes = (v?: string) => !!v && v !== 'no';
/** Historic centre: roughly inside Staroportofrankivska + Primorsky slope (world metres). */
export function inCentre(x: number, z: number) { return pointInRing(x, z, CENTRE); }
const CENTRE = [-1750, 250, -900, -850, 200, -500, 1100, 700, 1750, 1500, 1500, 2350, 400, 2500, -300, 2650, -900, 2350, -1500, 1500];

export function buildNet(log = console.log): Net {
  const T = loadTerrain();
  const raw = loadOsm('highways'), rail = loadOsm('rail'), nodesRaw = loadOsm('nodes'), areasRaw = loadOsm('areas');
  const bpolys: { p: Polygon; id: number }[] = [];
  for (const b of loadOsm('buildings')) {
    const t = b.tags ?? {};
    if (t['building:part'] && !t.building) continue;
    if (/roof|canopy|carport/.test(t.building ?? '') || Number(t.layer ?? 0) > 0 && t.building === 'roof') continue;
    if (t.location === 'underground' || Number(t.layer ?? 0) < 0) continue;
    for (const p of toPolygons(b)) bpolys.push({ p, id: b.id });
  }
  const buildings = new Tester(bpolys);
  const nodeXZ = new Map<number, [number, number]>();
  const nodes: PNode[] = [];
  for (const n of nodesRaw) if (n.type === 'node' && n.tags) nodes.push({ id: n.id, x: lonToX(n.lon), z: latToZ(n.lat), tags: n.tags });

  // ── areas
  const areas: AreaPoly[] = [];
  const pushA = (el: any, kind: AreaPoly['kind'], surface: SurfaceKind) => {
    toPolygons(el).forEach((poly, i) => areas.push({ id: (el.type === 'way' ? 'w' : 'r') + el.id + (i ? '#' + i : ''), poly, kind, surface, tags: el.tags ?? {} }));
  };
  for (const el of raw) {
    const t = el.tags ?? {};
    const ah = t['area:highway'];
    if (Number(t.layer ?? 0) < 0 || t.tunnel === 'yes') continue;
    if (ah) {
      if (ah === 'traffic_island') pushA(el, 'island', surfaceOf(t) ?? 'tiles');
      else if (/^(yes|primary|service|bus|crossing)$/.test(ah)) pushA(el, ah === 'service' ? 'service' : 'carriageway', surfaceOf(t) ?? 'asphalt');
      else if (/^(footway|pedestrian)$/.test(ah)) pushA(el, 'plaza', surfaceOf(t) ?? 'tiles');
      continue;
    }
    const closedArea = el.type === 'relation' || t.area === 'yes';
    if (!closedArea) continue;
    if (/^(pedestrian|footway|steps)$/.test(t.highway ?? '')) pushA(el, 'plaza', surfaceOf(t) ?? 'tiles');
    else if (/^(service|residential|living_street)$/.test(t.highway ?? '')) pushA(el, 'service', surfaceOf(t) ?? 'asphalt');
  }
  const gpolys: { p: Polygon; id: number }[] = [];
  for (const el of areasRaw) { const t = el.tags ?? {}; if (el.type === 'node' || t.place === 'square') continue; if (/^(park|garden|playground|pitch)$/.test(t.leisure ?? '') || /^(grass|village_green|flowerbed|forest|meadow|cemetery)$/.test(t.landuse ?? '') || /^(wood|scrub|grassland|heath|water)$/.test(t.natural ?? '')) for (const p of toPolygons(el)) gpolys.push({ p, id: el.id }); }
  const greens = new Tester(gpolys);
  for (const el of areasRaw) {
    const t = el.tags ?? {};
    if (el.type === 'node') continue;
    if (t.amenity === 'parking' && !yes(t.building) && !/underground|multi-storey/.test(t.parking ?? '')) pushA(el, 'parking', surfaceOf(t) ?? 'asphalt');
    else if (t.place === 'square' && !t.leisure && !t.landuse && !t.natural) pushA(el, 'plaza', surfaceOf(t) ?? 'tiles');
    else if (t.railway === 'platform' || t.public_transport === 'platform') pushA(el, 'platform', surfaceOf(t) ?? 'asphalt');
  }
  const mapped = new Tester(areas.filter((a) => a.kind === 'carriageway').map((a) => ({ p: a.poly, id: 0 })));

  // ── ways
  const ways: Way[] = [];
  const inWorld = (p: number[]) => { for (let i = 0; i < p.length; i += 2) if (p[i] > WORLD_BOUNDS.minX && p[i] < WORLD_BOUNDS.maxX && p[i + 1] > WORLD_BOUNDS.minZ && p[i + 1] < WORLD_BOUNDS.maxZ) return true; return false; };
  const base = (w: OsmWay, kind: WKind, cls: Way['cls']): Way | null => {
    const t = w.tags ?? {};
    const pts = project(w.geometry);
    if (pts.length < 4 || !w.nodes || w.nodes.length * 2 !== pts.length || !inWorld(pts)) return null;
    // drop consecutive duplicates
    const P = [pts[0], pts[1]], N = [w.nodes[0]];
    for (let i = 2; i < pts.length; i += 2) if (Math.hypot(pts[i] - P[P.length - 2], pts[i + 1] - P[P.length - 1]) > 0.02) { P.push(pts[i], pts[i + 1]); N.push(w.nodes[i / 2]); }
    if (N.length < 2) return null;
    N.forEach((n, i) => nodeXZ.set(n, [P[i * 2], P[i * 2 + 1]]));
    const nm = names(t);
    return {
      id: w.id, kind, cls, tags: t, nodes: N, pts: P, len: polylineLength(P), width: 0, surface: surfaceOf(t) ?? 'asphalt',
      lanesF: 0, lanesB: 0, oneway: false, speed: 0,
      bridge: yes(t.bridge), tunnel: yes(t.tunnel) && t.tunnel !== 'building_passage' || t.covered === 'yes' && Number(t.layer ?? 0) < 0,
      passage: t.tunnel === 'building_passage', layer: Number(t.layer ?? (yes(t.bridge) ? 1 : 0)) || 0,
      tram: false, trolley: yes(t.trolley_wire), lit: yes(t.lit), restricted: /^(private|no|military)$/.test(t.access ?? ''),
      parkL: false, parkR: false, walkL: 0, walkR: 0, facL: 0, facR: 0, canyon: false, urban: false,
      names: nm.uk || nm.en ? nm as Names : null, service: t.service ?? null, mapped: false,
    };
  };
  for (const el of raw) {
    if (el.type !== 'way' || !el.geometry) continue;
    const t = el.tags ?? {}, h = t.highway;
    if (!h || t.area === 'yes' || t['area:highway']) continue;
    if (CAR[h]) {
      const w = base(el, 'car', CAR[h]); if (!w) continue;
      w.oneway = /^(yes|1|true)$/.test(t.oneway ?? '') || t.junction === 'roundabout' || t.junction === 'circular';
      if (t.oneway === '-1') { w.oneway = true; w.pts = rev(w.pts); w.nodes.reverse(); }
      ways.push(w);
    } else if (h === 'pedestrian') { const w = base(el, 'car', 'pedestrian'); if (w) ways.push(w); }
    else if (h === 'steps') { const w = base(el, 'steps', 'steps'); if (w) ways.push(w); }
    else if (/^(footway|path|cycleway|bridleway)$/.test(h)) {
      const c = t.footway === 'crossing' ? 'crossing' : t.footway === 'sidewalk' ? 'sidewalk' : h === 'footway' ? 'footway' : h === 'cycleway' ? 'cycleway' : 'path';
      const w = base(el, 'foot', c); if (w) ways.push(w);
    }
  }
  for (const el of rail) {
    if (el.type !== 'way' || !el.geometry) continue;
    const t = el.tags ?? {};
    const c = t.railway === 'tram' ? 'tram' : t.railway === 'rail' ? 'rail' : t.railway === 'funicular' ? 'funicular' : t.railway === 'disused' || t.railway === 'abandoned' && t.surface ? 'disused' : null;
    if (!c || isClosedWay(el) && t.area === 'yes') { if ((t.railway === 'platform' || t.public_transport === 'platform') && isClosedWay(el)) pushA(el, 'platform', surfaceOf(t) ?? 'asphalt'); continue; }
    const w = base(el, 'rail', c); if (w) { w.width = 2.6; ways.push(w); }
  }
  easeRails(ways, nodeXZ);
  log(`ways ${ways.length}, areas ${areas.length}, nodes ${nodes.length}`);

  // ── segment index of car + rail + foot ways (for parallel / proximity tests)
  type Seg = Box & { w: Way; i: number };
  const segs = new RBush<Seg>();
  const all: Seg[] = [];
  for (const w of ways) for (let i = 0; i + 3 < w.pts.length; i += 2) all.push({ minX: Math.min(w.pts[i], w.pts[i + 2]), maxX: Math.max(w.pts[i], w.pts[i + 2]), minY: Math.min(w.pts[i + 1], w.pts[i + 3]), maxY: Math.max(w.pts[i + 1], w.pts[i + 3]), w, i });
  segs.load(all);
  /** any other way of the wanted sort, roughly parallel, whose nearest point lies within [lo,hi] metres to the given side */
  const parallel = (self: Way, x: number, z: number, tx: number, tz: number, side: number, lo: number, hi: number, ok: (w: Way) => boolean): Way | null => {
    const nx = -tz * side, nz = tx * side;
    const cx = x + nx * (lo + hi) / 2, cz = z + nz * (lo + hi) / 2, R = (hi - lo) / 2 + 1;
    for (const s of segs.search({ minX: cx - R, maxX: cx + R, minY: cz - R, maxY: cz + R })) {
      if (s.w === self || !ok(s.w)) continue;
      const p = s.w.pts, i = s.i;
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz);
      if (Math.abs((dx * tx + dz * tz) / l) < 0.93) continue;
      const { t } = distToSegSq(x, z, p[i], p[i + 1], p[i + 2], p[i + 3]);
      const qx = p[i] + dx * t - x, qz = p[i + 1] + dz * t - z;
      const lat = qx * nx + qz * nz, lon = Math.abs(qx * tx + qz * tz);
      if (lat >= lo && lat <= hi && lon < 3) return s.w;
    }
    return null;
  };

  // ── tram in carriageway / own reservation
  for (const w of ways) {
    if (w.cls !== 'tram' && w.cls !== 'rail') continue;
    if (w.cls === 'rail') { w.bed = 'ballast'; continue; }
    let inn = 0, n = 0;
    for (let d = Math.min(3, w.len / 2); d < w.len; d += 8) {
      const p = pointAlong(w.pts, d); n++;
      let hit = mapped.at(p.x, p.z);
      if (!hit) for (const s of segs.search({ minX: p.x - 7, maxX: p.x + 7, minY: p.z - 7, maxY: p.z + 7 })) {
        const c = s.w; if (c.kind !== 'car' || c.cls === 'service' || c.cls === 'track' || c.layer !== w.layer) continue;
        const q = c.pts, i = s.i, dx = q[i + 2] - q[i], dz = q[i + 3] - q[i + 1], l = Math.hypot(dx, dz);
        if (Math.abs((dx * p.tx + dz * p.tz) / l) < 0.9) continue;
        const d2 = distToSegSq(p.x, p.z, q[i], q[i + 1], q[i + 2], q[i + 3]).d2;
        const lanes = Number(c.tags.lanes ?? 2); const half = lanes * 1.65;
        if (d2 < half * half) { hit = true; break; }
      }
      if (hit) inn++;
    }
    const s = surfaceOf(w.tags);
    w.bed = inn / Math.max(1, n) > 0.5 ? 'street' : s === 'grass' ? 'grass' : 'ballast';
  }
  const isTramStreet = (w: Way) => w.cls === 'tram' && w.bed === 'street';

  // ── widths
  const mainRoad = (o: Way) => o.kind === 'car' && o.cls !== 'service' && o.cls !== 'track' && o.cls !== 'pedestrian';
  const med = (a: number[], q = 0.5) => { if (!a.length) return 0; a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * q))]; };
  for (const w of ways) {
    const t = w.tags;
    if (w.kind === 'rail') continue;
    const tagW = parseLength(t.width);
    const mid = pointAlong(w.pts, w.len / 2);
    const centre = inCentre(mid.x, mid.z);
    if (w.kind !== 'car') {
      w.width = tagW && tagW >= 0.8 && tagW < 12 ? tagW : ({ footway: 2.2, sidewalk: 2.6, crossing: 3.5, steps: 2.4, path: 1.3, cycleway: 2.6 } as any)[w.cls] ?? 2;
      if (!surfaceOf(t)) w.surface = w.cls === 'path' ? 'dirt' : w.cls === 'footway' || w.cls === 'sidewalk' ? (centre ? 'tiles' : 'asphalt') : w.cls === 'steps' ? 'concrete' : 'asphalt';
      const dl: number[] = [];
      for (let d = 2; d < w.len; d += 6) { const p = pointAlong(w.pts, d); dl.push(buildings.cast(p.x, p.z, -p.tz, p.tx, 6), buildings.cast(p.x, p.z, p.tz, -p.tx, 6)); }
      const m = med(dl.filter((v) => v > 0.05), 0.15);
      if (m && !w.passage && !w.bridge) w.width = Math.max(1.1, Math.min(w.width, 2 * m - 0.1));
      continue;
    }
    // facade / mapped-area measurements
    const L: number[] = [], R: number[] = [], AW: number[] = [];
    let n = 0, medL = 0, medR = 0, footL = 0, footR = 0, tramN = 0, small = 0, big = 0;
    const step = Math.max(4, Math.min(9, w.len / 5));
    const isMain = mainRoad(w);
    for (let d = Math.min(step / 2, w.len / 2); d < w.len; d += step) {
      const p = pointAlong(w.pts, d); n++;
      const rx = -p.tz, rz = p.tx; // right
      const l = buildings.cast(p.x, p.z, -rx, -rz, 26), r = buildings.cast(p.x, p.z, rx, rz, 26);
      if (l < 26) L.push(l); if (r < 26) R.push(r);
      if (isMain || w.cls === 'pedestrian') {
        if (mapped.at(p.x, p.z)) AW.push(p.x, p.z, rx, rz);
        const own = (o: Way) => mainRoad(o) && o.cls !== 'link' && o.layer === w.layer;
        if (parallel(w, p.x, p.z, p.tx, p.tz, -1, 5, 26, own)) medL++;
        if (parallel(w, p.x, p.z, p.tx, p.tz, 1, 5, 26, own)) medR++;
        const fw = (o: Way) => o.kind === 'foot' && o.cls !== 'crossing' && o.cls !== 'path';
        if (parallel(w, p.x, p.z, p.tx, p.tz, -1, 3, 17, fw)) footL++;
        if (parallel(w, p.x, p.z, p.tx, p.tz, 1, 3, 17, fw)) footR++;
        if (parallel(w, p.x, p.z, p.tx, p.tz, 1, -7, 7, isTramStreet)) tramN++;
      }
      for (const b of buildings.tree.search({ minX: p.x - 22, maxX: p.x + 22, minY: p.z - 22, maxY: p.z + 22 })) { const A = (b.maxX - b.minX) * (b.maxY - b.minY); if (A > 420) big++; else if (A > 40) small++; }
    }
    w.tram = tramN / n > 0.4;
    const covL = L.length / n, covR = R.length / n;
    w.facL = covL > 0.45 ? med(L.filter((v) => v > 0.3), 0.3) : 0;
    w.facR = covR > 0.45 ? med(R.filter((v) => v > 0.3), 0.3) : 0;
    w.canyon = isMain && w.facL > 0 && w.facR > 0 && w.facL + w.facR < 42;
    w.urban = centre || big > small * 0.6 && big > 0;
    const corridor = w.canyon ? w.facL + w.facR : 99;

    // lanes
    let lanes = Number(t.lanes) || 0;
    if (!lanes) lanes = w.oneway ? (/trunk|primary|secondary/.test(w.cls) ? 2 : 1) : w.cls === 'service' || w.cls === 'track' ? 1 : 2;
    if (w.oneway) { w.lanesF = lanes; w.lanesB = 0; }
    else {
      w.lanesF = Number(t['lanes:forward']) || Math.ceil(lanes / 2); w.lanesB = Number(t['lanes:backward']) || Math.max(1, lanes - w.lanesF);
      if (lanes === 1) { w.lanesF = w.lanesB = 1; }
    }
    w.speed = Number(t.maxspeed) || SPEED[w.cls];
    // surface default
    if (!surfaceOf(t)) w.surface = w.cls === 'track' ? 'dirt' : w.cls === 'pedestrian' ? 'tiles' : 'asphalt';
    // width
    let W: number;
    if (w.cls === 'service' || w.cls === 'track') {
      W = tagW ?? (w.passage ? 3 : t.service === 'parking_aisle' ? 5.5 : t.service === 'driveway' ? 3.2 : w.cls === 'track' ? 2.8 : lanes >= 2 ? 5.5 : 3.8);
    } else if (w.cls === 'pedestrian') W = tagW ?? (w.canyon ? corridor : 7);
    else {
      W = tagW && tagW >= 3 ? tagW : lanes * LANEW[w.cls];
      if (!tagW) {
        const single = lanes === 1 && !w.oneway;
        if (single) W = 4.6;
        // kerb-side parking where the corridor has room (measured: main centre streets 32 m, lanes 21 m)
        if (/tertiary|residential|unclassified/.test(w.cls) && w.urban && corridor > 18) { w.parkL = w.parkR = true; W += 4.2; }
        else if (/tertiary|residential/.test(w.cls) && w.urban && corridor > 13.5) { w.parkR = true; W += 2.1; }
        else if (/primary|secondary/.test(w.cls) && centre && corridor > 28 && lanes <= 3) { w.parkL = w.parkR = true; W += 3.4; }
        if (w.tram && lanes >= 2) W = Math.max(W, 12);
      }
    }
    if (AW.length / 4 / n > 0.6) {
      const ws: number[] = [];
      for (let i = 0; i < AW.length; i += 4) {
        const f = (s: number) => { for (let d = 0.25; d < 22; d += 0.25) if (!mapped.at(AW[i] + AW[i + 2] * d * s, AW[i + 1] + AW[i + 3] * d * s)) return d; return 22; };
        ws.push(f(1) + f(-1));
      }
      const mw = med(ws);
      if (mw > 4 && mw < 34) { W = mw; w.mapped = true; const spare = mw - lanes * 3.2; w.parkR = spare > 2.2; w.parkL = spare > 4.4; if (spare < 0) { /* lanes narrower than nominal */ } }
    }
    if (W > 0 && !w.passage && !w.bridge && w.cls !== 'pedestrian' && !w.mapped) {
      const lo = Math.min(w.facL || 99, w.facR || 99);
      const near = med([...L, ...R].filter((v) => v > 0.3), 0.08);
      const room = w.cls === 'service' ? 2 * (near || 99) - 0.5 : Math.min(2 * lo - 2.6, 2 * (near || 99) - 1.0);
      if (room < W) { W = Math.max(w.cls === 'service' ? 2.4 : 4, room); if (w.parkL && W < lanes * 2.6 + 3.6) { w.parkL = false; if (W < lanes * 2.6 + 1.8) w.parkR = false; } }
    }
    w.width = W;

    // sidewalks
    if (isMain && !w.bridge) {
      const tag = t.sidewalk ?? t['sidewalk:both'];
      const def = w.cls === 'link' ? 0 : /trunk/.test(w.cls) ? (w.urban ? 3 : 0) : /primary|secondary|tertiary/.test(w.cls) ? (w.urban ? 3.2 : 2) : w.urban ? 2.4 : 0;
      const side = (fac: number, foot: number, mdn: number, s: 'left' | 'right') => {
        if (tag === 'no' || tag === 'none' || tag === 'separate') return 0;
        if (tag === 'left' || tag === 'right') { if (tag !== s) return 0; }
        if (mdn / n > 0.5) return 0;
        const explicit = tag === 'both' || tag === 'yes' || tag === s;
        if (fac && w.urban) { const v = fac - W / 2 + 0.6; if (v < 11.5) return Math.max(1.2, v); }
        if (!explicit && foot / n > 0.5) return 0;
        const v = explicit ? Math.max(2.2, def) : def;
        return fac ? Math.max(0, Math.min(v, fac - W / 2 + 0.3)) : v;
      };
      w.walkL = side(w.facL, footL, medL, 'left'); w.walkR = side(w.facR, footR, medR, 'right');
      if (w.walkL < 0.8) w.walkL = 0; if (w.walkR < 0.8) w.walkR = 0;
      if (w.surface === 'dirt' || w.surface === 'gravel') w.walkL = w.walkR = 0;
    }
  }

  // ── elevations
  const { deckY, lift, railSrc } = elevate(ways, nodeXZ, T, segs);
  log(`bridge nodes ${deckY.size}, ramp nodes ${lift.size}`);
  return { ways, areas, nodes, nodeXZ, T, deckY, lift, railSrc, buildings, greens };
}

export function rev(p: number[]): number[] { const o: number[] = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; }

export const GRADE: Record<WKind, number> = { car: 0.055, foot: 0.1, steps: 0.5, rail: 0.02 };

function elevate(ways: Way[], nodeXZ: Map<number, [number, number]>, T: any, segs: RBush<any>) {
  const deckY = new Map<number, number>(), lift = new Map<number, number>();
  const adj = new Map<number, { to: number; len: number; w: Way }[]>();
  const link = (a: number, b: number, len: number, w: Way) => { (adj.get(a) ?? adj.set(a, []).get(a)!).push({ to: b, len, w }); };
  for (const w of ways) if (!w.tunnel) for (let i = 0; i + 1 < w.nodes.length; i++) {
    const l = Math.hypot(w.pts[i * 2 + 2] - w.pts[i * 2], w.pts[i * 2 + 3] - w.pts[i * 2 + 1]);
    link(w.nodes[i], w.nodes[i + 1], l, w); link(w.nodes[i + 1], w.nodes[i], l, w);
  }
  const h = (n: number) => { const p = nodeXZ.get(n)!; return T.heightAt(p[0], p[1]); };
  const seen = new Set<number>();
  const bridges = ways.filter((w) => w.bridge);
  for (const b0 of bridges) {
    if (seen.has(b0.id)) continue;
    // component of connected bridge ways
    const comp: Way[] = [], q = [b0]; seen.add(b0.id);
    while (q.length) {
      const w = q.pop()!; comp.push(w);
      for (const n of w.nodes) for (const e of adj.get(n) ?? []) if (e.w.bridge && !seen.has(e.w.id)) { seen.add(e.w.id); q.push(e.w); }
    }
    const ns = new Set(comp.flatMap((w) => w.nodes));
    const boundary = new Set<number>();
    for (const w of comp) for (const n of [w.nodes[0], w.nodes[w.nodes.length - 1]]) if ((adj.get(n) ?? []).some((e) => !e.w.bridge) || (adj.get(n) ?? []).length === 1) boundary.add(n);
    if (!boundary.size) boundary.add(comp[0].nodes[0]);
    const Y = new Map<number, number>();
    let avg = 0; for (const n of boundary) avg += h(n) / boundary.size;
    for (const n of ns) Y.set(n, boundary.has(n) ? h(n) : avg);
    for (let it = 0; it < 400; it++) for (const n of ns) if (!boundary.has(n)) {
      let s = 0, k = 0;
      for (const e of adj.get(n) ?? []) if (e.w.bridge && ns.has(e.to)) { s += Y.get(e.to)! / Math.max(0.5, e.len); k += 1 / Math.max(0.5, e.len); }
      if (k) Y.set(n, s / k);
    }
    // clearance over whatever passes below
    let raise = 0.0;
    for (const w of comp) for (let i = 0; i + 1 < w.nodes.length; i++) {
      const ax = w.pts[i * 2], az = w.pts[i * 2 + 1], bx = w.pts[i * 2 + 2], bz = w.pts[i * 2 + 3];
      const Ya = Y.get(w.nodes[i])!, Yb = Y.get(w.nodes[i + 1])!;
      for (const s of segs.search({ minX: Math.min(ax, bx) - 1, maxX: Math.max(ax, bx) + 1, minY: Math.min(az, bz) - 1, maxY: Math.max(az, bz) + 1 })) {
        const o: Way = s.w; if (o.bridge && o.layer >= w.layer || o.tunnel || ns.has(o.nodes[s.i / 2]) || ns.has(o.nodes[s.i / 2 + 1])) continue;
        const cx = o.pts[s.i], cz = o.pts[s.i + 1], dx = o.pts[s.i + 2], dz = o.pts[s.i + 3];
        const den = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(den) < 1e-6) continue;
        const u = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / den, v = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / den;
        if (u < 0 || u > 1 || v < 0 || v > 1) continue;
        const below = o.bridge && deckY.has(o.nodes[s.i / 2]) ? deckY.get(o.nodes[s.i / 2])! : T.heightAt(ax + (bx - ax) * u, az + (bz - az) * u);
        const clear = o.cls === 'rail' ? 6.6 : o.cls === 'tram' ? 5.8 : o.kind === 'car' ? (o.cls === 'service' || o.cls === 'track' ? 4.4 : 5.4) : 3.2;
        const mh = w.kind === 'rail' && o.kind === 'car' ? parseLength(o.tags.maxheight) : undefined; // a signed low bridge
        raise = Math.max(raise, below + (mh && mh > 2 && mh < 4.4 ? mh + 1.0 : clear) - (Ya + (Yb - Ya) * u));
      }
    }
    raise = Math.min(raise, 9);
    for (const n of ns) { const y = Y.get(n)! + raise; deckY.set(n, Math.max(y, h(n) + 0.05)); }
  }
  // ramps: propagate lift down every non-bridge way
  // a level crossing stays at track level: road ramps never lift a railway, only railway bridges do
  const railNode = new Set<number>(), railSrc = new Set<number>(); for (const w of ways) if (w.cls === 'rail' && !w.tunnel) for (const n of w.nodes) (w.bridge ? railSrc : railNode).add(n);
  const heap: [number, number][] = [];
  for (const [n, y] of deckY) { const l = y - h(n); if (l > 0.12) { lift.set(n, l); heap.push([l, n]); } }
  while (heap.length) {
    heap.sort((a, b) => a[0] - b[0]);
    const [l, n] = heap.pop()!;
    if (l < (lift.get(n) ?? 0) - 1e-6) continue;
    for (const e of adj.get(n) ?? []) {
      if (e.w.bridge) continue;
      const rail = e.w.cls === 'rail', v = l - e.len * GRADE[e.w.kind]; if (rail ? !railSrc.has(n) : railNode.has(e.to) && !railSrc.has(e.to) && v < 3) continue; // 3 m and more above the rails is an overpass, not a crossing
      if (v > 0.12 && v > (lift.get(e.to) ?? 0) && !deckY.has(e.to)) { if (rail) railSrc.add(e.to); lift.set(e.to, v); heap.push([v, e.to]); }
    }
  }
  return { deckY, lift, railSrc };
}

type DeckSeg = Box & { ax: number; az: number; bx: number; bz: number; ya: number; yb: number; h: number };
const deckTrees = new WeakMap<Net, RBush<DeckSeg>>();
/** height of a raised street (bridge or ramp) at a point, NaN when there is none */
export function streetDeckY(net: Net, x: number, z: number): number {
  let t = deckTrees.get(net);
  if (!t) {
    t = new RBush<DeckSeg>(); deckTrees.set(net, t); const l: DeckSeg[] = [];
    for (const w of net.ways) if (w.kind === 'car' && !w.tunnel) { const { pts: p, ys } = profile(net, w); if (!ys) continue; const h = w.width / 2; for (let i = 0; i + 1 < ys.length; i++) { if (Number.isNaN(ys[i]) && Number.isNaN(ys[i + 1])) continue; const ax = p[i * 2], az = p[i * 2 + 1], bx = p[i * 2 + 2], bz = p[i * 2 + 3], g = (y: number, a: number, b: number) => (Number.isNaN(y) ? net.T.heightAt(a, b) : y); l.push({ ax, az, bx, bz, ya: g(ys[i], ax, az), yb: g(ys[i + 1], bx, bz), h, minX: Math.min(ax, bx) - h, maxX: Math.max(ax, bx) + h, minY: Math.min(az, bz) - h, maxY: Math.max(az, bz) + h }); } }
    t.load(l);
  }
  let b = 1e9, y = NaN;
  for (const s of t.search({ minX: x, maxX: x, minY: z, maxY: z })) { const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz || 1, k = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2)), d = Math.hypot(s.ax + dx * k - x, s.az + dz * k - z); if (d < s.h && d < b) { b = d; y = s.ya + (s.yb - s.ya) * k; } }
  return y;
}

/** Densified polyline with absolute heights where the way leaves the terrain; ys = NaN on terrain. Null if entirely on terrain. */
export function profile(net: Net, w: Way, i0 = 0, i1 = w.nodes.length - 1): { pts: number[]; ys: number[] | null } {
  const r = rawProfile(net, w, i0, i1); if (w.kind !== 'rail' || w.cls === 'rail' || w.tunnel) return r;
  // tram tracks laid in a raised street follow the street's deck
  let hit = false; for (let i = 0; i < r.pts.length && !hit; i += 2) hit = !Number.isNaN(streetDeckY(net, r.pts[i], r.pts[i + 1])) && (w.bridge || w.layer >= 0);
  if (!hit) return r;
  const pts: number[] = [], ys: number[] = []; let any = false;
  const n = r.pts.length / 2, put = (x: number, z: number, own: number) => { const d = streetDeckY(net, x, z), y = !Number.isNaN(d) && (Number.isNaN(own) ? d - net.T.heightAt(x, z) < 9 && (w.bed === 'street' || d - net.T.heightAt(x, z) < 3) : Math.abs(d - own) < 2.5) ? d : own; pts.push(x, z); ys.push(y); if (!Number.isNaN(y)) any = true; };
  for (let i = 0; i < n; i++) { const x = r.pts[i * 2], z = r.pts[i * 2 + 1], y = r.ys ? r.ys[i] : NaN; put(x, z, y); if (i + 1 < n) { const x2 = r.pts[i * 2 + 2], z2 = r.pts[i * 2 + 3], y2 = r.ys ? r.ys[i + 1] : NaN, k = Math.ceil(Math.hypot(x2 - x, z2 - z) / 6); for (let j = 1; j < k; j++) { const t = j / k; put(x + (x2 - x) * t, z + (z2 - z) * t, y + (y2 - y) * t); } } }
  return { pts, ys: any ? ys : null };
}
/** OSM draws curves as chords. Rails need a smooth line: Hermite points between the mapped nodes (which stay where they are);
 *  tangents are shared across ways, so curves run on through switches and way ends. Added nodes get negative ids. */
function easeRails(ways: Way[], nodeXZ: Map<number, number[]>) {
  const rails = ways.filter((w) => w.kind === 'rail'), inc = new Map<number, [number, number, number][]>();
  for (const w of rails) for (let i = 0; i + 1 < w.nodes.length; i++) { const dx = w.pts[i * 2 + 2] - w.pts[i * 2], dz = w.pts[i * 2 + 3] - w.pts[i * 2 + 1], L = Math.hypot(dx, dz); for (const [n, s] of [[w.nodes[i], 1], [w.nodes[i + 1], -1]]) { let v = inc.get(n); if (!v) inc.set(n, (v = [])); v.push([(dx / L) * s, (dz / L) * s, L]); } }
  const tan = new Map<number, [number, number]>();
  for (const [n, v] of inc) { let best = -Math.cos(0.96), t: [number, number] | null = null; // bends over 55° are corners
    for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) { const d = v[i][0] * v[j][0] + v[i][1] * v[j][1]; if (d < best) { best = d; const x = v[i][0] * v[i][2] - v[j][0] * v[j][2], z = v[i][1] * v[i][2] - v[j][1] * v[j][2], l = Math.hypot(x, z) || 1; t = [x / l, z / l]; } } // the longer chord sets the direction
    if (t) tan.set(n, t); }
  let id = -1;
  for (const w of rails) {
    const P: number[] = [], N: number[] = [];
    for (let i = 0; i < w.nodes.length; i++) {
      P.push(w.pts[i * 2], w.pts[i * 2 + 1]); N.push(w.nodes[i]); if (i + 1 === w.nodes.length) break;
      const ax = w.pts[i * 2], az = w.pts[i * 2 + 1], dx = w.pts[i * 2 + 2] - ax, dz = w.pts[i * 2 + 3] - az, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L; if (L < 1.5) continue;
      const slope = (n: number) => { const t = tan.get(n); if (!t) return 0; const s = t[0] * ux + t[1] * uz < 0 ? -1 : 1, a = Math.atan2(s * (t[1] * ux - t[0] * uz), s * (t[0] * ux + t[1] * uz)); return Math.abs(a) > 1.1 ? 0 : Math.tan(a); };
      let ma = slope(w.nodes[i]), mb = slope(w.nodes[i + 1]); const turn = Math.abs(ma) + Math.abs(mb); if (turn < 0.02) continue;
      const k = Math.min(1, 0.9 / ((L * turn) / 8)); ma *= k; mb *= k; // never leave the mapped chord by more than about 0.9 m
      const c = Math.min(Math.ceil(Math.max(turn / 0.05, 2)), Math.max(2, Math.floor(L / 0.9)), 16);
      for (let j = 1; j < c; j++) { const t = j / c, o = L * (ma * (t * (1 - t) * (1 - t)) - mb * (t * t * (1 - t))), x = ax + dx * t - uz * o, z = az + dz * t + ux * o; nodeXZ.set(id, [x, z]); N.push(id--); P.push(x, z); }
    }
    w.pts = P; w.nodes = N; w.len = polylineLength(P);
  }
}

function rawProfile(net: Net, w: Way, i0: number, i1: number): { pts: number[]; ys: number[] | null } {
  const pts: number[] = [], ys: number[] = [];
  let any = false;
  const g = GRADE[w.kind], liftAt = (n: number) => (w.tunnel || (w.cls === 'rail' && !net.railSrc.has(n)) ? 0 : net.lift.get(n) ?? 0);
  for (let i = i0; i <= i1; i++) {
    const x = w.pts[i * 2], z = w.pts[i * 2 + 1], n = w.nodes[i];
    const put = (px: number, pz: number, y: number) => { pts.push(px, pz); ys.push(y); if (!Number.isNaN(y)) any = true; };
    if (w.bridge) put(x, z, net.deckY.get(n)!);
    else { const l = liftAt(n); put(x, z, l > 0 ? net.T.heightAt(x, z) + l : NaN); }
    if (i === i1) break;
    const x2 = w.pts[i * 2 + 2], z2 = w.pts[i * 2 + 3], n2 = w.nodes[i + 1], L = Math.hypot(x2 - x, z2 - z);
    const la = liftAt(n), lb = liftAt(n2);
    if (w.bridge || la > 0 || lb > 0) {
      const k = Math.ceil(L / 6);
      const ya = net.deckY.get(n)!, yb = net.deckY.get(n2)!;
      for (let j = 1; j < k; j++) {
        const t = j / k, px = x + (x2 - x) * t, pz = z + (z2 - z) * t;
        if (w.bridge) put(px, pz, ya + (yb - ya) * t);
        else { const l = Math.max(la - Math.max(g, (la - lb) / L) * L * t, lb - Math.max(g, (lb - la) / L) * L * (1 - t), 0); put(px, pz, l > 0.02 ? net.T.heightAt(px, pz) + l : NaN); }
      }
    }
  }
  return { pts, ys: any ? ys : null };
}
