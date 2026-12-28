// Render tiles: a planar, non-overlapping partition of all road surfaces per 256 m chunk + kerbs, markings, rails, stairs.
import fs from 'node:fs';
import path from 'node:path';
import { fork } from 'node:child_process';
import RBush from 'rbush';
import { deflateSync } from 'fflate';
import { CHUNK, WORLD_BOUNDS } from '../../../src/shared/coords.ts';
import { pointAlong, pointInRing, ringBounds } from '../../../src/shared/geom.ts';
import { rand01, hashStr, rngFor } from '../../../src/shared/rng.ts';
import { MATS, Z, Q, KERB, MARK, packTile, delta16, type Mat } from '../../../src/systems/roads/format.ts';
import { profile, streetDeckY, inCentre, type Net, type Way, type AreaPoly } from './net.ts';
import { OUT, type buildGraph, type CarEdge } from './graphout.ts';
import * as P from './poly.ts';
import { stats } from './clip.ts';
import { geoToWorld } from '../../../src/shared/coords.ts';

type G = ReturnType<typeof buildGraph>;
type Log = (...a: any[]) => void;
interface Box { minX: number; minY: number; maxX: number; maxY: number }
const M = 44; // margin

/** pieces of a way that lie on the terrain (elevated spans are rendered as decks) */
interface Run { w: Way; pts: number[]; capA: boolean; capB: boolean }

const small = (w: Way) => w.cls === 'service' || w.cls === 'track';
const main = (w: Way) => w.kind === 'car' && !small(w) && w.cls !== 'pedestrian';
const rank = (w: Way) => ({ trunk: 0, primary: 1, secondary: 2, tertiary: 3, link: 2 } as any)[w.cls] ?? 5;

export class Ctx {
  runs = new RBush<Box & { r: Run }>();
  areas = new RBush<Box & { a: AreaPoly }>();
  marks = new RBush<Box & { m: number[] }>();
  dirs = new RBush<Box & { ax: number; az: number; bx: number; bz: number; w: Way }>();
  jn = new RBush<Box & { r: number }>();
  steps: Way[] = []; drops = new RBush<Box & { ring: number[] }>();
  districts: { kind: string; ring: number[]; b: any }[] = [];
  /** paving that reaches from the street to the building line */
  fills = new RBush<Box & { w: Way; plaza: boolean; quads: number[][] }>();
  /** ground that landmarks model themselves */
  lmClear = new RBush<Box & { ring: number[] }>();
  net: Net; g: G;
  constructor(net: Net, g: G) {
    this.net = net; this.g = g;
    const df = path.resolve('public/data/districts.json');
    if (fs.existsSync(df)) this.districts = JSON.parse(fs.readFileSync(df, 'utf8')).districts.map((d: any) => ({ kind: d.kind, ring: d.ring, b: ringBounds(d.ring) }));
    const items: any[] = [], ditems: any[] = [];
    for (const w of net.ways) {
      if (w.tunnel) continue;
      if (w.kind === 'steps') { if (!w.bridge) this.steps.push(w); continue; }
      const { pts, ys } = profile(net, w);
      const n = pts.length / 2; let s = 0;
      const push = (a: number, b: number) => { if (b <= a) return; const p = pts.slice(a * 2, b * 2 + 2); items.push({ ...box(p, w.width / 2 + Math.max(w.walkL, w.walkR) + 2), r: { w, pts: p, capA: a === 0, capB: b === n - 1 } }); };
      if (!ys) push(0, n - 1);
      else { for (let i = 0; i < n; i++) if (!Number.isNaN(ys[i])) { push(s, i); s = i + 1; while (s < n && !Number.isNaN(ys[s])) s++; if (s < n) { s -= 1; i = s; } else break; } if (s < n - 1 && Number.isNaN(ys[n - 1])) push(s, n - 1); }
      if (w.kind === 'car' || w.kind === 'foot') for (let i = 0; i + 3 < w.pts.length; i += 2) ditems.push({ ...box(w.pts.slice(i, i + 4), 0), ax: w.pts[i], az: w.pts[i + 1], bx: w.pts[i + 2], bz: w.pts[i + 3], w });
    }
    this.runs.load(items); this.dirs.load(ditems);
    this.areas.load(net.areas.map((a) => ({ ...box(a.poly.outer, 1), a })));
    const J: any[] = [];
    for (const n of g.nodes) {
      const ws = n.edges.map((e) => g.edges[e].w); if (ws.length < 2) continue;
      const m = ws.filter(main).length; const c = inCentre(n.x, n.z);
      const big = ws.some((w) => rank(w) <= 2);
      J.push({ minX: n.x - 14, maxX: n.x + 14, minY: n.z - 14, maxY: n.z + 14, r: m >= 3 ? (c ? 4.2 : big ? 7 : 5) : m >= 1 ? 2.6 : 1.8 });
    }
    this.jn.load(J);
    buildMarks(this); this.buildFills(); this.loadClear();
  }
  private loadClear() {
    const D = path.resolve('src/landmarks'); if (!fs.existsSync(D)) return;
    for (const d of fs.readdirSync(D).sort()) { const f = path.join(D, d, 'manifest.json'); if (!fs.existsSync(f)) continue; try { const m = JSON.parse(fs.readFileSync(f, 'utf8')); for (const k of ['roads', '*']) for (const r of m.clear?.[k] ?? []) { const ring = r.flatMap(([la, lo]: number[]) => { const p = geoToWorld(la, lo); return [p.x, p.z]; }); this.lmClear.insert({ ...box(ring, 0), ring }); } } catch (e) { console.warn('[roads] manifest', d, e); } }
  }
  /** pedestrian streets are paved wall to wall; in perimeter-block districts every sidewalk reaches the facade */
  private buildFills() {
    const out: any[] = [], B = this.net.buildings, Gr = this.net.greens;
    for (const w of this.net.ways) {
      const ped = w.cls === 'pedestrian'; if (w.tunnel || w.bridge || w.passage || !(ped || main(w)) || w.len < 6) continue;
      const mid = pointAlong(w.pts, w.len / 2); if (!ped && !/historic_center|moldavanka|stalinist/.test(this.districtKind(mid.x, mid.z))) continue;
      const n = Math.max(2, Math.ceil(w.len / 2.5) + 1), P0: any[] = []; for (let i = 0; i < n; i++) P0.push(pointAlong(w.pts, Math.min(w.len - 0.01, (w.len * i) / (n - 1))));
      const quads: number[][] = [], H = w.width / 2;
      for (const s of [1, -1]) {
        const walk = s > 0 ? w.walkR : w.walkL, max = ped ? 19 : H + Math.max(walk, 2.5) + 8;
        const d = P0.map((p) => {
          const dx = -p.tz * s, dz = p.tx * s; let b = B.cast(p.x, p.z, dx, dz, max); const g = Gr.cast(p.x, p.z, dx, dz, max); if (g < b) b = g;
          if (b < H * 0.6 || b >= max) return 0;
          const ex = p.x + dx * b, ez = p.z + dz * b; // another street in between: its own sidewalk rules
          for (const q of this.dirs.search({ minX: Math.min(p.x, ex), maxX: Math.max(p.x, ex), minY: Math.min(p.z, ez), maxY: Math.max(p.z, ez) })) { if (q.w === w || !main(q.w)) continue; const rx = q.bx - q.ax, rz = q.bz - q.az, den = dx * rz - dz * rx; if (Math.abs(den) < 1e-6) continue; const t = ((q.ax - p.x) * rz - (q.az - p.z) * rx) / den, u = ((q.ax - p.x) * dz - (q.az - p.z) * dx) / den; if (t > 0.5 && t < b && u >= 0 && u <= 1) return 0; }
          return b + 0.35;
        });
        // yard gates and recesses up to 15 m continue the building line
        for (let i = 0; i < n; i++) if (!d[i]) { let j = i; while (j < n && !d[j]) j++; if (i > 0 && j < n && j - i <= 6) for (let k = i; k < j; k++) d[k] = Math.min(d[i - 1], d[j]); i = j; }
        for (let i = 0; i + 1 < n; i++) { if (!d[i] || !d[i + 1]) continue; const p = P0[i], q = P0[i + 1]; quads.push([p.x, p.z, q.x, q.z, q.x - q.tz * s * d[i + 1], q.z + q.tx * s * d[i + 1], p.x - p.tz * s * d[i], p.z + p.tx * s * d[i]]); }
      }
      for (let i = 0; i < quads.length; i += 24) { const q = quads.slice(i, i + 24); out.push({ ...box(q.flat(), 0), w, plaza: ped, quads: q }); }
    }
    this.fills.load(out);
  }
  districtKind(x: number, z: number): string {
    for (const d of this.districts) if (x >= d.b.minX && x <= d.b.maxX && z >= d.b.minZ && z <= d.b.maxZ && pointInRing(x, z, d.ring)) return d.kind;
    return inCentre(x, z) ? 'historic_center' : 'none';
  }
}
export function box(p: ArrayLike<number>, m: number): Box { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return { minX: a - m, minY: b - m, maxX: c + m, maxY: d + m }; }

