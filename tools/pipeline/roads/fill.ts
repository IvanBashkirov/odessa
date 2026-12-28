// Leftover ground between mapped pavings. In the old centre and round the markets a strip or patch of bare earth narrower than 6 m that pavings
// close in on is paved like its neighbour. -> public/data/roads/fill.json, read only by src/systems/roads: the tiles, masks and graph stay as they are.
//   pnpm exec tsx tools/pipeline/roads/fill.ts [--count | --after] [--publish] [cx_cz …]
// Run after build.ts, buildings (footprints, aprons) and vegetation (a tree without a pit of its own keeps a square of earth).
import fs from 'node:fs';
import { inflateSync } from 'fflate';
import * as P from './poly.ts';
import { expand, KERB, MATS, Q, unpackTile, Z, ZL } from '../../../src/systems/roads/format.ts';
import type { ApronFile, TileFile } from '../../../src/systems/buildings/format.ts';
import { loadOsm, project, toPolygons } from '../../lib/osm.ts';
import { pointInRing, ringBounds } from '../../../src/shared/geom.ts';
import { geoToWorld } from '../../../src/shared/coords.ts';

const C = 256, S = 0.5, M = 24, N = (C + 2 * M) / S, WIDE = 3.05;
const J = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8'));
const has = (f: string) => fs.existsSync(f);
const only = process.argv.slice(2).filter((a) => /^-?\d+_-?\d+$/.test(a)), after = process.argv.includes('--after'), countOnly = after || process.argv.includes('--count');
/** --after counts what is still bare with the published fill in place */
const done: Record<string, Out> = after ? JSON.parse(fs.readFileSync('public/data/roads/fill.json', 'utf8')).tiles : {};

/* ── inputs ── */
interface Tile { a: any; meta: any }
const tiles = new Map<string, Tile | null>();
const tile = (cx: number, cz: number): Tile | null => { const k = cx + '_' + cz; let t = tiles.get(k); if (t === undefined) { const f = `public/data/roads/n/${k}.bin`; t = null; if (has(f)) { t = unpackTile(inflateSync(new Uint8Array(fs.readFileSync(f))).slice().buffer as ArrayBuffer); expand(t.a); } tiles.set(k, t); if (tiles.size > 260) tiles.delete(tiles.keys().next().value!); } return t; };
const lru = <T>(load: (k: string) => T) => { const m = new Map<string, T>(); return (k: string) => { let v = m.get(k); if (v === undefined) { v = load(k); m.set(k, v); if (m.size > 60) m.delete(m.keys().next().value!); } return v; }; };
interface Solid { r: number[]; b: ReturnType<typeof ringBounds> }
const solids = lru((k): Solid[] => { const o: Solid[] = [], [tx, tz] = k.split('_').map(Number); const add = (r: number[]) => o.push({ r, b: ringBounds(r) });
  const f = `public/data/buildings/t/${k}.json`; if (has(f)) for (const b of (J(f) as TileFile).b) if ((b.m ?? 0) <= 5) add(b.r.map((v, i) => v / 100 + (i & 1 ? tz : tx) * 512));
  const g = `public/data/buildings/a/${k}.json`; if (has(g)) for (const s of (J(g) as ApronFile).a) { const near: number[] = [], far: number[] = []; for (let i = 0; i < s.p.length; i += 3) { const x = s.p[i] / 100 + tx * 512, z = s.p[i + 1] / 100 + tz * 512, d = s.p[i + 2] / 100; near.push(x, z); far.unshift(x + (s.n[0] / 1000) * d, z + (s.n[1] / 1000) * d); } add([...near, ...far]); }
  return o; });
