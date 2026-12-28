// Seaside layout: furnishes every natural=beach polygon and the Health Road from OSM geometry.
//   pnpm exec tsx tools/pipeline/beach/build.ts
// Output: public/data/beach/index.json, chunks/<cx>_<cz>.json (128 m), spots/<beach>.json. Heights are never baked.
import fs from 'node:fs';
import path from 'node:path';
import { loadOsm, project, toPolygons, isClosedWay, round, writeJson, type OsmWay, type Tags } from '../../lib/osm.ts';
import { loadTerrain } from '../../lib/terrain.ts';
import { ringArea, ringBounds, ringCentroid, pointInRing, polylineLength, pointAlong, distToSegSq, clamp } from '../../../src/shared/geom.ts';
import { rngFor, type Rng } from '../../../src/shared/rng.ts';
import { geoToWorld } from '../../../src/shared/coords.ts';
import { KEEP, KIOSKS, PATH, STRIP, TERRACES } from '../../../src/landmarks/lanzheron/plan.ts';

const OUT = path.resolve('public/data/beach'); const CH = 128;
const T = loadTerrain();
// ground cover, 2 m cells: kit stands on sand (or on paving), never on the grass or clay of the slope
const covers = new Map<string, Uint8Array | null>();
const unrle = (b: Buffer) => { const o = new Uint8Array(512 * 512); let p = 0, i = 0; while (i < b.length) { const c = b[i++]; let n = 0, sh = 0, q; do { q = b[i++]; n |= (q & 127) << sh; sh += 7; } while (q & 128); o.fill(c, p, p + n); p += n; } if (p !== o.length) throw new Error('cover tile: ' + p + ' cells'); return o; };
const coverAt = (x: number, z: number) => { const a = Math.floor(x / 1024), b = Math.floor(z / 1024), k = a + '_' + b; let t = covers.get(k); if (t === undefined) { const f = path.resolve('public/data/terrain/cover', k + '.bin'); covers.set(k, (t = fs.existsSync(f) ? unrle(fs.readFileSync(f)) : null)); } return t ? t[Math.min(511, Math.round((z - b * 1024) / 2)) * 512 + Math.min(511, Math.round((x - a * 1024) / 2))] : 1; };
const standable = (x: number, z: number) => { const c = coverAt(x, z); if (c !== 0 && c !== 1 && c !== 2 && c !== 9) return false; const h = T.heightAt(x, z); return h < 9 && Math.hypot(T.heightAt(x + 2, z) - T.heightAt(x - 2, z), T.heightAt(x, z + 2) - T.heightAt(x, z - 2)) / 4 < 0.28; };
const areas = loadOsm('areas'), highways = loadOsm('highways'), buildings = loadOsm('buildings'), nodes = loadOsm('nodes');

// ── chunks
interface Chunk { t: Record<string, number[]>; s: (string | number)[][] }
const chunks = new Map<string, Chunk>(); const counts: Record<string, number> = {};
const chunkAt = (x: number, z: number) => { const k = Math.floor(x / CH) + '_' + Math.floor(z / CH); let c = chunks.get(k); if (!c) chunks.set(k, (c = { t: {}, s: [] })); return c; };
/** prop record: x,z in cm, yaw in mrad, tint indices */
let cur: Record<string, number[][]> | null = null; // spots of the beach being furnished
const TAB: Record<string, [number, number, number, number][]> = { terrace: [[-1.5, 0.7, 0, 3], [1.4, 0.8, 1, 4], [-0.1, -1, 2, 3]], fishTable: [[0, 0, 0, 3]] }; // x, z, turn, chairs (see props.ts)
/** ground taken by things people must not stand or walk in: [w, d] metres, d along yaw */
const BODY: Record<string, [number, number]> = { topchan: [0.74, 1.9], topchanR: [0.74, 1.9], lounger: [0.66, 1.9], loungerF: [0.66, 2.05], loungerP: [0.66, 2.05], parasol: [0.5, 0.5], parasolShut: [0.5, 0.5], straw: [0.5, 0.5], cabin: [1.9, 1.9], cabinBox: [2.4, 2.4], boat: [2.6, 5], pedal: [1.8, 3.1], kayak: [0.7, 3.2], banana: [1.2, 5], jetski: [0.9, 2.5], shack: [4.2, 3], fridge: [1.4, 0.8], corn: [1, 1], barrel: [2.2, 1.2], medpost: [3.2, 2.6], rentHut: [1.6, 1.6], bungalow: [2.8, 2.6], fishTable: [0.8, 0.8], net: [9, 0.3], foldChair: [0.6, 0.6], castleHalf: [1.2, 1.2] };
const spotsOf = (type: string, x: number, z: number, yaw: number) => { const B = BODY[type]; if (cur && B) cur.solids.push([round(x), round(z), round(yaw, 2), B[0], B[1]]);
  if (cur) { const e = [round(x), round(z), round(yaw, 2)]; if (/^(parasol|straw)$/.test(type)) cur.parasols.push(e); else if (/^cabin/.test(type)) cur.cabins.push(e); else if (type === 'shack') cur.kiosks.push(e); else for (const [tx, tz, turn, n] of TAB[type] ?? []) for (let k = 0; k < n; k++) { const fish = type === 'fishTable', q = k * (fish ? 2.1 : 1.7), R = fish ? 0.78 : 0.72, dx = Math.sin(q) * R, dz = Math.cos(q) * R, lx = tx + dx * Math.cos(turn) + dz * Math.sin(turn), lz = tz - dx * Math.sin(turn) + dz * Math.cos(turn), c = Math.cos(yaw), s = Math.sin(yaw); cur.seats.push([round(x + lx * c + lz * s), round(z - lx * s + lz * c), round((yaw + turn + q + Math.PI) % 6.2832, 2)]); } } };
const put = (type: string, x: number, z: number, yaw = 0, a = 0, b = 0) => { if (type.startsWith('cat')) return; /* the animals system has real cats */ spotsOf(type, x, z, yaw); (chunkAt(x, z).t[type] ??= []).push(Math.round(x * 100), Math.round(z * 100), Math.round(yaw * 1000), a, b); counts[type] = (counts[type] ?? 0) + 1; };
/** picture: key, x, z, y above ground, yaw, width */
const picture = (key: string, x: number, z: number, y: number, yaw: number, w: number, glow = 0, gx = x, gz = z) => chunkAt(x, z).s.push([key, round(x), round(z), round(y), round(yaw, 3), w, glow, round(gx), round(gz)]);