// ───────────────────────────── material choice
const hs = (w: Way) => hashStr(w.names?.uk ?? 'w' + w.id) / 4294967296;
const matCache = new Map<Way, Mat>(), walkCache = new Map<Way, Mat>();
function roadMat(c: Ctx, w: Way): Mat {
  let m = matCache.get(w); if (m) return m;
  const p = pointAlong(w.pts, w.len / 2), s = w.tags.surface, k = c.districtKind(p.x, p.z);
  if (w.surface === 'sett') m = /granite|cobble/.test(s ?? '') ? 'sett_granite' : 'sett_basalt';
  else if (w.surface === 'tiles') m = 'paving_tiles';
  else if (w.surface === 'concrete') m = 'concrete_slabs';
  else if (w.surface === 'dirt') m = 'dirt';
  else if (w.surface === 'gravel') m = 'dirt';
  else if (w.surface === 'grass') m = 'dirt';
  else if (s) m = rank(w) <= 3 || /good|excellent/.test(w.tags.smoothness ?? '') ? 'asphalt' : hs(w) < 0.6 ? 'asphalt_patched' : 'asphalt';
  else if (w.cls === 'pedestrian') m = 'paving_tiles';
  else if (w.cls === 'track') m = 'dirt';
  else if (small(w)) m = /private|village|resort/.test(k) ? (hs(w) < 0.45 ? 'dirt' : 'asphalt_patched') : /industrial|port/.test(k) ? (hs(w) < 0.4 ? 'concrete_slabs' : 'asphalt_patched') : hs(w) < 0.12 ? 'concrete_slabs' : 'asphalt_patched';
  else if (rank(w) <= 3) m = 'asphalt';
  else m = /private|village/.test(k) ? (hs(w) < 0.3 ? 'dirt' : 'asphalt_patched') : hs(w) < 0.65 ? 'asphalt_patched' : 'asphalt';
  matCache.set(w, m); return m;
}
function walkMat(c: Ctx, w: Way): Mat {
  let m = walkCache.get(w); if (m) return m;
  const p = pointAlong(w.pts, w.len / 2), k = c.districtKind(p.x, p.z), h = (hs(w) * 7.31) % 1;
  if (w.kind === 'foot' && w.tags.surface) m = w.surface === 'tiles' ? 'paving_tiles' : w.surface === 'sett' ? 'sett_basalt' : w.surface === 'dirt' || w.surface === 'gravel' ? 'dirt' : w.surface === 'concrete' ? 'concrete_slabs' : 'asphalt_patched';
  else if (k === 'historic_center') m = h < 0.42 ? 'lava_slabs' : h < 0.86 ? 'paving_tiles' : 'asphalt_patched';
  else if (k === 'moldavanka') m = h < 0.25 ? 'lava_slabs' : h < 0.45 ? 'paving_tiles' : 'asphalt_patched';
  else if (/stalinist|resort|modern/.test(k)) m = h < 0.6 ? 'paving_tiles' : h < 0.75 ? 'paving_old_square' : 'asphalt_patched';
  else m = rank(w) <= 2 ? (h < 0.5 ? 'paving_tiles' : 'asphalt_patched') : h < 0.2 ? 'paving_old_square' : 'asphalt_patched';
  walkCache.set(w, m); return m;
}
function footMat(c: Ctx, w: Way): Mat {
  if (w.tags.surface) return walkMat(c, w);
  const p = pointAlong(w.pts, w.len / 2), k = c.districtKind(p.x, p.z), h = rand01(w.id);
  if (w.cls === 'path') return 'dirt';
  if (w.cls === 'cycleway') return 'asphalt';
  if (w.cls === 'sidewalk') return walkMat(c, w);
  if (k === 'park' || k === 'resort') return h < 0.55 ? 'paving_tiles' : h < 0.7 ? 'paving_old_square' : 'asphalt_patched';
  if (k === 'historic_center') return h < 0.6 ? 'paving_tiles' : 'asphalt_patched';
  return h < 0.25 ? 'paving_old_square' : h < 0.35 ? 'paving_tiles' : 'asphalt_patched';
}

