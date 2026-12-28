// Where props may not stand: landmark clear rings, other layers' furniture, public carriageways, tram tracks, yard arches, and
// (for the generic yard life) the yards furnished by the courtyards layer. Used by the build and by check.ts.
import fs from 'node:fs';
import { loadRoads } from '../roads/lib.ts';
import { CATALOG, type PropType } from '../../../src/systems/props/catalog.ts';
import { REC as VREC, SPECIES, TILE as VT, crownBaseOf } from '../../../src/systems/vegetation/species.ts';
import { Polys, Segs } from './raster.ts';

const J = (f: string) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const ringA = (r: number[]) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return Math.abs(a / 2); };
export const roads = loadRoads();

// ── landmarks
export const zones = new Polys<string>(), zoneRings: number[][] = [];
{ const z = J('public/data/landmarks/zones.json')?.clear ?? {}; for (const k of ['props', '*']) for (const r of z[k] ?? []) { zones.add([r.ring], r.landmark, ringA(r.ring)); zoneRings.push(r.ring); } }
/** Pieces of mapped fences left out because they trap walkers: [osm id, x, z, radius]. */
export const FENCE_GAPS: [string, number, number, number][] = [
  ['w438072330', -1439.4, 1087.9, 2.75], // Staroportofrankivska: link from house w160639377 to the front fence; closed a pocket that the walk graph leads into
];
export const cleared = (x: number, z: number) => zones.at(x, z).length > 0;
const sup = new Set<string>(J('public/data/landmarks/suppress.json')?.suppressed ?? []);
export const suppressed = (id: string | 0 | undefined) => !!id && sup.has(id);

// ── furniture other layers draw: [x, z, r]
export const taken: [number, number, number][] = [];
{
  const c = J('public/data/landmarks/centre.json'), add = (o: any, r: number) => { if (o && Number.isFinite(o.x) && Number.isFinite(o.z)) taken.push([o.x, o.z, r]); };
  if (c) { add(c.bandstand, (c.bandstand?.r ?? 5) + 1); for (const o of c.artists ?? []) add(o, 1.3); for (const o of c.flowerMarket ?? []) add(o, 1.8); for (const o of c.chess ?? []) add(o, 1.6); for (const o of c.benches ?? []) add(o, 1.8); for (const o of c.buskers ?? []) add(o, 2); add(c.kvass, 2); add(c.debate, 2.5); for (const o of c.photo ?? []) add(o.x !== undefined ? o : o.seat, 2); }
  for (const s of J('public/data/landmarks/privoz-stalls.json')?.stalls ?? []) add(s, 1.6);
  try { for (const f of fs.readdirSync('public/data/beach/spots')) { const b = J('public/data/beach/spots/' + f); for (const [k, r] of [['kiosks', 2.6], ['cabins', 1.2], ['tables', 1.4], ['tower', 2], ['parasols', 1], ['loungers', 1.2]] as const) for (const q of b?.[k] ?? []) if (Array.isArray(q)) taken.push([q[0], q[1], r]); } } catch { /* no beaches yet */ }
}
const tg = new Map<string, [number, number, number][]>(); for (const t of taken) { const k = Math.floor(t[0] / 16) + '_' + Math.floor(t[1] / 16), l = tg.get(k); if (l) l.push(t); else tg.set(k, [t]); }
export function isTaken(x: number, z: number) { const a = Math.floor(x / 16), b = Math.floor(z / 16); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const t of tg.get(a + i + '_' + (b + j)) ?? []) if (Math.hypot(t[0] - x, t[1] - z) < t[2]) return true; return false; }
/** the Health Road carries the beach layer's own benches */
export const TRASA = new Set([29180030, 1089903311]);

