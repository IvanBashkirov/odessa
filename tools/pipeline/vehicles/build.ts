// Parked cars of the whole city → public/data/vehicles/parked/<cx>_<cz>.bin + index.json
//   pnpm exec tsx tools/pipeline/vehicles/build.ts
// record (12 bytes): u16 x, u16 z (chunk-local /65536*256) · u16 heading (/65536*360) · u8 type · u8 flags · u32 seed (low byte: the ground under wheels 0-3, 2 bits each)
//   flags: 1 right wheels on the kerb · 2 left wheels on the kerb · 4 abandoned · 8 on open ground · bits 4-7 density rank 0..15
import fs from 'node:fs';
import path from 'node:path';
import { loadOsm, toPolygons, project } from '../../lib/osm.ts';
import { loadRoads, RoadMask } from '../roads/lib.ts';
import { districtAt } from '../gazetteer/lib.ts';
import { pointInRing } from '../../../src/shared/geom.ts';
import { mulberry32, hash3, weighted } from '../../../src/shared/rng.ts';
import { loadSolids } from './obstacles.ts';
import { CATALOG } from '../../../src/systems/vehicles/catalog.ts';

const OUT = process.argv[2] ?? 'public/data/vehicles/parked', CH = 256;
const fleet = JSON.parse(fs.readFileSync('public/data/vehicles/fleet.json', 'utf8')).types;
const TYPES = Object.keys(CATALOG).filter((t) => CATALOG[t].parkable && fleet[t]);
const dim = TYPES.map((t) => ({ l: fleet[t].meta.length as number, w: fleet[t].meta.width as number }));
const R = loadRoads(), G = R.graph;

// ───────────── obstacle grids
class Grid<T> { m = new Map<number, T[]>(); constructor(readonly c: number) {} k(i: number, j: number) { return (i + 5000) * 10007 + j + 5000; }
  add(x0: number, z0: number, x1: number, z1: number, v: T) { const c = this.c; for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) for (let j = Math.floor(z0 / c); j <= Math.floor(z1 / c); j++) { const k = this.k(i, j); const a = this.m.get(k); if (a) a.push(v); else this.m.set(k, [v]); } }
  at(x: number, z: number): T[] { return this.m.get(this.k(Math.floor(x / this.c), Math.floor(z / this.c))) ?? []; } }