// ── shoreline: sea coast + liman outlines, as segments in a coarse hash
const segs: number[] = []; const hash = new Map<number, number[]>(); const HS = 64; const hk = (cx: number, cz: number) => cx * 100003 + cz;
const lines: number[][] = [];
const addLine = (p: number[]) => { lines.push(p); for (let i = 2; i < p.length; i += 2) { const id = segs.length / 4; segs.push(p[i - 2], p[i - 1], p[i], p[i + 1]); const x0 = Math.min(p[i - 2], p[i]), x1 = Math.max(p[i - 2], p[i]), z0 = Math.min(p[i - 1], p[i + 1]), z1 = Math.max(p[i - 1], p[i + 1]); for (let a = Math.floor(x0 / HS); a <= Math.floor(x1 / HS); a++) for (let b = Math.floor(z0 / HS); b <= Math.floor(z1 / HS); b++) { const k = hk(a, b); let l = hash.get(k); if (!l) hash.set(k, (l = [])); l.push(id); } } };
for (const e of loadOsm('coastline')) if (e.type === 'way') addLine(project(e.geometry));
for (const e of areas) if (e.tags?.natural === 'water') for (const p of toPolygons(e)) if (Math.abs(ringArea(p.outer)) > 2e5) addLine([...p.outer, p.outer[0], p.outer[1]]);
function shore(x: number, z: number, R = 128): { d: number; x: number; z: number } {
  let b = R * R, bx = 0, bz = 0; const n = Math.ceil(R / HS), cx = Math.floor(x / HS), cz = Math.floor(z / HS);
  for (let a = -n; a <= n; a++) for (let c = -n; c <= n; c++) for (const i of hash.get(hk(cx + a, cz + c)) ?? []) { const q = distToSegSq(x, z, segs[i * 4], segs[i * 4 + 1], segs[i * 4 + 2], segs[i * 4 + 3]); if (q.d2 < b) { b = q.d2; bx = segs[i * 4] + (segs[i * 4 + 2] - segs[i * 4]) * q.t; bz = segs[i * 4 + 1] + (segs[i * 4 + 3] - segs[i * 4 + 1]) * q.t; } }
  return { d: Math.sqrt(b), x: bx, z: bz };
}

// ── obstacles
const polysB = buildings.flatMap((e) => toPolygons(e).map((p) => ({ r: p.outer, b: ringBounds(p.outer) })));
const pools = areas.filter((e) => e.tags?.leisure === 'swimming_pool' || e.tags?.amenity === 'fountain').flatMap((e) => toPolygons(e).map((p) => ({ r: p.outer, b: ringBounds(p.outer) })));
const WID: Record<string, number> = { steps: 1.6, footway: 1.4, path: 1, cycleway: 2.6, pedestrian: 2.6, service: 2.6, residential: 3.4, tertiary: 4 };
const ways = highways.filter((e): e is OsmWay => e.type === 'way' && !isClosedWay(e)).map((e) => { const p = project(e.geometry); return { p, w: WID[e.tags?.highway ?? ''] ?? 3, b: ringBounds(p), t: e.tags as Tags, id: e.id }; });
const hard: { p: number[]; closed: boolean; b: ReturnType<typeof ringBounds>; id: number; pier: boolean }[] = [];
for (const e of areas) if (e.type === 'way' && /^(pier|breakwater|groyne)$/.test(e.tags?.man_made ?? '')) { const p = project(e.geometry); hard.push({ p, closed: isClosedWay(e), b: ringBounds(p), id: e.id, pier: e.tags!.man_made === 'pier' }); }
const zones: { r: number[]; b: ReturnType<typeof ringBounds> }[] = [{ r: KEEP, b: ringBounds(KEEP) }];
for (const id of ['lanzheron', 'otrada', 'arcadia']) { const f = path.resolve('src/landmarks', id, 'manifest.json'); if (!fs.existsSync(f)) continue; for (const r of JSON.parse(fs.readFileSync(f, 'utf8')).clear?.props ?? []) { const q: number[] = []; for (const [la, lo] of r) { const p = geoToWorld(la, lo); q.push(p.x, p.z); } zones.push({ r: q, b: ringBounds(q) }); } }
const resorts = areas.filter((e) => e.tags?.leisure === 'beach_resort').flatMap((e) => toPolygons(e).map((p) => p.outer));
const touch = (a: any, b: any, m = 4) => a.minX - m < b.maxX && a.maxX + m > b.minX && a.minZ - m < b.maxZ && a.maxZ + m > b.minZ;

// ── fame and signs
const NAMES: [RegExp, string, number, string][] = [ // osm name → sign key, fame, id
  [/Ланжерон/, 'lanz', 1, 'lanzheron'], [/Аркадія/, 'ark', 1, 'arcadia'], [/^Відрада/, 'otrada', 0.95, 'otrada'], [/Дельф/, 'delfin', 0.9, 'delfin'], [/Чайка/, 'chaika', 0.75, 'chaika'], [/Чкалов/, 'chkal', 0.8, 'chkalovskyi'], [/Курорт/, 'kurort', 0.7, 'kurortnyi'],
  [/Собачий/, 'dog', 0.45, 'dog'], [/Золотий берег/, 'zoloto', 0.85, 'zolotyi-bereh'], [/Лузан/, 'luz', 0.85, 'luzanivka'], [/Монаст/, 'monast', 0.4, 'monastyrskyi'], [/удист/, 'nud', 0.25, 'nud'], [/Шпора/, 'shpora', 0.5, 'shpora'], [/Яхта/, 'yahta', 0.5, 'yahta'], [/Боро|Схід/, 'chorno', 0.6, 'chornomorka'], [/інвалід/, 'any', 0.6, 'accessible'],
];
// Unnamed beaches of Velykyi Fontan take the number of the nearest tram "station"
const stations = nodes.filter((n) => n.type === 'node' && /(\d+)[^\d]{0,6}(ст|станц)/i.test(n.tags?.name ?? '') && /tram_stop|bus_stop/.test((n.tags?.railway ?? '') + (n.tags?.highway ?? ''))).map((n: any) => { const p = geoToWorld(n.lat, n.lon); return { ...p, n: +/(\d+)/.exec(n.tags.name)![1] }; }).filter((s) => s.n >= 10 && s.n <= 16);
function identify(t: Tags, x: number, z: number, area: number): { key: string; fame: number; id: string; name: string } {
  for (const [re, key, fame, id] of NAMES) if (re.test(t.name ?? '')) return { key, fame, id, name: t.name! };
  if (z < -5000 && x < 1500) return { key: '', fame: area > 40000 ? 0.04 : 0.12, id: 'liman', name: 'Лиман' };
  if (z < -5000) return { key: 'any', fame: 0.4, id: 'north', name: 'Міський пляж' };
  if (z > 12700) return { key: 'chorno', fame: 0.5, id: 'chornomorka', name: 'Чорноморка' };
  if (z > 7600) { let b = 1e9, n = 0; for (const s of stations) { const d = Math.hypot(s.x - x, s.z - z); if (d < b) { b = d; n = s.n; } } if (n && b < 1800) return { key: 'st' + n, fame: 0.6, id: 'fontan-' + n, name: `${n}-та станція Великого Фонтану` }; return { key: 'any', fame: 0.5, id: 'fontan', name: 'Великий Фонтан' }; }
  if (z > 2400 && z < 2800 && x < 1720) return { key: 'otrada', fame: 0.9, id: 'otrada', name: 'Відрада' };
  return { key: 'any', fame: 0.45, id: 'coast', name: 'Міський пляж' };
}

