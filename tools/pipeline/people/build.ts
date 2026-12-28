// Where along every walking edge there is room for people: per 2 m the lateral range that is paved, not a carriageway and not inside a wall.
//   pnpm exec tsx tools/pipeline/people/build.ts        (after roads or buildings were rebuilt; ~1 min)
// Reads roads graph + masks, building tiles, suppressed landmarks and tools/pipeline/people/walls/*.json (landmark walls dumped from the running game).
// Writes public/data/people/walk.json + walk.bin (zlib): Int8 lo, Int8 hi per slice in 1/8 m to the right of a→b; hi < lo = no way through; then one flag byte per slice (1 = carriageway: step on it, never stop), then the slice count of every edge (low bytes, high bytes).
import fs from 'node:fs';
import { zlibSync } from 'fflate';
import { loadRoads } from '../roads/lib.ts';
import { along, type Pt } from '../../../src/systems/people/geo.ts';
import type { TileFile } from '../../../src/systems/buildings/format.ts';

const STEP = 2, Q = 8, MARGIN = 0.34, DO = 0.25, t0 = Date.now(), log = (...a: unknown[]) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
const { graph, walk } = loadRoads(), J = (f: string) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

// ── ground classes: 0 none, 1 carriageway, 2 sidewalk, 3 path / plaza, 4 tracks (0.25 m)
const S = 256, N = 1024, R = S / N, tiles = new Map<string, Uint8Array | null>();
function fill(t: Uint8Array, rings: number[][], x0: number, z0: number, val: number) {
  let mn = 1e9, mx = -1e9; for (let i = 1; i < rings[0].length; i += 2) { mn = Math.min(mn, rings[0][i]); mx = Math.max(mx, rings[0][i]); }
  for (let r = Math.max(0, Math.floor((mn - z0) / R)); r <= Math.min(N - 1, Math.ceil((mx - z0) / R)); r++) { const z = z0 + (r + 0.5) * R, xs: number[] = []; for (const g of rings) for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) if (g[i + 1] > z !== g[j + 1] > z) xs.push(((g[j] - g[i]) * (z - g[i + 1])) / (g[j + 1] - g[i + 1]) + g[i]); xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) for (let c = Math.max(0, Math.ceil((xs[k] - x0) / R - 0.5)); c <= Math.min(N - 1, Math.floor((xs[k + 1] - x0) / R - 0.5)); c++) t[r * N + c] = val; }
}
function ground(x: number, z: number): number {
  const cx = Math.floor(x / S), cz = Math.floor(z / S), k = cx + '_' + cz; let t = tiles.get(k);
  if (t === undefined) { const j = J(`public/data/roads/mask/${k}.json`); if (!j) t = null; else { t = new Uint8Array(N * N); for (const [n, v] of [['p', 3], ['s', 2], ['r', 4], ['c', 1]] as const) for (const p of j[n] ?? []) fill(t, p, cx * S, cz * S, v); } if (tiles.size > 700) tiles.delete(tiles.keys().next().value!); tiles.set(k, t); }
  return t ? t[Math.min(N - 1, Math.floor((z - cz * S) / R)) * N + Math.min(N - 1, Math.floor((x - cx * S) / R))] : 0;
}