const bounds = (r: ArrayLike<number>) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); } return [a, b, c, d] as const; };
interface Ring { r: number[]; b: readonly [number, number, number, number]; holes: number[][] }
const bg = new Grid<Ring>(16); const garages: number[][] = [];
for (const e of loadOsm('buildings')) { const t = e.tags ?? {}; if (t.building === 'roof' || t.building === 'carport' || Number(t.min_height ?? 0) > 2) continue; for (const p of toPolygons(e)) { if (p.outer.length < 6) continue; const o = { r: p.outer, b: bounds(p.outer), holes: p.holes }; bg.add(...o.b, o); if (/^garages?$/.test(t.building ?? '')) garages.push(p.outer); } }
interface Pt { x: number; z: number; r: number } const pg = new Grid<Pt>(8); const addPt = (x: number, z: number, r: number) => pg.add(x - r, z - r, x + r, z + r, { x, z, r });
try { const b = fs.readFileSync('public/data/infra/poles.bin'); const f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); for (let i = 0; i + 1 < f.length; i += 2) addPt(f[i], f[i + 1], 0.35); console.log('poles', f.length / 2); } catch { console.log('no poles'); }
try { // trees; shrubs count too, but with a small radius
  const dir = 'public/data/vegetation/n'; let n = 0; for (const f of fs.readdirSync(dir)) { const [cx, cz] = f.replace('.bin', '').split('_').map(Number); const b = fs.readFileSync(path.join(dir, f)); const k = b.readUInt32LE(4); for (let i = 0; i < k; i++) { const o = 8 + i * 10; addPt((cx + b.readUInt16LE(o) / 65536) * 512, (cz + b.readUInt16LE(o + 2) / 65536) * 512, 0.4); n++; } } console.log('plants', n);
} catch { console.log('no trees'); }
for (const e of loadOsm('nodes')) { const t = e.tags ?? {}; if (e.type === 'node' && (t.barrier || t.amenity || t.shop || t.historic || t.tourism)) { const p = project([{ lat: e.lat, lon: e.lon }]); addPt(p[0], p[1], t.barrier ? 0.6 : 1.4); } }
// tram / rail and carriage arches
interface Seg { ax: number; az: number; bx: number; bz: number; r: number } const sg = new Grid<Seg>(16);
const addLine = (p: ArrayLike<number>, r: number) => { for (let i = 0; i + 3 < p.length; i += 2) sg.add(Math.min(p[i], p[i + 2]) - r, Math.min(p[i + 1], p[i + 3]) - r, Math.max(p[i], p[i + 2]) + r, Math.max(p[i + 1], p[i + 3]) + r, { ax: p[i], az: p[i + 1], bx: p[i + 2], bz: p[i + 3], r }); };
for (const t of R.tracks.edges) if (!t.tunnel) addLine(t.pts, 1.75);
try { for (const p of JSON.parse(fs.readFileSync('public/data/roads/passages.json', 'utf8')).passages) { const q = p.pts as number[]; const n = q.length; const ext = (ax: number, az: number, bx: number, bz: number) => { const l = Math.hypot(ax - bx, az - bz) || 1; return [ax + ((ax - bx) / l) * 7, az + ((az - bz) / l) * 7]; }; addLine([...ext(q[0], q[1], q[2], q[3]), ...q, ...ext(q[n - 2], q[n - 1], q[n - 4], q[n - 3])], p.width / 2 + 0.5); } } catch { /* */ }
try { // café terraces, kiosks, laundry; and every fence and wall the props layer builds
  for (const [x, z, r] of JSON.parse(fs.readFileSync('public/data/props/keepout.json', 'utf8'))) addPt(x, z, r); let n = 0; const dir = 'public/data/props/t';
  for (const f of fs.readdirSync(dir)) for (const [k, c] of Object.entries<any>(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).c)) { const [cx, cz] = k.split('_').map(Number); for (const b of c.b ?? []) { const q = b[b.length - 1]; if (!Array.isArray(q)) continue; addLine(q.map((v: number, i: number) => (i & 1 ? cz : cx) * 128 + v / 100), 0.15); n++; } } console.log('barriers', n);
} catch (e) { console.log('no props', String(e).slice(0, 80)); }
for (const w of loadOsm('areas')) if (w.type === 'way' && (w.tags?.barrier || w.tags?.natural === 'water' || w.tags?.leisure === 'playground' || w.tags?.leisure === 'pitch')) addLine(project(w.geometry), 0.25);
const water: Ring[] = []; for (const w of loadOsm('areas')) if (/playground|pitch|swimming_pool|garden/.test(w.tags?.leisure ?? '') || w.tags?.natural === 'water' || w.tags?.natural === 'beach' || w.tags?.landuse === 'cemetery') for (const p of toPolygons(w)) if (p.outer.length >= 6) water.push({ r: p.outer, b: bounds(p.outer), holes: [] }); const wg = new Grid<Ring>(32); for (const w of water) wg.add(...w.b, w);
const eg = new Grid<number>(24); for (let i = 0; i < G.edgeCount; i++) { const e = G.edge(i), p = e.pts, r = e.width / 2 + 1; for (let k = 0; k + 3 < p.length; k += 2) eg.add(Math.min(p[k], p[k + 2]) - r, Math.min(p[k + 1], p[k + 3]) - r, Math.max(p[k], p[k + 2]) + r, Math.max(p[k + 1], p[k + 3]) + r, i); }
// no-parking ground: landmark clear zones, pedestrian streets and squares, plazas and paths; and room to open every gate
const nz = new Grid<Ring>(32), ped = new Grid<Ring>(32); const addRing = (g: Grid<Ring>, r: number[]) => g.add(...bounds(r), { r, b: bounds(r), holes: [] });
let taxiRank: { pos: [number, number]; heading: number }[] = [];
try { const Z = JSON.parse(fs.readFileSync('public/data/landmarks/zones.json', 'utf8')) as { clear: Record<string, { landmark: string; ring: number[] | [number, number][] }[]> }; const own = new Set((Z.clear.vehicles ?? []).map((c) => c.landmark)); let n = 0;
  for (const [layer, a] of Object.entries(Z.clear)) for (const c of a) if (layer === 'vehicles' || layer === '*' || ((layer === 'props' || layer === 'roads') && !own.has(c.landmark))) { addRing(nz, (c.ring as any[]).flat()); n++; } console.log('clear rings', n);
} catch (e) { console.log('no landmark zones', String(e).slice(0, 80)); }
try { const V = JSON.parse(fs.readFileSync('public/data/landmarks/vokzal.json', 'utf8')); addRing(nz, V.forecourt.ring.flat()); taxiRank = V.taxiRank.cars; for (const c of taxiRank) addRing(nz, [[-6, -6], [6, -6], [6, 6], [-6, 6]].flatMap(([a, b]) => [c.pos[0] + a, c.pos[1] + b])); } catch { console.log('no station data'); }
// Theatre square: the open ground before the Opera's entrance, from the steps to the mouth of Rishelievska
{ const Z = JSON.parse(fs.readFileSync('public/data/landmarks/zones.json', 'utf8')).landmarks.find((l: any) => l.id === 'opera'); if (Z) { const r: number[] = []; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; r.push(Z.x + Math.cos(a) * 82, Z.z + Math.sin(a) * 82); } addRing(nz, r); } }
for (const e of loadOsm('areas')) if (e.tags?.place === 'square' || e.tags?.highway === 'pedestrian') for (const p of toPolygons(e)) if (p.outer.length >= 6) addRing(ped, p.outer);
for (const e of loadOsm('highways')) if (e.tags?.highway === 'pedestrian' && (e.type === 'relation' || e.tags.area === 'yes')) for (const p of toPolygons(e)) if (p.outer.length >= 6) addRing(ped, p.outer);
class FastMask extends RoadMask { private q = new Map<string, { k: 'c' | 's' | 'p' | 'r'; b: readonly [number, number, number, number]; p: number[][] }[]>(); // same answers as RoadMask.at, with bounding boxes
  override at(x: number, z: number) { const cx = Math.floor(x / CH), cz = Math.floor(z / CH), key = cx + '_' + cz; let l = this.q.get(key); if (!l) { l = []; const t = this.tile(cx, cz); if (t) for (const k of ['c', 'r', 's', 'p'] as const) for (const p of (t[k] ?? []) as number[][][]) l.push({ k, b: bounds(p[0]), p }); this.q.set(key, l); }
    for (const o of l) if (x >= o.b[0] && x <= o.b[2] && z >= o.b[1] && z <= o.b[3] && pointInRing(x, z, o.p[0]) && !o.p.slice(1).some((h) => pointInRing(x, z, h))) return o.k; return null; } }