/** trees that have no pit of their own */
const trees = lru((k): number[] => { const f = `public/data/vegetation/n/${k}.bin`, o: number[] = []; if (!has(f)) return o; const b = fs.readFileSync(f), [tx, tz] = k.split('_').map(Number), n = b.readUInt32LE(4); for (let i = 0; i < n; i++) { const p = 8 + i * 10; if ((b[p + 5] >> 2) & 6) continue; o.push((tx + b.readUInt16LE(p) / 65536) * 512, (tz + b.readUInt16LE(p + 2) / 65536) * 512); } return o; });
const cov = lru((k): Uint8Array | null => { const f = `public/data/terrain/cover/${k}.bin`; if (!has(f)) return null; const b = fs.readFileSync(f), o = new Uint8Array(512 * 512); let p = 0, i = 0; while (i < b.length) { const c = b[i++]; let n = 0, s = 0, v; do { v = b[i++]; n |= (v & 127) << s; s += 7; } while (v & 128); o.fill(c, p, p + n); p += n; } return o; });
const coverAt = (x: number, z: number) => { const t = cov(Math.floor(x / 1024) + '_' + Math.floor(z / 1024)); return t ? t[Math.min(511, Math.round((z - Math.floor(z / 1024) * 1024) / 2)) * 512 + Math.min(511, Math.round((x - Math.floor(x / 1024) * 1024) / 2))] : 0; };
/** bare ground of the town: concrete, earth, garden earth, yards. Lawns, woods, sand, ballast … are meant to be there */
const BARE = new Set([7, 9, 18, 19]);
const clear: number[][] = []; for (const d of fs.readdirSync('src/landmarks')) { const f = `src/landmarks/${d}/manifest.json`; if (!has(f)) continue; const m = J(f); for (const k of ['roads', '*']) for (const r of m.clear?.[k] ?? []) clear.push((r as [number, number][]).flatMap(([la, lo]) => { const p = geoToWorld(la, lo); return [p.x, p.z]; })); }
/** street furniture baked to stand on bare ground: a gap that holds any stays at the low level of a path, or it would sink in */
const props = lru((k): number[] => { const f = `public/data/props/t/${k}.json`, o: number[] = []; if (has(f)) for (const [c, d] of Object.entries(J(f).c as Record<string, { p?: number[][] }>)) { const [a, b] = c.split('_').map(Number); for (const q of d.p ?? []) if (q[5] < 10) o.push(a * 128 + q[2] / 100, b * 128 + q[3] / 100); } return o; });
/** asphalt the Privoz landmark lays itself (YARD in src/landmarks/privoz/market.ts, in its frame F): paving like any other */
const yardRing = (g: number): Solid => { const Y0 = [-218, -36.6, 231, -36.6, 231.5, 86, 56, 85.5, 30, 70, 6, 53.5, -20, 47.4, -217, 51, -222, 45, -222, 0], Y = Y0.map((v, i) => (i & 1 ? (v > 0 ? v - g : v + g) : v > 100 ? v - g : v < -100 ? v + g : v)), c = Math.cos((6.35 * Math.PI) / 180), s = Math.sin((6.35 * Math.PI) / 180), r: number[] = []; for (let i = 0; i < Y.length; i += 2) r.push(-575 + Y[i] * c - Y[i + 1] * s, 2112 + Y[i] * s + Y[i + 1] * c); return { r, b: ringBounds(r) }; };
/** it is laid in metre squares, so its real edge wavers: the fill runs 0.8 m under it */
/** forecourts the historic landmarks lay in front of their doors (apron() in src/landmarks/hist_lib/lib.ts): x, z, heading, local rectangle */
const court = ([x, z, h, x0, z0, x1, z1]: number[], g: number): Solid => { const a = ((180 - h) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), r = [x0 + g, z0, x1 - g, z0, x1 - g, z1 - g, x0 + g, z1 - g].reduce<number[]>((o, _, i, l) => (i & 1 ? o : (o.push(x + l[i] * c + l[i + 1] * s, z - l[i] * s + l[i + 1] * c), o)), []); return { r, b: ringBounds(r) }; };
const COURTS = [[212.7, 328.2, 274, -15, -5.5, 17, 11.5], [-1298, 564, 50.2, -13, 11.3, 13, 26.5], [169.2, 813.3, 5.6, -31, 0.05, 31.3, 15.5], [74.45, 929.75, 186, -18, 0, 18.5, 12], [-228.6, 1304.45, 275.65, -8, 0.1, 8, 7], [-726, 1412.05, 275.65, -7, 0.1, 7, 5.2]];
const laid = [yardRing(0), ...COURTS.map((c) => court(c, 0))], laidCore = [yardRing(0.8), ...COURTS.map((c) => court(c, 0.3))];
/** houses the landmarks draw themselves are not in the building tiles */
const own: Solid[] = []; { const ids = new Set<string>(); for (const d of fs.readdirSync('src/landmarks')) { const f = `src/landmarks/${d}/manifest.json`; if (has(f)) for (const o of J(f).suppressOsm ?? []) ids.add(o.type + o.id); } for (const e of loadOsm('buildings') as any[]) if (ids.has(e.type + e.id) && e.tags?.building !== 'roof') for (const g of toPolygons(e)) own.push({ r: g.outer, b: ringBounds(g.outer) }); }
const districts = (J('public/data/districts.json').districts as { kind: string; ring: number[] }[]).map((d) => ({ ...d, b: ringBounds(d.ring) }));
const inB = (b: any, x: number, z: number, m = 0) => x >= b.minX - m && x <= b.maxX + m && z >= b.minZ - m && z <= b.maxZ + m;
const kindAt = (x: number, z: number) => districts.find((d) => inB(d.b, x, z) && pointInRing(x, z, d.ring))?.kind ?? 'none';
const markets: Solid[] = []; for (const n of ['areas', 'buildings'] as const) for (const e of loadOsm(n) as any[]) if (e.tags?.amenity === 'marketplace') for (const g of e.geometry ? [e.geometry] : (e.members ?? []).filter((m: any) => m.role !== 'inner' && m.geometry).map((m: any) => m.geometry)) { const r = project(g, true); if (r.length >= 6) markets.push({ r, b: ringBounds(r) }); }
/** the cover map strews tufts of meadow (15) over town earth; inside these it means it */
const greens: Solid[] = []; for (const e of loadOsm('areas') as any[]) { const t = e.tags ?? {}; if (!(/^(kindergarten|school|hospital|university|college)$/.test(t.amenity ?? '') || /^(park|nature_reserve|golf_course|garden|resort)$/.test(t.leisure ?? '') || /^(grass|meadow|village_green|recreation_ground|forest|cemetery)$/.test(t.landuse ?? '') || t.natural || t.tourism === 'camp_site')) continue; for (const g of e.geometry ? [e.geometry] : (e.members ?? []).filter((m: any) => m.role !== 'inner' && m.geometry).map((m: any) => m.geometry)) { const r = project(g, true); if (r.length >= 6) greens.push({ r, b: ringBounds(r) }); } }
const segD = (r: number[], x: number, z: number) => { let b = 1e9; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const dx = r[i] - r[j], dz = r[i + 1] - r[j + 1], t = Math.max(0, Math.min(1, ((x - r[j]) * dx + (z - r[j + 1]) * dz) / (dx * dx + dz * dz || 1))); b = Math.min(b, Math.hypot(r[j] + dx * t - x, r[j + 1] + dz * t - z)); } return b; };
const market = (x: number, z: number) => markets.some((m) => inB(m.b, x, z, 45) && (pointInRing(x, z, m.r) || segD(m.r, x, z) < 45));