// ── public carriageways (residential and up, living and pedestrian streets) and tram tracks
interface Way { h: number; ped: boolean }
const cw = new Segs<Way>(32), tram = new Segs<number>(32);
for (let i = 0; i < roads.graph.edgeCount; i++) { const e = roads.graph.edge(i); if (e.bridge || e.tunnel || e.passage || e.restricted || e.cls === 'service' || e.cls === 'track') continue; cw.add(e.pts, { h: e.width / 2, ped: e.cls === 'pedestrian' }); }
for (const e of roads.tracks.edges) if (e.kind === 'tram' && !e.bridge && !e.tunnel) tram.add(e.pts, 1.3);
const segD = (s: ArrayLike<any>, x: number, z: number) => { const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2)); return Math.hypot(s[0] + dx * t - x, s[1] + dz * t - z); };
export function onStreet(x: number, z: number, inset = 0.3, ped = true) { for (const s of cw.near(x - 14, z - 14, x + 14, z + 14)) if ((ped || !s[4].ped) && segD(s, x, z) < s[4].h - inset) return true; return false; }
export function onTram(x: number, z: number, r = 1.3) { for (const s of tram.near(x - r, z - r, x + r, z + r)) if (segD(s, x, z) < r) return true; return false; }
/** does the span (centre, yaw, width) of a gate or boom touch a public carriageway or a tram track? */
export function spanInStreet(x: number, z: number, yaw: number, w: number) { const c = Math.cos(yaw), s = -Math.sin(yaw), n = Math.max(2, Math.ceil(w / 0.25)); for (let i = 0; i <= n; i++) { const o = (i / n - 0.5) * w; if (onStreet(x + c * o, z + s * o) || onTram(x + c * o, z + s * o)) return true; } return false; }

// ── yard arches: centre line prolonged by 2.4 m at both mouths
export interface Arch { ax: number; az: number; bx: number; bz: number; h: number }
export const arches: Arch[] = []; const ag = new Segs<Arch>(32);
{
  const add = (ax: number, az: number, bx: number, bz: number, w: number) => { const l = Math.hypot(bx - ax, bz - az); if (!(l > 0.05)) return; const ux = ((bx - ax) / l) * 2.4, uz = ((bz - az) / l) * 2.4, a = { ax: ax - ux, az: az - uz, bx: bx + ux, bz: bz + uz, h: Math.max(0.8, w / 2) }; arches.push(a); ag.add([a.ax, a.az, a.bx, a.bz], a); };
  for (const f of fs.readdirSync('public/data/buildings/t')) { const j = J('public/data/buildings/t/' + f); if (j) for (const b of j.b) for (const p of b.P ?? []) add(j.tx * 512 + p.p[0] / 100, j.tz * 512 + p.p[1] / 100, j.tx * 512 + p.p[2] / 100, j.tz * 512 + p.p[3] / 100, p.w); }
}
/** the arch corridor a point (with radius r) lies in */
export function archAt(x: number, z: number, r = 0): Arch | null { for (const s of ag.near(x - r - 4, z - r - 4, x + r + 4, z + r + 4)) { const a = s[4], dx = a.bx - a.ax, dz = a.bz - a.az, l = Math.hypot(dx, dz), t = ((x - a.ax) * dx + (z - a.az) * dz) / l, d = Math.abs((x - a.ax) * dz - (z - a.az) * dx) / l; if (t > -r && t < l + r && d < a.h - 0.1 + r) return a; } return null; }
/** half size of what blocks a walker, 0 = nothing solid */
export function solidR(type: PropType) { let r = 0; for (const o of ((CATALOG as any)[type]?.col ?? []) as any[]) r = Math.max(r, o.k === 'b' ? Math.min(o.w, o.d) / 2 : o.r); return r; }

// ── infra's poles and the crowns of trees
class Pts<V extends [number, number, ...any[]]> { m = new Map<number, V[]>(); k(a: number, b: number) { return (a + 8192) * 16384 + b + 8192; } add(v: V) { const k = this.k(Math.floor(v[0] / 8), Math.floor(v[1] / 8)), l = this.m.get(k); if (l) l.push(v); else this.m.set(k, [v]); }
  *near(x: number, z: number, r: number): Generator<V> { for (let a = Math.floor((x - r) / 8); a <= Math.floor((x + r) / 8); a++) for (let b = Math.floor((z - r) / 8); b <= Math.floor((z + r) / 8); b++) for (const v of this.m.get(this.k(a, b)) ?? []) if (Math.hypot(v[0] - x, v[1] - z) < r) yield v; } }