const mask = new FastMask(), pathAt = (x: number, z: number) => { const t = mask.tile(Math.floor(x / CH), Math.floor(z / CH)); return !!t && mask.at(x, z) === 'p'; };
const gates: Pt[] = []; try { const dir = 'public/data/props/t'; for (const f of fs.readdirSync(dir)) for (const [k, c] of Object.entries<any>(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).c)) { const [cx, cz] = k.split('_').map(Number); for (const g of c.g ?? []) gates.push({ x: cx * 128 + g[1] / 100, z: cz * 128 + g[2] / 100, r: g[4] >= 200 ? g[4] / 200 + 1.2 : 1.1 }); } } catch { /* */ }
const gg = new Grid<Pt>(8); for (const g of gates) gg.add(g.x - g.r, g.z - g.r, g.x + g.r, g.z + g.r, g); console.log('gates', gates.length);
const solids = loadSolids(); console.log('solids', solids.n);
const byLandmark = { zone: 0, pedestrian: 0, path: 0, gate: 0, solid: 0, paving: 0 };
const segD = (x: number, z: number, ax: number, az: number, bx: number, bz: number) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz; let t = l ? ((x - ax) * dx + (z - az) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const lineD = (x: number, z: number, p: ArrayLike<number>) => { let d = 1e9; for (let i = 0; i + 3 < p.length; i += 2) d = Math.min(d, segD(x, z, p[i], p[i + 1], p[i + 2], p[i + 3])); return d; };

// ───────────── placement
interface Car { x: number; z: number; h: number; t: number; f: number; seed: number; hl: number; hw: number; s: number; c: number }
const placed = new Grid<Car>(12); const out: Car[] = []; const counts: Record<string, number> = {}; const rej: Record<string, number> = {};
const no = (k: string) => { rej[k] = (rej[k] ?? 0) + 1; return false; };
// every tyre stands wholly on one surface: slide the car sideways off a kerb edge (up to 36 cm), else leave the place empty
let shifted = 0; const feet = TYPES.map((t) => { const w = fleet[t].meta.wheels as { x: number; z: number }[]; return w.length ? w : [[.7, -1.2], [-.7, -1.2], [.7, 1.2], [-.7, 1.2]].map(([x, z]) => ({ x, z })); });
function level(x: number, z: number, h: number, t: number): number | null {
  const s = Math.sin(h), c = Math.cos(h); let soft = false;
  for (const o of [0, .09, -.09, .18, -.18, .27, -.27, .36, -.36]) { let bad = 0; for (const w of feet[t]) { let a: string | null | undefined; for (const q of [-.17, 0, .17]) { const l = w.x + o + q, m = mask.at(x + c * l - s * w.z, z + s * l + c * w.z); if (a === undefined) a = m; else if (a !== m) bad = Math.max(bad, m === 's' || a === 's' || m === 'p' || a === 'p' ? 2 : 1); } if (bad === 2) break; } if (!bad) return o; if (o === 0 && bad === 1) soft = true; }
  return soft ? 0 : null;
}
/** own = road edge the car stands along (may stick into it); road = allow standing on any carriageway */
function put(kind: string, x0: number, z0: number, h: number, t: number, f: number, seed: number, own = -1): boolean {
  const o = kind === 'taxi' ? 0 : level(x0, z0, h, t); if (o === null) return no('wheel on a kerb edge'); if (o) shifted++;
  const x = x0 + Math.cos(h) * o, z = z0 + Math.sin(h) * o;
  const hl = dim[t].l / 2, hw = dim[t].w / 2, s = Math.sin(h), c = Math.cos(h); // forward (s,-c), right (c,s)
  const P: number[] = []; for (const [a, b] of [[1, 1], [1, 0], [1, -1], [0, 1], [0, -1], [-1, 1], [-1, 0], [-1, -1], [0, 0], [0.5, 1], [-0.5, 1], [0.5, -1], [-0.5, -1]]) P.push(x + s * hl * a * 1.03 + c * (hw + 0.12) * b, z - c * hl * a * 1.03 + s * (hw + 0.12) * b);
  for (let i = 0; i < P.length; i += 2) { const px = P[i], pz = P[i + 1];
    for (const b of bg.at(px, pz)) if (px > b.b[0] && px < b.b[2] && pz > b.b[1] && pz < b.b[3] && pointInRing(px, pz, b.r) && !b.holes.some((q) => pointInRing(px, pz, q))) return no('building');
    for (const b of wg.at(px, pz)) if (pointInRing(px, pz, b.r)) return no('area');
    for (const q of sg.at(px, pz)) if (segD(px, pz, q.ax, q.az, q.bx, q.bz) < q.r) return no('line');
    if (kind !== 'lot') for (const e of eg.at(px, pz)) if (e !== own) { const E = G.edge(e); if (E.tunnel || E.bridge) continue; if (lineD(px, pz, E.pts) < E.width / 2 + (E.cls === 'service' ? 0.1 : 0.6)) { const O = own >= 0 ? G.edge(own) : null; if (O && (O.a === E.a || O.b === E.b || O.a === E.b || O.b === E.a) && E.names && O.names === E.names) continue; return no('road'); } } }
  for (const p of pg.at(x + s * hl * 0.6, z - c * hl * 0.6).concat(pg.at(x, z), pg.at(x - s * hl * 0.6, z + c * hl * 0.6))) { const dx = p.x - x, dz = p.z - z, a = Math.abs(dx * s - dz * c), b = Math.abs(dx * c + dz * s); if (a < hl + p.r + 0.1 && b < hw + p.r) return no('pole/tree'); }
  const g = 0.32; for (const o of new Set(placed.at(x, z).concat(placed.at(x + s * hl, z - c * hl), placed.at(x - s * hl, z + c * hl)))) { const dx = o.x - x, dz = o.z - z, cr = Math.abs(s * o.s + c * o.c), sr = Math.abs(c * o.s - s * o.c);
    const A = Math.abs(dx * s - dz * c), B = Math.abs(dx * c + dz * s), C = Math.abs(dx * o.s - dz * o.c), D = Math.abs(dx * o.c + dz * o.s);
    if (A < hl + o.hl * cr + o.hw * sr + g && B < hw + o.hl * sr + o.hw * cr + g && C < o.hl + hl * cr + hw * sr + g && D < o.hw + hl * sr + hw * cr + g) return no('car'); }
  if (kind !== 'taxi') for (let i = 0; i < P.length; i += 2) { const px = P[i], pz = P[i + 1];
    for (const b of nz.at(px, pz)) if (pointInRing(px, pz, b.r)) { byLandmark.zone++; return no('landmark zone'); }
    for (const b of ped.at(px, pz)) if (pointInRing(px, pz, b.r)) { byLandmark.pedestrian++; return no('pedestrian'); }
    for (const e of eg.at(px, pz)) { const E = G.edge(e); if (E.cls === 'pedestrian' && !E.tunnel && lineD(px, pz, E.pts) < E.width / 2 + 0.6) { byLandmark.pedestrian++; return no('pedestrian'); } }
    if (pathAt(px, pz)) { byLandmark.path++; return no('path/plaza'); }
    for (const q of gg.at(px, pz)) if (Math.hypot(px - q.x, pz - q.z) < q.r) { byLandmark.gate++; return no('gate'); } }
  const S = solids.hit(x, z, h, hl, hw, 0.12); if (S) { byLandmark.solid++; return no('solid:' + S.what); }
  if (kind !== 'taxi') { // pavements: none in the centre, elsewhere two wheels on the kerb at most
    const strict = STRICT.test(kindAt(x, z)) || STRICT.test(districtAt(x, z)?.kind ?? ''); let on = 0; for (const [a, b] of strict ? [[.95, .8], [.95, -.8], [0, .8], [0, 0], [0, -.8], [-.95, .8], [-.95, -.8], [.5, .8], [.5, -.8], [-.5, .8], [-.5, -.8], [.9, .75], [.9, -.75], [0, .75], [0, -.75], [-.9, .75], [-.9, -.75]] : [[.6, -.1], [.6, .1], [0, -.1], [0, .1], [-.6, -.1], [-.6, .1]]) { const m = mask.at(x + s * hl * a + c * hw * b, z - c * hl * a + s * hw * b); if (m === 's' || m === 'p') on++; }
    if (on) { byLandmark.paving++; return no('paving'); } }
  // low byte of the seed = what each tyre stands on, 2 bits a wheel (0 ask the game, 1 carriageway, 2 pavement, 3 bare ground): the game's own surface raster is too coarse at a kerb
  let on4 = 0; feet[t].slice(0, 4).forEach((w, i) => { const m = mask.at(x + c * w.x - s * w.z, z + s * w.x + c * w.z); on4 |= (m === 'c' ? 1 : m === 's' ? 2 : m === null ? 3 : 0) << (i * 2); }); seed = ((seed & ~255) | on4) >>> 0;
  const car: Car = { x, z, h, t, f: f | (Math.floor(((hash3(seed, 77) >>> 0) / 4294967296) * 16) << 4), seed, hl, hw, s, c }; out.push(car); const rad = hl + 0.5; placed.add(x - rad, z - rad, x + rad, z + rad, car); counts[kind] = (counts[kind] ?? 0) + 1; tally(x, z)[t]++; return true;
}
const kindCache = new Map<string, string>(); const kindAt = (x: number, z: number) => { const k = Math.floor(x / 32) + '_' + Math.floor(z / 32); let v = kindCache.get(k); if (!v) kindCache.set(k, (v = districtAt(x, z)?.kind ?? 'private')); return v!; };
// no model may dominate a street view: its weight falls as its share of the cars within ~60 m grows, to nothing at 13.5 %
const TC = 40, near = new Map<string, Uint16Array>(); function tally(x: number, z: number) { const k = Math.floor(x / TC) + '_' + Math.floor(z / TC); let a = near.get(k); if (!a) near.set(k, (a = new Uint16Array(TYPES.length))); return a; }
const _n = new Uint16Array(TYPES.length);
const choose = (kind: string, rng: () => number, max: number, x: number, z: number) => { _n.fill(0); let n = 0; const cx = Math.floor(x / TC), cz = Math.floor(z / TC); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const a = near.get(cx + i + '_' + (cz + j)); if (a) for (let k = 0; k < a.length; k++) { _n[k] += a[k]; n += a[k]; } }
  const w = TYPES.map((t, i) => { const v = dim[i].l > max || CATALOG[t].cls === 'scooter' ? 0 : CATALOG[t].weights[kind] ?? CATALOG[t].weights.default ?? 0; const share = (_n[i] + .5) / (n + 4); return [i, v * Math.max(.002, 1 - share / .135)] as [number, number]; }); return weighted(rng, w); };
