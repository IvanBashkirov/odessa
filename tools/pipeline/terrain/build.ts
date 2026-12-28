// Terrain pipeline. Usage: pnpm exec tsx tools/pipeline/terrain/build.ts [--fresh] [--no-cover] [--cover-only]
import fs from 'node:fs';
import path from 'node:path';
import { Dem } from './dem.ts';
import { G, CELL, fillRings, nearLine, edt, blur, clamp, smooth01, xOf, zOf } from './grid.ts';
import { coastChain, coastRing } from './coast.ts';
import { cleanDem } from './clean.ts';
import { loadEdits, applyEdit, ringOf, sample } from './edits.ts';
import { buildCover } from './cover.ts';
import { loadOsm, toPolygons, project, type OsmWay } from '../../lib/osm.ts';
import { lonToX, latToZ, WORLD_BOUNDS } from '../../../src/shared/coords.ts';

process.on('unhandledRejection', (e) => { console.error(e); process.exit(1); });
const OUT = path.resolve('public/data/terrain'), WORK = path.resolve('data/work/terrain');
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(WORK, { recursive: true });
export const write = (file: string, b: Uint8Array | string) => {
  const f = path.join(OUT, file), t = f + '.' + process.pid + '.tmp';
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(t, b); fs.renameSync(t, f);
};
const T0 = Date.now(), log = (s: string) => console.log(`[terrain ${((Date.now() - T0) / 1000).toFixed(1)}s] ${s}`);
const area = (r: number[]) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return Math.abs(a / 2); };
const LL = (...p: [number, number][]) => p.flatMap(([a, b]) => [lonToX(b), latToZ(a)]);

const edits = loadEdits();

// ───────────────────────── masks
const land = new Uint8Array(G.n);
fillRings([coastRing()], (i) => { land[i] = 1; });
const areas = loadOsm('areas');
interface Body { id: string; name?: string; kind: string; level: number; area: number; outer: number[]; holes: number[][] }
const bodies: Body[] = [], inland = new Int32Array(G.n).fill(-1);
const seen = new Set<string>();
for (const e of areas) {
  const t = e.tags ?? {}; if (t.natural !== 'water' && t.landuse !== 'reservoir') continue;
  const polys = toPolygons(e);
  if (t.water === 'harbour') { for (const p of polys) if (!/ківш/.test(t.name ?? '')) fillRings([p.outer, ...p.holes], (i) => { land[i] = 0; }); continue; }
  if (t.name === 'Сухий лиман') continue; // sea arm: comes from the coastline
  if (/pool|fountain|wastewater|basin/.test(t.water ?? '') || t.amenity === 'fountain') continue;
  for (const p of polys) {
    const a = area(p.outer), key = Math.round(a) + ':' + Math.round(p.outer[0]); if (a < 900 || seen.has(key)) continue; seen.add(key);
    let n = 0; fillRings([p.outer, ...p.holes], () => { n++; }); if (!n) continue;
    bodies.push({ id: e.type[0] + e.id, name: t.name, kind: /лиман/i.test(t.name ?? '') ? 'liman' : t.water ?? (t.landuse === 'reservoir' ? 'reservoir' : 'pond'), level: 0, area: Math.round(a), outer: p.outer.map((v) => +v.toFixed(1)), holes: p.holes.map((h) => h.map((v) => +v.toFixed(1))) });
  }
}
bodies.sort((a, b) => b.area - a.area);
for (const e of edits) if (e.land !== undefined && e.ring) fillRings([ringOf(e)], (i) => { land[i] = e.land ? 1 : 0; });
bodies.forEach((b, k) => fillRings([b.outer, ...b.holes], (i) => { if (land[i] && inland[i] < 0) inland[i] = k; }));