// ───────────────────────────── markings
function buildMarks(c: Ctx) {
  const items: any[] = [];
  let lifted: ((x: number, z: number) => boolean) | null = null;
  const put = (kind: number, x: number, z: number, dx: number, dz: number, hw: number, hl: number) => { if (lifted?.(x, z)) return; const r = Math.max(hw, hl); items.push({ minX: x - r, maxX: x + r, minY: z - r, maxY: z + r, m: [x, z, dx, dz, hw, hl, kind] }); };
  const tags = new Map<number, Record<string, string>>(); for (const n of c.net.nodes) if (n.tags.highway || n.tags.crossing) tags.set(n.id, n.tags);
  const elevated = (e: CarEdge) => !!e.ys;
  /** point lies on a part of the edge that is carried by a deck or ramp (those draw their own lines) */
  const liftOf = (e: CarEdge) => (e.ys ? (x: number, z: number) => { let b = 1e9, k = 0; for (let i = 0; i < e.ys!.length; i++) { const d = (e.pts[i * 2] - x) ** 2 + (e.pts[i * 2 + 1] - z) ** 2; if (d < b) { b = d; k = i; } } return !Number.isNaN(e.ys![k]); } : null);
  // zebra crossings
  const zebraAt = new Map<number, [number, number][]>(); // edge → blocked [s0,s1]
  const dropRing: any[] = [];
  const zebra = (e: CarEdge, s: number, t: Record<string, string>) => {
    const w = e.w; const bl = zebraAt.get(e.id) ?? zebraAt.set(e.id, []).get(e.id)!; bl.push([s - 3.2, s + 3.2]);
    const p = pointAlong(e.pts, s), rx = -p.tz, rz = p.tx, H = w.width / 2;
    if (!elevated(e)) for (const sd of [1, -1]) if ((sd > 0 ? w.walkR : w.walkL) > 0) {
      const q = (a: number, o: number) => [p.x + p.tx * a + rx * sd * o, p.z + p.tz * a + rz * sd * o];
      const ring = [...q(-2, H - 1), ...q(2, H - 1), ...q(2, H + 1.1), ...q(-2, H + 1.1)]; dropRing.push({ ...box(ring, 0), ring });
    }
    const mk = t['crossing:markings'];
    if (mk === 'no' || t.crossing === 'unmarked' || t.crossing === 'no') return;
    if (!mk && !/zebra|marked|uncontrolled|traffic_signals/.test(t.crossing ?? '') && rank(w) > 3) return;
    if (!main(w)) return;
    const n = Math.floor((w.width - 0.6) / 1.05), o0 = -((n - 1) * 1.05) / 2, yl = /bicolour/.test(mk ?? '') || t.crossing === 'uncontrolled' && rand01(e.w.id, 7) < 0.25;
    for (let i = 0; i < n; i++) {
      const o = o0 + i * 1.05; put(MARK.zebra, p.x + rx * o, p.z + rz * o, p.tx, p.tz, 0.27, 2);
      if (yl && i < n - 1) put(MARK.zebraY, p.x + rx * (o + 0.525), p.z + rz * (o + 0.525), p.tx, p.tz, 0.255, 2);
    }
  };
  for (const e of c.g.edges) {
    if (!main(e.w) || e.w.tunnel) continue;
    let s = 0; lifted = liftOf(e);
    for (let k = e.i0; k <= e.i1; k++) {
      if (k > e.i0) s += Math.hypot(e.w.pts[k * 2] - e.w.pts[k * 2 - 2], e.w.pts[k * 2 + 1] - e.w.pts[k * 2 - 1]);
      const t = tags.get(e.w.nodes[k]); if (!t || t.highway !== 'crossing') continue;
      if (k === e.i0 || k === e.i1) { // node shared by two edges: let the lower id draw it, only when it is a plain continuation
        const N = c.g.nodes[k === e.i0 ? e.a : e.b]; const mains = N.edges.filter((x) => main(c.g.edges[x].w)); if (mains.length !== 2 && mains.length !== 1 || Math.min(...mains) !== e.id) continue;
      }
      zebra(e, Math.max(0.1, Math.min(e.len - 0.1, s)), t);
    }
  }
  c.drops.load(dropRing);
  // lines
  for (const e of c.g.edges) {
    const w = e.w; if (!main(w) || w.tunnel) continue; lifted = liftOf(e);
    const mat = roadMat(c, w), paved = mat === 'asphalt' || mat === 'asphalt_patched' && rank(w) <= 3 || w.mapped;
    const r = rngFor(w.id, e.i0), L = e.len, zb = zebraAt.get(e.id) ?? [];
    const a = e.trimA + (e.trimA > 0 ? 0.5 : 0), b = L - e.trimB - (e.trimB > 0 ? 0.5 : 0);
    const free = (s: number) => !zb.some(([x, y]) => s > x && s < y);
    const lineAt = (off: number, s0: number, s1: number, hw: number, kind: number = MARK.line) => {
      for (let s = s0; s < s1 - 0.05;) { const t = Math.min(s1, s + 5); const m = (s + t) / 2; if (free(m)) { const p = pointAlong(e.pts, m), q = pointAlong(e.pts, s), u = pointAlong(e.pts, t); const dx = u.x - q.x, dz = u.z - q.z, l = Math.hypot(dx, dz) || 1; const cx = (q.x + u.x) / 2, cz = (q.z + u.z) / 2; put(kind, cx - (dz / l) * off, cz + (dx / l) * off, dx / l, dz / l, hw, l / 2 + 0.01); void p; } s = t; }
    };
    const dash = (off: number, s0: number, s1: number, on: number, gap: number, hw = 0.06) => { for (let s = s0 + gap / 2; s + on < s1; s += on + gap) lineAt(off, s, s + on, hw); };
    const n = w.lanesF + w.lanesB;
    if (paved && b - a > 6 && (rank(w) <= 3 || yes(w.tags.lane_markings)) && w.tags.lane_markings !== 'no') {
      const pr = w.parkR ? 2.1 : 0, pl = w.parkL ? 2.1 : 0, R = w.width / 2 - pr - 0.25, Lf = -(w.width / 2 - pl - 0.25), lw = (R - Lf) / n;
      const sigF = e.sf >= 0, sigB = e.sb >= 0;
      if (!w.oneway && w.lanesB > 0) {
        const o = R - w.lanesF * lw;
        if (n >= 4) { lineAt(o - 0.12, a, b, 0.055); lineAt(o + 0.12, a, b, 0.055); }
        else { const sa = sigB ? Math.min(a + 18, (a + b) / 2) : a, sb = sigF ? Math.max(b - 18, (a + b) / 2) : b; if (sigB) lineAt(o, a, sa, 0.06); if (sigF) lineAt(o, sb, b, 0.06); dash(o, sa, sb, 3, 6); }
      }
      for (let i = 1; i < n; i++) { if (i === w.lanesF && w.lanesB) continue; const o = R - i * lw; const fwd = i < w.lanesF; const sg = fwd ? sigF : sigB; const s0 = sg && !fwd ? Math.min(b, a + 20) : a, s1 = sg && fwd ? Math.max(a, b - 20) : b; dash(o, s0, s1, 3, 6); if (sg) fwd ? lineAt(o, s1, b, 0.06) : lineAt(o, a, s0, 0.06); }
      if (rank(w) <= 1 && !w.urban) { lineAt(w.width / 2 - 0.35, a, b, 0.06); lineAt(-w.width / 2 + 0.35, a, b, 0.06); }
      // stop lines + lane arrows
      const stop = (dir: number) => { let s = dir > 0 ? b - 0.4 : a + 0.4; for (const [x, y] of zb) if (dir > 0 ? y > b - 8 : x < a + 8) s = dir > 0 ? Math.min(s, x - 0.8) : Math.max(s, y + 0.8); if (s < 2 || s > L - 2) return; const p = pointAlong(e.pts, s), rx = -p.tz, rz = p.tx; const o0 = dir > 0 ? R : Lf, k = dir > 0 ? w.lanesF : w.lanesB; const mid = o0 - dir * (k * lw) / 2; put(MARK.stop, p.x + rx * mid, p.z + rz * mid, p.tx, p.tz, (k * lw) / 2 - 0.1, 0.2);
        if (k >= 2 && rank(w) <= 2 && Math.abs(b - a) > 30) for (let i = 0; i < k; i++) { const q = pointAlong(e.pts, s - dir * 9), o = o0 - dir * (i + 0.5) * lw; put(i === 0 ? (r() < 0.6 ? MARK.arrowSR : MARK.arrowR) : i === k - 1 ? (r() < 0.6 ? MARK.arrowSL : MARK.arrowL) : MARK.arrowS, q.x - q.tz * o, q.z + q.tx * o, q.tx * dir, q.tz * dir, 0.6, 2); } };
      if (sigF) stop(1); if (sigB) stop(-1);
    }
    // ironwork, patches, cracks
    const urban = w.urban || rank(w) <= 3;
    const asph = mat === 'asphalt' || mat === 'asphalt_patched';
    if (urban) {
      for (let s = 8 + r() * 25; s < L - 4; s += 22 + r() * 38) { const p = pointAlong(e.pts, s), o = (r() - 0.5) * w.width * 0.6, k = r(), ang = r() * 6.28; put(k < 0.35 ? MARK.manhole : k < 0.65 ? MARK.manhole2 : k < 0.85 ? MARK.manhole3 : MARK.manholeOld, p.x - p.tz * o, p.z + p.tx * o, Math.cos(ang), Math.sin(ang), 0.36, 0.36); }
      if (w.walkR || w.walkL) for (let s = 12 + r() * 20; s < L - 6; s += 38 + r() * 25) for (const sd of [1, -1]) if ((sd > 0 ? w.walkR : w.walkL) > 0) { const p = pointAlong(e.pts, s), o = sd * (w.width / 2 - 0.28); put(MARK.drain, p.x - p.tz * o, p.z + p.tx * o, -p.tz, p.tx, 0.31, 0.21); }
    }
    if (asph) for (let s = r() * 14; s < L - 3; s += 5 + r() * 22) {
      const p = pointAlong(e.pts, s), o = (r() - 0.5) * (w.width - 1.6), k = r(); const x = p.x - p.tz * o, z = p.z + p.tx * o;
      if (k < 0.34) put(r() < 0.65 ? MARK.patchD : MARK.patchL, x, z, p.tx, p.tz, 0.4 + r() * 0.9, 0.5 + r() * 2.2);
      else if (k < 0.72) { const q = r() * 6.28, h = 0.8 + r() * 0.9; put(MARK.crack, x, z, Math.cos(q), Math.sin(q), h, h); }
      else if (k < 0.9) { const h = 0.4 + r() * 0.4; put(MARK.oil, x, z, p.tx, p.tz, h, h); }
      else if (rank(w) > 3 && r() < 0.4) put(MARK.puddle, p.x - p.tz * (w.width / 2 - 0.9), p.z + p.tx * (w.width / 2 - 0.9), p.tx, p.tz, 0.6, 1.1);
    }
    // long trench repair across the whole street, very Odessa
    if (asph && w.urban && L > 60 && r() < 0.5) { const s = L * (0.25 + r() * 0.5), p = pointAlong(e.pts, s); put(MARK.patchD, p.x, p.z, -p.tz, p.tx, 0.45, w.width / 2 - 0.2); }
  }
  lifted = null;
  // stops
  for (const n of c.net.nodes) if (n.tags.highway === 'bus_stop' || n.tags.public_transport === 'platform' && n.tags.bus === 'yes') {
    let best: any = null, bd = 13;
    for (const s of c.dirs.search({ minX: n.x - 13, maxX: n.x + 13, minY: n.z - 13, maxY: n.z + 13 })) { if (!main(s.w) || rank(s.w) > 3 || s.w.bridge) continue; const dx = s.bx - s.ax, dz = s.bz - s.az, l = Math.hypot(dx, dz); const t = Math.max(0, Math.min(1, ((n.x - s.ax) * dx + (n.z - s.az) * dz) / l / l)); const d = Math.hypot(s.ax + dx * t - n.x, s.az + dz * t - n.z); if (d < bd) { bd = d; const sd = (n.x - s.ax) * -dz + (n.z - s.az) * dx > 0 ? 1 : -1; best = { x: s.ax + dx * t, z: s.az + dz * t, tx: dx / l, tz: dz / l, sd, w: s.w }; } }
    if (best && best.w.surface === 'asphalt') for (const k of [-1, 1]) { const o = best.sd * (best.w.width / 2 - 1.35); put(MARK.zigzag, best.x - best.tz * o + best.tx * k * 4, best.z + best.tx * o + best.tz * k * 4, best.tx, best.tz, 1.1, 4); }
  }
  c.marks.load(items);
}
const yes = (v?: string) => !!v && v !== 'no';