const STRICT = /historic_center|resort|beach|park/;
/** how far (m) a parked car reaches into the path of a car driving in lane: offset `off` from the road edge. Lane centres as in traffic/lanes.ts */
function clash(i: number, e: ReturnType<typeof G.edge>, side: 'L' | 'R', off: number, w: number): number {
  const lat = (e.width / 2 + off) * (side === 'R' ? 1 : -1); let v = -9;
  for (let l = 0; l < e.lanesF + e.lanesB; l++) { const d = l < e.lanesF ? 1 : -1, o = G.laneOffset(i, l) * d, k = d > 0 ? l : l - e.lanesF, c = (e.lanesF && e.lanesB ? Math.max(1.35 + 2.7 * ((d > 0 ? e.lanesF : e.lanesB) - 1 - k), o) : o) * d; v = Math.max(v, .88 + w / 2 - Math.abs(lat - c)); }
  return v;
}
const OCC: Record<string, number> = { historic_center: .9, moldavanka: .5, old_suburb: .3, stalinist: .62, khrushchyovka: .5, panel: .55, private: .1, resort: .62, port: .3, industrial: .3, modern: .7, park: .3, village: .05, beach: .5, water: 0 };
const YARD: Record<string, number> = { historic_center: .42, moldavanka: .3, old_suburb: .16, stalinist: .38, khrushchyovka: .42, panel: .46, private: .05, resort: .22, port: .2, industrial: .2, modern: .4, park: .05, village: .03, beach: .12, water: 0 };