// ───────────────────────── DEM → bare earth (cached)
const cacheKey = ['clean.ts', 'dem.ts', 'grid.ts', 'coast.ts'].map((f) => fs.readFileSync(path.join('tools/pipeline/terrain', f), 'utf8')).join('');
const hash = [...cacheKey].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7).toString(36);
const cacheFile = path.join(WORK, `clean_${hash}.f32`);
let g: Float32Array;
if (fs.existsSync(cacheFile) && !process.argv.includes('--fresh')) { const b = fs.readFileSync(cacheFile); g = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
else {
  const big = bodies.map((b) => (/Куяльниц/.test(b.name ?? '') ? -5.5 : /Хаджибей/.test(b.name ?? '') ? 0.3 : NaN));
  const ids = new Int32Array(G.n).fill(-1), inl = new Uint8Array(G.n);
  for (let i = 0; i < G.n; i++) if (inland[i] >= 0 && !Number.isNaN(big[inland[i]])) { ids[i] = inland[i]; inl[i] = 1; }
  g = await cleanDem(land, inl, { ids, levels: big });
  for (const f of fs.readdirSync(WORK)) if (/^clean_.*\.f32$/.test(f) && f !== path.basename(cacheFile)) fs.rmSync(path.join(WORK, f), { force: true });
  fs.writeFileSync(cacheFile + process.pid, new Uint8Array(g.buffer)); fs.renameSync(cacheFile + process.pid, cacheFile);
}
log('bare earth ready');
const h = new Float32Array(g);

// ───────────────────────── distances to the shoreline; beaches; quays
const dSea = edt((i) => !land[i]), dLand = edt((i) => !!land[i]);   // metres (cell-quantised)
const near = new Float32Array(G.n).fill(1e9);
nearLine(coastChain(), 80, (i, d) => { if (d < near[i]) near[i] = d; });
for (let i = 0; i < G.n; i++) if (near[i] < 72) { if (land[i]) { if (dSea[i] < 84) dSea[i] = near[i]; } else if (dLand[i] < 84) dLand[i] = near[i]; }

const beach = new Uint8Array(G.n);
for (const e of areas) {
  const t = e.tags ?? {}; if (t.natural !== 'beach' && t.natural !== 'sand' && t.leisure !== 'beach_resort') continue;
  if (t.leisure === 'beach_resort' && t.natural !== 'beach') continue;
  for (const p of toPolygons(e)) fillRings([p.outer, ...p.holes], (i) => { if (land[i] && dSea[i] < 300) beach[i] = 1; });
}
const dBeach = edt((i) => !!beach[i]);
// the port: everything seaward of the foot of the escarpment, from Lanzheron's mole to the oil harbour
export const PORT = LL([46.4829, 30.7625], [46.4822, 30.7555], [46.4833, 30.7520], [46.4851, 30.7478], [46.4873, 30.7452], [46.4897, 30.7430], [46.4916, 30.7389], [46.4920, 30.7362],
  [46.4936, 30.7332], [46.4962, 30.7290], [46.4990, 30.7268], [46.5060, 30.7245], [46.5135, 30.7250], [46.5180, 30.7300], [46.5180, 30.7480], [46.5000, 30.7720], [46.4850, 30.7700]);
const inPort = new Uint8Array(G.n); fillRings([PORT], (i) => { inPort[i] = 1; });
const dPortOut = edt((i) => !inPort[i]);
// Chornomorsk ferry/port basins on Sukhyi liman
const quayC = new Uint8Array(G.n);
for (const e of areas) {
  const t = e.tags ?? {}; if (e.type !== 'way') continue;
  if (t.man_made === 'quay' || (t.water === 'harbour' && /ківш/.test(t.name ?? ''))) nearLine(project(e.geometry), 40, (i) => { quayC[i] = 1; });
}
const quay = (i: number): boolean => (!!inPort[i] && !beach[i] && dBeach[i] > 60) || (!!quayC[i] && dBeach[i] > 60);
const dQuay = edt((i) => !!quay(i) && dSea[i] < 40 && !!land[i]);

// ───────────────────────── water-body levels
const low = bodies.map(() => [] as number[]);
bodies.forEach((b, k) => { for (const r of [b.outer]) for (let i = 0; i < r.length; i += 2) if (r[i] > G.minX && r[i] < G.maxX && r[i + 1] > G.minZ && r[i + 1] < G.maxZ) low[k].push(sample(g, r[i], r[i + 1])); });
bodies.forEach((b, k) => {
  const s = low[k].sort((a, c) => a - c);
  let lv = (s[Math.floor(s.length * 0.2)] ?? 1) - 0.5;
  if (/Куяльниц/.test(b.name ?? '')) lv = -5.5; else if (/Хаджибей/.test(b.name ?? '')) lv = 0.3;
  else if (/Сухий/.test(b.name ?? '')) lv = 0.1; else if (lv < 0.4 && !nearKuyalnik(b)) lv = 0.4;
  b.level = +lv.toFixed(2);
});
function nearKuyalnik(b: Body) { const k = bodies.find((q) => /Куяльниц/.test(q.name ?? '')); return !!k && b !== k && b.outer[0] > -1500 && b.outer[0] < 4200 && b.outer[1] < -7600; }
const kuy = new Uint8Array(G.n);
for (let i = 0; i < G.n; i++) if (inland[i] >= 0 && bodies[inland[i]].level < -2) kuy[i] = 1;
const dKuy = edt((i) => !!kuy[i]);
const dInl = edt((i) => inland[i] >= 0);

// ───────────────────────── wild clay cliffs (16th Fontan → Chornomorka, Kryzhanivka → Fontanka): the 30 m radar smears a 15–25 m bluff into a
// ramp; pull the plateau edge back toward the sea so the drop happens over ~30 m behind a narrow beach
const wildAt = (x: number, z: number) => Math.max(smooth01((z - 10200) / 1200) * smooth01((x + 6000) / 1000), smooth01((x - 5200) / 1200) * smooth01((-6200 - z) / 300));
{
  const src = new Float32Array(h), ds = blur(dSea, 40);
  for (let i = 0; i < G.n; i++) {
    const d = dSea[i]; if (!land[i] || d < 12 || d > 230) continue;
    const c = i % G.cols, r = (i / G.cols) | 0; if (c < 2 || r < 2 || c > G.cols - 3 || r > G.rows - 3) continue;
    const x = xOf(c), z = zOf(r), w = wildAt(x, z); if (w <= 0) continue;
    const foot = 20 + 8 * Math.sin(x / 90) * Math.cos(z / 130), top = foot + 34, far = foot + 105;
    const dd = d < foot ? d : d < top ? foot + ((d - foot) / (top - foot)) * (far - foot) : d < 230 ? far + ((d - top) / (230 - top)) * (230 - far) : d;
    const gx = ds[i + 1] - ds[i - 1], gz = ds[i + G.cols] - ds[i - G.cols], l = Math.hypot(gx, gz) || 1;
    h[i] += (Math.max(h[i], sample(src, x + (gx / l) * (dd - d), z + (gz / l) * (dd - d))) - h[i]) * w;
  }
}

// ───────────────────────── graded road beds: every carriageway/railway on a slope gets a smooth cross-section
{
  const acc = new Float32Array(G.n), wt = new Float32Array(G.n), wm = new Float32Array(G.n);
  const W: Record<string, number> = { trunk: 16, primary: 15, secondary: 12, tertiary: 10, residential: 7, unclassified: 7, living_street: 7, service: 4.5, pedestrian: 8, trunk_link: 8, primary_link: 8, secondary_link: 8, tertiary_link: 8 };
  const ways: { line: number[]; w: number }[] = [];
  for (const e of [...loadOsm('highways'), ...loadOsm('rail')] as OsmWay[]) {
    const t = e.tags ?? {}; if (e.type !== 'way' || !e.geometry || t.bridge || t.tunnel || t.covered || t.area === 'yes' || (t.layer && t.layer !== '0')) continue;
    const w = W[t.highway] ?? (/^(rail|tram|light_rail)$/.test(t.railway ?? '') ? 6 : 0); if (!w) continue;
    ways.push({ line: project(e.geometry), w });
  }
  const g0 = new Float32Array(h);
  for (const { line, w } of ways) {
    // resample every ~10 m
    const P: number[] = [line[0], line[1]];
    for (let k = 2; k < line.length; k += 2) { const dx = line[k] - line[k - 2], dz = line[k + 1] - line[k - 1], n = Math.max(1, Math.round(Math.hypot(dx, dz) / 10)); for (let j = 1; j <= n; j++) P.push(line[k - 2] + (dx * j) / n, line[k - 1] + (dz * j) / n); }
    let H = []; for (let k = 0; k < P.length; k += 2) H.push(sample(g0, P[k], P[k + 1]));
    if (Math.max(...H) - Math.min(...H) < 0.8 && H.length < 40) continue;
    for (let n = 0; n < 24; n++) H = H.map((v, k, a) => (k && k < a.length - 1 ? (a[k - 1] + 2 * v + a[k + 1]) / 4 : v));
    const half = w / 2 + 3, fe = 9; let s0 = 0;
    for (let k = 0; k + 1 < H.length; k++) {
      const seg = P.slice(2 * k, 2 * k + 4), L = Math.hypot(seg[2] - seg[0], seg[3] - seg[1]);
      nearLine(seg, half + fe, (i, d, s) => {
        if (!land[i]) return; const q = d <= half ? 1 : smooth01(1 - (d - half) / fe); if (q <= 0) return;
        const y = H[k] + (H[k + 1] - H[k]) * (L ? s / L : 0), qq = q ** 4 + 1e-4;
        acc[i] += y * qq; wt[i] += qq; if (q > wm[i]) wm[i] = q;
      });
      s0 += L;
    }
  }
  for (let i = 0; i < G.n; i++) if (wt[i] > 0) h[i] += (acc[i] / wt[i] - h[i]) * wm[i];
  log(`graded ${ways.length} ways`);
}

// ───────────────────────── breaks: cliffs, earth banks, embankments, retaining walls
{
  let n = 0; const R = 22;
  for (const e of areas) {
    const t = e.tags ?? {}; if (e.type !== 'way' || !e.geometry) continue;
    if (!(t.natural === 'cliff' || t.natural === 'earth_bank' || t.man_made === 'embankment' || t.barrier === 'retaining_wall')) continue;
    const line = project(e.geometry), src = h.slice(); // small count, simple
    const best = new Map<number, [number, number, number, number]>();
    for (let k = 0; k + 3 < line.length; k += 2) {
      const ax = line[k], az = line[k + 1], dx = line[k + 2] - ax, dz = line[k + 3] - az, L = Math.hypot(dx, dz); if (L < 0.5) continue;
      const nx = -dz / L, nz = dx / L; // right of travel
      nearLine([ax, az, ax + dx, az + dz], R, (i, d, s, side) => {
        const b = best.get(i); if (b && b[0] <= d) return;
        const sg = side >= 0 ? 1 : -1, px = ax + (dx * s) / L, pz = az + (dz * s) / L;
        best.set(i, [d, px + nx * sg * R, pz + nz * sg * R, s]);
      });
    }
    for (const [i, [d, x, z]] of best) { if (!land[i]) continue; const y = sample(src, x, z); h[i] += (y - h[i]) * (1 - smooth01((d - 6) / (R - 6))) * 0.85; }
    n++;
  }
  log(`${n} break lines`);
}

// ───────────────────────── shore shaping
for (let i = 0; i < G.n; i++) {
  if (land[i]) {
    const d = dSea[i], q = quay(i);
    if (inPort[i] && !beach[i]) { const k = smooth01(dPortOut[i] / 110); h[i] += (2.2 - h[i]) * k * (h[i] < 9 ? 1 : smooth01(1 - (h[i] - 9) / 8)); }
    if (q && d < 60) h[i] = 2.2 + (h[i] - 2.2) * smooth01((d - 25) / 35);
    // no ground below the sea, except around the Kuyalnik basin which really is
    const fl = dKuy[i] < 1500 ? Math.min(1.1, -5.2 + dKuy[i] * 0.012) : 1.1;
    if (h[i] < fl + 0.6) { const t = h[i] - fl; h[i] = fl + (t > -0.6 ? ((t + 0.6) ** 2) / 2.4 : 0); }
    if (!q) {
      const db = dBeach[i];
      const prof = d < 10 ? 0.06 + 0.075 * d : 0.81 + (d - 10) * 0.03;               // beach profile
      if (beach[i]) h[i] = Math.min(prof, 2.6 + Math.max(0, h[i] - 2.6) * 0.06);
      else {
        const edge = Math.min(prof, 2.6);
        // most of the city shore is a concrete promenade terrace; the wild clay cliffs start south of the 16th Fontan station
        const wild = wildAt(xOf(i % G.cols), zOf((i / G.cols) | 0)), ter = 32 - 18 * wild;
        const shore = Math.min(prof * 1.6, 2.7) + Math.max(0, d - ter) * (0.5 + 0.7 * wild);
        const cap = db < 200 ? Math.min(shore, Math.min(edge, 2.6) + Math.max(0, db - 8) * (0.55 + 0.6 * wild)) : shore;
        h[i] = Math.min(h[i], cap);
        if (d < 40) h[i] = Math.max(h[i], Math.min(prof, 1.1));
      }
    }
  } else {
    const d = dLand[i];
    const sandy = d * (1 / 32), bar = 0.45 * Math.exp(-(((d - 95) / 28) ** 2));
    let y = -Math.min(sandy, 1.4 + Math.max(0, d - 45) * 0.0085) + bar;
    y = Math.max(y, -12 - Math.max(0, d - 1500) * 0.0016); y = Math.max(y, -22);
    const kq = smooth01(1 - (dQuay[i] - 20) / 420);
    if (kq > 0) { const yq = -Math.min(9.5, 6 + d * 0.05); y += (yq - y) * kq; }
    h[i] = Math.min(y, -0.05);
  }
}
{ // soften the min/max creases on land without touching quays
  const w = new Float32Array(G.n); for (let i = 0; i < G.n; i++) w[i] = land[i] ? 1 : 1e-6;
  const s = blur(h, 9, w);
  for (let i = 0; i < G.n; i++) if (land[i] && !quay(i)) h[i] += (s[i] - h[i]) * smooth01((dSea[i] - 6) / 14);
}

// ───────────────────────── edits
let nE = 0;
for (const e of edits) try { applyEdit(e, h); nE++; } catch (x) { console.warn(`[edits] ${e.file}#${e.id}: ${(x as Error).message}`); }
log(`${nE}/${edits.length} edits`);

// the y = 0 crossing must fall on or landward of a quay wall: nodes just behind the wall drop to the basin floor (the coast layer's slab covers it)
for (let i = 0; i < G.n; i++) if (land[i] && dSea[i] < 4 && quay(i)) h[i] = -6;

// ───────────────────────── inland water: banks and beds
for (let i = 0; i < G.n; i++) {
  if (inland[i] >= 0) continue;
  if (land[i] && dInl[i] < 40) {
    // nearest body level: search a small neighbourhood
    const c = i % G.cols, r = (i / G.cols) | 0; let bd = 1e9, bl = 0;
    for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { const C = c + x, R = r + y; if (C < 0 || R < 0 || C >= G.cols || R >= G.rows) continue; const k = inland[R * G.cols + C]; if (k >= 0) { const d = Math.hypot(x, y) * CELL; if (d < bd) { bd = d; bl = bodies[k].level; } } }
    if (bd < 41) { h[i] = Math.max(h[i], bl + 0.25 + bd * 0.01); h[i] = Math.min(h[i], bl + 0.3 + bd * 0.7); }
  }
}
{
  const dIn = edt((i) => inland[i] < 0);
  for (let i = 0; i < G.n; i++) if (inland[i] >= 0) { const b = bodies[inland[i]]; h[i] = b.level - Math.min(b.kind === 'liman' ? 2.2 : 3, 0.15 + dIn[i] * (b.kind === 'liman' ? 0.008 : 0.1)); }
}
for (let i = 0; i < G.n; i++) if (land[i] && inland[i] < 0 && dKuy[i] > 1500 && h[i] < 0.06 && !(dSea[i] < 4 && quay(i))) h[i] = 0.06;

// ───────────────────────── output
const coverOnly = process.argv.includes('--cover-only');
if (coverOnly) { // ground cover for the heights already published: nothing but the cover files is written
  const b = fs.readFileSync(path.join(OUT, 'height.bin')), q = new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); let far = 0;
  for (let i = 0; i < G.n; i++) { const y = q[i] * 0.005 - 60; if (Math.abs(y - h[i]) > 0.05) far++; h[i] = y; }
  log(`cover only: ${far} published nodes differ from what a full build would give now`);
}
const u = new Uint16Array(G.n), water = new Uint8Array(G.n);
for (let i = 0; i < G.n; i++) { u[i] = clamp(Math.round((h[i] + 60) / 0.005), 0, 65535); water[i] = inland[i] >= 0 ? 2 : land[i] ? 0 : 1; }
if (!coverOnly) {
write('height.bin', new Uint8Array(u.buffer)); write('water.bin', water);
write('waterbodies.json', JSON.stringify({ seaLevel: 0, bodies }));
write('meta.json', JSON.stringify({ version: 1, built: new Date().toISOString(), minX: G.minX, minZ: G.minZ, cell: CELL, cols: G.cols, rows: G.rows, heightScale: 0.005, heightOffset: -60, hasWater: true }));
log('height + water written');
}