// ───────────────────────────── one tile
/** corners that neither a street nor its facade fill reaches: [material, world ring] */
const MEND: [Mat, number[]][] = [['sett_fan', [-419, 398.5, -404, 398.5, -404, 406.5, -419, 406.5]]]; // Deribasivska, corner east of the City Garden
const RAMP = 1.15; // depth of a dropped kerb (m)
const MI = Object.fromEntries(MATS.map((m, i) => [m, i])) as Record<Mat, number>;
export function buildTile(c: Ctx, cx: number, cz: number, size = CHUNK) {
  const X0 = cx * size, Z0 = cz * size;
  const bb = { minX: X0 - M, minY: Z0 - M, maxX: X0 + size + M, maxY: Z0 + size + M };
  const R = c.runs.search(bb).map((q) => q.r).sort((a, b) => a.w.id - b.w.id || a.pts[0] - b.pts[0]);
  const A = c.areas.search(bb).map((q) => q.a).sort((a, b) => (a.id < b.id ? -1 : 1));
  if (!R.length && !A.length) return null;
  P.setOrigin(X0, Z0);
  const clip = P.rect(X0, Z0, X0 + size, Z0 + size), clipM = P.rect(X0 - M, Z0 - M, X0 + size + M, Z0 + size + M);
  const by = (f: (r: Run) => string | null, w: (to: P.Rings, r: Run) => void) => { const m = new Map<string, P.Rings>(); for (const r of R) { const k = f(r); if (!k) continue; let s = m.get(k); if (!s) m.set(k, (s = P.empty())); w(s, r); } return m; };
  const buf = (to: P.Rings, r: Run) => P.ribbon(to, r.pts, -r.w.width / 2 - (r.w.passage ? 0.5 : 0), r.w.width / 2 + (r.w.passage ? 0.5 : 0), r.capA && !r.w.passage, r.capB && !r.w.passage);

  // carriageway
  const cMain = by((r) => (main(r.w) ? roadMat(c, r.w) + (rank(r.w) <= 3 ? '!' : '') : null), (to, r) => { if (!r.w.mapped) buf(to, r); else P.ribbon(to, r.pts, -r.w.width / 2 + 1, r.w.width / 2 - 1, false, false); });
  const rawMain = P.join(...cMain.values());
  const islands = P.empty();
  for (const a of A) if (a.kind === 'carriageway') P.addPoly(rawMain, a.poly.outer, a.poly.holes); else if (a.kind === 'island') P.addPoly(islands, a.poly.outer, a.poly.holes);
  const rad = (x: number, z: number) => { let r = 0; for (const j of c.jn.search({ minX: x, maxX: x, minY: z, maxY: z })) r = Math.max(r, j.r); return r; };
  let C = P.inter(P.union(P.fillet(P.union(rawMain), rad)), clipM);
  const isl = P.union(islands); C = P.diff(C, isl);
  // no street surface inside houses, except through the carriage arches
  let bld = P.empty(); for (const b of c.net.buildings.tree.search(bb)) P.addPoly(bld, b.p.outer, b.p.holes);
  if (bld.length) { const arch = P.empty(); for (const r of R) if (r.w.passage || r.w.tunnel) P.ribbon(arch, r.pts, -r.w.width / 2 - 0.5, r.w.width / 2 + 0.5, true, true); bld = P.diff(P.union(bld), P.union(arch)); C = P.diff(C, bld); }
  // tram + rail beds
  const bedStreet = P.empty(), bedOwn = P.empty(), bedGrass = P.empty();
  for (const r of R) if (r.w.kind === 'rail') { if (r.w.bed === 'street') P.ribbon(bedStreet, r.pts, -1.25, 1.25); else if (r.w.bed === 'grass') P.ribbon(bedGrass, r.pts, -1.7, 1.7, true, true); else P.ribbon(bedOwn, r.pts, r.w.cls === 'tram' ? -1.75 : -2.1, r.w.cls === 'tram' ? 1.75 : 2.1, true, true); }
  // service + yards + parking
  const sv = by((r) => (r.w.kind === 'car' && small(r.w) ? roadMat(c, r.w) : null), buf);
  const parking = P.empty(); for (const a of A) if (a.kind === 'parking' || a.kind === 'service') P.addPoly(parking, a.poly.outer, a.poly.holes);
  const svAll = P.diff(P.union(P.fillet(P.union(P.join(...sv.values(), parking)), (x, z) => Math.min(2.4, rad(x, z)))), bld);

  // sidewalks (one-sided bands from the centreline out to the facade)
  const wk = by((r) => (main(r.w) && (r.w.walkL || r.w.walkR) ? walkMat(c, r.w) : r.w.cls === 'sidewalk' ? footMat(c, r.w) : null), (to, r) => {
    const w = r.w;
    if (w.kind === 'foot') { P.ribbon(to, r.pts, -w.width / 2, w.width / 2, true, true); return; }
    if (w.walkR) P.ribbon(to, r.pts, 0, w.width / 2 + w.walkR); if (w.walkL) P.ribbon(to, r.pts, -w.width / 2 - w.walkL, 0);
    const rr = Math.min(w.walkL, w.walkR); if (rr > 0) { const q = w.width / 2 + rr; if (r.capA) P.addSolid(to, P.disc(r.pts[0], r.pts[1], q)); if (r.capB) P.addSolid(to, P.disc(r.pts[r.pts.length - 2], r.pts[r.pts.length - 1], q)); }
  });
  const plazaM = new Map<string, P.Rings>();
  const addPl = (m: string) => plazaM.get(m) ?? plazaM.set(m, P.empty()).get(m)!;
  for (const a of A) if (a.kind === 'plaza') { const mid = a.poly.outer; const k = a.surface === 'tiles' ? (c.districtKind(mid[0], mid[1]) === 'historic_center' && rand01(hashStr(a.id)) < 0.35 ? 'lava_slabs' : 'paving_tiles') : a.surface === 'sett' ? 'sett_fan' : a.surface === 'asphalt' ? 'asphalt_patched' : a.surface === 'concrete' ? 'concrete_slabs' : a.surface === 'grass' ? 'grass' : 'dirt'; P.addPoly(addPl(k), a.poly.outer, a.poly.holes); }
  for (const r of R) if (r.w.cls === 'pedestrian') { const m = r.w.surface === 'sett' ? 'sett_fan' : r.w.tags.surface ? roadMat(c, r.w) : walkMat(c, r.w); buf(addPl(m), r); }
  // pavement up to the building line
  { const gr = P.empty(); let green: P.Rings | null = null; const F = c.fills.search(bb).sort((a, b) => a.w.id - b.w.id || a.minX - b.minX || a.minY - b.minY); const m = new Map<string, P.Rings>();
    for (const f of F) { const mat = f.plaza ? (f.w.surface === 'sett' ? 'sett_fan' : f.w.tags.surface ? roadMat(c, f.w) : walkMat(c, f.w)) : walkMat(c, f.w), k = (f.plaza ? 'p' : 'w') + mat; const to = m.get(k) ?? m.set(k, P.empty()).get(k)!; for (const q of f.quads) P.addSolid(to, q); }
    for (const [k, g] of m) { if (!green) { for (const b of c.net.greens.tree.search(bb)) P.addPoly(gr, b.p.outer, b.p.holes); green = P.union(gr); } const q = P.diff(P.union(g), green); const mat = k.slice(1); if (k[0] === 'p') { for (const r of q) addPl(mat).push(r); } else { let to = wk.get(mat); if (!to) wk.set(mat, (to = P.empty())); for (const r of q) to.push(r); } } }
  const foot = by((r) => (r.w.kind === 'foot' && r.w.cls !== 'crossing' && r.w.cls !== 'sidewalk' ? footMat(c, r.w) : null), (to, r) => P.ribbon(to, r.pts, -r.w.width / 2, r.w.width / 2, true, true));

  // ── partition
  let used = C;
  const own = P.diff(P.inter(P.union(bedOwn), clipM), C); used = P.union(P.join(used, own));
  const grassBed = P.diff(P.inter(P.union(bedGrass), clipM), used); used = P.union(P.join(used, grassBed));
  type Part = { mat: Mat; zone: number; g: P.Rings };
  const parts: Part[] = [];
  const take = (mat: Mat, zone: number, g: P.Rings, base: P.Rings) => { const q = P.clean(P.diff(P.union(g), base)); if (q.length) { parts.push({ mat, zone, g: q }); return P.union(P.join(base, q)); } return base; };
  // carriageway by surface: street tram bed, then setts etc., asphalt main roads win over minor sett
  const major = P.union(P.join(...[...cMain].filter(([k]) => k === 'asphalt!').map(([, g]) => g)));
  let left = C;
  const cut = (mat: Mat, g: P.Rings) => { const q = P.clean(P.inter(left, g), 0.1); if (q.length) { parts.push({ mat, zone: Z.road, g: q }); left = P.diff(left, q); } };
  if (bedStreet.length) { const kk = c.districtKind(X0 + size / 2, Z0 + size / 2); cut(kk === 'historic_center' || kk === 'moldavanka' ? 'sett_granite' : 'concrete_slabs', P.union(P.fillet(P.union(bedStreet), () => 0))); }
  for (const [k, g] of cMain) if (k !== 'asphalt!' && k !== 'asphalt') cut(k.replace('!', '') as Mat, k.endsWith('!') ? P.union(g) : P.diff(P.union(g), major));
  if (left.length) parts.push({ mat: 'asphalt', zone: Z.road, g: P.clean(left, 0.05) });
  if (own.length) parts.push({ mat: 'gravel_ballast', zone: Z.tracks, g: P.clean(own) });
  if (grassBed.length) parts.push({ mat: 'grass', zone: Z.tracks, g: P.clean(grassBed) });
  // dropped kerbs: driveways + crossings
  const low = P.empty();
  for (const r of R) if (small(r.w)) P.ribbon(low, r.pts, -r.w.width / 2 - 0.3, r.w.width / 2 + 0.3);
  for (const d of c.drops.search(bb)) P.addSolid(low, d.ring);
  const lowU = P.union(low);
  // islands
  used = take('paving_tiles', Z.walk, isl, used);
  const parkU = P.union(parking);
  for (const [k, g] of plazaM) used = take(k as Mat, Z.plaza, P.inter(P.diff(P.union(g), parkU), clipM), used);
  for (const [k, g] of wk) {
    const u = P.clean(P.diff(P.inter(P.union(g), clipM), used)); if (!u.length) continue;
    const lo = P.clean(P.inter(u, lowU)), hi = lo.length ? P.clean(P.diff(u, lo)) : u;
    if (hi.length) parts.push({ mat: k as Mat, zone: Z.walk, g: hi }); if (lo.length) parts.push({ mat: k as Mat, zone: Z.low, g: lo });
    used = P.union(P.join(used, u));
  }
  { let rest = P.diff(P.inter(svAll, clipM), used); const all = rest;
    for (const [k, g] of sv) { if (k === 'asphalt_patched') continue; const q = P.clean(P.inter(rest, P.union(g))); if (q.length) { parts.push({ mat: k as Mat, zone: Z.road, g: q }); rest = P.diff(rest, q); } }
    if (rest.length) parts.push({ mat: 'asphalt_patched', zone: Z.road, g: P.clean(rest) }); used = P.union(P.join(used, all)); }
  for (const [k, g] of foot) used = take(k as Mat, Z.path, P.inter(P.union(g), clipM), used);

  for (const [k, r] of MEND) if (r[0] < bb.maxX && r[4] > bb.minX && r[1] < bb.maxY && r[5] > bb.minY) { const g = P.empty(); P.addSolid(g, r); used = take(k, Z.plaza, P.diff(P.inter(P.union(g), clipM), bld), used); }

  // dropped kerbs: only the first metre from the road dips, the pavement behind runs on level
  const lows = parts.filter((p) => p.zone === Z.low); let probeH: P.Inside | null = null, probeR: P.Inside | null = null;
  if (lows.length) {
    const road = P.union(P.join(...parts.filter((p) => p.zone === Z.road).map((p) => p.g))), near = P.empty(); const lb = lows.flatMap((p) => p.g.map((r) => { let a = 1e12, b = 1e12, c1 = -1e12, d = -1e12; for (const v of r) { a = Math.min(a, v.x); b = Math.min(b, v.y); c1 = Math.max(c1, v.x); d = Math.max(d, v.y); } return [a - 1500, b - 1500, c1 + 1500, d + 1500]; }));
    for (const r of road) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const A = r[j], B = r[i]; if (!lb.some((q) => Math.min(A.x, B.x) < q[2] && Math.max(A.x, B.x) > q[0] && Math.min(A.y, B.y) < q[3] && Math.max(A.y, B.y) > q[1])) continue; P.ribbon(near, [X0 + A.x / 1000, Z0 + A.y / 1000, X0 + B.x / 1000, Z0 + B.y / 1000], -RAMP, RAMP, true, true); }
    const nu = P.union(near);
    for (const p of lows) { const back = P.clean(P.diff(p.g, nu), 0.01); p.g = P.clean(P.inter(p.g, nu), 0.02); if (back.length) parts.push({ mat: p.mat, zone: Z.walk, g: back }); }
    probeH = new P.Inside(P.union(P.join(...parts.filter((p) => p.zone === Z.walk || p.zone === Z.plaza).map((p) => p.g)))); probeR = new P.Inside(road);
  }
  const reach = (q: P.Inside | null, x: number, z: number) => { if (q) for (const r of [0.05, 0.25, 0.5, 0.75, 1, 1.25]) for (let k = 0; k < 12; k++) if (q.at(x + Math.cos(k * 0.5236 + 0.1) * r, z + Math.sin(k * 0.5236 + 0.1) * r)) return r === 0.05 ? 0 : r; return 1.5; };
  const lowZone = (x: number, z: number) => { const h = reach(probeH, x, z), r = reach(probeR, x, z), f = h === 0 ? 1 : r / (r + h); return f < 0.17 ? Z.low : f < 0.5 ? Z.low1 : f < 0.83 ? Z.low2 : Z.walk; };
  // ── clip to the tile
  for (const p of parts) p.g = P.clean(P.inter(p.g, clip), 0.02);
  // masks describe the whole city; the rendered ground leaves out what landmarks model themselves
  const W = (g: P.Rings) => P.toPolys(P.simplify(g, 0.05)).map((p) => [p.outer, ...p.holes].map((r) => r.map((v, i) => Math.round((v + (i & 1 ? Z0 : X0)) * 100) / 100)));
  const zoneOf = (f: (p: Part) => boolean) => W(P.union(P.join(...parts.filter((p) => p.g.length && f(p)).map((p) => p.g))));
  const mask = { c: zoneOf((p) => p.zone === Z.road), s: zoneOf((p) => p.zone === Z.walk || p.zone === Z.low), p: zoneOf((p) => p.zone === Z.path || p.zone === Z.plaza), r: zoneOf((p) => p.zone === Z.tracks) };
  const lc = c.lmClear.search(bb); if (lc.length) { const g = P.empty(); for (const l of lc) P.addSolid(g, l.ring); const u = P.union(g); for (const p of parts) if (p.g.length) p.g = P.clean(P.diff(p.g, u), 0.02); }
  const live = parts.filter((p) => p.g.length);
  const rails = R.filter((r) => r.w.kind === 'rail');
  const marks = c.marks.search({ minX: X0, minY: Z0, maxX: X0 + size, maxY: Z0 + size }).map((q) => q.m).filter((m) => m[0] >= X0 && m[0] < X0 + size && m[1] >= Z0 && m[1] < Z0 + size).sort((a, b) => a[6] - b[6] || a[0] - b[0]);
  if (!live.length && !rails.length) return null;

  // ── near mesh
  const ang = (x: number, z: number, zone: number) => { // street direction near a point → 0..179°
    let best = 1e9, a = 0;
    for (const s of c.dirs.search({ minX: x - 18, maxX: x + 18, minY: z - 18, maxY: z + 18 })) { const f = s.w.kind === 'foot'; if (f !== (zone === Z.path)) continue; const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2)); let d = Math.hypot(s.ax + dx * t - x, s.az + dz * t - z) + (small(s.w) ? 9 : 0) + (s.w.cls === 'pedestrian' ? 0 : 0); if (d < best) { best = d; a = Math.atan2(dz, dx); } }
    return ((Math.round((a * 180) / Math.PI) % 180) + 180) % 180;
  };
  const vx: number[] = [], va: number[] = [], vz: number[] = [], idx: number[] = [], groups: number[][] = [];
  const order = live.map((p, i) => ({ p, i })).sort((a, b) => MI[a.p.mat] - MI[b.p.mat] || a.p.zone - b.p.zone);
  let curMat = -1, i0 = 0; let map = new Map<number, number>();
  for (const { p } of order) {
    if (MI[p.mat] !== curMat) { if (curMat >= 0) groups.push([curMat, i0, idx.length - i0]); curMat = MI[p.mat]; i0 = idx.length; map = new Map(); }
    const oriented = !/asphalt|dirt|gravel|grass/.test(p.mat);
    const zoneMap = new Map<number, number>(); let lastCell = -1, lastA = 0;
    P.gridTriangles(P.toPolys(p.g), p.zone === Z.low ? 0.8 : 8, (t) => {
      const mx = (t[0] + t[2] + t[4]) / 3, mz = (t[1] + t[3] + t[5]) / 3; let a = 0;
      if (oriented) { const cell = Math.floor(mx / 8) * 64 + Math.floor(mz / 8); if (cell !== lastCell) { lastCell = cell; const h = zoneMap.get(cell); lastA = h ?? ang(X0 + Math.floor(mx / 8) * 8 + 4, Z0 + Math.floor(mz / 8) * 8 + 4, p.zone); if (h === undefined) zoneMap.set(cell, lastA); } a = lastA; }
      const ids: number[] = [];
      for (let k = 0; k < t.length; k += 2) { const qx = Math.max(0, Math.min(65280, Math.round(t[k] * Q))), qz = Math.max(0, Math.min(65280, Math.round(t[k + 1] * Q))); const key = (qx * 65536 + qz) * 4096 + a * 16 + p.zone; let v = map.get(key); if (v === undefined) { v = vx.length / 2; vx.push(qx, qz); va.push(a); vz.push(p.zone === Z.low ? lowZone(t[k], t[k + 1]) : p.zone); map.set(key, v); } if (ids[ids.length - 1] !== v) ids.push(v); }
      for (let k = 2; k < ids.length; k++) { const A = ids[0], B = ids[k - 1], D = ids[k]; if (A === B || B === D || A === D) continue; const cr = (vx[B * 2] - vx[A * 2]) * (vx[D * 2 + 1] - vx[A * 2 + 1]) - (vx[B * 2 + 1] - vx[A * 2 + 1]) * (vx[D * 2] - vx[A * 2]); if (Math.abs(cr) < 40) continue; if (cr > 0) idx.push(A, D, B); else idx.push(A, B, D); }
    });
  }
  if (curMat >= 0) groups.push([curMat, i0, idx.length - i0]);

  // ── kerb lines
  const sel = (f: (p: Part) => boolean) => P.union(P.join(...live.filter(f).map((p) => p.g)));
  const High = sel((p) => p.zone === Z.walk || p.zone === Z.plaza), Low = sel((p) => p.zone === Z.low);
  const Cc = P.clean(P.inter(C, clip), 0.02);
  const inC = new P.Inside(Cc), inHigh = new P.Inside(High), inLow = new P.Inside(Low), inRest = new P.Inside(sel((p) => p.zone === Z.tracks || p.zone === Z.path || p.zone === Z.road)), inRoad = new P.Inside(sel((p) => p.zone === Z.road));
  const kp: number[] = [], kstart: number[] = [0], kk: number[] = [];
  const edgeOnTile = (ax: number, az: number, bx: number, bz: number) => (ax === bx && (ax <= 0.001 || ax >= size - 0.001)) || (az === bz && (az <= 0.001 || az >= size - 0.001));
  const lines = (g: P.Rings, classify: (x: number, z: number, mx: number, mz: number) => number, dense = false) => {
    for (const ring0 of g) {
      const ring = dense ? P.densify(ring0, 400) : ring0;
      const n = ring.length; const pt = (i: number) => [ring[i % n].x / 1000, ring[i % n].y / 1000];
      const ks: number[] = [];
      for (let i = 0; i < n; i++) { const [ax, az] = pt(i), [bx, bz] = pt(i + 1); const l = Math.hypot(bx - ax, bz - az); if (l < 0.004 || edgeOnTile(ax, az, bx, bz)) { ks.push(-1); continue; } const mx = (ax + bx) / 2, mz = (az + bz) / 2; // interior is on the left in (x,z) with positive area → outside = right normal
        const nx = (bz - az) / l, nz = -(bx - ax) / l; ks.push(classify(mx + nx * 0.06, mz + nz * 0.06, mx, mz)); }
      let s = 0; while (s < n && ks[s] === ks[(s + n - 1) % n]) s++; if (s === n) s = 0;
      for (let i = 0; i < n;) { const k = ks[(s + i) % n]; let j = i + 1; while (j < n && ks[(s + j) % n] === k) j++; if (k >= 0) { const l: number[] = []; for (let q = i; q <= j; q++) l.push(...pt(s + q)); const gl = P.gridPolyline(l, 8); for (const v of gl) kp.push(v); kstart.push(kp.length / 2); kk.push(k); } i = j; }
    }
  };
  // interior-left orientation: road (C) is outside for High/Low rings
  lines(High, (x, z) => (inC.at(x, z) ? KERB.kerb : inHigh.at(x, z) || inLow.at(x, z) ? -1 : KERB.skirt));
  lines(Low, (x, z, mx, mz) => { const c0 = inC.at(x, z); return !c0 && !inRoad.at(x, z) ? -1 : reach(probeH, mx, mz) < 0.5 ? (c0 ? KERB.kerb : KERB.skirt) : KERB.low; }, true);
  lines(Cc, (x, z, mx, mz) => { if (inHigh.at(x, z) || inLow.at(x, z) || inRest.at(x, z)) return -1; for (const s of c.dirs.search({ minX: X0 + mx - 14, maxX: X0 + mx + 14, minY: Z0 + mz - 14, maxY: Z0 + mz + 14 })) if (main(s.w) && (rank(s.w) <= 3 || s.w.urban && s.w.surface !== 'dirt')) return KERB.free; return -1; });

  // ── rails
  const rp: number[] = [], rs: number[] = [0], rk: number[] = [], rid: number[] = [], rb: number[] = [];
  // tracks crossing a carriageway sink until the rail head is flush: rb = 0 in the road … 255 on open ballast
  const onC = new P.Inside(C, -M, size + M), EASE = 5;
  const cum = new Map<Run, number>();
  for (const r of rails) {
    // clip to tile: keep segments whose midpoint is inside, after grid densification
    const g = P.gridPolyline(r.pts.map((v, i) => (i & 1 ? v - Z0 : v - X0)), 8); void cum;
    const gb: number[] = g.slice(0, g.length / 2).map(() => 255);
    if (r.w.bed !== 'street' && !r.w.bridge) {
      const f: number[] = [g[0], g[1]]; for (let i = 0; i + 3 < g.length; i += 2) { const k = Math.max(1, Math.ceil(Math.hypot(g[i + 2] - g[i], g[i + 3] - g[i + 1]) / 1.5)); for (let j = 1; j <= k; j++) f.push(g[i] + ((g[i + 2] - g[i]) * j) / k, g[i + 1] + ((g[i + 3] - g[i + 1]) * j) / k); }
      const n = f.length / 2, D = new Array(n).fill(EASE); let any = false; for (let i = 0; i < n; i++) if (onC.at(f[i * 2], f[i * 2 + 1])) { D[i] = 0; any = true; }
      if (any) { const l = (i: number) => Math.hypot(f[i * 2] - f[i * 2 - 2], f[i * 2 + 1] - f[i * 2 - 1]); for (let i = 1; i < n; i++) D[i] = Math.min(D[i], D[i - 1] + l(i)); for (let i = n - 1; i > 0; i--) D[i - 1] = Math.min(D[i - 1], D[i] + l(i)); g.length = 0; for (const v of f) g.push(v); gb.length = 0; for (const d of D) { const t = d / EASE; gb.push(d === 0 ? 0 : Math.max(1, Math.round(255 * t * t * (3 - 2 * t)))); } }
    }
    let run: number[] = [], rbs: number[] = []; let d = 0, d0 = 0;
    const flush = () => { if (run.length >= 4) { for (const v of run) rp.push(v); for (const v of rbs) rb.push(v); rs.push(rp.length / 2); rk.push((r.w.cls === 'tram' ? 0 : r.w.cls === 'funicular' ? 2 : r.w.cls === 'disused' ? 3 : 1) + (r.w.bed === 'street' ? 8 : r.w.bed === 'grass' ? 16 : 0), Math.round(d0 * 10)); rid.push(r.w.id); } run = []; rbs = []; };
    for (let i = 0; i + 3 < g.length; i += 2) { const mx = (g[i] + g[i + 2]) / 2, mz = (g[i + 1] + g[i + 3]) / 2; if (mx >= 0 && mx < size && mz >= 0 && mz < size) { if (!run.length) { run.push(g[i], g[i + 1]); rbs.push(gb[i / 2]); d0 = d; } run.push(g[i + 2], g[i + 3]); rbs.push(gb[i / 2 + 1]); } else flush(); d += Math.hypot(g[i + 2] - g[i], g[i + 3] - g[i + 1]); }
    flush();
  }
  // ── stairs + platforms owned by this tile
  const inT = (p: ArrayLike<number>) => { const m = pointAlong(p, 0); return m.x >= X0 && m.x < X0 + size && m.z >= Z0 && m.z < Z0 + size; };
  const steps = c.steps.filter((w) => inT(w.pts)).map((w) => { const pr = profile(c.net, w); return { id: w.id, w: +w.width.toFixed(2), n: Number(w.tags.step_count) || 0, h: yes(w.tags.handrail), pts: pr.pts.map(r2), ys: pr.ys ? pr.ys.map((y) => (Number.isNaN(y) ? null : r2(y))) : undefined }; });
  const plat = A.filter((a) => a.kind === 'platform' && a.poly.outer[0] >= X0 && a.poly.outer[0] < X0 + size && a.poly.outer[1] >= Z0 && a.poly.outer[1] < Z0 + size).map((a) => ({ id: a.id, rail: a.tags.railway === 'platform' && a.tags.tram !== 'yes' && !nearTram(c, a.poly.outer), ring: a.poly.outer.map(r2) }));

  // ── mid mesh: simplified, 32 m grid
  const mvx: number[] = [], mvc: number[] = [], midx: number[] = [];
  for (const p of live) {
    if (p.zone === Z.path && p.mat === 'dirt') continue;
    const m0 = new Map<number, number>();
    P.gridTriangles(P.toPolys(P.clean(P.simplify(p.g, 0.22), 3)), 32, (t) => {
      const ids: number[] = [];
      for (let k = 0; k < t.length; k += 2) { const qx = Math.max(0, Math.min(65280, Math.round(t[k] * Q))), qz = Math.max(0, Math.min(65280, Math.round(t[k + 1] * Q))); const key = qx * 65536 + qz; let v = m0.get(key); if (v === undefined) { v = mvx.length / 2; mvx.push(qx, qz); mvc.push(MI[p.mat] + p.zone * 16); m0.set(key, v); } if (ids[ids.length - 1] !== v) ids.push(v); }
      for (let k = 2; k < ids.length; k++) { const A = ids[0], B = ids[k - 1], D = ids[k]; const cr = (mvx[B * 2] - mvx[A * 2]) * (mvx[D * 2 + 1] - mvx[A * 2 + 1]) - (mvx[B * 2 + 1] - mvx[A * 2 + 1]) * (mvx[D * 2] - mvx[A * 2]); if (Math.abs(cr) < 200) continue; if (cr > 0) midx.push(A, D, B); else midx.push(A, B, D); }
    });
  }
  const I = (a: number[], n: number): Record<string, any> => (n > 65535 ? { idx: Uint32Array.from(a) } : { idxD: delta16(Uint16Array.from(a), 1) });
  const near = packTile({ vxD: delta16(Uint16Array.from(vx), 2), va: Uint8Array.from(va), vz: Uint8Array.from(vz), ...I(idx, vx.length / 2), kpD: delta16(q16(kp), 2), ks: Uint32Array.from(kstart), kk: Uint8Array.from(kk), mp: Uint16Array.from(marks.flatMap((m) => [Math.round((m[0] - X0) * Q), Math.round((m[1] - Z0) * Q), Math.round((Math.atan2(m[3], m[2]) / (2 * Math.PI) + 1) * 65536) & 65535, Math.round(m[4] * 1000), Math.min(65535, Math.round(m[5] * 1000))])), mk: Uint8Array.from(marks.map((m) => m[6])), rpD: delta16(q16(rp), 2), rs: Uint32Array.from(rs), rk: Int32Array.from(rk), rid: Uint32Array.from(rid), rb: Uint8Array.from(rb) }, { groups, steps, plat });
  const mid = packTile({ vxD: delta16(Uint16Array.from(mvx), 2), vc: Uint8Array.from(mvc), ...I(midx, mvx.length / 2), rpD: delta16(q16(rp), 2), rs: Uint32Array.from(rs), rk: Int32Array.from(rk) }, {});
  return { near, mid, mask, tris: idx.length / 3, mtris: midx.length / 3 };
}
const q16 = (a: number[]) => Uint16Array.from(a, (v) => Math.max(0, Math.min(65535, Math.round(v * Q))));
const r2 = (v: number) => Math.round(v * 100) / 100;
function nearTram(c: Ctx, ring: number[]) { const b = box(ring, 4); return c.runs.search(b).some((q) => q.r.w.cls === 'tram'); }

