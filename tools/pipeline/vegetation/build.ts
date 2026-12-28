// Vegetation placement: OSM trees, rows, woods, parks, hedges, flowerbeds + everything the map does not record
// (street trees, courtyard trees, orchards behind fences, micro-district greenery, wild slopes).
//   pnpm exec tsx tools/pipeline/vegetation/build.ts        (≈ 1–2 min; writes public/data/vegetation)
import fs from 'node:fs';
import path from 'node:path';
import { loadOsm, project, toPolygons, parseLength, type OsmWay, type OsmNode, type Tags } from '../../lib/osm.ts';
import { loadTerrain } from '../../lib/terrain.ts';
import { WORLD_BOUNDS, lonToX, latToZ, geoToWorld } from '../../../src/shared/coords.ts';
import { rand01, hashStr, hash3, rngFor, weighted as weighted0, type Rng } from '../../../src/shared/rng.ts';
import { ringArea, ringBounds, polylineLength, pointAlong } from '../../../src/shared/geom.ts';
import { SP, SPECIES, FLAG, TILE, FAR_TILE, REC, SCALE_MIN, SCALE_MAX, STORY, yardForm, fitYard } from '../../../src/systems/vegetation/species.ts';
import { loadRoads } from '../roads/lib.ts';
import { rasterYards, PAVED, ENCLOSED, type YardMask } from '../../../src/systems/vegetation/yardmask.ts';
import { Raster, Buckets } from './raster.ts';
import { loadClear, loadHeads, headVerdict, deckVerdict, viewAt } from './clear.ts';