/* ── one tile ── */
const OPEN = 0, HARD = 1, SOFT = 2, WALL = 3, KEEP = 4;
const HARD_MATS = new Set(MATS.map((m, i) => (/dirt|gravel|grass/.test(m) ? -1 : i)).filter((i) => i >= 0));
/** squared distance (cells) to the nearest set cell, exact (Felzenszwalb) */
function edt(f: Float32Array) { const v = new Int32Array(N), z = new Float32Array(N + 1), t = new Float32Array(N), run = (at: (i: number) => number, put: (i: number, v: number) => void) => { for (let i = 0; i < N; i++) t[i] = at(i); let k = 0; v[0] = 0; z[0] = -1e9; z[1] = 1e9; for (let q = 1; q < N; q++) { let s; do { const r = v[k]; s = (t[q] + q * q - (t[r] + r * r)) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e9; } k = 0; for (let q = 0; q < N; q++) { while (z[k + 1] < q) k++; put(q, (q - v[k]) ** 2 + t[v[k]]); } };
  for (let c = 0; c < N; c++) run((i) => f[i * N + c], (i, w) => { f[i * N + c] = w; }); for (let r = 0; r < N; r++) run((i) => f[r * N + i], (i, w) => { f[r * N + i] = w; }); return f; }
interface Tri { p: number[]; b: number[]; z: number }
interface Out { /** material, angle, x z zone, indices, 1 = low */ g: [number, number, number[], number[], number][]; k: [number, number[]][] }
const stat = { all: {} as Record<string, [number, number]>, filled: 0, filledM2: 0, kept: 0, holes: 0, pits: 0, low: 0 };
const list: { x: number; z: number; m2: number; mat: string }[] = [];

function run(cx: number, cz: number): Out | null {
  const X0 = cx * C - M, Z0 = cz * C - M, cls = new Uint8Array(N * N), mat = new Uint8Array(N * N), zone = new Uint8Array(N * N), ang = new Uint8Array(N * N); const tris: Tri[] = [], kerbs: number[][] = [];
  const paint = (r: number[], put: (i: number) => void, b = ringBounds(r)) => { const r0 = Math.max(0, Math.ceil((b.minZ - Z0) / S - 0.5)), r1 = Math.min(N - 1, Math.floor((b.maxZ - Z0) / S - 0.5)); for (let q = r0; q <= r1; q++) { const z = Z0 + (q + 0.5) * S, xs: number[] = []; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] <= z !== r[j + 1] <= z) xs.push(r[i] + ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1])); xs.sort((a, c) => a - c); for (let i = 0; i + 1 < xs.length; i += 2) for (let c = Math.max(0, Math.ceil((xs[i] - X0) / S - 0.5)); c <= Math.min(N - 1, Math.floor((xs[i + 1] - X0) / S - 0.5)); c++) put(q * N + c); } };
  let any = false;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const t = tile(cx + i, cz + j); if (!t) continue; if (!i && !j) any = true; const ox = (cx + i) * C, oz = (cz + j) * C, { vx, va, vz, idx, kp, ks, kk } = t.a;
    for (const [m, i0, n] of t.meta.groups as number[][]) for (let q = i0; q < i0 + n; q += 3) { const v = [idx[q], idx[q + 1], idx[q + 2]], p = v.flatMap((w) => [vx[w * 2] / Q + ox, vx[w * 2 + 1] / Q + oz]), b = [Math.min(p[0], p[2], p[4]), Math.min(p[1], p[3], p[5]), Math.max(p[0], p[2], p[4]), Math.max(p[1], p[3], p[5])]; if (b[2] < X0 || b[3] < Z0 || b[0] > X0 + N * S || b[1] > Z0 + N * S) continue; tris.push({ p, b, z: vz[v[0]] }); const h = HARD_MATS.has(m) ? HARD : SOFT, A = v[0]; paint(p, (c) => { cls[c] = h; mat[c] = m; zone[c] = vz[A]; ang[c] = va[A]; }); }
    for (let l = 0; l < kk.length; l++) if (kk[l] === KERB.free) for (let q = ks[l]; q + 1 < ks[l + 1]; q++) kerbs.push([kp[q * 2] + ox, kp[q * 2 + 1] + oz, kp[q * 2 + 2] + ox, kp[q * 2 + 3] + oz]); }
  if (!any) return null;
  if (after) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const g of done[cx + i + '_' + (cz + j)]?.g ?? []) for (let q = 0; q < g[3].length; q += 3) paint([0, 1, 2].flatMap((w) => [g[2][g[3][q + w] * 3] / Q + (cx + i) * C, g[2][g[3][q + w] * 3 + 1] / Q + (cz + j) * C]), (c) => { cls[c] = HARD; mat[c] = g[0]; zone[c] = Z.walk; });
  const seen = new Set<string>(); for (const x of [X0, X0 + N * S]) for (const z of [Z0, Z0 + N * S]) seen.add(Math.floor(x / 512) + '_' + Math.floor(z / 512)); const W = { minX: X0, maxX: X0 + N * S, minZ: Z0, maxZ: Z0 + N * S };
  for (const k of seen) for (const s of [...solids(k), ...own]) if (s.b.maxX > W.minX && s.b.minX < W.maxX && s.b.maxZ > W.minZ && s.b.minZ < W.maxZ) paint(s.r, (c) => { if (cls[c] === OPEN) cls[c] = WALL; }, s.b);
  const cores = laidCore.filter((q) => q.b.maxX > W.minX && q.b.minX < W.maxX && q.b.maxZ > W.minZ && q.b.minZ < W.maxZ), byYard = cores.length > 0; for (const q of laid) if (q.b.maxX > W.minX && q.b.minX < W.maxX && q.b.maxZ > W.minZ && q.b.minZ < W.maxZ) paint(q.r, (c) => { if (cls[c] === OPEN) { cls[c] = HARD; mat[c] = 1; zone[c] = Z.path; } });
  for (const r of clear) paint(r, (c) => { if (cls[c] === OPEN) cls[c] = KEEP; });
  // width: ground a disc of 6 m fits into is not a gap
  const d = new Float32Array(N * N); for (let i = 0; i < d.length; i++) d[i] = cls[i] === HARD || cls[i] === WALL ? 0 : 1e6; edt(d); const core = new Float32Array(N * N), R2 = (WIDE / S) ** 2; for (let i = 0; i < d.length; i++) core[i] = d[i] > R2 ? 0 : 1e6; edt(core);
  const green = new Uint8Array(N * N); for (const g of greens) if (g.b.maxX > W.minX && g.b.minX < W.maxX && g.b.maxZ > W.minZ && g.b.minZ < W.maxZ) paint(g.r, (c) => { green[c] = 1; }, g.b);
  const thin = new Uint8Array(N * N); for (let i = 0; i < d.length; i++) if (cls[i] === OPEN && core[i] > R2) { const x = X0 + ((i % N) + 0.5) * S, z = Z0 + (Math.floor(i / N) + 0.5) * S; const v = coverAt(x, z); if (BARE.has(v) || (v === 15 && !green[i])) thin[i] = 1; }
  // connected pieces and what stands round them
  const out: Out = { g: [], k: [] }, lab = new Int32Array(N * N).fill(-1), st: number[] = []; let id = 0;
  const T: number[] = []; for (const k of seen) for (const q of [trees(k)]) for (let i = 0; i < q.length; i += 2) if (q[i] > W.minX && q[i] < W.maxX && q[i + 1] > W.minZ && q[i + 1] < W.maxZ) T.push(q[i], q[i + 1]);
  for (let s = 0; s < thin.length; s++) {
    if (!thin[s] || lab[s] >= 0) continue; const cells: number[] = []; st.push(s); lab[s] = id; let hard = 0, wall = 0, other = 0, sx = 0, sz = 0; const vote = new Map<number, number>(), road = new Map<number, number>(); let rim = 0;
    while (st.length) { const c = st.pop()!, x = c % N, z = (c - x) / N; cells.push(c); sx += x; sz += z; for (const [e, f] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + e, w = z + f; if (u < 0 || w < 0 || u >= N || w >= N) { rim++; continue; } const q = w * N + u; if (thin[q]) { if (lab[q] < 0) { lab[q] = id; st.push(q); } } else if (cls[q] === HARD) { hard++; const key = mat[q] | (zone[q] << 4) | (ang[q] << 8), g = zone[q] === Z.road ? road : vote; g.set(key, (g.get(key) ?? 0) + 1); } else if (cls[q] === WALL) wall++; else other++; } }
    const me = id++; const m2 = cells.length * S * S; if (cells.length < 2 || hard < 0.75 * (hard + other) || hard < 0.35 * (hard + other + wall)) continue;
    const X = X0 + (sx / cells.length + 0.5) * S, Zc = Z0 + (sz / cells.length + 0.5) * S; const mine = X >= cx * C && X < (cx + 1) * C && Zc >= cz * C && Zc < (cz + 1) * C;
    const bx = [1e9, 1e9, -1e9, -1e9]; for (const c of cells) { const x = X0 + (c % N) * S, z = Z0 + Math.floor(c / N) * S; bx[0] = Math.min(bx[0], x); bx[1] = Math.min(bx[1], z); bx[2] = Math.max(bx[2], x + S); bx[3] = Math.max(bx[3], z + S); }
    const near: [number, number][] = []; for (let i = 0; i < T.length; i += 2) if (T[i] > bx[0] - 1 && T[i] < bx[2] + 1 && T[i + 1] > bx[1] - 1 && T[i + 1] < bx[3] + 1) near.push([T[i], T[i + 1]]);
    if (m2 <= 4 && near.length) { if (mine) stat.pits++; continue; }
    const kind = kindAt(X, Zc), mk = market(X, Zc), key = mk ? 'market' : kind; if (mine) { const a = (stat.all[key] ??= [0, 0]); a[0]++; a[1] += m2; }
    if (!mk && kind !== 'historic_center') continue; if (countOnly) continue;
    // like the paving beside it; an island in the carriageway gets slabs
    const by = new Map<number, number>(); for (const [k, n] of vote) by.set(k & 15, (by.get(k & 15) ?? 0) + n); let m = [...by].sort((a, b) => b[1] - a[1])[0]?.[0] ?? MATS.indexOf('paving_tiles'); let a = 0, z0: number = Z.walk; { const l = [...vote].sort((p, q) => q[1] - p[1]); const f = l.find(([k]) => (k & 15) === m); if (f) a = f[0] >> 8; else { const r = [...road].sort((p, q) => q[1] - p[1])[0]; if (r) a = r[0] >> 8; } const up = l.find(([k]) => ZL[(k >> 4) & 15] > 0.18); z0 = up ? (up[0] >> 4) & 15 : l.length ? Z.path : Z.walk; }
    if (MATS[m] === 'concrete_slabs' && !vote.size) m = MATS.indexOf('paving_tiles');
    let low = 0; for (const k of seen) { const q = props(k); for (let i = 0; i < q.length && !low; i += 2) { const u = Math.floor((q[i] - X0) / S), w = Math.floor((q[i + 1] - Z0) / S); if (u >= 0 && w >= 0 && u < N && w < N && lab[w * N + u] === me) low = 1; } } if (low) z0 = Z.path;
    P.setOrigin(cx * C, cz * C); const ox = cx * C, oz = cz * C;
    const grown = (by: number) => { const o = P.empty(), rows = new Map<number, number[]>(); for (const c of cells) { const z = Math.floor(c / N); (rows.get(z) ?? rows.set(z, []).get(z)!).push(c % N); } for (const [z, l] of rows) { l.sort((p, q) => p - q); for (let i = 0; i < l.length; ) { let j = i; while (j + 1 < l.length && l[j + 1] === l[j] + 1) j++; const x0 = X0 + l[i] * S - by, x1 = X0 + (l[j] + 1) * S + by, zz = Z0 + z * S; P.addSolid(o, [x0, zz - by, x1, zz - by, x1, zz + S + by, x0, zz + S + by]); i = j + 1; } } return P.union(o); };
    const paved = P.empty(); for (const t of tris) if (t.b[0] < bx[2] + 5 && t.b[2] > bx[0] - 5 && t.b[1] < bx[3] + 5 && t.b[3] > bx[1] - 5) P.addSolid(paved, t.p); for (const q of cores) P.addSolid(paved, q.r);
    const sliver = (w: number[]) => { const b = ringBounds(w); let open = 0; for (let z = Math.floor((b.minZ - Z0) / S); z <= (b.maxZ - Z0) / S; z++) for (let x = Math.floor((b.minX - X0) / S); x <= (b.maxX - X0) / S; x++) if (x >= 0 && z >= 0 && x < N && z < N && cls[z * N + x] !== HARD && lab[z * N + x] !== me && pointInRing(X0 + (x + 0.5) * S, Z0 + (z + 0.5) * S, w)) open++; return open <= 1; };
    const pav = P.union(paved), core1 = P.simplify(grown(1), 0.4); let poly = P.diff(core1, pav);
    // the thin ends of a gap, narrower than a cell, belong to it as well
    { const rest = P.diff(P.diff(grown(4), pav), core1), tips = P.empty(); for (const q of P.toPolys(rest)) { let A = 0; const r = q.outer; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) A += r[j] * r[i + 1] - r[i] * r[j + 1]; if (Math.abs(A) / 2 > (byYard ? 30 : 2) || q.holes.length) continue; const w = r.map((v, i) => v + (i & 1 ? oz : ox)); if (sliver(w)) P.addSolid(tips, w); } if (tips.length) poly = P.union(P.join(poly, tips)); }
    poly = P.inter(poly, P.rect(ox, oz, ox + C, oz + C));
    // squares of earth for the trees that have none
    const co = Math.cos((a * Math.PI) / 180), si = Math.sin((a * Math.PI) / 180), sq = P.empty(); let nh = 0; for (const [x, z] of near) { const c = lab[Math.floor((z - Z0) / S) * N + Math.floor((x - X0) / S)]; if (c !== me) continue; const h = 0.62; P.addSolid(sq, [[-h, -h], [h, -h], [h, h], [-h, h]].flatMap(([u, v]) => [x + u * co - v * si, z + u * si + v * co])); nh++; }
    if (nh) poly = P.diff(poly, P.union(sq));
    const polys = P.toPolys(poly).map((q) => { const w = (r: number[]) => r.map((v, i) => v + (i & 1 ? oz : ox)); return { outer: w(q.outer), holes: q.holes.map(w) }; }).filter((p) => { let A = 0; for (let i = 0, j = p.outer.length - 2; i < p.outer.length; j = i, i += 2) A += p.outer[j] * p.outer[i + 1] - p.outer[i] * p.outer[j + 1]; if (Math.abs(A) / 2 < 0.12) return false; const b = ringBounds(p.outer); for (const c of cells) { const x = X0 + ((c % N) + 0.5) * S, z = Z0 + (Math.floor(c / N) + 0.5) * S; if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && pointInRing(x, z, p.outer)) return true; } return Math.abs(A) / 2 < 2 && sliver(p.outer); });
    if (!polys.length) continue;
    // level of a point: that of the paving it touches
    const lev = (x: number, z: number) => { if (low) return z0; let at = 0; for (const t of tris) if (t.z !== Z.road && x > t.b[0] - 0.03 && x < t.b[2] + 0.03 && z > t.b[1] - 0.03 && z < t.b[3] + 0.03 && ZL[t.z] > ZL[at] && (pointInRing(x, z, t.p) || segD(t.p, x, z) < 0.03)) at = t.z; if (at) return at; let best = 1e9, v = z0; const c = Math.floor((x - X0) / S), r = Math.floor((z - Z0) / S); for (let q = r - 2; q <= r + 2; q++) for (let p = c - 2; p <= c + 2; p++) { if (q < 0 || p < 0 || q >= N || p >= N) continue; const i = q * N + p; if (cls[i] !== HARD) continue; const e = (X0 + (p + 0.5) * S - x) ** 2 + (Z0 + (q + 0.5) * S - z) ** 2; if (e < best && e < 0.8) { best = e; v = zone[i] === Z.road ? z0 : zone[i]; } } return v; };
    const V: number[] = [], I: number[] = [], map = new Map<string, number>(); const put = (x: number, z: number) => { const qx = Math.max(0, Math.min(C * Q, Math.round((x - ox) * Q))), qz = Math.max(0, Math.min(C * Q, Math.round((z - oz) * Q))), k = qx + ',' + qz; let i = map.get(k); if (i === undefined) { i = V.length / 3; V.push(qx, qz, lev(x, z)); map.set(k, i); } return i; };
    P.gridTriangles(polys, 8, (p) => { const q: number[] = []; for (let i = 0; i < p.length; i += 2) q.push(put(p[i], p[i + 1])); for (let i = 1; i + 1 < q.length; i++) { const [A, B, D] = [q[0], q[i], q[i + 1]]; if (A === B || B === D || A === D) continue; const cr = (V[B * 3] - V[A * 3]) * (V[D * 3 + 1] - V[A * 3 + 1]) - (V[B * 3 + 1] - V[A * 3 + 1]) * (V[D * 3] - V[A * 3]); if (cr < 0) I.push(A, B, D); else if (cr > 0) I.push(A, D, B); } });
    if (!I.length) continue; let g = out.g.find((q) => q[0] === m && q[1] === a && q[4] === low); if (!g) out.g.push((g = [m, a, [], [], low])); { const b = g[2].length / 3; g[2].push(...V); for (const i of I) g[3].push(i + b); }
    // stone edges: a kerb where the new paving meets the carriageway (unless one stands there), a plain face where it ends in earth
    const edge = (x: number, z: number, nx: number, nz: number) => {
      if (ZL[z0] < 0.1 || x < ox + 0.02 || z < oz + 0.02 || x > ox + C - 0.02 || z > oz + C - 0.02) return -1;
      const u = x + nx * 0.35, w = z + nz * 0.35, i = Math.floor((w - Z0) / S) * N + Math.floor((u - X0) / S);
      if (tris.some((t) => u > t.b[0] && u < t.b[2] && w > t.b[1] && w < t.b[3] && pointInRing(u, w, t.p))) return cls[i] === HARD && zone[i] === Z.road && !kerbs.some((k) => segD(k, x, z) < 0.3) ? KERB.kerb : -1;
      return cls[i] === WALL ? -1 : KERB.skirt;
    };
    const face = (r: number[], hole: boolean) => { // outside lies on the (dz, −dx) side of a ring of positive area
      let A = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) A += r[j] * r[i + 1] - r[i] * r[j + 1];
      const n = r.length / 2, q: number[] = []; for (let i = 0; i < n; i++) { const k = A > 0 !== hole ? i : n - 1 - i; q.push(r[k * 2], r[k * 2 + 1]); } let cur: [number, number[]] | null = null;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = q[i * 2], az = q[i * 2 + 1], ex = q[j * 2] - ax, ez = q[j * 2 + 1] - az, l = Math.hypot(ex, ez); if (l < 0.01) continue; const t = edge(ax + ex / 2, az + ez / 2, ez / l, -ex / l); if (t < 0) { cur = null; continue; } if (!cur || cur[0] !== t) out.k.push((cur = [t, [Math.round((ax - ox) * Q), Math.round((az - oz) * Q)]])); cur[1].push(Math.round((q[j * 2] - ox) * Q), Math.round((q[j * 2 + 1] - oz) * Q)); }
    };
    for (const p of polys) { face(p.outer, false); for (const h of p.holes) face(h, true); }
    if (mine) { stat.filled++; stat.filledM2 += m2; stat.holes += nh; stat.low += low; list.push({ x: X, z: Zc, m2, mat: MATS[m] }); }
  }
  return out.g.length ? out : null;
}