// 0 · the taxi rank at the station (flags 1+2 together = a taxi with its roof sign)
taxiRank.forEach((c, i) => put('taxi', c.pos[0], c.pos[1], (c.heading * Math.PI) / 180, TYPES.indexOf(['lanos', 'saloon', 'lanos', 'hybrid', 'lanos', 'citycar'][i % 6]), 3, hash3(i, 4021)));

// 1 · parking areas
const areas = loadOsm('areas'); let lots = 0;
for (const e of areas) { const t = e.tags ?? {}; if (t.amenity !== 'parking' && t.amenity !== 'parking_space') continue; if (/multi|underground|boxes|carports|rooftop/.test(t.parking ?? '') || t.building) continue;
  for (const pol of toPolygons(e)) { const r = pol.outer, n = r.length / 2; if (n < 3) continue; const rng = mulberry32(hash3(e.id, 5)); lots++;
    // long axis = direction of the longest edge
    let bl = 0, ux = 1, uz = 0, A = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = r[j * 2] - r[i * 2], dz = r[j * 2 + 1] - r[i * 2 + 1], l = Math.hypot(dx, dz); A += r[i * 2] * r[j * 2 + 1] - r[j * 2] * r[i * 2 + 1]; if (l > bl) { bl = l; ux = dx / l; uz = dz / l; } } A = Math.abs(A / 2);
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (let i = 0; i < n; i++) { const u = r[i * 2] * ux + r[i * 2 + 1] * uz, v = -r[i * 2] * uz + r[i * 2 + 1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const W = v1 - v0, L = u1 - u0; const cx = ((u0 + u1) / 2) * ux - ((v0 + v1) / 2) * uz, cz = ((u0 + u1) / 2) * uz + ((v0 + v1) / 2) * ux; const kind = kindAt(cx, cz); const fill = Math.min(.95, (OCC[kind] ?? .5) * .85 + .12) * (.72 + rng() * .4);
    const inside = (x: number, z: number) => pointInRing(x, z, r) && !pol.holes.some((h) => pointInRing(x, z, h));
    const along = Math.atan2(ux, -uz), across = along + Math.PI / 2;
    const cell = (u: number, v: number, par: boolean, nose: number) => { const jx = u + (rng() - .5) * .18, jz = v + (rng() - .5) * .4; const x = jx * ux - jz * uz, z = jx * uz + jz * ux; const ty = choose(kind, rng, 5.6, x, z); if (rng() > fill) return; const flip = rng() < .22 ? Math.PI : 0; const h = (par ? along + flip : across + (nose > 0 ? Math.PI : 0) + flip) + (rng() - .5) * .05; if (!inside(x, z)) return; const s = Math.sin(h), c = Math.cos(h), q = dim[ty].l / 2 - .55; if (!inside(x + s * q, z - c * q) || !inside(x - s * q, z + c * q)) return; put('lot', x, z, h, ty, rng() < .008 ? 4 : 0, hash3(e.id, Math.round(u * 10), Math.round(v * 10))); };
    if (t.amenity === 'parking_space') { cell((u0 + u1) / 2, (v0 + v1) / 2, L > W, 1); continue; }
    if (W < 3.6) for (let u = u0 + 2.9; u < u1 - 2.2; u += 5.9) cell(u, (v0 + v1) / 2, true, 1);
    else if (W < 11) for (let u = u0 + 1.4; u < u1 - 1; u += 2.6) cell(u, W > 6.5 ? v0 + 2.55 : (v0 + v1) / 2, false, 1);
    else { const rows: [number, number][] = [[v0 + 2.6, 1], [v1 - 2.6, -1]]; for (let v = v0 + 5.1 + 6 + 2.5; v < v1 - 5.1 - 8.5; v += 16) { rows.push([v, -1]); if (v + 5 < v1 - 5.1 - 6 - 2.4) rows.push([v + 5, 1]); } for (const [v, nose] of rows) for (let u = u0 + 1.5, k = 0; u < u1 - 1; u += 2.6, k++) if (k % 24 !== 23) cell(u, v, false, nose); }
    void A;
  } }

// 2 · kerbs
for (let i = 0; i < G.edgeCount; i++) { const e = G.edge(i); if (e.tunnel || e.bridge || e.passage || e.length < 9 || e.layer !== 0) continue; if (/trunk|link|track|pedestrian/.test(e.cls) || e.ys) continue; const svc = e.cls === 'service' || e.cls === 'living_street';
  for (const side of ['L', 'R'] as const) { const lane = side === 'R' ? e.parkR : e.parkL; const walk = side === 'R' ? e.walkR : e.walkL; const mid = G.sideAt(i, side, e.length / 2, 0); const kind = kindAt(mid.x, mid.z); const rng = mulberry32(hash3(i, side === 'R' ? 1 : 2, 91)); let occ: number, off: number, fl = 0, half = false;
    if (lane) { occ = OCC[kind] ?? .4; off = -1.08; }
    else if (e.cls === 'primary' && !e.tram && !e.trolley && e.width >= 13.5 && (side === 'R' ? e.lanesF : e.oneway ? e.lanesF - 1 : e.lanesB) >= 2 && /moldavanka|old_suburb|historic_center|stalinist/.test(kind)) { occ = (OCC[kind] ?? .3) * .9; off = -.1; fl = side === 'R' ? 1 : 2; half = true; } // broad old streets that OSM calls primary (Miasoidivska). The graph has no parking lane there and traffic uses every lane, so: narrow cars only, two wheels up on the kerb
    else if (e.tram || e.cls === 'primary') continue;
    else if (svc) { if (e.length < 14) continue; occ = (YARD[kind] ?? .1) * (rng() < .3 ? 1.5 : 1) * (side === 'L' && rng() < .55 ? .15 : 1); const lawn = rng() < .35; off = e.width >= 5.5 ? -.95 : lawn ? 1.25 : .3; fl = off > 1 ? 8 : off > 0 ? (side === 'R' ? 1 : 2) : 0; }
    else if (e.cls === 'residential' || e.cls === 'unclassified' || e.cls === 'tertiary') { occ = (OCC[kind] ?? .1) * (kind === 'private' || kind === 'village' ? .9 : .5); const priv = /private|village|old_suburb/.test(kind); off = e.width >= 7.4 ? -1.05 : priv ? (walk > 0 ? .1 : 1.2) : walk >= 1.8 ? .25 : 1; fl = off > .9 ? 8 : off > -.5 ? (side === 'R' ? 1 : 2) : 0; }
    else continue;
    // busier near the middle of blocks and in clumps
    const sp = G.openSpans(i, side); for (let k = 0; k + 1 < sp.length; k += 2) { let s = sp[k] + 1.2 + rng() * 2; const end = sp[k + 1] - 1.2; let clump = rng();
      while (s < end - 3) { const at = G.sideAt(i, side, s, 0), ty = choose(kind, rng, lane ? 7 : 5.6, at.x, at.z); const l = dim[ty].l; if (s + l > end) break; if (half && dim[ty].w > 1.8) { s += .4; continue; } if (rng() < .14) clump = rng(); const p = Math.min(.97, occ * (.55 + clump * .9)); if (rng() > p) { s += l + 1 + rng() * 2; continue; }
        const q = G.sideAt(i, side, s + l / 2, off + (half ? 0 : (rng() - .5) * .16) + (off < 0 && !half ? (1.6 - dim[ty].w) * -.5 : 0)); let h = Math.atan2(q.tx, -q.tz); const fwd = e.oneway || side === 'R'; if (!fwd) h += Math.PI; const wrong = !e.oneway && rng() < (svc ? .45 : .16); if (wrong) h += Math.PI; h += (rng() - .5) * .045; let f = fl; if (f & 3 && (wrong ? 1 : 0) + (fwd ? 0 : 1) === 1) f = side === 'R' ? 2 : 1; else if (f & 3) f = fwd ? (side === 'R' ? 1 : 2) : side === 'L' ? 1 : 2;
        const old = TYPES[ty].match(/zhig|volga|zapor|samara|moskvich|slavuta/); if (svc && old && rng() < .10) f |= 4; else if (old && rng() < .02) f |= 4;
        const sd = hash3(i, k * 1000 + Math.round(s * 10), side === 'R' ? 1 : 2);
        if (svc || lane) { if (lane && clash(i, e, side, -1.08, dim[ty].w) > .3) { s += l; continue; } put(svc ? 'yard' : 'kerb', q.x, q.z, h, ty, f, sd, i); }
        else { let ok = false; const r = side === 'R' ? 1 : -1; for (const o of half ? [-.1, -.25, -.4] : [off, .9, .5, .2, -.1, -.4, -1.05]) { if (o > off + .01 || clash(i, e, side, o, dim[ty].w) > .1) continue; const ff = o > .85 ? 8 : o > -.5 ? fl & 3 ? f & 3 : side === 'R' === !(wrong) ? 1 : 2 : 0, a = o - off; if ((ok = put(half ? 'half' : 'verge', q.x - q.tz * r * a, q.z + q.tx * r * a, h, ty, (f & 4) | ff, sd, i))) break; } if (!ok) { s += .8; continue; } } // feel for a place between the trees that leaves the traffic lanes clear
        s += l + .75 + rng() * rng() * 2.4; } } } }

// 3 · in front of garage rows
garages.forEach((r, gi) => { const n = r.length / 2; let bi = 0, bl = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(r[j * 2] - r[i * 2], r[j * 2 + 1] - r[i * 2 + 1]); if (l > bl) { bl = l; bi = i; } } const rng = mulberry32(hash3(gi, 33)); const j = (bi + 1) % n, ax = r[bi * 2], az = r[bi * 2 + 1], ux = (r[j * 2] - ax) / bl, uz = (r[j * 2 + 1] - az) / bl; let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += r[i * 2] / n; cz += r[i * 2 + 1] / n; }
  const sd = (cx - ax) * -uz + (cz - az) * ux > 0 ? -1 : 1; const kind = kindAt(cx, cz); for (let s = 2.2; s < bl - 1.6; s += 3.3) if (rng() < .1) { const ty = choose(rng() < .6 ? 'private' : kind, rng, 5, ax + ux * s, az + uz * s); const d = dim[ty].l / 2 + .7 + rng() * .8; put('garage', ax + ux * s - uz * sd * d, az + uz * s + ux * sd * d, Math.atan2(-uz * sd, -ux * sd) + (rng() < .7 ? 0 : Math.PI) + (rng() - .5) * .08, ty, rng() < .09 ? 4 : 8, hash3(gi, Math.round(s * 10), 9)); } });

