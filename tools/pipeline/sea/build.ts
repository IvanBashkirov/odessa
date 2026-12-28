// Sea / shore pipeline:  pnpm exec tsx tools/pipeline/sea/build.ts
// Reads data/raw/osm, writes public/data/sea/*. Independent of the terrain (heights are applied at runtime).
import fs from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'fflate';
import { loadOsm, toPolygons, project, isClosedWay, writeJson, round, type OsmWay } from '../../lib/osm.ts';
import { lonToX, latToZ, WORLD_BOUNDS } from '../../../src/shared/coords.ts';
import { ringArea, ringCentroid, pointInRing, distToSegSq, polylineLength, ringBounds } from '../../../src/shared/geom.ts';

const OUT = path.resolve('public/data/sea');
fs.mkdirSync(OUT, { recursive: true });
const areas = loadOsm('areas') as any[];
const nodes = loadOsm('nodes') as any[];
const t0 = Date.now();
const log = (...a: any[]) => console.log(`[sea +${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);

// ─────────────────────────────────────────────── 1. coastline chains (land on the LEFT in OSM)
interface Chain { p: number[]; closed: boolean }
const chains: Chain[] = [];
{
  const open = (loadOsm('coastline') as OsmWay[]).map((w) => ({ n: w.nodes, p: project(w.geometry) }));
  while (open.length) {
    const cur = open.pop()!;
    for (let again = true; again;) {
      again = false;
      if (cur.n[0] === cur.n[cur.n.length - 1]) break;
      const tail = cur.n[cur.n.length - 1], head = cur.n[0];
      let i = open.findIndex((o) => o.n[0] === tail);
      if (i >= 0) { const o = open.splice(i, 1)[0]; cur.n = cur.n.concat(o.n.slice(1)); cur.p = cur.p.concat(o.p.slice(2)); again = true; continue; }
      i = open.findIndex((o) => o.n[o.n.length - 1] === head);
      if (i >= 0) { const o = open.splice(i, 1)[0]; cur.n = o.n.concat(cur.n.slice(1)); cur.p = o.p.concat(cur.p.slice(2)); again = true; }
    }
    const closed = cur.n[0] === cur.n[cur.n.length - 1];
    if (closed) cur.p.length -= 2;
    chains.push({ p: cur.p, closed });
  }
  chains.sort((a, b) => b.p.length - a.p.length);
  log('coast chains', chains.map((c) => `${c.p.length / 2}${c.closed ? 'c' : ''}`).join(' '));
}

// ─────────────────────────────────────────────── 2. classify the shore
type Shore = 'beach' | 'quay' | 'rock' | 'wild';
const beaches = areas.filter((e) => e.tags && (e.tags.natural === 'beach' || e.tags.natural === 'sand')).flatMap((e) => toPolygons(e).map((p) => p.outer)).map((r) => ({ r, b: ringBounds(r) }));
const quayPts: number[] = [];
for (const w of loadOsm('coastline') as OsmWay[]) if (w.tags?.man_made === 'quay') { const p = project(w.geometry); for (let i = 0; i < p.length; i += 2) quayPts.push(p[i], p[i + 1]); }
const harbours = areas.filter((e) => /harbour/.test(e.tags?.water || '')).flatMap((e) => toPolygons(e).map((p) => p.outer)).map((r) => ({ r, b: ringBounds(r) }));
function ringDist(x: number, z: number, r: number[]) {
  let d = Infinity;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) d = Math.min(d, distToSegSq(x, z, r[j], r[j + 1], r[i], r[i + 1]).d2);
  return Math.sqrt(d);
}
function nearRings(x: number, z: number, list: { r: number[]; b: any }[], m: number) {
  for (const { r, b } of list) if (x > b.minX - m && x < b.maxX + m && z > b.minZ - m && z < b.maxZ + m && (pointInRing(x, z, r) || ringDist(x, z, r) < m)) return true;
  return false;
}
function shoreKind(x: number, z: number, len: number): Shore {
  if (nearRings(x, z, beaches, 16)) return 'beach';
  for (let i = 0; i < quayPts.length; i += 2) if (Math.hypot(quayPts[i] - x, quayPts[i + 1] - z) < 25) return 'quay';
  // Port of Odesa: everything from Peresyp to the root of the Quarantine mole
  if (x > -1000 && x < 1850 && z > -3020 && z < 940) {
    if (x > 1545 && z > -600) return 'rock'; // the outer, sea-facing side is armoured
    return 'quay';
  }
  if (nearRings(x, z, harbours, 14) && len > 18) return 'quay';
  if (x > -5000 && z > 900 && z < 19000) return x > 0 && z < 13200 ? 'rock' : 'wild';
  if (z < -6000 && x < 3500) return 'beach'; // Luzanivka – Peresyp strand
  return 'wild';
}

interface Seg { ax: number; az: number; bx: number; bz: number; n0x: number; n0z: number; n1x: number; n1z: number; kind: Shore }
const segs: Seg[] = [];
const shoreRuns: { kind: Shore; p: number[] }[] = [];
for (const c of chains) {
  const n = c.p.length / 2, m = c.closed ? n : n - 1;
  const nx: number[] = [], nz: number[] = [], kinds: Shore[] = [];
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % n;
    const dx = c.p[j * 2] - c.p[i * 2], dz = c.p[j * 2 + 1] - c.p[i * 2 + 1], l = Math.hypot(dx, dz) || 1;
    // travelling (dx,dz) in x-east z-south space, water on the right hand side = (-dz, dx)
    nx.push(-dz / l); nz.push(dx / l);
    kinds.push(shoreKind(c.p[i * 2] + dx / 2, c.p[i * 2 + 1] + dz / 2, l));
  }
  for (let i = 0; i < m; i++) {
    const a = i > 0 ? i - 1 : c.closed ? m - 1 : i, b = i < m - 1 ? i + 1 : c.closed ? 0 : i, j = (i + 1) % n;
    segs.push({ ax: c.p[i * 2], az: c.p[i * 2 + 1], bx: c.p[j * 2], bz: c.p[j * 2 + 1], n0x: nx[a] + nx[i], n0z: nz[a] + nz[i], n1x: nx[b] + nx[i], n1z: nz[b] + nz[i], kind: kinds[i] });
  }
  for (let i = 0; i < m;) {
    let k = i; const p = [c.p[i * 2], c.p[i * 2 + 1]];
    while (k < m && kinds[k] === kinds[i]) { const j = (k + 1) % n; p.push(c.p[j * 2], c.p[j * 2 + 1]); k++; }
    shoreRuns.push({ kind: kinds[i], p }); i = k;
  }
}
log('segments', segs.length, 'runs', shoreRuns.length);

// ─────────────────────────────────────────────── 3. structures (piers, groynes, breakwaters, moles)
export interface Structure { id: string; cls: string; ring: number[]; axis?: number[]; w?: number; top: number; name?: string }
const structures: Structure[] = [];
const lineBreakwaters = areas.filter((e) => e.tags?.man_made === 'breakwater' && e.type === 'way' && !isClosedWay(e)).map((e) => project(e.geometry));
const nearBreakwater = (x: number, z: number, d: number) => lineBreakwaters.some((p) => { for (let i = 2; i < p.length; i += 2) if (distToSegSq(x, z, p[i - 2], p[i - 1], p[i], p[i + 1]).d2 < d * d) return true; return false; });

/** mitred buffer of an open polyline */
function buffer(p: number[], w: number): number[] {
  const L: number[] = [], R: number[] = [], n = p.length / 2, h = w / 2;
  for (let i = 0; i < n; i++) {
    let ax = 0, az = 0, bx = 0, bz = 0;
    if (i > 0) { ax = p[i * 2] - p[i * 2 - 2]; az = p[i * 2 + 1] - p[i * 2 - 1]; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l; }
    if (i < n - 1) { bx = p[i * 2 + 2] - p[i * 2]; bz = p[i * 2 + 3] - p[i * 2 + 1]; const l = Math.hypot(bx, bz) || 1; bx /= l; bz /= l; }
    if (i === 0) { ax = bx; az = bz; } if (i === n - 1) { bx = ax; bz = az; }
    let tx = ax + bx, tz = az + bz; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const k = h / Math.max(0.45, tx * ax + tz * az);
    L.push(p[i * 2] - tz * k, p[i * 2 + 1] + tx * k); R.push(p[i * 2] + tz * k, p[i * 2 + 1] - tx * k);
  }
  const out = L.slice(); for (let i = R.length - 2; i >= 0; i -= 2) out.push(R[i], R[i + 1]);
  return out;
}
const dedupe = (p: number[]) => { const o = [p[0], p[1]]; for (let i = 2; i < p.length; i += 2) if (Math.hypot(p[i] - o[o.length - 2], p[i + 1] - o[o.length - 1]) > 0.4) o.push(p[i], p[i + 1]); return o; };
const ccw = (r: number[]) => { if (ringArea(r) < 0) { const o: number[] = []; for (let i = r.length - 2; i >= 0; i -= 2) o.push(r[i], r[i + 1]); return o; } return r; };
const r2 = (a: number[]) => a.map((v) => round(v, 2));
/** signed distance to coast (exact; + = water) for classification */
function coastDist(x: number, z: number) {
  let d2 = Infinity, s = 1;
  for (const g of segs) {
    const q = distToSegSq(x, z, g.ax, g.az, g.bx, g.bz);
    if (q.d2 < d2) { d2 = q.d2; s = sideOf(g, x, z, q.t); }
  }
  return Math.sqrt(d2) * s;
}
function sideOf(g: Seg, x: number, z: number, t: number) {
  let nx, nz, px, pz;
  if (t <= 0) { nx = g.n0x; nz = g.n0z; px = g.ax; pz = g.az; }
  else if (t >= 1) { nx = g.n1x; nz = g.n1z; px = g.bx; pz = g.bz; }
  else { nx = -(g.bz - g.az); nz = g.bx - g.ax; px = g.ax; pz = g.az; }
  return (x - px) * nx + (z - pz) * nz >= 0 ? 1 : -1;
}

for (const e of areas) {
  const t = e.tags || {}, mm = t.man_made;
  if (mm !== 'pier' && mm !== 'breakwater') continue;
  const id = e.type[0] + e.id;
  const polys: { ring: number[]; axis?: number[]; w?: number }[] = [];
  if (e.type === 'way' && !isClosedWay(e)) {
    const axis = dedupe(project(e.geometry));
    if (axis.length < 4) continue;
    const len = polylineLength(axis);
    const w = mm === 'breakwater' ? (len > 200 ? 4.2 : 3.6) : len < 25 ? 2.2 : len < 45 ? 3 : 4.6;
    polys.push({ ring: buffer(axis, w), axis, w });
  } else for (const p of toPolygons(e)) polys.push({ ring: dedupe(p.outer) });
  polys.forEach((g, i) => {
    const area = Math.abs(ringArea(g.ring)), c = g.axis ? { x: g.axis[g.axis.length - 2], z: g.axis[g.axis.length - 1] } : ringCentroid(g.ring);
    if (area < 6) return;
    const inland = coastDist(c.x, c.z) < -150;
    const L = g.axis ? polylineLength(g.axis) : 0;
    let cls: string, top: number;
    if (mm === 'breakwater') {
      if (/хвилелом|breakwater/i.test(t.name || '') || area > 6000) { cls = 'mole'; top = 3.0; }
      else if (g.axis && L > 200) { cls = 'volnorez'; top = 0.28; }
      else if (t.material === 'concrete') { cls = 'massif'; top = 2.4; }
      else { cls = 'groyne'; top = 1.1; }
    } else if (t.floating === 'yes') { cls = 'pontoon'; top = 0.7; }
    else if (inland) { cls = 'jetty'; top = 0.8; }
    else if (g.axis && g.axis.length >= 4 && (() => { const n = g.axis!.length; return nearBreakwater(g.axis![0], g.axis![1], 14) || nearBreakwater(g.axis![n - 2], g.axis![n - 1], 14); })()) { cls = 'traverse'; top = 1.55; }
    else if (area > 900) { cls = 'wharf'; top = 2.0; }
    else if (g.axis && L > 90) { cls = 'traverse'; top = 1.55; }
    else { cls = 'pier'; top = 1.75; }
    structures.push({ id: polys.length > 1 ? `${id}_${i}` : id, cls, ring: r2(ccw(g.ring)), ...(g.axis ? { axis: r2(g.axis), w: g.w } : {}), top, ...(t.name ? { name: t.name } : {}) });
  });
}
const byCls: any = {}; for (const s of structures) byCls[s.cls] = (byCls[s.cls] || 0) + 1;
log('structures', structures.length, byCls);

// ─────────────────────────────────────────────── 4. fields
interface Grid { minX: number; minZ: number; cell: number; cols: number; rows: number }
const NEAR: Grid = { minX: -1300, minZ: -8200, cell: 4, cols: 1200, rows: 5500 };
const FAR: Grid = { minX: -11500, minZ: -19000, cell: 24, cols: 1600, rows: 2150 };

function buildFields(g: Grid, maxD: number) {
  const N = g.cols * g.rows, d = new Float32Array(N).fill(Infinity), sgn = new Int8Array(N), hard = new Uint8Array(N);
  const splat = (ax: number, az: number, bx: number, bz: number, m: number, fn: (i: number, x: number, z: number) => void) => {
    const c0 = Math.max(0, Math.floor((Math.min(ax, bx) - m - g.minX) / g.cell)), c1 = Math.min(g.cols - 1, Math.ceil((Math.max(ax, bx) + m - g.minX) / g.cell));
    const r0 = Math.max(0, Math.floor((Math.min(az, bz) - m - g.minZ) / g.cell)), r1 = Math.min(g.rows - 1, Math.ceil((Math.max(az, bz) + m - g.minZ) / g.cell));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) fn(r * g.cols + c, g.minX + c * g.cell, g.minZ + r * g.cell);
  };
  for (const s of segs) splat(s.ax, s.az, s.bx, s.bz, maxD, (i, x, z) => {
    const q = distToSegSq(x, z, s.ax, s.az, s.bx, s.bz);
    if (q.d2 < d[i]) { d[i] = q.d2; sgn[i] = sideOf(s, x, z, q.t); hard[i] = s.kind === 'quay' ? 255 : s.kind === 'rock' ? 150 : 0; }
  });
  // flood the sign outward
  const queue = new Int32Array(N); let qh = 0, qt = 0;
  for (let i = 0; i < N; i++) if (d[i] <= maxD * maxD) queue[qt++] = i; else { d[i] = maxD * maxD; sgn[i] = 0; }
  while (qh < qt) {
    const i = queue[qh++], c = i % g.cols, r = (i / g.cols) | 0;
    const vis = (k: number) => { if (!sgn[k]) { sgn[k] = sgn[i]; queue[qt++] = k; } };
    if (c > 0) vis(i - 1); if (c < g.cols - 1) vis(i + 1); if (r > 0) vis(i - g.cols); if (r < g.rows - 1) vis(i + g.cols);
  }
  const sdf = new Int16Array(N);
  for (let i = 0; i < N; i++) sdf[i] = Math.max(-32000, Math.min(32000, Math.round(Math.sqrt(d[i]) * (sgn[i] || 1) * (g.cell < 10 ? 100 : 20))));
  // distance to structures standing in the water, 0..32 m, sqrt-encoded; inside = 0
  const st = new Float32Array(N).fill(32);
  for (const s of structures) {
    if (s.cls === 'jetty' || s.cls === 'pontoon') continue;
    const b = ringBounds(s.ring);
    splat(b.minX, b.minZ, b.maxX, b.maxZ, 32, (i, x, z) => {
      let q = ringDist(x, z, s.ring); if (pointInRing(x, z, s.ring)) q = 0;
      if (s.cls === 'pier' || s.cls === 'wharf') q = Math.min(32, q * 2.2 + 3); // piles break far less water
      if (q < st[i]) st[i] = q;
    });
  }
  return { sdf, st, hard, sgn };
}
const near = buildFields(NEAR, 130);
log('near field');
const far = buildFields(FAR, 1500);
log('far field');

// shelter: how open is each water cell to the sea? ray fan on the far grid, structures partly block.
const block = new Float32Array(FAR.cols * FAR.rows);
for (let i = 0; i < block.length; i++) block[i] = far.sgn[i] < 0 ? 1 : 0;
for (const s of structures) {
  const k = s.cls === 'mole' ? 0.85 : s.cls === 'volnorez' ? 0.42 : 0; if (!k) continue;
  for (let i = 0; i < s.ring.length; i += 2) { const j = (i + 2) % s.ring.length; const l = Math.hypot(s.ring[j] - s.ring[i], s.ring[j + 1] - s.ring[i + 1]);
    for (let q = 0; q <= l; q += 10) { const c = Math.round((s.ring[i] + (s.ring[j] - s.ring[i]) * q / l - FAR.minX) / FAR.cell), r = Math.round((s.ring[i + 1] + (s.ring[j + 1] - s.ring[i + 1]) * q / l - FAR.minZ) / FAR.cell); const o = r * FAR.cols + c; if (o >= 0 && o < block.length) block[o] = Math.max(block[o], k); } }
}
const shelter = new Float32Array(block.length).fill(1);
{
  const D = 24, dirs = Array.from({ length: D }, (_, i) => { const a = (i / D) * Math.PI * 2; const dx = Math.sin(a), dz = -Math.cos(a); return { dx, dz, w: Math.pow(Math.max(0, dx * 0.9 + dz * 0.35 + 0.35), 1.2) + 0.04 }; });
  const wsum = dirs.reduce((a, b) => a + b.w, 0);
  for (let r = 0; r < FAR.rows; r++) for (let c = 0; c < FAR.cols; c++) {
    const i = r * FAR.cols + c; if (far.sgn[i] < 0) { shelter[i] = -1; continue; }
    if (Math.abs(far.sdf[i]) >= 1500 * 20) continue;
    let e = 0;
    for (const { dx, dz, w } of dirs) {
      let T = 1, x = c + 0.5, z = r + 0.5, dist = 0, last = -1;
      for (let k = 0; k < 110; k++) {
        x += dx; z += dz; dist++;
        const cc = x | 0, rr = z | 0; if (cc < 0 || rr < 0 || cc >= FAR.cols || rr >= FAR.rows) break;
        const o = rr * FAR.cols + cc, b = block[o];
        if (b >= 1) { T *= Math.min(1, dist / 110) * 0.7; break; }
        if (b > 0 && o !== last && k - last > 3) { T *= 1 - b; last = k; }
        if (T < 0.02) break;
      }
      e += T * w;
    }
    shelter[i] = e / wsum;
  }
  // diffraction-ish blur over water only, and spread into land so bilinear sampling is clean
  for (let pass = 0; pass < 5; pass++) {
    const src = shelter.slice();
    for (let r = 1; r < FAR.rows - 1; r++) for (let c = 1; c < FAR.cols - 1; c++) {
      const i = r * FAR.cols + c; let s = 0, n = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const v = src[i + b * FAR.cols + a]; if (v >= 0) { s += v; n++; } }
      if (n) shelter[i] = s / n;
    }
  }
  for (let i = 0; i < shelter.length; i++) if (shelter[i] < 0) shelter[i] = 0.3;
}
log('shelter');
const enc = (g: Grid, f: ReturnType<typeof buildFields>) => {
  const N = g.cols * g.rows, a = new Uint8Array(N * 3);
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
    const i = r * g.cols + c;
    let sh: number;
    if (g === FAR) sh = shelter[i];
    else {
      const fx = (g.minX + c * g.cell - FAR.minX) / FAR.cell, fz = (g.minZ + r * g.cell - FAR.minZ) / FAR.cell, c0 = fx | 0, r0 = fz | 0, tx = fx - c0, tz = fz - r0, o = r0 * FAR.cols + c0;
      sh = (shelter[o] * (1 - tx) + shelter[o + 1] * tx) * (1 - tz) + (shelter[o + FAR.cols] * (1 - tx) + shelter[o + FAR.cols + 1] * tx) * tz;
    }
    a[i] = Math.round(Math.sqrt(f.st[i] / 32) * 255); a[N + i] = Math.round(sh * 255); { const dd = Math.abs(f.sdf[i]) * (g === FAR ? 0.05 : 0.01), k = Math.max(0, Math.min(1, (60 - dd) / 40)); a[2 * N + i] = Math.round(f.hard[i] * k * k * (3 - 2 * k)); }
  }
  return a;
};
function delta(a: Int16Array) { const o = new Int16Array(a.length); let p = 0; for (let i = 0; i < a.length; i++) { o[i] = a[i] - p; p = a[i]; } return new Uint8Array(o.buffer); }
for (const [name, g, f] of [['near', NEAR, near], ['far', FAR, far]] as const) {
  const s = deflateSync(delta(f.sdf), { level: 9 }), a = deflateSync(enc(g, f), { level: 9 });
  fs.writeFileSync(path.join(OUT, `${name}_sdf.bin`), s); fs.writeFileSync(path.join(OUT, `${name}_aux.bin`), a);
  log(name, `${g.cols}x${g.rows}`, 'sdf', (s.length / 1024) | 0, 'kB aux', (a.length / 1024) | 0, 'kB');
}
writeJson(path.join(OUT, 'fields.json'), { version: 1, near: { ...NEAR, sdfScale: 0.01, clamp: 130 }, far: { ...FAR, sdfScale: 0.05, clamp: 1500 } });

// ─────────────────────────────────────────────── 5. inland water
{
  const simplify = (p: number[], tol: number): number[] => { // Douglas-Peucker on a closed ring
    const n = p.length / 2; if (n < 8) return p;
    const keep = new Uint8Array(n); keep[0] = 1; const half = n >> 1; keep[half] = 1;
    const rec = (a: number, b: number) => { let m = 0, k = -1; const bi = b % n; for (let i = a + 1; i < b; i++) { const d = distToSegSq(p[i * 2], p[i * 2 + 1], p[a * 2], p[a * 2 + 1], p[bi * 2], p[bi * 2 + 1]).d2; if (d > m) { m = d; k = i; } } if (m > tol * tol) { keep[k] = 1; rec(a, k); rec(k, b); } };
    rec(0, half); rec(half, n);
    const o: number[] = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(p[i * 2], p[i * 2 + 1]); return o;
  };
  const list: any[] = []; const seen: { x: number; z: number; a: number }[] = [];
  const cand = areas.filter((e) => { const t = e.tags || {}; return (t.natural === 'water' || t.landuse === 'reservoir' || t.landuse === 'basin') && t.water !== 'harbour' && t.natural !== 'bay' && !t.amenity; });
  cand.sort((a, b) => (a.type === 'relation' ? 0 : 1) - (b.type === 'relation' ? 0 : 1));
  for (const e of cand) for (const [i, p] of toPolygons(e).entries()) {
    const t = e.tags, a = Math.abs(ringArea(p.outer)), b = ringBounds(p.outer), c = ringCentroid(p.outer);
    if (a < 40 || b.maxX < WORLD_BOUNDS.minX - 500 || b.minX > WORLD_BOUNDS.maxX + 500 || b.maxZ < WORLD_BOUNDS.minZ - 2500 || b.minZ > WORLD_BOUNDS.maxZ + 500) continue;
    // Sukhyi liman is part of the sea (coastline runs around it)
    if (e.id === 7734799) continue;
    if (seen.some((s) => Math.hypot(s.x - c.x, s.z - c.z) < 5 && Math.abs(s.a - a) / a < 0.05)) continue;
    seen.push({ x: c.x, z: c.z, a });
    const name = t.name || '';
    const kind = /Куяльниц/.test(name) ? 'kuyalnik' : /Хаджиб/.test(name) ? 'khadzhibey' : /лиман|канал/i.test(name) ? 'liman' : t.man_made === 'wastewater_plant' ? 'tank' : 'pond';
    list.push({ id: `${e.type[0]}${e.id}${i ? '_' + i : ''}`, kind, ...(name ? { name } : {}), area: Math.round(a), ring: r2(simplify(p.outer, a > 1e6 ? 1.5 : 0.25)), holes: p.holes.map((h) => r2(simplify(h, 0.3))) });
  }
  writeJson(path.join(OUT, 'water.json'), { bodies: list });
  log('inland water', list.length, list.map((l) => l.ring.length / 2).reduce((a, b) => a + b, 0), 'pts');
}

// ─────────────────────────────────────────────── 6. shore runs + rocks
{
  const inBox = (p: number[]) => { const b = ringBounds(p); return b.maxX > WORLD_BOUNDS.minX && b.minX < WORLD_BOUNDS.maxX && b.maxZ > WORLD_BOUNDS.minZ && b.minZ < WORLD_BOUNDS.maxZ; };
  const runs = shoreRuns.filter((r) => inBox(r.p)).map((r) => ({ kind: r.kind, p: r2(r.p) }));
  const rocks = nodes.filter((n) => n.tags?.natural === 'rock' || n.tags?.['seamark:type'] === 'rock').map((n) => [round(lonToX(n.lon)), round(latToZ(n.lat))]);
  writeJson(path.join(OUT, 'coast.json'), { structures, runs, rocks });
  const tot: any = {}; for (const r of runs) tot[r.kind] = Math.round((tot[r.kind] || 0) + polylineLength(r.p)); log('shore metres', tot, 'rocks', rocks.length);
}

// ─────────────────────────────────────────────── 7. sea marks: lights, buoys, anchorages, berths
{
  const lights: any[] = [], buoys: any[] = [], anchors: any[] = [], berths: any[] = [], marinas: any[] = [], dolphins: any[] = [];
  for (const n of nodes) {
    const t = n.tags || {}, st = t['seamark:type']; const x = round(lonToX(n.lon)), z = round(latToZ(n.lat));
    const col = t['seamark:light:colour'], per = parseFloat(t['seamark:light:period']) || 0;
    if (st && /buoy/.test(st)) buoys.push({ id: n.id, x, z, type: st, colour: t[`seamark:${st}:colour`] || t['seamark:buoy_special_purpose:colour'] || t['seamark:buoy_safe_water:colour'] || 'yellow', light: col, period: per });
    else if (st === 'anchor_berth') anchors.push({ id: n.id, x, z, ref: t.ref });
    else if (st === 'berth') berths.push({ id: n.id, x, z, name: t['seamark:berth:name'] });
    else if (st === 'mooring') dolphins.push({ id: n.id, x, z });
    else if (t.man_made === 'lighthouse' || (st && /light_|beacon/.test(st)) || (col && t.man_made)) lights.push({ id: n.id, x, z, name: t.name, major: t.man_made === 'lighthouse' || undefined, colour: col || 'white', period: per || 4, h: parseFloat(t['seamark:light:height']) || 8, seq: t['seamark:light:sequence'], char: t['seamark:light:character'] });
    if (t.leisure === 'marina') marinas.push({ id: n.id, x, z, name: t.name });
  }
  writeJson(path.join(OUT, 'marks.json'), { lights, buoys, anchors, berths, marinas, dolphins });
  log('marks', { lights: lights.length, buoys: buoys.length, anchors: anchors.length, berths: berths.length });
}