const index: any[] = []; const used = new Map<string, number>();
const LAST = { topchan: 6, stripe: 8, canvas: 8, cabin: 5, towel: 9 }; const ri = (r: Rng, n: number) => Math.floor(r() * n);

// ─────────────────────────────────────────────────────────────── beaches
for (const e of areas) {
  if (e.tags?.natural !== 'beach' || e.type === 'node') continue;
  const polys = toPolygons(e); if (!polys.length) continue;
  const poly = polys.sort((a, b) => Math.abs(ringArea(b.outer)) - Math.abs(ringArea(a.outer)))[0], ring = poly.outer, bb = ringBounds(ring), area = Math.abs(ringArea(ring)), cen = ringCentroid(ring);
  const who = identify(e.tags, cen.x, cen.z, area), r = rngFor('beach', e.id), fame = who.fame;
  const n0 = used.get(who.id) ?? 0; used.set(who.id, n0 + 1); const id = n0 ? `${who.id}-${n0 + 1}` : who.id;

  // occupancy raster, 0.5 m: 1 = free sand
  const G = 0.5, W = Math.ceil((bb.maxX - bb.minX) / G) + 1, H = Math.ceil((bb.maxZ - bb.minZ) / G) + 1, occ = new Uint8Array(W * H);
  const each = (b: { minX: number; minZ: number; maxX: number; maxZ: number }, m: number, fn: (x: number, z: number, i: number) => void) => { for (let j = Math.max(0, Math.floor((b.minZ - m - bb.minZ) / G)); j <= Math.min(H - 1, Math.ceil((b.maxZ + m - bb.minZ) / G)); j++) for (let i = Math.max(0, Math.floor((b.minX - m - bb.minX) / G)); i <= Math.min(W - 1, Math.ceil((b.maxX + m - bb.minX) / G)); i++) fn(bb.minX + i * G, bb.minZ + j * G, j * W + i); };
  for (let j = 0; j < H; j++) { const z = bb.minZ + j * G + 0.01, xs: number[] = []; for (const rr of [ring, ...poly.holes]) for (let i = 0, k = rr.length - 2; i < rr.length; k = i, i += 2) if ((rr[i + 1] > z) !== (rr[k + 1] > z)) xs.push(rr[i] + (z - rr[i + 1]) / (rr[k + 1] - rr[i + 1]) * (rr[k] - rr[i])); xs.sort((a, b) => a - b); for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.ceil((xs[q] - bb.minX) / G)); i <= Math.min(W - 1, Math.floor((xs[q + 1] - bb.minX) / G)); i++) occ[j * W + i] = 1; }
  const inside = occ.slice();
  const blockRing = (o: { r: number[]; b: any }, m: number) => { if (touch(o.b, bb)) each(o.b, m, (x, z, i) => { if (!occ[i]) return; if (pointInRing(x, z, o.r)) { occ[i] = 0; return; } for (let a = 0, c = o.r.length - 2; a < o.r.length; c = a, a += 2) if (distToSegSq(x, z, o.r[c], o.r[c + 1], o.r[a], o.r[a + 1]).d2 < m * m) { occ[i] = 0; return; } }); };
  for (const b of polysB) blockRing(b, 1.0); for (const p of pools) blockRing(p, 1.4); for (const q of zones) blockRing(q, 0.3);
  const blockLine = (p: number[], w: number) => { for (let a = 2; a < p.length; a += 2) { const b = { minX: Math.min(p[a - 2], p[a]), maxX: Math.max(p[a - 2], p[a]), minZ: Math.min(p[a - 1], p[a + 1]), maxZ: Math.max(p[a - 1], p[a + 1]) }; if (touch(b, bb)) each(b, w, (x, z, i) => { if (occ[i] && distToSegSq(x, z, p[a - 2], p[a - 1], p[a], p[a + 1]).d2 < w * w) occ[i] = 0; }); } };
  for (const w of ways) if (touch(w.b, bb)) blockLine(w.p, w.w); for (const h of hard) if (touch(h.b, bb)) { blockLine(h.p, 2.4); if (h.closed) blockRing({ r: h.p, b: h.b }, 1); }
  let steep = 0, tot = 0; for (let j = 0; j < H; j += 4) for (let i = 0; i < W; i += 4) { let any = false; for (let a = j; a < Math.min(H, j + 4); a++) for (let b = i; b < Math.min(W, i + 4); b++) any ||= !!occ[a * W + b]; if (!any) continue; tot++; if (standable(bb.minX + (i + 2) * G, bb.minZ + (j + 2) * G)) continue; steep++; for (let a = j; a < Math.min(H, j + 4); a++) for (let b = i; b < Math.min(W, i + 4); b++) occ[a * W + b] = 0; }
  if (tot && who.id !== "liman" && steep / tot > 0.3) console.log('  mostly not sand:', id, e.id, Math.round(steep / tot * 100) + '%');
  const cell = (x: number, z: number) => { const i = Math.round((x - bb.minX) / G), j = Math.round((z - bb.minZ) / G); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
  const free = (x: number, z: number) => { const c = cell(x, z); return c >= 0 && occ[c] === 1; };
  const rectDo = (x: number, z: number, yaw: number, w: number, d: number, fn: (c: number) => boolean) => { const c = Math.cos(yaw), s = Math.sin(yaw), nx = Math.max(1, Math.ceil(w / 0.45)), nz = Math.max(1, Math.ceil(d / 0.45)); for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const a = (i / nx - 0.5) * w, b = (j / nz - 0.5) * d; if (!fn(cell(x + a * c + b * s, z - a * s + b * c))) return false; } return true; };
  const claim = (x: number, z: number, yaw: number, w: number, d: number) => { if (!rectDo(x, z, yaw, w, d, (c) => c >= 0 && occ[c] === 1)) return false; rectDo(x, z, yaw, w, d, (c) => { if (c >= 0) occ[c] = 0; return true; }); return true; };
  const place = (t: string, x: number, z: number, yaw: number, w: number, d: number, a = 0, b = 0) => { if (!claim(x, z, yaw, w, d)) return false; put(t, x, z, yaw, a, b); return true; };

  // waterline of this beach: walk the nearby shore lines, keep samples whose inland side is our sand
  let best: number[][] = [];
  for (const l of lines) {
    if (!touch(ringBounds(l), bb, 20)) continue;
    let run: number[][] = []; const L = polylineLength(l); let acc = 0;
    for (let i = 2; i < l.length; i += 2) { const len = Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]); const st = Math.ceil(len); for (let q = 0; q < st; q++) { const t = q / st, x = l[i - 2] + (l[i] - l[i - 2]) * t, z = l[i - 1] + (l[i + 1] - l[i - 1]) * t; if (x < bb.minX - 15 || x > bb.maxX + 15 || z < bb.minZ - 15 || z > bb.maxZ + 15) { if (run.length > best.length) best = run; run = []; continue; } let near = false; for (let a = 0; a < 16 && !near; a++) for (const rr of [2.5, 6]) { const c = cell(x + Math.cos(a * 0.3927) * rr, z + Math.sin(a * 0.3927) * rr); if (c >= 0 && inside[c]) { near = true; break; } } if (near) run.push([x, z]); else if (run.length) { if (run.length > best.length) best = run; run = []; } } acc += len; }
    if (run.length > best.length) best = run; void L; void acc;
  }
  if (best.length < 12) { index.push({ id, osm: e.id, name: who.name, x: round(cen.x), z: round(cen.z), fame, area: Math.round(area), note: 'no waterline' }); continue; }
  // smooth and orient
  const sm = best.map((_, i) => { let x = 0, z = 0, w = 0; for (let k = -10; k <= 10; k++) { const p = best[clamp(i + k, 0, best.length - 1)], g = Math.exp(-k * k / 40); x += p[0] * g; z += p[1] * g; w += g; } return [x / w, z / w]; });
  const nor = sm.map((_, i) => { const a = sm[Math.max(0, i - 4)], b = sm[Math.min(sm.length - 1, i + 4)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l]; });
  let vote = 0; for (let i = 0; i < sm.length; i += 3) { const p = cell(sm[i][0] + nor[i][0] * 6, sm[i][1] + nor[i][1] * 6), q = cell(sm[i][0] - nor[i][0] * 6, sm[i][1] - nor[i][1] * 6); vote += (p >= 0 && inside[p] ? 1 : 0) - (q >= 0 && inside[q] ? 1 : 0); }
  if (vote < 0) for (const n of nor) { n[0] *= -1; n[1] *= -1; }
  const N = sm.length; const at = (i: number, d: number) => { const k = clamp(Math.round(i), 0, N - 1); return { x: sm[k][0] + nor[k][0] * d, z: sm[k][1] + nor[k][1] * d, yaw: Math.atan2(-nor[k][0], -nor[k][1]) }; };
  const depth = sm.map((_, i) => { let d = 0, miss = 0; for (let q = 1; q < 70; q += 1) { const p = at(i, q), c = cell(p.x, p.z); if (c >= 0 && inside[c]) { d = q; miss = 0; } else if (++miss > 6) break; } return d; });
  const spots = { loungers: [] as number[][], towels: [] as number[][], water: [] as number[][], castles: [] as number[][], stand: [] as number[][], tables: [] as number[][], tower: [] as number[][], courts: [] as number[][], vendor: [] as number[][], parasols: [] as number[][], cabins: [] as number[][], kiosks: [] as number[][], seats: [] as number[][], solids: [] as number[][] }; cur = spots;
  const jit = (k: number) => (r() - 0.5) * k;
  const wild = fame < 0.3;

  if (!wild) {
    // boards across the sand
    for (let i = 14 + ri(r, 10); i < N - 8; i += 42 + ri(r, 14)) { const D = depth[i]; if (D < 12) continue; const run: { x: number; z: number; yaw: number }[] = []; for (let d = 4.5; d < D - 1; d += 2.01) { const p = at(i, d); if (rectDo(p.x, p.z, p.yaw, 1.2, 1.7, (c) => c >= 0 && occ[c] === 1)) run.push(p); else if (run.length) break; } if (run.length < 4) continue; for (const p of run) { put('duck', p.x, p.z, p.yaw + jit(0.02)); rectDo(p.x, p.z, p.yaw, 1.9, 2.4, (c) => { if (c >= 0) occ[c] = 0; return true; }); } }
    // name and rules
    { const i = Math.round(N * (0.35 + r() * 0.3)); for (let d = depth[i] - 2; d > 5; d -= 1) { const p = at(i, d); if (claim(p.x, p.z, p.yaw, 3.8, 0.6)) { put('nameSign', p.x, p.z, p.yaw); picture('name:' + (who.key || 'any'), p.x, p.z, 2.28, p.yaw, 3.6); picture('name:' + (who.key || 'any'), p.x - Math.sin(p.yaw) * 0.08, p.z - Math.cos(p.yaw) * 0.08, 2.28, p.yaw + Math.PI, 3.6, 0, p.x, p.z); break; } } }
    for (let i = 20; i < N; i += 120) for (let d = depth[i] - 1.5; d > 5; d -= 1) { const p = at(i, d); if (place('rules', p.x, p.z, p.yaw + Math.PI, 1.2, 0.5)) break; }
    // lifeguards
    for (let i = Math.min(N - 1, 35 + ri(r, 25)); i < N; i += 115) { const p = at(i, 6.2); if (place('tower', p.x, p.z, p.yaw, 3.2, 4.4)) { spots.tower.push([round(p.x), round(p.z), round(p.yaw, 2)]); const q = at(i + 4, 3.6); place('boat', q.x, q.z, q.yaw + 0.25 + jit(0.3), 1.6, 4); } }
    // volleyball
    let courts = fame > 0.8 ? 2 : fame > 0.55 ? 1 : 0; for (let i = Math.round(N * 0.2); i < N && courts; i += 5) { if (depth[i] < 30) continue; const p = at(i, depth[i] * 0.62); if (place('net', p.x, p.z, p.yaw, 12.4, 17)) { spots.courts.push([round(p.x), round(p.z), round(p.yaw, 2)]); courts--; const c = Math.cos(p.yaw), s = Math.sin(p.yaw); put('volleyBench', p.x + c * 6.6, p.z - s * 6.6, p.yaw + Math.PI / 2); i += 60; } }
    // boats for hire
    if (fame > 0.55) { const i0 = Math.round(N * (0.7 + r() * 0.15)); let i = i0; for (let k = 0; k < 4 + ri(r, 3) && i < N; k++, i += 3) { const p = at(i, 3.4); place('pedal', p.x, p.z, p.yaw + jit(0.2), 2, 3.7, 20 + ri(r, 8), 20 + ri(r, 8)); } for (let k = 0; k < 5 && i < N; k++, i += 1.1) { const p = at(i, 3.4); place('kayak', p.x, p.z, p.yaw + jit(0.1), 0.7, 3.4, 20 + ri(r, 8)); } i += 3; if (i < N) { const p = at(i, 3.2); place('banana', p.x, p.z, p.yaw + 0.4, 1.5, 5.2); } const q = at(i0 - 3, 4); if (claim(q.x, q.z, q.yaw, 1.8, 0.5)) { put('rules', q.x, q.z, q.yaw); picture('menu:boat', q.x, q.z, 2.15, q.yaw, 1.6); } if (fame > 0.75) { const j = at(i0 - 6, 1.5); place('jetski', j.x, j.z, j.yaw + jit(0.3), 1, 2.7, 20 + ri(r, 8)); } }
    // the back row: food, showers, cabins
    const FOOD = ['cheb', 'raki', 'beer', 'coffee', 'fish', 'oyster', 'lemon'];
    if (fame >= 0.8) for (let i = Math.round(N * 0.45); i < N; i += 4) { const p = at(i, depth[i] - 2.4); if (depth[i] > 16 && place('medpost', p.x, p.z, p.yaw, 3.8, 3.2)) break; }
    for (let i = 10 + ri(r, 14); i < N - 6; i += Math.round(30 / Math.max(0.5, fame)) + ri(r, 14)) {
      const D = depth[i]; if (D < 15) continue; let p = at(i, D - 2.2), ok = false; for (const [o, b] of [[0, 0], [0, 2], [0, 4], [3, 1], [-3, 1], [3, 4], [6, 2], [-6, 5], [0, 7]]) { p = at(i + o, D - 2.2 - b); if ((ok = claim(p.x, p.z, p.yaw, 4.6, 4))) break; } if (!ok) continue; const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      put('shack', p.x, p.z, p.yaw, 40 + ri(r, 5), 20 + ri(r, 8)); const f = FOOD[ri(r, FOOD.length)]; const loc = (a: number, b: number) => ({ x: p.x + a * c + b * s, z: p.z - a * s + b * c });
      { const q = loc(0, 1.4); picture('menu:' + f, q.x, q.z, 2.32, p.yaw, 2.2, 0.55, p.x, p.z); }
      { const q = loc(-1.5, 3.2); place('chalk' + (1 + ri(r, 4)), q.x, q.z, p.yaw + jit(0.8), 0.8, 0.6); }
      { const q = loc(5.5 + r() * 0.8, 1.0); if (place('terrace', q.x, q.z, p.yaw, 5.6, 4.2, 20 + ri(r, 8), 25)) spots.tables.push([round(q.x), round(q.z), round(p.yaw, 2)]); }
      { const q = loc(-3.6, 0.6); place(r() < 0.6 ? 'fridge' : 'corn', q.x, q.z, p.yaw, 1.6, 1); }
      { const q = loc(1.2, 3.7); if (place('fishTable', q.x, q.z, r() * 6, 1.8, 1.8)) { spots.tables.push([round(q.x), round(q.z), round(p.yaw, 2)]); const k = loc(2.5, 4.4); put(r() < 0.5 ? 'catSit' : 'catLie', k.x, k.z, r() * 6, 60 + ri(r, 5), 60 + ri(r, 5)); } }
      if (r() < 0.6) { const k = loc(-2.4, 2.1); put(r() < 0.5 ? 'catSit' : 'catLie', k.x, k.z, r() * 6, 60 + ri(r, 5), 60 + ri(r, 5)); }
      if (r() < 0.35) { const q = loc(-6.6, 1.2); place('barrel', q.x, q.z, p.yaw + Math.PI * 2, 3.2, 1.4); }
    }
    for (let i = 6 + ri(r, 10); i < N; i += 34 + ri(r, 12)) for (const f of [0.86, 0.74, 0.6]) { const p = at(i, depth[i] * f); if (depth[i] > 9 && place(r() < 0.8 ? 'cabin' : 'cabinBox', p.x, p.z, p.yaw + Math.PI * (0.6 + r() * 0.8), 2.5, 2.5, 40 + ri(r, 5))) { if (r() < 0.5) { const q = at(i + 3, depth[i] * f); place('cabin', q.x, q.z, q.yaw + 2.2, 2.5, 2.5, 40 + ri(r, 5)); } break; } }
    for (let i = 18 + ri(r, 14); i < N; i += 58) { const p = at(i, depth[i] - 3); if (depth[i] > 11) place('shower', p.x, p.z, p.yaw, 2.4, 2.4); }
    if (fame > 0.5) for (let i = 25; i < N; i += 90) { const p = at(i, depth[i] * 0.55); if (place('rentHut', p.x, p.z, p.yaw, 2.2, 2.4, 40 + ri(r, 5))) { const q = at(i + 2.2, depth[i] * 0.55 - 1.6); place('chalk3', q.x, q.z, q.yaw, 0.8, 0.6); } }
    for (let i = 4; i < N; i += 13 + ri(r, 6)) { const p = at(i, 6 + r() * (depth[i] - 7)); if (depth[i] > 8) place(r() < 0.55 ? 'urn' : 'urnM', p.x, p.z, 0, 0.8, 0.8, 40 + ri(r, 5)); }
    if (fame > 0.4) for (let i = 30; i < N; i += 95) { const p = at(i, depth[i] * 0.8); place('sprayCloth', p.x, p.z, p.yaw + jit(0.5), 2.6, 0.8); }

    // rental blocks of beds, 24 m along the shore, each with its owner's colours
    const PIT = 3.15, ROW = 3.5;
    for (let b = 0; b < N; b += 24) {
      const mid = at(b + 12, 12), club = resorts.some((q) => pointInRing(mid.x, mid.z, q)), hired = club || r() < 0.18 + fame * 0.62; if (!hired) continue;
      const kind = club ? 'club' : (['wood', 'wood', 'plastic', 'straw', 'wood'] as const)[ri(r, 5)], pc = 20 + ri(r, 8), pc2 = r() < 0.6 ? 25 : 20 + ri(r, 8), tc = 1 + ri(r, 6), mc = 10 + ri(r, 8);
      const rows = club ? 7 : 2 + Math.round(fame * 4 * (0.6 + r() * 0.6));
      for (let k = 0; k < rows; k++) { const d = 7.6 + k * ROW; let i = b + 1.2; while (i < Math.min(N, b + 23.4)) { if (depth[Math.min(N - 1, Math.round(i))] < d + 3) { i += 1; continue; } const p = at(i, d), c = Math.cos(p.yaw), s = Math.sin(p.yaw);
        if (!claim(p.x, p.z, p.yaw, 2.6, 2.3)) { i += 0.5; continue; }
        const shut = r() < 0.1, y = p.yaw + jit(0.05); put(shut && kind !== 'straw' ? 'parasolShut' : kind === 'straw' ? 'straw' : 'parasol', p.x + jit(0.12), p.z + jit(0.12), y, club ? 25 : pc, club ? 25 : pc2);
        for (const q of [-1, 1]) { if (r() < 0.05) continue; const lx = q * (0.86 + jit(0.08)), lz = 0.12 + jit(0.25), x = p.x + lx * c + lz * s, z = p.z - lx * s + lz * c, yy = y + jit(0.12);
          const t = kind === 'wood' || kind === 'straw' ? (r() < 0.6 ? 'topchanR' : 'topchan') : ((u) => (u < 0.42 ? 'lounger' : u < 0.85 ? 'loungerF' : 'loungerP'))(r()); put(t, x, z, yy, t.startsWith('top') ? tc : club ? 25 : mc, 9); spots.loungers.push([round(x), round(z), round(yy, 2), ...(t === 'topchanR' || t === 'lounger' ? [1, 0.58] : [0, 0])]);
          if (r() < 0.16) put('bag', x + c * q * 0.75, z - s * q * 0.75, r() * 6, 50 + ri(r, 9), 50 + ri(r, 9)); }
        i += PIT; } }
    }
    if (resorts.length && fame > 0.8) for (let i = 8; i < N; i += 9) { const p = at(i, depth[i] - 6); if (resorts.some((q) => pointInRing(p.x, p.z, q))) place('bungalow', p.x, p.z, p.yaw, 3.2, 3, 25, 50 + ri(r, 9)); }
  }
  // the free sand: towels, toys, castles
  const TN = Math.round(clamp(area * 0.011 * fame, wild ? 3 : 10, 420));
  for (let k = 0, tries = 0; k < TN && tries < TN * 8; tries++) { const i = r() * N, D = depth[Math.min(N - 1, Math.floor(i))]; if (D < 5) continue; const p = at(i, 3.4 + Math.pow(r(), 1.3) * (D - 5)), yaw = p.yaw + jit(0.9); if (!claim(p.x, p.z, yaw, 1.05, 1.9)) continue; k++;
    put('towel', p.x, p.z, yaw, 50 + ri(r, 9), 50 + ri(r, 9)); spots.towels.push([round(p.x), round(p.z), round(yaw, 2)]); const c = Math.cos(yaw), s = Math.sin(yaw);
    if (r() < 0.55) put('bag', p.x + c * 0.72 - s * 0.6, p.z - s * 0.72 - c * 0.6, r() * 6, 50 + ri(r, 9), 50 + ri(r, 9));
    if (r() < 0.22) { const q = { x: p.x - c * 1.2, z: p.z + s * 1.2 }; if (claim(q.x, q.z, yaw, 0.6, 0.6)) put('parasol', q.x, q.z, yaw, 20 + ri(r, 8), 20 + ri(r, 8)); }
    if (r() < 0.14) { const q = at(i + 1.4, 4 + r() * Math.max(1, D - 6)); if (claim(q.x, q.z, 0, 0.8, 0.8)) put(r() < 0.6 ? 'ring' : 'ball', q.x, q.z, r() * 6, 50 + ri(r, 9), 53); }
    if (r() < 0.07) { const q = at(i + 2, 3 + r() * 3); if (claim(q.x, q.z, q.yaw, 1, 2.1)) put('airbed', q.x, q.z, q.yaw + jit(1), 50 + ri(r, 9), 50 + ri(r, 9)); } }
  if (!wild) for (let i = 9 + ri(r, 12); i < N; i += Math.round(26 / fame)) { const p = at(i, 2.3 + r()); if (place('castle', p.x, p.z, r() * 6, 1.4, 1.4)) spots.castles.push([round(p.x), round(p.z)]); }

  // in and along the water
  const line: number[] = []; for (let i = 0; i < N; i += 8) { const p = at(i, 2.6); line.push(round(p.x), round(p.z)); } if (line.length >= 4) spots.vendor.push(line);
  const wet = (x: number, z: number, m: number) => !hard.some((h) => { if (x < h.b.minX - m || x > h.b.maxX + m || z < h.b.minZ - m || z > h.b.maxZ + m) return false; for (let a = 2; a < h.p.length; a += 2) if (distToSegSq(x, z, h.p[a - 2], h.p[a - 1], h.p[a], h.p[a + 1]).d2 < m * m) return true; return false; });
  for (let i = 2; i < N; i += Math.max(2, Math.round(5 / Math.max(0.1, fame)))) { const d = 2 + Math.pow(r(), 1.4) * 24, p = at(i, -d); if (wet(p.x, p.z, 3) && shore(p.x, p.z).d > d * 0.6) spots.water.push([round(p.x), round(p.z), round(r() * 6.28, 2), round(d, 1)]); if (r() < 0.35) { const q = at(i, 0.8 + r() * 1.5); spots.stand.push([round(q.x), round(q.z), round(q.yaw + jit(1.5), 2)]); } }
  if (fame >= 0.5) { let run: number[][] = []; const flush = () => { if (run.length > 5) for (let k = 0; k < run.length; k++) put('buoy', run[k][0], run[k][1], 0, k % 6 === 0 ? 1001 : k % 2 ? 1002 : 1003); run = []; }; let lx = 1e9, lz = 0; for (let i = 0; i < N; i++) { const p = at(i, -46); const ok = wet(p.x, p.z, 7) && shore(p.x, p.z).d > 30 && !hard.some((h) => { for (let a = 2; a < h.p.length; a += 2) { const q = at(i, 0), d1 = (h.p[a] - h.p[a - 2]) * (p.z - h.p[a - 1]) - (h.p[a + 1] - h.p[a - 1]) * (p.x - h.p[a - 2]), d2 = (h.p[a] - h.p[a - 2]) * (q.z - h.p[a - 1]) - (h.p[a + 1] - h.p[a - 1]) * (q.x - h.p[a - 2]), e1 = (p.x - q.x) * (h.p[a - 1] - q.z) - (p.z - q.z) * (h.p[a - 2] - q.x), e2 = (p.x - q.x) * (h.p[a + 1] - q.z) - (p.z - q.z) * (h.p[a] - q.x); if (d1 * d2 < 0 && e1 * e2 < 0) return true; } return false; }); if (!ok) { flush(); lx = 1e9; continue; } if (Math.hypot(p.x - lx, p.z - lz) >= 3.6) { run.push([p.x, p.z]); lx = p.x; lz = p.z; } } flush(); }
  if (id === 'lanzheron') { for (const [, x, z, yaw] of KIOSKS) spots.kiosks.push([x, z, round(yaw, 2)]); for (const [x, z, yaw] of TERRACES) { spotsOf('terrace', x, z, yaw); spots.tables.push([x, z, round(yaw, 2)]); } }
  if (id === 'lanzheron') { // an August evening between the steps and the first beds: small camps, some of them left alone while the owners swim
    const q = rngFor('lanz-strip'), sb = ringBounds(STRIP), camps: number[][] = [], J = (v: number) => (q() * 2 - 1) * v, T9 = () => 50 + ri(q, 9);
    const far = (x: number, z: number, m: number) => { for (let a = 1; a < PATH.length; a++) if (distToSegSq(x, z, ...PATH[a - 1], ...PATH[a]).d2 < (m * 0.8 + 0.1) ** 2) return false; return pointInRing(x, z, STRIP) && !camps.some((c) => Math.hypot(c[0] - x, c[1] - z) < c[2] + m) && !spots.solids.some((c) => Math.hypot(c[0] - x, c[1] - z) < m + 0.75) && !spots.towels.some((c) => Math.hypot(c[0] - x, c[1] - z) < m + 0.9); };
    const near: number[][] = []; { const C = { x: 1855.6, z: 1447.6 }; if (far(C.x, C.z, 0.8)) { put('castleHalf', C.x, C.z, 0.6, 53); spots.castles.push([C.x, C.z]); camps.push([C.x, C.z, 1.5]); put('toys', C.x + 1.1, C.z + 0.9, 2, 51, 53); } }
    for (let tries = 0, n = 0; tries < 4000 && n < 40; tries++) { const mid = tries < 400, x = mid ? 1850 + q() * 13 : sb.minX + q() * (sb.maxX - sb.minX), z = mid ? 1426 + q() * 21 : sb.minZ + q() * (sb.maxZ - sb.minZ), two = q() < 0.42, R = two ? 1.75 : 1.4; if (!far(x, z, R)) continue; n++; camps.push([x, z, R]);
      const yaw = 1.2 + J(0.45), c = Math.cos(yaw), s = Math.sin(yaw), L = (u: number, v: number): [number, number] => [x + u * c + v * s, z - u * s + v * c], away = q() < 0.34;
      for (const u of two ? [-0.62, 0.62] : [0]) { const p = L(u, J(0.12)), y = yaw + J(0.12), t = q() < 0.72 ? 'towel' : 'mat'; put(t, p[0], p[1], y, T9(), T9()); if (!away) spots.towels.push([round(p[0]), round(p[1]), round(y, 2)]); near.push(p); if (q() < 0.75) put('flops', ...L(u + 0.62, 0.55 + J(0.3)), yaw + J(1.2), T9(), T9()); }
      const e = two ? 1.35 : 0.85; if (q() < 0.72) put('bag', ...L(-e, -0.55), q() * 6, T9(), T9());
      const k = q(); if (k < 0.24) { const p = L(e + 0.25, -0.5), y = yaw + J(0.4); put('foldChair', p[0], p[1], y, 20 + ri(q, 8)); if (!away) spots.seats.push([round(p[0]), round(p[1]), round(y, 2)]); } else if (k < 0.42) put('toys', ...L(e + 0.1, 0.8), q() * 6, T9(), T9()); else if (k < 0.54) put('ring', ...L(e + 0.15, -0.35), q() * 6, T9(), 53); else if (k < 0.66) put('parasol', ...L(-e + 0.1, -1.05), yaw, 20 + ri(q, 8), 25);
      if (q() < 0.3) { const p = L(J(0.5), 1.35); if (![...PATH].some((w) => Math.hypot(w[0] - p[0], w[1] - p[1]) < 0.8)) spots.stand.push([round(p[0]), round(p[1]), round(yaw + J(0.8), 2)]); } }
    console.log('  strip: camps', camps.length, camps.map((c) => c.slice(0, 2).map((v) => v.toFixed(0)).join(',')).join(' ')); }
  // nobody is placed inside a bed, a pole or a hut
  { const hit = (x: number, z: number) => spots.solids.some(([a, b, yaw, w, d]) => { const c = Math.cos(yaw), q = Math.sin(yaw), u = (x - a) * c - (z - b) * q, v = (x - a) * q + (z - b) * c; return Math.abs(u) < w / 2 + 0.3 && Math.abs(v) < d / 2 + 0.3; }); const n = spots.stand.length + spots.castles.length; spots.stand = spots.stand.filter((q) => !hit(q[0], q[1])); spots.castles = spots.castles.filter((q) => !hit(q[0], q[1])); const cut = n - spots.stand.length - spots.castles.length; if (cut) console.log('  standing in something, dropped:', id, cut); }
  cur = null; writeJson(path.join(OUT, 'spots', id + '.json'), { id, name: who.name, fame, ...spots });
  index.push({ id, osm: e.id, name: who.name, x: round(cen.x), z: round(cen.z), fame, area: Math.round(area), shore: N, loungers: spots.loungers.length, towels: spots.towels.length, box: [bb.minX, bb.minZ, bb.maxX, bb.maxZ].map((v) => Math.round(v)) });
}

