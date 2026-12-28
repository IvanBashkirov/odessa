// Vector map data for the minimap and the full map:  pnpm exec tsx tools/pipeline/map/build.ts
//   public/data/map/overview.bin + names.json   whole city: land, water, green, streets, trams
//   public/data/map/t/<cx>_<cz>.bin             1024 m tiles: buildings, courtyard ways, footpaths, house numbers (names in <…>.json)
import fs from 'node:fs';
import path from 'node:path';
import { loadOsm, project, toPolygons, names as osmNames, type OsmWay, type OsmNode, type OsmRelation } from '../../lib/osm.ts';
import { encode, L, TILE, type Feature } from '../../../src/systems/map/format.ts';
import { ringArea, ringCentroid } from '../../../src/shared/geom.ts';
import { WORLD_BOUNDS as B } from '../../../src/shared/coords.ts';
import { chain, simplify, simplifyRing } from './geo.ts';
import { OLD, SOVIET } from './oldnames.ts';

const OUT = path.resolve('public/data/map');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 't'), { recursive: true });

const NAMES: (string | null)[][] = [];
const nameIdx = new Map<string, number>();
const trim = (a: (string | null | undefined)[]) => { const o = a.map((v) => v || null); while (o.length && !o[o.length - 1]) o.pop(); return o; };
function nameOf(uk?: string, ru?: string, en?: string, old?: string): number {
  if (!uk) return -1;
  const row = trim([uk, ru === uk ? null : ru, en, old]), k = row.join('|');
  let i = nameIdx.get(k);
  if (i === undefined) { i = NAMES.length; NAMES.push(row); nameIdx.set(k, i); }
  return i;
}
const over: Feature[] = [];
const tiles = new Map<string, Feature[]>();
const put = (f: Feature, x: number, z: number) => { const k = Math.floor(x / TILE) + '_' + Math.floor(z / TILE); let t = tiles.get(k); if (!t) tiles.set(k, (t = [])); t.push(f); };