const FINAL = path.resolve('public/data/vegetation'), OUT = path.resolve('data/work/vegetation/out'); const t0 = Date.now(); const log = (...a: unknown[]) => console.log(`[veg ${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
// obstacle flags
const B = 1, C = 2, P = 4, W = 8, R = 16, X = 32, L = 64, S = 128;
const HARD = B | C | W | R | X | L;
type W2 = [number, number][]; // species weights
const weighted = (r: Rng, w: readonly (readonly [number, number])[]): number => (w.length ? weighted0(r, w) : SP.acacia);
interface Cand { x: number; z: number; sp: number; s: number; rot?: number; fl?: number; /** clearance from buildings */ b: number; /** flags that forbid it at the stem */ no: number; /** min distance to other plants */ d: number; pr: number; /** procedural street tree / tree of a mapped row */ st?: boolean; vault?: boolean; row?: boolean }

// courtyards: their paving, and which ground is an enclosed yard
const YDIR = 'public/data/courtyards'; const yardTiles = new Map<string, YardMask | null>();
const yardTile = (cx: number, cz: number) => { const k = cx + '_' + cz; let m = yardTiles.get(k); if (m === undefined) { const f = `${YDIR}/t/${k}.json`; m = fs.existsSync(f) ? rasterYards(JSON.parse(fs.readFileSync(f, 'utf8')), cx, cz) : null; yardTiles.set(k, m); if (yardTiles.size > 40) yardTiles.delete(yardTiles.keys().next().value!); } return m; };
const yardAt = (x: number, z: number) => yardTile(Math.floor(x / 256), Math.floor(z / 256))?.m.at(x, z) ?? 0;

// ───────────────────────── districts
type Kind = string;
const KINDS = ['none', 'historic_center', 'moldavanka', 'old_suburb', 'stalinist', 'khrushchyovka', 'panel', 'private', 'resort', 'port', 'industrial', 'modern', 'park', 'village', 'beach', 'water'];
const OSM2SP: Record<string, number> = { platanus: SP.plane, robinia: SP.acacia, sophora: SP.sophora, aesculus: SP.chestnut, tilia: SP.linden, celtis: SP.oak, catalpa: SP.chestnut, populus: SP.poplar, acer: SP.maple, betula: SP.birch, morus: SP.mulberry, ulmus: SP.oak, picea_pungens: SP.spruce, juglans: SP.walnut, prunus_armeniaca: SP.apricot, prunus_cerasus: SP.cherry, ailanthus: SP.acacia, elaeagnus: SP.oleaster, cotinus: SP.scrub, pinus_nigra: SP.pine, thuja: SP.thuja, quercus: SP.oak };
const gridCell = 16, GW = Math.ceil((WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX) / gridCell), GH = Math.ceil((WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ) / gridCell);
const dGrid = new Uint8Array(GW * GH); const districts: { id: string; kind: Kind; trees: W2; ring: number[] }[] = [{ id: 'none', kind: 'village', trees: [[SP.walnut, 1], [SP.acacia, 1], [SP.poplar, 0.5]], ring: [] }];
{
  const f = 'public/data/districts.json'; const list = fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, 'utf8')).districts as any[]) : [];
  const sorted = list.map((d) => ({ ...d, A: Math.abs(ringArea(d.ring)) })).sort((a, b) => b.A - a.A).slice(0, 250);
  for (const d of sorted) {
    const trees = ((d.hints?.trees ?? []) as [string, number][]).filter(([k]) => OSM2SP[k] !== undefined).map(([k, w]) => [OSM2SP[k], w] as [number, number]); const id = districts.length; districts.push({ id: d.id, kind: d.kind, trees: trees.length ? trees : districts[0].trees, ring: d.ring });
    const b = ringBounds(d.ring); const ring = d.ring as number[];
    for (let r = Math.max(0, Math.floor((b.minZ - WORLD_BOUNDS.minZ) / gridCell)); r <= Math.min(GH - 1, Math.ceil((b.maxZ - WORLD_BOUNDS.minZ) / gridCell)); r++) {
      const z = WORLD_BOUNDS.minZ + (r + 0.5) * gridCell; const xs: number[] = []; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) if (ring[i + 1] > z !== ring[j + 1] > z) xs.push(ring[i] + ((z - ring[i + 1]) / (ring[j + 1] - ring[i + 1])) * (ring[j] - ring[i])); xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let c = Math.max(0, Math.ceil((xs[k] - WORLD_BOUNDS.minX) / gridCell - 0.5)); c <= Math.min(GW - 1, Math.floor((xs[k + 1] - WORLD_BOUNDS.minX) / gridCell - 0.5)); c++) dGrid[r * GW + c] = id;
    }
  }
  log('districts', districts.length);
}
const distAt = (x: number, z: number) => { const c = Math.floor((x - WORLD_BOUNDS.minX) / gridCell), r = Math.floor((z - WORLD_BOUNDS.minZ) / gridCell); return districts[c < 0 || r < 0 || c >= GW || r >= GH ? 0 : dGrid[r * GW + c]]; };
void KINDS;

// ───────────────────────── load
const T = loadTerrain(); const { graph, walk } = loadRoads(); log('roads', graph.edgeCount, 'edges; walk', (walk as any).edgeCount);
const areas = loadOsm('areas'), nodes = loadOsm('nodes') as OsmNode[], buildings = loadOsm('buildings'), rail = loadOsm('rail');
const MG = 24; // tile raster margin
type PolyRec = { rings: number[][]; v: number; A: number };
const obst = new Buckets<PolyRec>(TILE), land = new Buckets<PolyRec>(TILE), lines = new Buckets<{ p: ArrayLike<number>; h: number; v: number }>(TILE); const cands = new Buckets<Cand>(TILE);
const addPoly = (bk: Buckets<PolyRec>, rings: number[][], v: number) => { const b = ringBounds(rings[0]); bk.add(b.minX - MG, b.minZ - MG, b.maxX + MG, b.maxZ + MG, { rings, v, A: Math.abs(ringArea(rings[0])) }); };
const addLine = (p: ArrayLike<number>, h: number, v: number) => { const b = ringBounds(p); lines.add(b.minX - MG - h, b.minZ - MG - h, b.maxX + MG + h, b.maxZ + MG + h, { p, h, v }); };
const put = (c: Cand) => cands.add(c.x, c.z, c.x, c.z, c);
let nCand = 0; const stat: Record<string, number> = {};

// land classes, painted small-over-large
const LC = { none: 0, wood: 1, park: 2, scrub: 3, cemetery: 4, grass: 5, wetland: 6, heath: 7, sanatorium: 8, orchard: 9, school: 10, meadow: 11, needle: 12, hospital: 13 };
const cls = (t: Tags): number => {
  if (t.natural === 'wood' || t.landuse === 'forest') return t.leaf_type === 'needleleaved' ? LC.needle : /sanator|kids_camp/.test(t.resort ?? '') ? LC.sanatorium : LC.wood;
  if (t.leisure === 'resort' || t.amenity === 'sanatorium' || /анатор/.test(t.name ?? '')) return LC.sanatorium;
  if (t.leisure === 'park' || t.leisure === 'garden' || t.leisure === 'dog_park') return LC.park;
  if (t.landuse === 'cemetery' || t.amenity === 'grave_yard') return LC.cemetery;
  if (t.natural === 'scrub') return LC.scrub; if (t.natural === 'heath') return LC.heath; if (t.natural === 'wetland') return LC.wetland;
  if (t.landuse === 'orchard') return LC.orchard; if (t.landuse === 'grass' || t.landuse === 'village_green' || t.landuse === 'recreation_ground') return LC.grass;
  if (t.natural === 'grassland' || t.landuse === 'meadow') return LC.meadow; if (/school|kindergarten|college|university/.test(t.amenity ?? '')) return LC.school; if (t.amenity === 'hospital' || t.amenity === 'clinic') return LC.hospital; return 0;
};
const beds: { ring: number[]; id: number }[] = [], hedges: number[][] = [], rows: { p: number[]; t: Tags; id: number }[] = [];
for (const e of areas) {
  const t = e.tags ?? {};
  if (t.natural === 'tree_row' && e.type === 'way') { rows.push({ p: project((e as OsmWay).geometry), t, id: e.id }); continue; }
  if (t.barrier === 'hedge' && e.type === 'way') hedges.push(project((e as OsmWay).geometry));
  if ((t.barrier === 'wall' || t.barrier === 'fence' || t.barrier === 'retaining_wall') && e.type === 'way') addLine(project((e as OsmWay).geometry), 0.6, X);
  const c = cls(t); const hard = t.natural === 'water' || t.landuse === 'reservoir' || t.leisure === 'swimming_pool' || t.amenity === 'fountain' ? W : t.natural === 'beach' || t.natural === 'sand' || t.natural === 'bare_rock' || t.leisure === 'pitch' || t.leisure === 'track' || t.leisure === 'playground' || t.man_made === 'storage_tank' || t.man_made === 'silo' || t.man_made === 'pier' || t.man_made === 'breakwater' || t.amenity === 'parking' || t.amenity === 'fuel' || t.landuse === 'construction' || t.amenity === 'marketplace' || t.landuse === 'garages' || t.leisure === 'stadium' || t.landuse === 'railway' ? X : 0;
  if (!c && !hard && t.landuse !== 'flowerbed') continue;
  for (const p of toPolygons(e)) { const rings = [p.outer, ...p.holes]; if (t.landuse === 'flowerbed') { beds.push({ ring: p.outer, id: e.id }); addPoly(obst, rings, X); continue; } if (hard) addPoly(obst, rings, hard); if (c) addPoly(land, rings, c); }
}
for (const e of rail) { const t = e.tags ?? {}; if (e.type !== 'way' || !(e as OsmWay).geometry || !/^(rail|tram|light_rail|narrow_gauge|disused|construction|funicular)$/.test(t.railway ?? '') || t.tunnel === 'yes') continue; addLine(project((e as OsmWay).geometry), t.railway === 'tram' ? 1.9 : 3.2, R); }
{
  const zf = 'public/data/landmarks/zones.json'; if (fs.existsSync(zf)) { const z = JSON.parse(fs.readFileSync(zf, 'utf8')); for (const k of ['vegetation', '*']) for (const c of z.clear?.[k] ?? []) addPoly(obst, [c.ring], L); }
}
interface Bld { ring: number[]; id: number; A: number; x: number; z: number; lv: number; t: Tags; ux: number; uz: number; hl: number; hw: number; cx: number; cz: number }
const blds: Bld[] = [];
for (const e of buildings) {
  const t = e.tags ?? {}; if (!t.building || t.building === 'roof') { if (t.building === 'roof') for (const p of toPolygons(e)) addPoly(obst, [p.outer], X); continue; }
  for (const p of toPolygons(e)) {
    addPoly(obst, [p.outer, ...p.holes], B); const r = p.outer; const A = Math.abs(ringArea(r)); let best = 0, ux = 1, uz = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const dx = r[i] - r[j], dz = r[i + 1] - r[j + 1], l = Math.hypot(dx, dz); if (l > best) { best = l; ux = dx / l; uz = dz / l; } }
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let i = 0; i < r.length; i += 2) { const a = r[i] * ux + r[i + 1] * uz, b = -r[i] * uz + r[i + 1] * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const ca = (a0 + a1) / 2, cb = (b0 + b1) / 2; const cx = ca * ux - cb * uz, cz = ca * uz + cb * ux; let hl = (a1 - a0) / 2, hw = (b1 - b0) / 2; if (hw > hl) { const q = ux; ux = -uz; uz = q; [hl, hw] = [hw, hl]; }
    blds.push({ ring: r, id: e.id, A, x: cx, z: cz, lv: parseFloat(t['building:levels'] ?? '') || 0, t, ux, uz, hl, hw, cx, cz });
  }
}
log('deck segments', loadClear((x, z) => T.heightAt(x, z))); log('buildings', blds.length, 'beds', beds.length, 'hedges', hedges.length, 'rows', rows.length);

// ───────────────────────── helpers
const u8 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
const noise = (x: number, z: number, s: number, k = 0) => { x /= s; z /= s; const xi = Math.floor(x), zi = Math.floor(z); let fx = x - xi, fz = z - zi; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz); const h = (a: number, b: number) => rand01(a, b, 77 + k); return (h(xi, zi) * (1 - fx) + h(xi + 1, zi) * fx) * (1 - fz) + (h(xi, zi + 1) * (1 - fx) + h(xi + 1, zi + 1) * fx) * fz; };
const cand = (r: Rng, x: number, z: number, sp: number, s: number, o: Partial<Cand> = {}): Cand => { nCand++; return { x, z, sp, s: s * (0.88 + r() * 0.24), b: 1.6, no: HARD, d: 3, pr: 5, ...o }; };

// ───────────────────────── 1. mapped trees
const TAGSP: [RegExp, number][] = [[/platan|платан/i, SP.plane], [/robinia|акац/i, SP.acacia], [/sophora|styphno|софор/i, SP.sophora], [/aesculus|castanea|chestnut|каштан/i, SP.chestnut], [/tilia|лип|linden/i, SP.linden], [/acer|клен|клён|maple/i, SP.maple], [/betula|берез|берёз|birch/i, SP.birch], [/salix|верба|ива|willow/i, SP.willow], [/populus|топол|poplar/i, SP.poplar], [/pinus|pine|сосн/i, SP.pine], [/picea|abies|spruce|ялин|ель/i, SP.spruce], [/juniper|thuja|cupress|taxus|тис|туя/i, SP.thuja], [/juglans|горіх|орех/i, SP.walnut], [/morus|шовков|шелков/i, SP.mulberry], [/quercus|дуб|oak|ulmus|celtis|fraxinus/i, SP.oak], [/catalpa|magnolia|paulownia/i, SP.chestnut], [/prunus|malus|pyrus/i, SP.apricot], [/elaeagnus/i, SP.oleaster]];
const tagSpecies = (t: Tags): number | null => { const s = [t.species, t.genus, t['species:ru'], t['genus:ru'], t['genus:en'], t['genus:uk'], t['taxon'], t['name:ru'], t.name].filter(Boolean).join(' '); for (const [re, id] of TAGSP) if (re.test(s)) return id; return null; };
const streetSpecies = new Map<string, number>();
for (const n of nodes) {
  if (n.tags?.natural !== 'tree') continue; const t = n.tags, x = lonToX(n.lon), z = latToZ(n.lat), r = rngFor('tree', n.id); if (t.leaf_type === 'palm') continue; let sp = tagSpecies(t);
  if (sp === null) sp = t.leaf_type === 'needleleaved' ? weighted(r, [[SP.pine, 5], [SP.thuja, 3], [SP.spruce, 2]] as const) : weighted(r, distAt(x, z).trees.filter(([k]) => SPECIES[k].h > 7)) ?? SP.acacia;
  const h = parseLength(t.height); const s = h ? Math.max(SCALE_MIN, Math.min(SCALE_MAX, h / SPECIES[sp].h)) : 1; const big = /памят|пам'ят/.test(t.name ?? '') || t.denotation === 'natural_monument'; put(cand(r, x, z, sp, big ? 1.4 : s, { b: 0.6, no: B | W | C, d: 2, pr: 0 })); stat.mapped = (stat.mapped ?? 0) + 1;
}
// ───────────────────────── 2. tree rows, hedges, beds
for (const w of rows) { const r = rngFor('row', w.id), len = polylineLength(w.p), n = Math.max(1, Math.round(len / 6.5)); const mid = pointAlong(w.p, len / 2); const sp = tagSpecies(w.t) ?? (w.t.leaf_type === 'needleleaved' || w.t.leaf_cycle === 'evergreen' ? SP.thuja : parseLength(w.t.height) ? SP.linden : weighted(r, distAt(mid.x, mid.z).trees.filter(([k]) => SPECIES[k].h > 7))); const h = parseLength(w.t.height); for (let i = 0; i <= n; i++) { const p = pointAlong(w.p, (len * i) / n); put(cand(r, p.x, p.z, sp, h ? Math.max(0.4, h / SPECIES[sp].h) : 0.95, { b: 0.8, no: B | W | C, d: 2, pr: 0, row: true, rot: Math.atan2(-p.tz, p.tx) })); } }
const hedgeAlong = (p: ArrayLike<number>, r: Rng, off: number, no: number, gap = 0) => { const len = polylineLength(p); for (let s = 0.7; s < len; s += 1.38) { if (gap && r() < gap) { s += 2.5; continue; } const q = pointAlong(p, s); put({ x: q.x - q.tz * off, z: q.z + q.tx * off, sp: SP.hedge, s: 0.92 + r() * 0.12, rot: Math.atan2(-q.tz, q.tx), b: 0.3, no, d: 0, pr: 1 }); } };
hedges.forEach((h, i) => hedgeAlong(h, rngFor('hedge', i), 0, B | W | C));

// ───────────────────────── 3. street trees
const NAMED: [RegExp, W2, number?][] = [
  [/Приморський бульвар/, [[SP.plane, 0.6], [SP.chestnut, 0.4]], 1.12], [/Італійська|Пушкінська/, [[SP.plane, 1]], 1.12], [/Рішельєвська/, [[SP.plane, 0.45], [SP.acacia, 0.3], [SP.sophora, 0.25]], 1], [/Дерибасівська/, [[SP.linden, 0.45], [SP.acacia, 0.3], [SP.plane, 0.25]], 1],
  [/Французький бульвар/, [[SP.plane, 0.5], [SP.chestnut, 0.3], [SP.linden, 0.2]], 1.15], [/Олександрівський проспект/, [[SP.plane, 1]], 1.15], [/Маразліївська/, [[SP.plane, 0.7], [SP.oak, 0.3]], 1.1], [/Канатна|Базарна/, [[SP.acacia, 0.85], [SP.plane, 0.15]], 1], [/Арнаутська|Успенська/, [[SP.acacia, 0.75], [SP.sophora, 0.25]], 1],
  [/Софіївська|Преображенська/, [[SP.sophora, 0.8], [SP.acacia, 0.2]], 1], [/Пироговська/, [[SP.chestnut, 0.8], [SP.linden, 0.2]], 1.05], [/узвіз/, [[SP.chestnut, 0.5], [SP.acacia, 0.5]], 1], [/Європейська|Катерининська/, [[SP.linden, 0.6], [SP.acacia, 0.4]], 1], [/проспект Шевченка/, [[SP.plane, 0.6], [SP.linden, 0.4]], 1.05],
  [/Академіка Корольова|Академіка Глушка|Небесної Сотні|Добровольського|Князя Володимира/, [[SP.poplar, 0.35], [SP.linden, 0.35], [SP.maple, 0.3]], 0.95], [/Фонтанська дорога/, [[SP.acacia, 0.4], [SP.linden, 0.3], [SP.plane, 0.3]], 1],
];
const DENS: Record<string, number> = { historic_center: 0.93, moldavanka: 0.74, stalinist: 0.92, khrushchyovka: 0.88, panel: 0.78, resort: 0.9, old_suburb: 0.6, private: 0.34, modern: 0.55, industrial: 0.34, port: 0.12, village: 0.26, park: 0.85, beach: 0.2, water: 0 };
const streetOk = new Set<number>([SP.plane, SP.acacia, SP.chestnut, SP.linden, SP.sophora, SP.maple, SP.poplar, SP.oak, SP.walnut, SP.mulberry, SP.apricot]);
const styleOf = new Map<string, { a: number; b: number; mix: number; sp: number; lime: boolean; pit: number; k: number; key: string; ws: W2 | null }>();
function streetStyle(name: string, x: number, z: number) {
  const D = distAt(x, z); const key = name + '|' + (name ? D.kind : D.id + Math.round(x / 300) + '_' + Math.round(z / 300)); let s = styleOf.get(key); if (s) return s; const r = rngFor('street', hashStr(key)); let ws = D.trees.filter(([k]) => streetOk.has(k)), k = D.kind === 'historic_center' || D.kind === 'stalinist' || D.kind === 'resort' ? 1.02 : 0.92; if (!ws.length) ws = [[SP.acacia, 1]]; let named: W2 | null = null;
  if (D.kind === 'private' || D.kind === 'village') ws = [[SP.walnut, 2], [SP.acacia, 2], [SP.apricot, 2], [SP.mulberry, 1], [SP.linden, 0.6]];
  for (const [re, w, kk] of NAMED) if (name && re.test(name)) { ws = named = w; k = kk ?? 1; break; }
  const a = weighted(r, ws); let b = weighted(r, ws); if (r() < 0.4) b = SP.acacia; s = { a, b, mix: D.kind === 'historic_center' ? 0.1 + 0.1 * r() : 0.12 + r() * 0.25, sp: 7.2 + r() * 1.7, lime: r() < (D.kind === 'panel' || D.kind === 'khrushchyovka' ? 0.6 : D.kind === 'historic_center' ? 0.42 : 0.5), pit: D.kind === 'historic_center' ? (r() < 0.35 ? FLAG.grate : FLAG.pit) : FLAG.pit, k, key, ws: named }; styleOf.set(key, s); return s;
}
for (let i = 0; i < graph.edgeCount; i++) {
  const e = graph.edge(i); if (e.tunnel || e.passage) continue;
  const ped = e.cls === 'pedestrian'; if (!e.bridge) addLine(e.pts, ped ? e.width / 2 - 2.6 : e.width / 2 + 0.25, C); // plants may stand inside the edge of a pedestrian street
  for (const [w, sd] of [[e.walkL, -1], [e.walkR, 1]] as const) if (w > 0) { void sd; }
  if (e.bridge || e.layer !== 0 || e.cls === 'track' || e.cls === 'link') continue;
  const mid = graph.sample(i, e.length / 2); const D = distAt(mid.x, mid.z); let dens = DENS[D.kind] ?? 0.3; const service = e.cls === 'service'; if (service) dens *= D.kind === 'panel' || D.kind === 'khrushchyovka' || D.kind === 'stalinist' ? 0.4 : D.kind === 'park' || D.kind === 'resort' ? 0.5 : 0; if (e.cls === 'trunk') dens *= 0.7; if (dens <= 0) continue;
  const name = e.names?.uk ?? ''; const st = streetStyle(name, mid.x, mid.z); const promenade = /Приморський бульвар/.test(name), vault = /Італійська|Пушкінська|Олександрівський проспект|Маразліївська|Французький бульвар/.test(name); // plane avenues whose crowns meet over the road
  for (const side of ['L', 'R'] as const) {
    const walk0 = side === 'L' ? e.walkL : e.walkR, walkW = walk0 || (D.kind === 'historic_center' || D.kind === 'moldavanka' || D.kind === 'stalinist' ? 3 : 0); const spans = ped ? [2, e.length - 2] : graph.openSpans(i, side); const offs = promenade ? [-1.6, -7.5] : ped ? [-1.7] : [walkW >= 2.2 ? 0.95 : walkW > 0 ? walkW + 1.1 : 1.9];
    for (const off of offs) for (let k = 0; k + 1 < spans.length; k += 2) {
      const s0 = spans[k] + 1.2, s1 = spans[k + 1] - 1.2; const L0 = s1 - s0; if (L0 < 0) continue; const n = Math.max(0, Math.round(L0 / st.sp)); const step = n ? L0 / n : 0;
      for (let q = 0; q <= n; q++) {
        const s = n ? s0 + q * step : s0 + L0 / 2; const p = graph.sideAt(i, side, s, off); const r = rngFor('st', e.osmId, side === 'L' ? 1 : 2, Math.round(p.x * 2), Math.round(p.z * 2)); if (r() > dens) continue;
        const sp = st.ws ? weighted(r, st.ws) : r() < st.mix ? st.b : st.a; const paved = walkW >= 2.2 && !service && D.kind !== 'private' && D.kind !== 'village' && D.kind !== 'park'; const age = r(); const sc = st.k * (age < 0.1 ? 0.74 : age < 0.25 ? 0.88 : 1) * (e.trolley || e.tram ? 0.93 : 1);
        put({ x: p.x, z: p.z, sp, s: vault ? Math.max(1.06, sc * 1.08) * (0.94 + r() * 0.14) : sc * (0.88 + r() * 0.24), vault, rot: Math.atan2(-p.tz, p.tx) + (Math.floor(r() * 4) * Math.PI) / 2, fl: (st.lime && !ped && r() < 0.93 ? FLAG.whitewash : 0) | ((paved || ped) ? st.pit : 0), b: D.kind === 'historic_center' ? 1.5 : 1.8, no: HARD & ~(off > 0 && off < 1.5 ? 0 : 0), d: 4.6, pr: 2, st: true }); nCand++;
      }
    }
  }
}
log('street styles', styleOf.size, 'candidates', nCand);

// ───────────────────────── 4. park paths: avenues
const we = walk as any as { edgeCount: number; edge(i: number): { kind: string; width: number; pts: Float32Array; length: number; id: number } }; const pathEdges: { pts: Float32Array; w: number; len: number; id: number }[] = [];
for (let i = 0; i < we.edgeCount; i++) { const e = we.edge(i); if (e.kind === 'footway' || e.kind === 'steps' || e.kind === 'plaza') { addLine(e.pts, e.width / 2 + 0.3, P); if (e.kind === 'footway' && e.length > 14) pathEdges.push({ pts: Float32Array.from(e.pts), w: e.width, len: e.length, id: i }); } else if (e.kind === 'sidewalk') addLine(e.pts, e.width / 2, S); }
for (const a of areas) { const t = a.tags ?? {}; if (t.highway === 'pedestrian' || t.place === 'square') for (const p of toPolygons(a)) addPoly(obst, [p.outer, ...p.holes], P); }

// ───────────────────────── 5. around buildings
const BLOCK = new Set(['khrushchyovka', 'panel', 'stalinist', 'modern']); const fruit: W2 = [[SP.apricot, 0.3], [SP.cherry, 0.27], [SP.walnut, 0.17], [SP.mulberry, 0.08], [SP.apricot, 0.1], [SP.cherry, 0.08]];
for (const b of blds) {
  const D = distAt(b.x, b.z), k = D.kind, r = rngFor('bld', b.id); const bt = b.t.building; if (/garage|shed|industrial|warehouse|service|kiosk|greenhouse|hangar|ruins|construction/.test(bt)) continue; const small = b.A > 32 && b.A < 270 && b.lv <= 2;
  if (small && (k === 'private' || k === 'village' || k === 'old_suburb' || k === 'resort' || k === 'none' || (k === 'industrial' && /house|detached/.test(bt)))) {
    if (b.A < 55 && r() < 0.7) continue; const n = 2 + Math.floor(r() * 3.4); // the orchard behind the fence
    for (let i = 0; i < n; i++) { const a = r() * 6.283, q = 3 + r() * 9; const px = Math.cos(a) * (b.hl + q), pz = Math.sin(a) * (b.hw + q); put(cand(r, b.cx + px * b.ux - pz * b.uz, b.cz + px * b.uz + pz * b.ux, weighted(r, fruit), 0.95, { b: 1.8, no: HARD | S | P, d: 3.6, pr: 3, fl: r() < 0.4 ? FLAG.whitewash : 0 })); }
    if (r() < 0.42) { const sd = r() < 0.5 ? 1 : -1, u = (r() - 0.5) * b.hl; const px = u, pz = sd * (b.hw + 1.9); put({ x: b.cx + px * b.ux - pz * b.uz, z: b.cz + px * b.uz + pz * b.ux, sp: SP.pergola, s: 0.85 + r() * 0.25, rot: Math.atan2(-b.uz, b.ux), b: 0, no: C | W | R | S | P | X, d: 2.2, pr: 1 }); }
    for (let i = 0; i < 2; i++) if (r() < 0.4) { const a = r() * 6.283, q = 1.6 + r() * 4; const px = Math.cos(a) * (b.hl + q), pz = Math.sin(a) * (b.hw + q); put(cand(r, b.cx + px * b.ux - pz * b.uz, b.cz + px * b.uz + pz * b.ux, r() < 0.6 ? SP.lilac : SP.rose, 0.9, { b: 0.7, no: HARD | S | P, d: 1.4, pr: 4 })); }
  } else if (BLOCK.has(k) && b.A > 330 && b.hl > 14 && !/school|kindergarten|retail|supermarket|commercial/.test(bt)) {
    const rowSp = weighted(r, [[SP.poplar, 0.24], [SP.linden, 0.2], [SP.acacia, 0.16], [SP.birch, 0.1], [SP.maple, 0.14], [SP.apricot, 0.06], [SP.walnut, 0.1]] as const), dn = k === 'modern' ? 0.35 : 0.78;
    for (const sd of [-1, 1]) {
      const off = 5.6 + r() * 1.8, st = rowSp === SP.poplar ? 5 : 7.2; for (let u = -b.hl + 2; u <= b.hl - 1; u += st) { if (r() > dn) continue; const pu = u + (r() - 0.5) * 1.6, pv = sd * (b.hw + off + (r() - 0.5) * 1.4); const sp = r() < 0.75 ? rowSp : weighted(r, D.trees.filter(([q]) => q !== SP.scrub)); put(cand(r, b.cx + pu * b.ux - pv * b.uz, b.cz + pu * b.uz + pv * b.ux, sp, 0.95, { b: 2.6, no: HARD | S | P, d: 3.6, pr: 3, fl: r() < 0.5 ? FLAG.whitewash : 0 })); }
      // palisadnik: the little front garden under the ground-floor windows
      for (let u = -b.hl + 1.2; u <= b.hl - 1; u += 1.9) { if (noise(b.id % 5000 + u, sd * 50, 7) < 0.45) continue; const pv = sd * (b.hw + 1.3 + r() * 1.5); const sp = weighted(r, [[SP.lilac, 0.34], [SP.privet, 0.3], [SP.rose, 0.26], [SP.canna, 0.1]] as const); put(cand(r, b.cx + u * b.ux - pv * b.uz, b.cz + u * b.uz + pv * b.ux, sp, 0.92, { b: 0.7, no: HARD | S | P, d: 1.1, pr: 4 })); }
    }
  }
  if (k === 'historic_center' || k === 'moldavanka' || k === 'stalinist' || k === 'old_suburb' || k === 'resort') {
    const rg = b.ring; for (let i = 0, j = rg.length - 2; i < rg.length; j = i, i += 2) { const dx = rg[i] - rg[j], dz = rg[i + 1] - rg[j + 1], l = Math.hypot(dx, dz); if (l < 5 || r() > (k === 'moldavanka' ? 0.05 : 0.035)) continue; const f = 0.25 + r() * 0.5, sgn = ringArea(rg) > 0 ? 1 : -1; const nx = (dz / l) * sgn, nz = (-dx / l) * sgn; put({ x: rg[j] + dx * f + nx * 0.06, z: rg[j + 1] + dz * f + nz * 0.06, sp: SP.ivy, s: Math.min(1.5, 0.75 + r() * 0.5), rot: Math.atan2(nx, nz), b: -1, no: C | S | W, d: 2.5, pr: 1 }); stat.ivy = (stat.ivy ?? 0) + 1; }
  }
}
// thujas flanking monuments
for (const n of nodes) { const t = n.tags ?? {}; if (!/memorial|monument/.test(t.historic ?? '') || t.memorial === 'plaque') continue; const r = rngFor('mon', n.id), x = lonToX(n.lon), z = latToZ(n.lat); if (r() < 0.45) continue; const a = r() * 6.28; for (const s of [-1, 1]) for (const q of [3.4, 5.4]) put(cand(r, x + Math.cos(a) * q * s, z + Math.sin(a) * q * s, SP.thuja, 0.62, { b: 1.5, no: HARD | P | S, d: 1.6, pr: 2 })); }

// ───────────────────────── tiles
const enc = (list: Cand[], ox: number, oz: number, size: number, nt: number) => { const b = Buffer.alloc(8 + list.length * REC); b.writeUInt32LE(list.length, 0); b.writeUInt32LE(nt, 4); list.forEach((c, i) => { const p = 8 + i * REC; b.writeUInt16LE(Math.max(0, Math.min(65535, Math.floor(((c.x - ox) / size) * 65536))), p); b.writeUInt16LE(Math.max(0, Math.min(65535, Math.floor(((c.z - oz) / size) * 65536))), p + 2); b[p + 4] = c.sp; const h = hash3(c.x, c.z, 3); b[p + 5] = (h & 3) | ((c.fl ?? 0) << 2); b[p + 6] = u8(((c.s - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 255); b[p + 7] = Math.round((((c.rot ?? ((h >>> 8) & 255) / 40.7) / 6.28318531) % 1 + 1) * 256) & 255; b[p + 8] = (h >>> 16) & 255; }); return b; };
fs.rmSync(path.join(OUT, 'n'), { recursive: true, force: true }); fs.rmSync(path.join(OUT, 'f'), { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'n'), { recursive: true }); fs.mkdirSync(path.join(OUT, 'f'), { recursive: true });
const farSets = new Map<string, Cand[]>(), nearIdx: string[] = []; const bySp = new Array(SPECIES.length).fill(0); let bytes = 0, totalTrees = 0;
const slope = (x: number, z: number) => Math.hypot(T.heightAt(x + 8, z) - T.heightAt(x - 8, z), T.heightAt(x, z + 8) - T.heightAt(x, z - 8)) / 16;
const nearSea = (x: number, z: number, d: number) => { for (let a = 0; a < 8; a++) if (T.waterAt(x + Math.cos(a * 0.785) * d, z + Math.sin(a * 0.785) * d) === 1) return true; return false; };
for (let cz = Math.floor(WORLD_BOUNDS.minZ / TILE); cz <= Math.floor(WORLD_BOUNDS.maxZ / TILE); cz++) for (let cx = Math.floor(WORLD_BOUNDS.minX / TILE); cx <= Math.floor(WORLD_BOUNDS.maxX / TILE); cx++) {
  const ox = cx * TILE, oz = cz * TILE; const M = new Raster(ox - MG, oz - MG, TILE + 2 * MG, 0.5), G = new Raster(ox - MG, oz - MG, TILE + 2 * MG, 2);
  for (const o of obst.get(cx, cz)) M.fill(o.rings, o.v, true); for (const l of lines.get(cx, cz)) M.line(l.p, l.h, l.v);
  // the surfaces the roads system really draws (exact widths, plazas, park walks)
  for (let mz = Math.floor((oz - MG) / 256); mz <= Math.floor((oz + TILE + MG) / 256); mz++) for (let mx = Math.floor((ox - MG) / 256); mx <= Math.floor((ox + TILE + MG) / 256); mx++) { const f = `public/data/roads/mask/${mx}_${mz}.json`; if (!fs.existsSync(f)) continue; const k = JSON.parse(fs.readFileSync(f, 'utf8')) as Record<string, number[][][]>; for (const [key, v] of [['c', C], ['s', S], ['p', P], ['r', R]] as const) for (const poly of k[key] ?? []) if (poly[0]?.length >= 6) M.fill(poly, v, true); }
  for (const o of land.get(cx, cz).slice().sort((a, b) => b.A - a.A)) G.fill(o.rings, o.v, false);
  const list: Cand[] = cands.get(cx, cz).slice(); const r = rngFor('tile', cx, cz);
  const scatter = (cell: number, salt: number, fn: (x: number, z: number, r: Rng) => Cand | null) => { const c0 = Math.ceil(ox / cell), c1 = Math.floor((ox + TILE - 0.01) / cell), r0 = Math.ceil(oz / cell), r1 = Math.floor((oz + TILE - 0.01) / cell); for (let q = r0; q <= r1; q++) for (let c = c0; c <= c1; c++) { const rr = rngFor(salt, c, q); const x = (c + (rr() - 0.5) * 0.8) * cell, z = (q + (rr() - 0.5) * 0.8) * cell; if (x < ox || z < oz || x >= ox + TILE || z >= oz + TILE) continue; const k = fn(x, z, rr); if (k) list.push(k); } };
  const has = new Set<number>(G.d); let inland = false, coast = false; for (let z = oz - 8; z <= oz + TILE + 8; z += 8) for (let x = ox - 8; x <= ox + TILE + 8; x += 8) if (T.waterAt(x, z) === 2) inland = true; for (let z = oz; z <= oz + TILE; z += 128) for (let x = ox; x <= ox + TILE; x += 128) if (nearSea(x, z, 110) || nearSea(x, z, 260)) coast = true;
  const wild = coast || [LC.wood, LC.needle, LC.scrub, LC.heath, LC.wetland, LC.park, LC.sanatorium].some((c) => has.has(c)); const onlyWood = [LC.wood, LC.needle, LC.park, LC.sanatorium, LC.hospital, LC.cemetery, LC.orchard].some((c) => has.has(c));
  const parkW: W2 = [[SP.acacia, 0.2], [SP.linden, 0.14], [SP.plane, 0.13], [SP.chestnut, 0.12], [SP.maple, 0.13], [SP.oak, 0.14], [SP.sophora, 0.08], [SP.pine, 0.07], [SP.birch, 0.03], [SP.spruce, 0.02]], woodW: W2 = [[SP.acacia, 0.42], [SP.oak, 0.26], [SP.maple, 0.16], [SP.linden, 0.05], [SP.silverPoplar, 0.05], [SP.pine, 0.06]], sanW: W2 = [[SP.pine, 0.3], [SP.umbrellaPine, 0.12], [SP.plane, 0.12], [SP.chestnut, 0.12], [SP.acacia, 0.16], [SP.oak, 0.1], [SP.thuja, 0.08]];
  // groves of one species within a park read better than a salad: pick by low-frequency noise
  const grove = (w: W2, x: number, z: number, rr: Rng) => { if (rr() < 0.3) return weighted(rr, w); const gx = Math.floor((x + 40 * noise(x, z, 60, 5)) / 46), gz = Math.floor((z + 40 * noise(x, z, 60, 6)) / 46); return weighted(rngFor('grove', gx, gz), w); };
  // woods, parks, cemeteries …
  if (onlyWood) scatter(6.6, 11, (x, z, rr) => {
    const g = G.at(x, z); if (g === LC.wood || g === LC.needle) { const steppe = noise(x, z, 34); if (steppe < 0.22) return null; const coast = slope(x, z) > 0.16; return cand(rr, x, z, g === LC.needle ? SP.pine : grove(coast ? [[SP.acacia, 0.4], [SP.oleaster, 0.3], [SP.pine, 0.12], [SP.oak, 0.18]] : woodW, x, z, rr), 0.55 + 0.35 * noise(x, z, 50, 2) + 0.1, { no: HARD | P | S, d: 3.6, pr: 6 }); }
    if (g === LC.park || g === LC.sanatorium || g === LC.hospital) { const open = noise(x, z, 42, 1); if (open < (g === LC.park ? 0.38 : 0.34) || rr() < 0.24) return null; return cand(rr, x, z, grove(g === LC.sanatorium ? sanW : parkW, x, z, rr), 0.78 + 0.3 * open, { b: 2.4, no: HARD | P | S, d: 5, pr: 6 }); }
    if (g === LC.cemetery) { if (rr() > 0.62) return null; return cand(rr, x, z, weighted(rr, [[SP.acacia, 0.3], [SP.thuja, 0.27], [SP.birch, 0.14], [SP.maple, 0.15], [SP.walnut, 0.08], [SP.spruce, 0.06]] as const), 0.8, { no: HARD | P, d: 3, pr: 6 }); }
    if (g === LC.orchard) return rr() < 0.8 ? cand(rr, x, z, rr() < 0.6 ? SP.apricot : SP.cherry, 0.9, { d: 4, pr: 6 }) : null; return null;
  });
  // lawns, schools, yards
  scatter(10.5, 12, (x, z, rr) => {
    const g = G.at(x, z), D = distAt(x, z), k = D.kind; if (g === LC.grass) { const city = k !== 'village'; if (rr() > (city ? 0.42 : 0.12)) return null; return cand(rr, x, z, weighted(rr, D.trees.filter(([q]) => SPECIES[q].h > 5)) ?? SP.linden, 0.8, { b: 2.2, no: HARD | P | S, d: 5, pr: 7 }); }
    if (g === LC.school) return rr() < 0.34 ? cand(rr, x, z, weighted(rr, [[SP.linden, 1], [SP.maple, 1], [SP.birch, 0.5], [SP.chestnut, 0.8], [SP.poplar, 0.5], [SP.spruce, 0.3], [SP.acacia, 0.7]] as const), 0.85, { b: 3, no: HARD | P | S, d: 5, pr: 7 }) : null;
    if (g) return null; const p = k === 'khrushchyovka' ? 0.56 : k === 'panel' ? 0.4 : k === 'stalinist' ? 0.5 : k === 'resort' ? 0.5 : k === 'modern' ? 0.16 : k === 'park' ? 0.5 : k === 'old_suburb' ? 0.16 : k === 'industrial' ? 0.07 : k === 'private' ? 0.1 : 0; if (rr() > p * (0.45 + 1.1 * noise(x, z, 55, 3))) return null;
    if (k === 'park' && slope(x, z) > 0.14) return null; const tr = D.trees.filter(([q]) => q !== SP.scrub); return cand(rr, x, z, weighted(rr, tr), 0.9, { b: 3, no: HARD | P | S, d: 5.5, pr: 7, fl: rr() < 0.35 ? FLAG.whitewash : 0 });
  });
  // courtyards of the old city: a big old tree or two, a vine
  scatter(8.5, 13, (x, z, rr) => {
    const k = distAt(x, z).kind; if (k !== 'historic_center' && k !== 'moldavanka') return null; if (rr() > (k === 'moldavanka' ? 0.52 : 0.42) || G.at(x, z)) return null; let hit = 0; for (let a = 0; a < 8; a++) for (let q = 3; q < 24; q += 3) if (M.at(x + Math.cos(a * 0.785) * q, z + Math.sin(a * 0.785) * q) & B) { hit++; break; } if (hit < 6) return null; for (let a = 0; a < 8; a++) if (M.at(x + Math.cos(a * 0.785) * 6, z + Math.sin(a * 0.785) * 6) & (C | S)) return null;
    const v = rr(); if (v < 0.2) return cand(rr, x, z, SP.pergola, 0.95, { b: 1.7, no: HARD | S, d: 3.5, pr: 5, rot: Math.floor(rr() * 4) * 1.5708 + 0.3 }); if (v < 0.32) return cand(rr, x, z, SP.lilac, 1, { b: 1.2, no: HARD | S, d: 2, pr: 5 });
    return cand(rr, x, z, weighted(rr, [[SP.acacia, 0.36], [SP.mulberry, 0.24], [SP.walnut, 0.18], [SP.apricot, 0.1], [SP.sophora, 0.06], [SP.chestnut, 0.06]] as const), 0.95, { b: 1.9, no: HARD | S, d: 6.5, pr: 5, fl: rr() < 0.3 ? FLAG.whitewash : 0 });
  });
  // undergrowth and wild scrub; coastal slopes
  if (wild) scatter(3.4, 14, (x, z, rr) => {
    const g = G.at(x, z); if (g === LC.wood || g === LC.needle) { let edge = 0; for (let a = 0; a < 4; a++) if (![LC.wood, LC.needle].includes(G.at(x + Math.cos(a * 1.57) * 7, z + Math.sin(a * 1.57) * 7))) edge = 1; const n = noise(x, z, 11, 8); return rr() < (edge ? 0.5 : n > 0.62 ? 0.34 : 0.04) ? cand(rr, x, z, rr() < 0.72 ? SP.undergrowth : SP.scrub, 1, { b: 0.8, no: HARD | P | S, d: 1.6, pr: 8 }) : null; }
    if (g === LC.scrub || g === LC.heath) { const n = noise(x, z, 14, 9); if (n < (g === LC.scrub ? 0.3 : 0.48) || rr() < 0.35) return null; return cand(rr, x, z, weighted(rr, [[SP.scrub, 0.72], [SP.tamarisk, 0.1], [SP.oleaster, 0.08], [SP.lilac, 0.05], [SP.acacia, 0.05]] as const), 0.95, { b: 1, no: HARD | P | S, d: 1.8, pr: 8 }); }
    if (g === LC.wetland) return rr() < 0.85 && noise(x, z, 18, 4) > 0.25 && T.waterAt(x, z) !== 1 ? cand(rr, x, z, SP.reed, 1, { b: 1, no: B | C | R | X, d: 1, pr: 8 }) : null;
    if (g === LC.park || g === LC.sanatorium) { const n = noise(x, z, 9, 10); return n > 0.74 && rr() < 0.4 ? cand(rr, x, z, weighted(rr, [[SP.lilac, 0.4], [SP.privet, 0.3], [SP.undergrowth, 0.3]] as const), 1, { b: 1, no: HARD | P | S, d: 1.7, pr: 8 }) : null; }
    if (g !== LC.none && g !== LC.meadow && g !== LC.grass) return null; const s = slope(x, z); if (s < 0.17 || s > 0.95) return null; const h = T.heightAt(x, z); if (h < 1.6 || h > 46 || !(nearSea(x, z, 110) || nearSea(x, z, 260))) return null; const n = noise(x, z, 24, 11); if (n < 0.34 || rr() < 0.42) return null;
    const v = rr(); const sp = v < 0.56 ? SP.scrub : v < 0.66 ? SP.tamarisk : v < 0.76 ? SP.oleaster : v < 0.87 ? SP.acacia : v < 0.93 ? SP.pine : SP.oak; const tree = SPECIES[sp].h > 5; return cand(rr, x, z, sp, tree ? 0.62 : 1, { b: 1.6, no: HARD | P | S, d: tree ? 3.4 : 1.6, pr: 8 });
  });
  // reeds round inland water
  if (inland) scatter(2.3, 15, (x, z, rr) => { if (T.waterAt(x, z) !== 0 || M.at(x, z)) return null; const near = [[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5], [6, 0], [-6, 0], [0, 6], [0, -6]].some(([a, b]) => T.waterAt(x + a, z + b) === 2); if (!near || noise(x, z, 22, 12) < 0.42 || distAt(x, z).kind === 'park' || rr() < 0.25) return null; return cand(rr, x, z, SP.reed, 0.95, { b: 2, no: B | C | R | P | X, d: 0.9, pr: 8 }); });
  // willows and silver poplars at the water's edge
  if (inland) scatter(13, 16, (x, z, rr) => { if (T.waterAt(x, z) !== 0 || distAt(x, z).kind === 'industrial') return null; let near = false; for (let a = 0; a < 8; a++) if (T.waterAt(x + Math.cos(a * 0.785) * 13, z + Math.sin(a * 0.785) * 13) === 2) near = true; const wet = G.at(x, z); if (!near || rr() > (wet === LC.park || wet === LC.wood || wet === LC.sanatorium ? 0.7 : 0.16)) return null; return cand(rr, x, z, rr() < 0.62 ? SP.willow : SP.silverPoplar, 0.95, { b: 3, no: HARD | P | S, d: 7, pr: 2 }); });
  // avenues along park paths
  for (const e of pathEdges) { const b0 = e.pts[0], b1 = e.pts[1]; if (b0 < ox - 600 || b0 > ox + TILE + 600 || b1 < oz - 600 || b1 > oz + TILE + 600) continue; const m = pointAlong(e.pts, e.len / 2); const rr = rngFor('avenue', e.id); if (rr() < (e.w > 2.6 ? 0.12 : 0.45)) continue; const sp = weighted(rr, parkW.slice(0, 7)); const hedge = rr() < 0.16; void m; for (const sd of [-1, 1]) { for (let s = 3; s < e.len - 2; s += 7.4) { const p = pointAlong(e.pts, s); let off = e.w / 2 + 1.5; for (let k = 0; k < 4 && M.at(p.x - p.tz * (off - 0.8) * sd, p.z + p.tx * (off - 0.8) * sd) & (P | S); k++) off += 1; const x = p.x - p.tz * off * sd, z = p.z + p.tx * off * sd; const q = rngFor(e.id, Math.round(s), sd); if (x < ox || z < oz || x >= ox + TILE || z >= oz + TILE) continue; const g = G.at(x, z); if (g !== LC.park && g !== LC.sanatorium && g !== LC.hospital) continue; if (q() < 0.85) list.push(cand(q, x, z, sp, 1.02, { b: 2, no: HARD | P, d: 4.4, pr: 3 })); }
    if (hedge) for (let s = 1; s < e.len - 1; s += 1.38) { const p = pointAlong(e.pts, s), o2 = e.w / 2 + 0.75; const x = p.x - p.tz * o2 * sd, z = p.z + p.tx * o2 * sd; if (x < ox || z < oz || x >= ox + TILE || z >= oz + TILE || G.at(x, z) !== LC.park) continue; list.push({ x, z, sp: SP.hedge, s: 0.75, rot: Math.atan2(-p.tz, p.tx), b: 0.5, no: HARD | P | S, d: 0, pr: 1 }); } } }
  // municipal flowerbeds: concentric colour bands
  for (const bed of beds) { const b = ringBounds(bed.ring); if (b.maxX < ox || b.minX > ox + TILE || b.maxZ < oz || b.minZ > oz + TILE) continue; const rr = rngFor('bed', bed.id); const cx0 = (b.minX + b.maxX) / 2, cz0 = (b.minZ + b.maxZ) / 2; const F = new Raster(b.minX - 1, b.minZ - 1, Math.max(b.maxX - b.minX, b.maxZ - b.minZ) + 2, 0.25); F.fill([bed.ring], 1, false); const A = Math.abs(ringArea(bed.ring)); const cell = A > 900 ? 0.95 : A > 300 ? 0.75 : 0.56; const pal = [weighted(rr, [[SP.petunia, 1], [SP.marigold, 0.8], [SP.salvia, 0.7]] as const), weighted(rr, [[SP.marigold, 1], [SP.petunia, 0.6], [SP.salvia, 0.8]] as const), weighted(rr, [[SP.rose, 1], [SP.canna, 0.9], [SP.salvia, 0.5]] as const)];
    for (let z = b.minZ; z < b.maxZ; z += cell) for (let x = b.minX; x < b.maxX; x += cell) { const px = x + (rr() - 0.5) * 0.2, pz = z + (rr() - 0.5) * 0.2; if (px < ox || pz < oz || px >= ox + TILE || pz >= oz + TILE || !F.at(px, pz)) continue; let d = 9; for (let q = 0.4; q < 4; q += 0.4) { let out = false; for (let a = 0; a < 8; a++) if (!F.at(px + Math.cos(a * 0.785) * q, pz + Math.sin(a * 0.785) * q)) out = true; if (out) { d = q; break; } } void cx0; void cz0; const sp = d < 0.9 ? pal[0] : d < 2 ? pal[1] : pal[2]; if ((sp === SP.rose || sp === SP.canna) && rr() < 0.3) continue; list.push({ x: px, z: pz, sp, s: 0.95 + rr() * 0.25, b: 0.1, no: B | C | W, d: 0, pr: 1 }); } }

  // ── accept by priority
  if (!list.length) continue; list.sort((a, b) => a.pr - b.pr || a.x - b.x || a.z - b.z); const occ = new Map<number, Cand[]>(), oc = 6; const keep: Cand[] = []; loadHeads(cx, cz);
  for (const c of list) {
    if (STORY.some((q) => (c.x - q[0]) ** 2 + (c.z - q[1]) ** 2 < q[2] * q[2])) { stat.story = (stat.story ?? 0) + 1; continue; }
    const yf = yardAt(c.x, c.z);
    if (yf & PAVED && c.pr > 2) { stat.yardPaving = (stat.yardPaving ?? 0) + 1; continue; }
    if (yf & ENCLOSED && c.sp === SP.lilac) { let free = 3; for (let a = 0; a < 16; a++) for (let q = 0.5; q < free; q += 0.5) if (M.at(c.x + Math.cos(a * 0.3927) * q, c.z + Math.sin(a * 0.3927) * q) & B) free = q; if (free > 2) { stat.yardShrub = (stat.yardShrub ?? 0) + 1; continue; } c.s = Math.max(SCALE_MIN, c.s * 0.68); }
    if (yf & ENCLOSED) { const y = yardForm(c.sp); if (y !== null) { // room between the walls (and a gallery) decides: full yard tree, narrow one, or none
      let free = 5; for (let a = 0; a < 16; a++) for (let q = 0.5; q < free; q += 0.5) if (M.at(c.x + Math.cos(a * 0.3927) * q, c.z + Math.sin(a * 0.3927) * q) & B) free = q; free -= 1.35;
      let sp: number = y, fit = fitYard(free, SPECIES[y].r); if (fit === null) fit = fitYard(free, SPECIES[(sp = SP.yardApricot)].r); if (fit === null) { stat.yardTight = (stat.yardTight ?? 0) + 1; continue; }
      c.sp = sp; c.s = 1 + 0.12 * rand01(c.x, c.z, 77); c.fl = (c.fl ?? 0) | fit; stat.yardTrees = (stat.yardTrees ?? 0) + 1; } }
    if (c.s < SCALE_MIN) c.s = SCALE_MIN; const m = M.at(c.x, c.z); if (m & c.no) continue; if (m & (P | S) && c.pr > 2) continue; // only street trees and mapped trees may stand in paving
    if (c.sp !== SP.reed && T.waterAt(c.x, c.z)) continue; if (c.sp !== SP.reed && c.pr > 0 && T.heightAt(c.x, c.z) < 0.35 && nearSea(c.x, c.z, 25)) continue;
    if (c.b > 0) { let bad = false; for (let a = 0; a < 8 && !bad; a++) for (const q of [c.b * 0.5, c.b]) if (M.at(c.x + Math.cos(a * 0.785) * q, c.z + Math.sin(a * 0.785) * q) & (c.sp === SP.hedge ? B : B)) { bad = true; break; } if (bad) continue; }
    // never let a stem sit on the kerb or a rail
    if (SPECIES[c.sp].cls === 'tree' && c.pr > 0) { let bad = false; for (let a = 0; a < 4; a++) if (M.at(c.x + Math.cos(a * 1.57) * 0.45, c.z + Math.sin(a * 1.57) * 0.45) & (C | R)) bad = true; if (bad) continue; }
    const gx = Math.floor(c.x / oc), gz = Math.floor(c.z / oc); if (c.d > 0) { let bad = false; const rr = Math.ceil(c.d / oc); for (let a = -rr; a <= rr && !bad; a++) for (let b = -rr; b <= rr && !bad; b++) for (const o of occ.get((gx + a + 9000) * 20000 + gz + b + 9000) ?? []) { const dm = SPECIES[o.sp].cls === 'tree' ? c.d : Math.min(c.d, 1.6); if ((o.x - c.x) ** 2 + (o.z - c.z) ** 2 < dm * dm) { bad = true; break; } } if (bad) continue; }
    if (c.d > 0) { const k = (gx + 9000) * 20000 + gz + 9000; let l = occ.get(k); if (!l) occ.set(k, (l = [])); l.push(c); }
    // from here on the spot is taken (nothing else moves in), but the tree may be thinned out, slimmed or shortened
    const tree = SPECIES[c.sp].cls === 'tree', tell = (k: string) => (stat[k] = (stat[k] ?? 0) + 1);
    if (c.st) { let near = false; for (let a = -2; a <= 2 && !near; a++) for (let b = -2; b <= 2 && !near; b++) for (const o of occ.get((gx + a + 9000) * 20000 + gz + b + 9000) ?? []) if (o.pr === 0 && SPECIES[o.sp].cls === 'tree' && (o.x - c.x) ** 2 + (o.z - c.z) ** 2 < 64) { near = true; break; } if (near) { tell('besideMapped'); continue; } }
    if ((c.row && rand01(c.x, c.z, 91) < 0.2) || (c.st && !c.vault && rand01(c.x, c.z, 92) < 0.1)) { tell('thinned'); continue; }
    if (tree) { const v = viewAt(c.x, c.z, SPECIES[c.sp].r * c.s); if (v === 2 && (c.pr > 0 || rand01(c.x, c.z, 93) < 0.6)) { tell('viewDropped'); continue; } if (v) { c.fl = (c.fl ?? 0) | FLAG.slim; tell('viewSlim'); } }
    { const v = deckVerdict(c, T.heightAt(c.x, c.z)); if (v !== 'ok') tell('deck_' + v); if (v === 'drop') continue; }
    if (tree) { const v = headVerdict(c); if (v !== 'ok') tell('head_' + v); if (v === 'drop') continue; }
    keep.push(c); bySp[c.sp]++;
  }
  if (!keep.length) continue; void r; const big = keep.filter((c) => SPECIES[c.sp].cls !== 'small'), tiny = keep.filter((c) => SPECIES[c.sp].cls === 'small'); const buf = enc([...big, ...tiny], ox, oz, TILE, big.length); fs.writeFileSync(path.join(OUT, 'n', `${cx}_${cz}.bin`), buf); bytes += buf.length; nearIdx.push(`${cx}_${cz}`);
  for (const c of keep) { const s = SPECIES[c.sp]; if (s.cls !== 'tree') continue; totalTrees++; const h = s.h * c.s; if (rand01(c.x, c.z, 41) > (h > 7 ? 0.46 : 0.2)) continue; const k = Math.floor(c.x / FAR_TILE) + '_' + Math.floor(c.z / FAR_TILE); let l = farSets.get(k); if (!l) farSets.set(k, (l = [])); l.push(c); }
}
let farN = 0; for (const [k, l] of farSets) { const [cx, cz] = k.split('_').map(Number); const b = enc(l, cx * FAR_TILE, cz * FAR_TILE, FAR_TILE, l.length); bytes += b.length; farN += l.length; fs.writeFileSync(path.join(OUT, 'f', k + '.bin'), b); }
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ version: 1, tile: TILE, farTile: FAR_TILE, near: nearIdx, far: [...farSets.keys()], counts: Object.fromEntries(SPECIES.map((s) => [s.name, bySp[s.id]])) }));
fs.mkdirSync(FINAL, { recursive: true }); for (const d of ['n', 'f', 'index.json']) { const old = path.join(OUT, '_' + d); fs.rmSync(old, { recursive: true, force: true }); if (fs.existsSync(path.join(FINAL, d))) fs.renameSync(path.join(FINAL, d), old); fs.renameSync(path.join(OUT, d), path.join(FINAL, d)); fs.rmSync(old, { recursive: true, force: true }); }
log(`trees ${totalTrees}, all plants ${bySp.reduce((a, b) => a + b, 0)}, far ${farN}, tiles ${nearIdx.length}+${farSets.size}, ${(bytes / 1e6).toFixed(1)} MB`); log(SPECIES.map((s) => `${s.name}:${bySp[s.id]}`).join(' ')); log(stat); void geoToWorld; void streetSpecies;