// ───────────────────────────── far tiles (2048 m): main streets, sidewalks merged, rail yards
export const FAR = 2048;
export function buildFar(c: Ctx, cx: number, cz: number) {
  const X0 = cx * FAR, Z0 = cz * FAR; P.setOrigin(X0, Z0);
  const R = c.runs.search({ minX: X0 - 40, minY: Z0 - 40, maxX: X0 + FAR + 40, maxY: Z0 + FAR + 40 }).map((q) => q.r);
  const road = P.empty(), pav = P.empty(), rail = P.empty(), set = P.empty();
  for (const r of R) {
    const w = r.w;
    if (main(w)) { const H = w.width / 2; P.ribbon(road, r.pts, -H, H); if (w.walkL + w.walkR > 3) P.ribbon(pav, r.pts, -H - Math.min(5, w.walkL), H + Math.min(5, w.walkR)); if (w.surface === 'sett') P.ribbon(set, r.pts, -H, H); }
    else if (w.cls === 'pedestrian') P.ribbon(pav, r.pts, -w.width / 2, w.width / 2);
    else if (w.kind === 'rail' && w.bed !== 'street') P.ribbon(rail, r.pts, -2, 2);
  }
  for (const a of c.areas.search({ minX: X0, minY: Z0, maxX: X0 + FAR, maxY: Z0 + FAR })) if (a.a.kind === 'plaza') P.addPoly(pav, a.a.poly.outer, a.a.poly.holes); else if (a.a.kind === 'carriageway') P.addPoly(road, a.a.poly.outer, a.a.poly.holes);
  const clip = P.rect(X0, Z0, X0 + FAR, Z0 + FAR);
  const Cu = P.inter(P.union(road), clip), S = P.diff(P.inter(P.union(set), clip), P.empty()), Cr = P.diff(Cu, S), Pv = P.diff(P.inter(P.union(pav), clip), Cu), Rl = P.diff(P.inter(P.union(rail), clip), Cu);
  const vx: number[] = [], vc: number[] = [], idx: number[] = [];
  for (const [g, m] of [[Cr, MI.asphalt + Z.road * 16], [S, MI.sett_basalt + Z.road * 16], [Pv, MI.paving_tiles + Z.walk * 16], [Rl, MI.gravel_ballast + Z.tracks * 16]] as [P.Rings, number][]) {
    const mp = new Map<number, number>();
    P.gridTriangles(P.toPolys(P.clean(P.simplify(g, 0.8), 20)), 64, (t) => {
      const ids: number[] = []; for (let k = 0; k < t.length; k += 2) { const qx = Math.max(0, Math.min(65536 - 1, Math.round(t[k] * 31.9))), qz = Math.max(0, Math.min(65535, Math.round(t[k + 1] * 31.9))); const key = qx * 65536 + qz; let v = mp.get(key); if (v === undefined) { v = vx.length / 2; vx.push(qx, qz); vc.push(m); mp.set(key, v); } if (ids[ids.length - 1] !== v) ids.push(v); }
      for (let k = 2; k < ids.length; k++) { const A = ids[0], B = ids[k - 1], D = ids[k]; const cr = (vx[B * 2] - vx[A * 2]) * (vx[D * 2 + 1] - vx[A * 2 + 1]) - (vx[B * 2 + 1] - vx[A * 2 + 1]) * (vx[D * 2] - vx[A * 2]); if (Math.abs(cr) < 100) continue; if (cr > 0) idx.push(A, D, B); else idx.push(A, B, D); }
    });
  }
  if (!idx.length) return null;
  return { data: packTile({ vxD: delta16(Uint16Array.from(vx), 2), vc: Uint8Array.from(vc), ...(vx.length / 2 > 65535 ? { idx: Uint32Array.from(idx) } : { idxD: delta16(Uint16Array.from(idx), 1) }) }, {}), tris: idx.length / 3 };
}