// ─────────────────────────────────────────────────────────────── breakwaters: fishermen, ladders, warnings
const coastF = path.resolve('public/data/sea/coast.json'); const built = new Map<string, { axis?: number[]; w?: number; top: number; name?: string }>(); if (fs.existsSync(coastF)) for (const q of JSON.parse(fs.readFileSync(coastF, 'utf8')).structures) built.set(q.id, q);
const piers: any[] = [];
for (const h of hard) {
  if (h.b.maxZ < -3500 && h.b.minX < 1200) continue; const c = built.get('w' + h.id); if (!c?.axis || !c.w) continue; const line = c.axis, r = rngFor('mole', h.id);
  const L = polylineLength(line); if (L < 14 || L > 900 || !(line[0] > -5000 && line[1] > 900)) continue; const W = c.w / 2, fishers: number[][] = [], jump: number[][] = [];
  for (let d = 9 + r() * 6; d < L - 4; d += 16 + r() * 24) { const q = pointAlong(line, d), s = r() < 0.5 ? 1 : -1, nx = -q.tz * s, nz = q.tx * s, x = q.x + nx * (W - 0.55), z = q.z + nz * (W - 0.55), yaw = Math.atan2(nx, nz); if (T.waterAt(q.x + nx * (W + 5), q.z + nz * (W + 5)) !== 1) continue; put('fisher', x, z, yaw); fishers.push([round(x), round(z), round(yaw, 2)]); if (r() < 0.6) put('bucketfish', x + q.tx * 1.1, z + q.tz * 1.1, 0); if (r() < 0.25) put('catSit', x + q.tx * 1.7, z + q.tz * 1.7, r() * 6, 60 + ri(r, 5), 60); }
  { const q = pointAlong(line, L * 0.55), nx = -q.tz, nz = q.tx; put('ladder', q.x + nx * (W + 0.04), q.z + nz * (W + 0.04), Math.atan2(nx, nz)); }
  // jumping: off the head and off both sides of the last metres, where the water is deepest
  { const e0 = T.heightAt(line[0], line[1]), e1 = T.heightAt(line[line.length - 2], line[line.length - 1]), end = e1 < e0 ? L - 0.25 : 0.25, k = e1 < e0 ? 1 : -1; const q = pointAlong(line, end); jump.push([round(q.x), round(q.z), round(Math.atan2(q.tx * k, q.tz * k), 2)]); for (const [back, s] of [[3, 1], [4.5, -1], [7, 1], [9, -1]]) { const u = pointAlong(line, clamp(end - k * back, 0, L)), nx = -u.tz * s, nz = u.tx * s; jump.push([round(u.x + nx * (W - 0.25)), round(u.z + nz * (W - 0.25)), round(Math.atan2(nx, nz), 2)]); } }
  piers.push({ id: 'w' + h.id, name: c.name, top: c.top, width: c.w, length: Math.round(L), line, fishers, jump });
}
writeJson(path.join(OUT, 'spots', 'piers.json'), { id: 'piers', piers });