// ── walls
interface Wall { o?: number[][]; seg?: number[]; pass?: number[][] }
const G = 16, grid = new Map<number, Wall[]>(), key = (a: number, b: number) => (a + 4096) * 8192 + b + 4096;
const put = (w: Wall, p: number[], pad = 0.5) => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); } for (let b = Math.floor((z0 - pad) / G); b <= Math.floor((z1 + pad) / G); b++) for (let a = Math.floor((x0 - pad) / G); a <= Math.floor((x1 + pad) / G); a++) { const l = grid.get(key(a, b)); if (l) l.push(w); else grid.set(key(a, b), [w]); } };
const sup = new Set<string>(J('public/data/landmarks/suppress.json')?.suppressed ?? []), zones: number[][] = []; { const z = J('public/data/landmarks/zones.json')?.clear ?? {}; for (const k of ['buildings', '*']) for (const r of z[k] ?? []) zones.push(r.ring); }
const inRing = (x: number, z: number, r: ArrayLike<number>) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
const dSeg = (x: number, z: number, ax: number, az: number, bx: number, bz: number) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9))); return Math.hypot(ax + dx * t - x, az + dz * t - z); };
const idx = J('public/data/buildings/index.json'), FAM: string[] = (await import('../../../src/systems/buildings/format.ts')).FAMILIES as unknown as string[]; let nb = 0;
for (const f of fs.readdirSync('public/data/buildings/t')) { const j = J('public/data/buildings/t/' + f) as TileFile; const ox = j.tx * 512, oz = j.tz * 512; for (const r of j.b) { if (FAM[r.f] === 'roof' || (r.m && r.m > 20) || sup.has(String(r.i))) continue; const W = (g: number[]) => g.map((v, i) => v / 100 + (i % 2 ? oz : ox)), o = [r.r, ...(r.h ?? [])].map(W); if (zones.some((z) => inRing(o[0][0], o[0][1], z))) continue; put({ o, pass: r.P?.map((p) => [...W(p.p), p.w]) }, o[0]); nb++; } }
let nw = 0; for (const f of fs.existsSync('tools/pipeline/people/walls') ? fs.readdirSync('tools/pipeline/people/walls') : []) for (const w of J('tools/pipeline/people/walls/' + f) ?? []) { if (w.p) put({ o: [w.p, ...(w.h ?? [])] }, w.p); else put({ seg: w.s }, w.s.slice(0, 4)); nw++; }
log('buildings', nb, 'landmark walls', nw, 'index', idx?.version);
const inWall = (W: Wall[], x: number, z: number) => { for (const w of W) {
  if (w.seg) { const s = w.seg; if (dSeg(x, z, s[0], s[1], s[2], s[3]) < s[4] / 2 + MARGIN) return true; continue; }
  if (w.pass?.some((p) => { const l = Math.hypot(p[2] - p[0], p[3] - p[1]) || 1, ux = (p[2] - p[0]) / l, uz = (p[3] - p[1]) / l, t = (x - p[0]) * ux + (z - p[1]) * uz; return t > -1 && t < l + 1 && Math.abs((x - p[0]) * uz - (z - p[1]) * ux) < p[4] / 2 - MARGIN; })) continue;
  let c = false; for (const g of w.o!) for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) { if (g[i + 1] > z !== g[j + 1] > z && x < ((g[j] - g[i]) * (z - g[i + 1])) / (g[j + 1] - g[i + 1]) + g[i]) c = !c; if (dSeg(x, z, g[i], g[i + 1], g[j], g[j + 1]) < MARGIN) return true; } if (c) return true; } return false; };

// ── roads' repairs of the walking graph: loadRoads() has put the corrected vertices in; the edges wholly inside houses are closed here. Made for another graph = ignored, as in graph.ts
const fix = J('public/data/roads/walkfix.json') as { edges: number; points: number; skip: number[] } | null, skip = new Set<number>(); if (fix) { let pts = 0; for (let i = 0; i < walk.edgeCount; i++) pts += walk.edge(i).pts.length / 2; if (fix.edges === walk.edgeCount && fix.points === pts) for (const i of fix.skip) skip.add(i); else log('walkfix.json is for another graph: ignored', fix.edges, walk.edgeCount, fix.points, pts); }