// ───────────────────────────── driver
const MID = path.resolve('data/work/roads/m'), FARD = path.resolve('data/work/roads/f');
/** readers are live: unchanged files stay untouched, changed ones are swapped in by rename */
const write = (f: string, d: any) => { const b = Buffer.from(d); try { if (fs.readFileSync(f).equals(b)) return; } catch { /* new file */ } fs.mkdirSync(path.dirname(f), { recursive: true }); const t = `${f}.${process.pid}.tmp`; fs.writeFileSync(t, b); fs.renameSync(t, f); };
export async function buildTiles(net: Net, g: G, log: Log) {
  const arg = (k: string) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : undefined; };
  const area = arg('area')?.split(',').map(Number) ?? [WORLD_BOUNDS.minX, WORLD_BOUNDS.minZ, WORLD_BOUNDS.maxX, WORLD_BOUNDS.maxZ];
  const shard = arg('shard')?.split('/').map(Number);
  if (!shard) {
    const n = Number(arg('jobs') ?? 4);
    if (!arg('area')) { writeDecks(net, log); }
    if (n > 1) {
      const res = await Promise.all(Array.from({ length: n }, (_, i) => new Promise<number>((ok) => { const p = fork(process.argv[1], [...process.argv.slice(2).filter((a) => a !== '--tiles'), '--tiles', '--shard', `${i}/${n}`], { execArgv: process.execArgv, stdio: ['ignore', i === 0 ? 'inherit' : 'ignore', 'inherit', 'ipc'] }); p.on('exit', (code) => ok(code ?? 1)); })));
      log('shards exit', res.join(' ')); writeIndex(log); return;
    }
  }
  const c = new Ctx(net, g); log('context ready, marks', c.marks.all().length);
  const list: [number, number, boolean][] = [];
  for (let z = Math.floor(area[1] / CHUNK); z <= Math.floor(area[3] / CHUNK); z++) for (let x = Math.floor(area[0] / CHUNK); x <= Math.floor(area[2] / CHUNK); x++) list.push([x, z, false]);
  if (!arg('area')) for (let z = Math.floor(area[1] / FAR); z <= Math.floor(area[3] / FAR); z++) for (let x = Math.floor(area[0] / FAR); x <= Math.floor(area[2] / FAR); x++) list.push([x, z, true]);
  let done = 0, tris = 0, bytes = 0, worst = 0; const t0 = Date.now();
  list.forEach(([x, z, far], i) => {
    if (shard && i % shard[1] !== shard[0]) return;
    try {
      if (far) { const r = buildFar(c, x, z); const f = path.join(FARD, `${x}_${z}.bin`); if (r) write(f, deflateSync(r.data, { level: 7 })); else fs.rmSync(f, { force: true }); return; }
      const t = Date.now(); if (process.env.ROADS_TRACE) fs.writeSync(2, `${x}_${z}\n`); const r = buildTile(c, x, z); const k = `${x}_${z}`;
      if (!r) { for (const [d, e] of [['n', 'bin'], ['mask', 'json']]) fs.rmSync(path.join(OUT, d, `${k}.${e}`), { force: true }); return; }
      const zn = deflateSync(r.near, { level: 7 }); write(path.join(OUT, 'n', k + '.bin'), zn); write(path.join(MID, k + '.bin'), deflateSync(r.mid, { level: 7 })); write(path.join(OUT, 'mask', k + '.json'), JSON.stringify(r.mask));
      done++; tris += r.tris; bytes += zn.length; worst = Math.max(worst, Date.now() - t);
      if (done % 100 === 0) log(`${done} tiles, avg ${(tris / done) | 0} tris, ${(bytes / 1e6).toFixed(1)} MB, worst ${worst} ms`);
    } catch (e) { console.error(`[roads] tile ${x}_${z}${far ? ' far' : ''} failed`, e); }
  });
  log(`${done} tiles in ${((Date.now() - t0) / 1000).toFixed(0)}s, avg ${(tris / Math.max(1, done)) | 0} tris, ${(bytes / 1e6).toFixed(1)} MB near, worst ${worst} ms, boolean retries ${stats.retries}, failures ${stats.failures}, wrong results caught ${stats.wrong}, second engine ${stats.second} (${stats.secondFail} threw), unresolved ${stats.unresolved} (worst ${stats.worst.toFixed(0)} m)`);
  if (!shard) writeIndex(log);
}