// ─────────────────────────────────────────────────────────────── Траса здоров'я
{
  const get = (id: number) => ways.find((w) => w.id === id)?.p ?? []; const join = (...a: number[][]) => { const o: number[] = []; for (const p of a) { if (!p.length) continue; let q = p; if (o.length) { const ex = o[o.length - 2], ez = o[o.length - 1]; const d0 = Math.hypot(p[0] - ex, p[1] - ez), d1 = Math.hypot(p[p.length - 2] - ex, p[p.length - 1] - ez); if (d1 < d0) { q = []; for (let i = p.length - 2; i >= 0; i -= 2) q.push(p[i], p[i + 1]); } } o.push(...(o.length ? q.slice(2) : q)); } return o; };
  const T = join(get(29180030), get(1089903311)), L = polylineLength(T), r = rngFor('trasa');
  const sea = (q: { x: number; z: number; tx: number; tz: number }) => { const s = shore(q.x, q.z, 256); const a = -q.tz * (s.x - q.x) + q.tx * (s.z - q.z); return s.d < 255 ? (a > 0 ? 1 : -1) : -1; };
  const clearOf = (x: number, z: number, m: number) => !polysB.some((b) => x > b.b.minX - m && x < b.b.maxX + m && z > b.b.minZ - m && z < b.b.maxZ + m && pointInRing(x, z, b.r)) && !ways.some((w) => { if (w.id === 29180030 || w.id === 1089903311 || x < w.b.minX - 4 || x > w.b.maxX + 4 || z < w.b.minZ - 4 || z > w.b.maxZ + 4) return false; for (let a = 2; a < w.p.length; a += 2) if (distToSegSq(x, z, w.p[a - 2], w.p[a - 1], w.p[a], w.p[a + 1]).d2 < (w.w + m) ** 2) return true; return false; });
  const side = (d: number, off: number, s: number) => { const q = pointAlong(T, d); return { x: q.x - q.tz * off * s, z: q.z + q.tx * off * s, face: Math.atan2(-q.tz * s, q.tx * s), along: Math.atan2(q.tx, q.tz), q }; };
  const lamps: number[][] = [];
  for (let d = 8; d < L; d += 27) { const s = sea(pointAlong(T, d)), p = side(d, 3.0, -s); if (clearOf(p.x, p.z, 0)) { put('tLamp', p.x, p.z, p.face + Math.PI); lamps.push([p.x, p.z]); } }
  for (let d = 40; d < L; d += 62 + r() * 24) { const s = sea(pointAlong(T, d)), p = side(d, 3.9, s); if (!clearOf(p.x, p.z, 1)) continue; put('tBench', p.x, p.z, p.face); const u = side(d + 1.5, 3.9, s); put('tUrn', u.x, u.z, 0); }
  for (let k = 1; k * 500 < L; k++) { const s = sea(pointAlong(T, k * 500)), p = side(k * 500, 3.2, s); put('tPost', p.x, p.z, p.along); for (const y of [0, Math.PI]) picture('km:' + Math.min(12, k), p.x + Math.sin(p.along + y) * 0.075, p.z + Math.cos(p.along + y) * 0.075, 1.08, p.along + y, 0.4, 0, p.x, p.z); }
  for (const d of [6, L - 40]) { const q = pointAlong(T, d); put('tGate', q.x, q.z, Math.atan2(q.tx, q.tz)); }
  const gyms: number[][] = [];
  for (const n of nodes) if (n.type === 'node' && n.tags?.leisure === 'fitness_station') { const p = geoToWorld(n.lat, n.lon); if (shore(p.x, p.z, 400).d < 390) gyms.push([p.x, p.z]); }
  for (let d = 380; d < L; d += 860) { const s = sea(pointAlong(T, d)); for (const off of [8, -9]) { const p = side(d, off, s); if (clearOf(p.x, p.z, 4) && !gyms.some((g) => Math.hypot(g[0] - p.x, g[1] - p.z) < 200)) { gyms.push([p.x, p.z]); break; } } }
  for (const g of gyms) { const s = shore(g[0], g[1], 400), yaw = Math.atan2(s.x - g[0], s.z - g[1]); put('pullup', g[0], g[1], yaw); put('trainer', g[0] + Math.cos(yaw) * 4.2, g[1] - Math.sin(yaw) * 4.2, yaw); put('trainer', g[0] + Math.cos(yaw) * 5.8, g[1] - Math.sin(yaw) * 5.8, yaw + 0.4); }
  for (let d = 420; d < L; d += 1050) { const p = side(d, 3.6, -sea(pointAlong(T, d))); if (clearOf(p.x, p.z, 0.4)) put('fountainDrink', p.x, p.z, 0); }
  ['sea', 'mama', 'fish'].forEach((m, k) => { for (let d = 900 + k * 1500; d < L; d += 25) { const p = side(d, 5.4, -sea(pointAlong(T, d))); if (!clearOf(p.x, p.z, 5)) continue; const f = p.face + Math.PI; put('mural', p.x, p.z, f); picture('mural:' + m, p.x + Math.sin(f) * 0.01, p.z + Math.cos(f) * 0.01, 0.06, f, 8.8, 0, p.x, p.z); break; } });
  for (const d of [1700, 3300, 4700]) { const p = side(d, 7.5, sea(pointAlong(T, d))); if (clearOf(p.x, p.z, 1)) put('swing', p.x, p.z, p.face); }
  for (const d of [30, 2350, L - 60]) { const p = side(d, 4.4, -sea(pointAlong(T, d))); if (clearOf(p.x, p.z, 1)) put('bikeRack', p.x, p.z, p.face); }
  const lane = (off: number) => { const o: number[] = []; for (let d = 0; d < L; d += 10) { const q = pointAlong(T, d); o.push(round(q.x - q.tz * off), round(q.z + q.tx * off)); } return o; };
  writeJson(path.join(OUT, 'spots', 'trasa.json'), { id: 'trasa', name: "Траса здоров'я", length: Math.round(L), joggers: [lane(-1.6), lane(1.6)], cyclists: [lane(-0.6), lane(0.6)], gyms: gyms.map((g) => g.map((v) => round(v))) });
  index.push({ id: 'trasa', name: "Траса здоров'я", length: Math.round(L), lamps: lamps.length, gyms: gyms.length });
}

fs.rmSync(path.join(OUT, 'chunks'), { recursive: true, force: true });
let bytes = 0; for (const [k, c] of chunks) { const f = path.join(OUT, 'chunks', k + '.json'); writeJson(f, c); bytes += fs.statSync(f).size; }
writeJson(path.join(OUT, 'index.json'), { chunk: CH, chunks: [...chunks.keys()], beaches: index });
console.log(`${index.length} places, ${chunks.size} chunks, ${(bytes / 1024).toFixed(0)} KB`); console.log(counts);
for (const b of index) console.log(b.id, b.fame ?? '', b.area ?? '', 'shore', b.shore ?? b.note ?? '', 'beds', b.loungers ?? '', 'towels', b.towels ?? '');