// ── land from the coastline (land lies on the left of every coastline way)
{
  const segs = (loadOsm('coastline') as OsmWay[]).map((w) => ({ n: w.nodes.slice(), p: project(w.geometry) }));
  for (let ch = true; ch;) {
    ch = false;
    outer: for (let i = 0; i < segs.length; i++) for (let j = 0; j < segs.length; j++) if (i !== j && segs[i].n.at(-1) === segs[j].n[0]) {
      segs[i].n.push(...segs[j].n.slice(1)); segs[i].p.push(...segs[j].p.slice(2)); segs.splice(j, 1); ch = true; break outer;
    }
  }
  for (const s of segs) {
    if (s.n[0] === s.n.at(-1)) { over.push({ layer: L.land, name: -1, parts: [simplifyRing(s.p.slice(0, -2), 1.5)] }); continue; }
    const p = simplify(s.p, 1.5), far = 60000;
    over.push({ layer: L.land, name: -1, parts: [[...p, p.at(-2)!, -far, -far, -far, -far, p[1]]] });
  }
}
// ── areas
const areaLayer = (t: Record<string, string>): number => {
  if (t.natural === 'water' || t.landuse === 'reservoir' || t.landuse === 'basin' || t.waterway === 'riverbank') return L.water;
  if (t.natural === 'beach' || t.natural === 'sand') return L.beach;
  if (t.landuse === 'cemetery') return L.cemetery;
  if (t.leisure === 'park' || t.leisure === 'garden') return L.green;
  if (t.natural === 'wood' || t.landuse === 'forest') return L.wood;
  if (/^(grass|meadow|recreation_ground|village_green|flowerbed)$/.test(t.landuse ?? '') || t.natural === 'grassland' || t.natural === 'scrub') return L.green;
  if (/^(industrial|railway|port|garages)$/.test(t.landuse ?? '')) return L.industry;
  if (t.man_made === 'pier' || t.man_made === 'breakwater' || t.man_made === 'groyne') return L.pier;
  if (t.place === 'square') return L.square;
  return 0;
};
for (const e of loadOsm('areas')) {
  const t = e.tags; if (!t || e.type === 'node') continue;
  const l = areaLayer(t); if (!l) continue;
  const polys = toPolygons(e);
  if (!polys.length && l === L.pier && e.type === 'way') {
    // a pier drawn as a line: give it 5 m of width
    const p = project(e.geometry), a: number[] = [];
    for (let i = 0; i < p.length; i += 2) {
      const j = Math.min(i, p.length - 4), dx = p[j + 2] - p[j], dz = p[j + 3] - p[j + 1], d = Math.hypot(dx, dz) || 1;
      a.push(p[i] - (dz / d) * 2.5, p[i + 1] + (dx / d) * 2.5);
    }
    const r: number[] = []; for (let i = p.length - 2; i >= 0; i -= 2) { const j = Math.min(i, p.length - 4), dx = p[j + 2] - p[j], dz = p[j + 3] - p[j + 1], d = Math.hypot(dx, dz) || 1; r.push(p[i] + (dz / d) * 2.5, p[i + 1] - (dx / d) * 2.5); }
    put({ layer: l, name: -1, parts: [[...a, ...r]] }, p[0], p[1]);
    continue;
  }
  const n = osmNames(t);
  for (const g of polys) {
    const ar = Math.abs(ringArea(g.outer)); if (ar < 60) continue;
    const c = ringCentroid(g.outer), big = ar > 4000, tol = big ? 1.6 : 0.8;
    const parts = [simplifyRing(g.outer, tol), ...g.holes.filter((h) => Math.abs(ringArea(h)) > 80).map((h) => simplifyRing(h, tol))].filter((r) => r.length >= 6);
    if (!parts.length) continue;
    const named = ar > 9000 && (l === L.green || l === L.water || l === L.beach || l === L.cemetery) ? nameOf(n.uk, n.ru, n.en, n.old) : -1;
    const f: Feature = { layer: l, name: named, parts };
    if (big || l === L.pier) over.push(f); else put(f, c.x, c.z);
  }
}
// ── streets
const CLS: Record<string, number> = {
  motorway: L.primary, trunk: L.primary, primary: L.primary, secondary: L.secondary, tertiary: L.tertiary, trunk_link: L.primary, primary_link: L.primary, secondary_link: L.secondary, tertiary_link: L.tertiary,
  residential: L.minor, unclassified: L.minor, living_street: L.minor, pedestrian: L.pedestrian, service: L.service, footway: L.path, path: L.path, steps: L.path, cycleway: L.path, track: L.track, busway: L.service,
};
const groups = new Map<string, { layer: number; name: number; ws: { nodes: number[]; pts: number[] }[] }>();
for (const e of loadOsm('highways') as OsmWay[]) {
  const t = e.tags; if (e.type !== 'way' || !t?.highway || !e.geometry || e.geometry.length < 2) continue;
  const l = CLS[t.highway]; if (!l) continue;
  const closed = e.nodes[0] === e.nodes.at(-1);
  if (closed && (t.area === 'yes' || t.highway === 'pedestrian') && e.nodes.length > 4) {
    over.push({ layer: L.square, name: -1, parts: [simplifyRing(project(e.geometry, true), 0.8)] }); continue;
  }
  const pts = project(e.geometry);
  if (l >= L.service) {
    if (/driveway|parking_aisle/.test(t.service ?? '') && l === L.service && pts.length < 6) continue;
    if (t.footway === 'crossing') continue;
    put({ layer: l, name: -1, parts: [simplify(pts, 0.8)] }, pts[0], pts[1]); continue;
  }
  const n = osmNames(t), old = OLD[t.name ?? '']?.[0] ?? (SOVIET[t.name ?? ''] ? '' : undefined) ?? n.old?.split(';')[0].trim();
  const name = nameOf(n.uk, n.ru, n.en, old && old !== n.uk ? old : undefined), k = l + '|' + name;
  let g = groups.get(k); if (!g) groups.set(k, (g = { layer: l, name, ws: [] }));
  g.ws.push({ nodes: e.nodes, pts });
}
for (const g of groups.values()) for (const c of chain(g.ws)) over.push({ layer: g.layer, name: g.name, parts: [simplify(c, 0.7)] });
// ── rails and tram numbers
{
  const refs = new Map<number, Set<string>>();
  for (const r of loadOsm('routes') as OsmRelation[]) if (r.tags?.route === 'tram' && r.tags.ref) for (const m of r.members) if (m.type === 'way') { let s = refs.get(m.ref); if (!s) refs.set(m.ref, (s = new Set())); s.add(r.tags.ref); }
  const g2 = new Map<string, { nodes: number[]; pts: number[] }[]>();
  for (const w of loadOsm('rail') as OsmWay[]) {
    const t = w.tags; if (w.type !== 'way' || !w.geometry || w.geometry.length < 2) continue;
    const pts = project(w.geometry);
    if (t?.railway === 'tram') { const s = [...(refs.get(w.id) ?? [])].sort((a, b) => Number(a) - Number(b)).join(', '); let a = g2.get(s); if (!a) g2.set(s, (a = [])); a.push({ nodes: w.nodes, pts }); }
    else if (t?.railway === 'rail') { const f = { layer: L.rail, name: -1, parts: [simplify(pts, 1)] }; if (t.service) put(f, pts[0], pts[1]); else over.push(f); }
  }
  for (const [s, ws] of g2) for (const c of chain(ws)) over.push({ layer: L.tram, name: s ? nameOf(s) : -1, parts: [simplify(c, 0.6)] });
}
// ── buildings + house numbers
const nums = new Map<string, string[]>();
const CIVIC = /^(church|cathedral|chapel|synagogue|mosque|temple|train_station|university|school|hospital|public|civic|theatre|museum|college|kindergarten|government)$/;
for (const e of loadOsm('buildings')) {
  const t = e.tags; if (!t?.building || e.type === 'node') continue;
  const civic = CIVIC.test(t.building) || !!t.tourism || /theatre|place_of_worship|university|townhall|school|hospital|museum/.test(t.amenity ?? '') || !!t.historic && t.historic !== 'heritage';
  for (const g of toPolygons(e)) {
    const c = ringCentroid(g.outer); if (Math.abs(ringArea(g.outer)) < 14) continue;
    put({ layer: civic ? L.civic : L.building, name: -1, parts: [simplifyRing(g.outer, 0.6), ...g.holes.map((h) => simplifyRing(h, 0.6))].filter((r) => r.length >= 6) }, c.x, c.z);
    const no = t['addr:housenumber'];
    if (no && no.length < 10) {
      const k = Math.floor(c.x / TILE) + '_' + Math.floor(c.z / TILE); let a = nums.get(k); if (!a) nums.set(k, (a = []));
      put({ layer: L.number, name: a.length, parts: [[c.x, c.z]] }, c.x, c.z); a.push(no);
    }
  }
}
// ── sights: hand-picked first rank, then everything OSM calls an attraction, museum, theatre or monument
const sights: [number, number, string, number, (string | null)[]][] = [];
{
  const KIND: [RegExp, string, number][] = [[/theatre/, 'culture', 2], [/museum|gallery/, 'culture', 2], [/marketplace/, 'shop', 2], [/attraction|viewpoint/, 'place', 3], [/monument|memorial/, 'monument', 3], [/place_of_worship/, 'culture', 3], [/university/, 'school', 3], [/beach/, 'beach', 3]];
  const seen = new Set<string>();
  for (const src of ['buildings', 'areas', 'nodes'] as const) for (const e of loadOsm(src)) {
    const t = e.tags; if (!t?.name) continue;
    const tag = [t.amenity, t.tourism, t.historic, t.natural].filter(Boolean).join(' ');
    const k = KIND.find(([re]) => re.test(tag)); if (!k || (k[1] === 'monument' && !t['name:en'] && !t.wikidata)) continue;
    let x: number, z: number;
    if (e.type === 'node') { [x, z] = project([e as OsmNode]); } else { const g = toPolygons(e)[0]; if (!g) continue; ({ x, z } = ringCentroid(g.outer)); }
    if (x < B.minX || x > B.maxX || z < B.minZ || z > B.maxZ) continue;
    const key = t.name.toLowerCase(); if (seen.has(key)) continue; seen.add(key);
    const n = osmNames(t);
    sights.push([Math.round(x), Math.round(z), k[1], t.wikidata || t.wikipedia ? k[2] : k[2] + 1, trim([n.uk, n.ru, n.en])]);
  }
}
const size = (f: string) => fs.statSync(f).size;
const w = (f: string, b: Uint8Array | string) => { fs.writeFileSync(path.join(OUT, f), b); return size(path.join(OUT, f)); };
over.sort((a, b) => a.layer - b.layer);
const so = w('overview.bin', encode(over));
let st = 0, mx = 0;
for (const [k, fsx] of tiles) { fsx.sort((a, b) => a.layer - b.layer); const s = w(`t/${k}.bin`, encode(fsx)); st += s; mx = Math.max(mx, s); const n = nums.get(k); if (n) w(`t/${k}.json`, JSON.stringify(n)); }
const sn = w('names.json', JSON.stringify({ names: NAMES, sights, tiles: [...tiles.keys()] }));
console.log(`overview ${over.length} features ${(so / 1024) | 0} KB, names ${NAMES.length} ${(sn / 1024) | 0} KB, ${tiles.size} tiles ${(st / 1024) | 0} KB (max ${(mx / 1024) | 0} KB), sights ${sights.length}`);