// ── edges
const q: Pt = { x: 0, z: 0, tx: 1, tz: 0 }, off: number[] = [0], lo: number[] = [], hi: number[] = [], fl: number[] = [], prom: number[] = [], blocked: number[] = []; const st = { slices: 0, road: 0, shut: 0, prom: 0 };
const zAt = (W: Wall[] | undefined, x: number, z: number) => (W && inWall(W, x, z) ? -1 : ground(x, z));
for (let id = 0; id < walk.edgeCount; id++) {
  const e = walk.edge(id), n = Math.max(1, Math.ceil(e.length / STEP)) + 1, rd = e.road >= 0 ? graph.edge(e.road) : null, ped = e.kind === 'street' && rd?.cls === 'pedestrian'; let wide = ped || (e.kind === 'plaza' && e.width >= 5.9);
  const h0 = Math.max(0, (e.width - 0.75) / 2), H = wide ? 15 : e.kind === 'crossing' ? h0 : h0 + 1.8, K = Math.ceil(H / DO), onRoad = e.kind === 'crossing' || (e.kind === 'street' && !ped), L: number[] = [], U: number[] = [], F: number[] = [], deck = !!e.ys;
  for (let i = 0; i < n; i++) {
    const s = Math.min(e.length, i * STEP); along(e.pts, s, q); if (skip.has(id)) { L.push(0.5); U.push(-0.5); F.push(2); continue; } if (deck) { L.push(-h0); U.push(h0); F.push(0); continue; }
    const z: number[] = []; for (let k = -K; k <= K; k++) { const o = k * DO, x = q.x - q.tz * o, y = q.z + q.tx * o; z.push(zAt(grid.get(key(Math.floor(x / G), Math.floor(y / G))), x, y)); }
    const run = (ok: (v: number) => boolean): [number, number] | null => { let b: [number, number] | null = null, bd = 1e9; for (let k = 0; k <= 2 * K; k++) { if (!ok(z[k])) continue; let m = k; while (m < 2 * K && ok(z[m + 1])) m++; const d = k <= K && m >= K ? 0 : Math.min(Math.abs(k - K), Math.abs(m - K)); if (m - k >= 1 && (d < bd - 1e-6 || (d === bd && b && m - k > b[1] - b[0]))) { bd = d; b = [k, m]; } k = m; } return b && [(b[0] - K) * DO, (b[1] - K) * DO]; };
    // footways through grass have no mask of their own: bare ground will do there, never the road
    let r = onRoad ? run((v) => v >= 0 && v !== 4) ?? run((v) => v >= 0) : run((v) => v === 2 || v === 3) , f = 0; const near = (a: [number, number] | null) => a && a[0] <= h0 + 0.8 && a[1] >= -h0 - 0.8 ? a : null;
    if (!onRoad && !wide) { r = near(r) ?? near(run((v) => v === 0 || v === 2 || v === 3)); if (!r) { r = near(run((v) => v >= 0)); f = 1; } } else if (wide && !r) { r = run((v) => v === 0 || v === 2 || v === 3); if (!r) { r = run((v) => v >= 0); f = 1; } }
    if (wide && !f && r && z[K] === 1 && (r[0] > 2 || r[1] < -2)) { r = [-1.5, 1.5]; f = 1; } // the promenade crosses a road here
    if (!r) { L.push(0.5); U.push(-0.5); F.push(2); continue; }
    if (!onRoad && !wide && !f && r[1] - r[0] < 0.9) { const c = [r[0] - DO, r[1] + DO].map((o) => z[Math.round(o / DO) + K]); if (c.some((v) => v === 1 || v === 4)) f = 1; } // a strip too thin to stand on
    let [a, b] = r; const at = (o: number) => z[Math.round(o / DO) + K], edge = (v: number | undefined) => v === 1 || v === 4, w = b - a, m = wide ? Math.min(0.35, w / 4) : 0.1, kerb = Math.min(0.5, w * 0.4); /* half a metre from the kerb where there is room */ a += !f && !onRoad && edge(at(r[0] - DO)) ? kerb : m; b -= !f && !onRoad && edge(at(r[1] + DO)) ? kerb : m; if (!wide) { const c = Math.max(a, -h0), d = Math.min(b, h0); if (c <= d) { a = c; b = d; } else if (a > h0) b = Math.min(b, a + 0.5); else a = Math.max(a, b - 0.5); } if (b < a) a = b = (a + b) / 2; L.push(a); U.push(b); F.push(f);
  }
  // no sudden sidesteps: people drift out and back over a few metres
  for (const g of [0.8]) { const A = L.slice(), B = U.slice(); for (let i = 1; i < n; i++) if (F[i] < 2 && F[i - 1] < 2) { A[i] = Math.max(A[i], A[i - 1] - g); B[i] = Math.min(B[i], B[i - 1] + g); } for (let i = n - 2; i >= 0; i--) if (F[i] < 2 && F[i + 1] < 2) { A[i] = Math.max(A[i], A[i + 1] - g); B[i] = Math.min(B[i], B[i + 1] + g); } for (let i = 0; i < n; i++) if (A[i] <= B[i]) { L[i] = A[i]; U[i] = B[i]; } }
  if (wide) { let w = 0; for (let i = 0; i < n; i++) w += U[i] - L[i]; if (w / n < 4.5) wide = false; }
  if (wide) { prom.push(id); st.prom++; } if (F.some((f, i) => f === 2 && i > 0 && i < n - 1) || (F[0] === 2 && F[n - 1] === 2)) blocked.push(id);
  for (let i = 0; i < n; i++) { lo.push(Math.max(-127, Math.round(L[i] * Q))); hi.push(Math.min(127, Math.round(U[i] * Q))); fl.push(F[i]); st.slices++; if (F[i] === 1) st.road++; if (F[i] === 2) st.shut++; } off.push(lo.length);
  if (id % 40000 === 0) log(id, '/', walk.edgeCount);
}
const T = lo.length, E = walk.edgeCount, out = new Uint8Array(T * 3 + E * 2); for (let i = 0; i < T; i++) { out[i] = lo[i] & 255; out[T + i] = hi[i] & 255; out[2 * T + i] = fl[i]; } for (let i = 0; i < E; i++) { const n = off[i + 1] - off[i]; out[3 * T + i] = n & 255; out[3 * T + E + i] = n >> 8; }
fs.mkdirSync('public/data/people', { recursive: true }); const z = zlibSync(out, { level: 9 }); fs.writeFileSync('public/data/people/walk.bin.tmp', z); fs.renameSync('public/data/people/walk.bin.tmp', 'public/data/people/walk.bin');
fs.writeFileSync('public/data/people/walk.json', JSON.stringify({ v: 1, step: STEP, q: Q, edges: walk.edgeCount, slices: T, prom, blocked })); log(st, 'blocked edges', blocked.length, (z.length / 1024).toFixed(0) + ' KB', 'closed by walkfix', skip.size);