function writeIndex(log: Log) {
  const ls = (d: string) => (fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.bin')).map((f) => f.slice(0, -4)).sort() : []);
  const near = ls(path.join(OUT, 'n')), far = ls(FARD);
  // mid tiles travel in 1 km packs, far tiles in 8 km packs: Int32 [n, (cx, cz, offset, length)…] + deflated tiles
  const pack = (keys: string[], src: string, dst: string) => {
    const packs = new Map<string, [number, number][]>();
    for (const k of keys) { const [x, z] = k.split('_').map(Number); const q = Math.floor(x / 4) + '_' + Math.floor(z / 4); (packs.get(q) ?? packs.set(q, []).get(q)!).push([x, z]); }
    for (const [k, l] of packs) { const h = new Int32Array(1 + l.length * 4), b: Buffer[] = []; h[0] = l.length; let o = h.byteLength; l.forEach(([x, z], i) => { const d = fs.readFileSync(path.join(src, `${x}_${z}.bin`)); h.set([x, z, o, d.length], 1 + i * 4); b.push(d); o += d.length; }); write(path.join(OUT, dst, k + '.bin'), Buffer.concat([Buffer.from(h.buffer), ...b])); }
    for (const f of fs.readdirSync(path.join(OUT, dst))) if (!packs.has(f.replace('.bin', '')) && f.endsWith('.bin')) fs.rmSync(path.join(OUT, dst, f));
  };
  pack(near, MID, 'mp'); pack(far, FARD, 'fp');
  write(path.join(OUT, 'tiles.json'), JSON.stringify({ near, far })); log(`index: ${near.length} near, ${far.length} far`);
}
/** elevated ribbons: bridges and their ramps */
function writeDecks(net: Net, log: Log) {
  const out: any[] = [];
  for (const w of net.ways) {
    if (w.tunnel || w.kind === 'steps' && !w.bridge) continue;
    const { pts, ys } = profile(net, w); if (!ys) continue;
    let s = -1; const n = ys.length;
    for (let i = 0; i <= n; i++) {
      const ok = i < n && !Number.isNaN(ys[i]);
      if (ok && s < 0) s = i;
      if (!ok && s >= 0) {
        const a = Math.max(0, s - 1), b = Math.min(n - 1, i); // include one terrain point on each side so the ramp meets the ground
        if (b > a) { const yy = ys.slice(a, b + 1).map((y, k) => (Number.isNaN(y) ? null : r2(y))); out.push({ id: w.id, kind: w.kind, cls: w.cls, bridge: w.bridge, ...(w.tags.embankment === 'yes' || w.tags.man_made === 'embankment' ? { bank: true } : {}), layer: w.layer, width: r2(w.width), lanes: w.lanesF + w.lanesB, oneway: w.oneway, mat: w.kind === 'car' ? (w.surface === 'sett' ? 'sett_basalt' : 'asphalt') : w.kind === 'rail' ? 'gravel_ballast' : 'asphalt_patched', name: w.tags['bridge:name'] ?? w.names?.uk ?? null, ...(w.kind === 'rail' && w.cls !== 'rail' && (() => { let c = 0; for (let k = a; k <= b; k++) if (!Number.isNaN(streetDeckY(net, pts[k * 2], pts[k * 2 + 1]))) c++; return c * 2 > b - a; })() ? { emb: true } : {}), pts: pts.slice(a * 2, b * 2 + 2).map(r2), ys: yy }); }
        s = -1;
      }
    }
  }
  write(path.join(OUT, 'decks.json'), JSON.stringify({ decks: out })); log(`decks ${out.length}`);
}