if (!process.argv.includes('--no-cover')) buildCover({ h, land, inland, bodies, dSea, dBeach, dKuy, dInl, quay, inPort, wildAt, edits, write, log });

// ───────────────────────── far surroundings (256 m cells, ±40 km)
if (!coverOnly) {
  const C = 256, N = 320, x0 = -N * C / 2, z0 = -N * C / 2;
  const far = await Dem.load(9, x0 - 2000, z0 - 2000, -x0 + 2000, -z0 + 2000);
  const ring = coastRing(), out = new Int16Array(N * N);
  const inR = (x: number, z: number) => { let k = false; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) if ((ring[i + 1] > z) !== (ring[j + 1] > z) && x < ((ring[j] - ring[i]) * (z - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) k = !k; return k; };
  const zS = latToZ(46.195), xE = lonToX(31.08);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const x = x0 + c * C, z = z0 + r * C, y = far.at(x, z), known = z < zS && x < xE;
    const isLand = known ? inR(x, z) : y > 1;
    out[r * N + c] = Math.round((isLand ? Math.max(3, y) : -15) * 10);
  }
  write('far.bin', new Uint8Array(out.buffer)); write('far.json', JSON.stringify({ minX: x0, minZ: z0, cell: C, cols: N, rows: N, scale: 0.1 }));
}
log('done'); void WORLD_BOUNDS; void xOf; void zOf;