// ───────────── write
fs.mkdirSync(OUT, { recursive: true }); const put1 = (f: string, d: Buffer | string) => { const t = path.join(OUT, '.' + f + '.tmp'); fs.writeFileSync(t, d); fs.renameSync(t, path.join(OUT, f)); }; const tiles = new Map<string, Car[]>(); for (const c of out) { const k = Math.floor(c.x / CH) + '_' + Math.floor(c.z / CH); const a = tiles.get(k); if (a) a.push(c); else tiles.set(k, [c]); }
for (const [k, a] of tiles) { const [cx, cz] = k.split('_').map(Number); const b = Buffer.alloc(a.length * 12); a.forEach((c, i) => { const o = i * 12; b.writeUInt16LE(Math.min(65535, Math.floor((c.x / CH - cx) * 65536)), o); b.writeUInt16LE(Math.min(65535, Math.floor((c.z / CH - cz) * 65536)), o + 2); b.writeUInt16LE(Math.floor((((c.h / (2 * Math.PI)) % 1) + 1) % 1 * 65536) & 65535, o + 4); b[o + 6] = c.t; b[o + 7] = c.f; b.writeUInt32LE(c.seed >>> 0, o + 8); }); put1(k + '.bin', b); }
put1('index.json', JSON.stringify({ version: 1, lifts: 1, types: TYPES, total: out.length, tiles: Object.fromEntries([...tiles].map(([k, a]) => [k, a.length])) }));
for (const f of fs.readdirSync(OUT)) if (f.endsWith('.bin') && !tiles.has(f.slice(0, -4))) fs.rmSync(path.join(OUT, f));
console.log('kept off', byLandmark, 'slid off a kerb edge', shifted);
const top = [...tiles].sort((a, b) => b[1].length - a[1].length).slice(0, 6).map(([k, a]) => k + ':' + a.length).join(' '); console.log({ lots, total: out.length, tiles: tiles.size, counts, rejected: rej }); console.log('densest', top);