export { Pts };
export const poles = new Pts<[number, number]>(); try { const b = fs.readFileSync('public/data/infra/poles.bin'); for (let i = 0; i + 7 < b.length; i += 8) poles.add([b.readFloatLE(i), b.readFloatLE(i + 4)]); } catch { /* none yet */ }
/** [x, z, crown radius, lowest leaf] */
export const crowns = new Pts<[number, number, number, number]>();
try { for (const f of fs.readdirSync('public/data/vegetation/n')) { const [cx, cz] = f.split('.')[0].split('_').map(Number), b = fs.readFileSync('public/data/vegetation/n/' + f), n = b.readUInt32LE(0); for (let i = 0; i < n; i++) { const o = 8 + i * VREC, sp = b.readUInt8(o + 4), s = SPECIES[sp]; if (!s || s.cls !== 'tree') continue; const k = 0.35 + (b.readUInt8(o + 6) / 255) * 1.3; crowns.add([cx * VT + (b.readUInt16LE(o) + 0.5) * (VT / 65536), cz * VT + (b.readUInt16LE(o + 2) + 0.5) * (VT / 65536), s.r * k, crownBaseOf(sp) * k]); } } } catch { /* none yet */ }
/** half width and top of what must not poke into leaves */
export const TALL: Partial<Record<string, [number, number]>> = { stop_sign: [0.35, 2.6], flagpole: [0.9, 8], transformer: [1.8, 2.9], notice_board: [0.6, 2] };
export const inCrown = (type: string, x: number, z: number) => { const t = TALL[type]; if (!t) return false; for (const c of crowns.near(x, z, 11)) if (t[1] > c[3] + 0.2 && Math.hypot(c[0] - x, c[1] - z) < c[2] * 0.85 + t[0]) return true; return false; };
/** plates hang ON a pole; graves, junk and wall things keep their own order */
export const hung = (type: string, v: number) => (type === 'stop_sign' && v % 4 >= 2) || type === 'wall_plaque' || type === 'dump_junk' || type === 'grave' || type === 'doormat' || type === 'cellar_hatch';
/** distance from (x,z) to the solid outline of a prop at (px,pz,yaw), 0 inside */
export function solidDist(type: string, px: number, pz: number, yaw: number, x: number, z: number) { const c = Math.cos(yaw), s = Math.sin(yaw), a = (x - px) * c - (z - pz) * s, b = (x - px) * s + (z - pz) * c; let d = Infinity; for (const o of ((CATALOG as any)[type]?.col ?? []) as any[]) { const u = a - (o.x ?? 0), w = b - (o.z ?? 0); d = Math.min(d, o.k === 'c' ? Math.max(0, Math.hypot(u, w) - o.r) : Math.hypot(Math.max(0, Math.abs(u) - o.w / 2), Math.max(0, Math.abs(w) - o.d / 2))); } return d; }
/** does an infra pole stand in the prop, or within 0.6 m of its middle? */
export function poleClash(type: string, x: number, z: number, yaw: number) { for (const p of poles.near(x, z, 4.5)) if (Math.hypot(p[0] - x, p[1] - z) < 0.6 || solidDist(type, x, z, yaw, p[0], p[1]) < 0.14) return true; return false; }

// ── furnished yards
export const yardPolys = new Polys<number>(); export let yardCount = 0;
if (fs.existsSync('public/data/courtyards/index.json')) for (const f of fs.readdirSync('public/data/courtyards/t')) { if (!f.endsWith('.json')) continue; const [cx, cz] = f.split('.')[0].split('_').map(Number); for (const y of J('public/data/courtyards/t/' + f)?.y ?? []) { const r = (y.p as number[]).map((v, i) => v / 100 + (i % 2 ? cz : cx) * 256); if (r.length < 6) continue; yardPolys.add([r], y.k, ringA(r)); yardCount++; } }
export const inYard = (x: number, z: number) => yardCount > 0 && yardPolys.at(x, z).length > 0;
/** what the courtyards layer supplies itself */
export const YARD_LIFE = new Set<string>(['laundry', 'carpet', 'domino', 'bench_soviet', 'tyre_tub', 'tyre_swan', 'shed', 'pigeonry', 'pump', 'crates', 'planter', 'pullup', 'bin_tip', 'door_chair', 'flower_tub']);