const names = (only.length ? only : fs.readdirSync('public/data/roads/n').map((f) => f.replace('.bin', ''))).map((k) => k.split('_').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const file: Record<string, Out> = {}; const t0 = Date.now(); let n = 0;
for (const [cx, cz] of names) { try { const o = run(cx, cz); if (o) file[cx + '_' + cz] = o; } catch (e) { console.warn('tile', cx, cz, String((e as Error).stack).split('\n').slice(0, 3).join(' | ')); } if (++n % 1000 === 0) console.log(n, ((Date.now() - t0) / 1000).toFixed(0) + ' s'); }
console.log('narrow bare gaps closed in by paving:', Object.entries(stat.all).sort((a, b) => b[1][1] - a[1][1]).map(([k, v]) => `${k} ${v[0]} (${v[1].toFixed(0)} m2)`).join(', '), '| total', Object.values(stat.all).reduce((s, v) => s + v[0], 0));
console.log(`paved ${stat.filled} (${stat.filledM2.toFixed(0)} m2), tree pits left ${stat.pits}, squares left for trees ${stat.holes}, kept low under street furniture ${stat.low}, tiles ${Object.keys(file).length}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
if (!countOnly) { const f = only.length && !process.argv.includes('--publish') ? 'data/work/roads/fill_test.json' : 'public/data/roads/fill.json'; fs.writeFileSync(f, JSON.stringify({ v: 1, tiles: file })); console.log(f, (fs.statSync(f).size / 1024).toFixed(0) + ' KB'); fs.writeFileSync('data/work/roads/fill_list.json', JSON.stringify(list.sort((a, b) => b.m2 - a.m2))); }
