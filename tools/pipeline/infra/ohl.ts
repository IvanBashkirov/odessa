// Overhead contact lines: tram, trolleybus, heavy rail. First the wires' plan geometry, then supports found by casting a
// cross-section at regular stations (kerb pole / wall hook / centre pole), then emission of wire segments between supports.
import { loadOsm } from '../../lib/osm.ts';
import { rngFor } from '../../../src/shared/rng.ts';
import { offWay, setLevel, level, levelOf, baseAt, decksAt, crossesDeck, headroom, inRing, terr } from './levels.ts';
import { roads, tracks, edgePole, roadSeg, SegIndex, PointGrid, validPole, wallRay, bandH, zoneAt, onRoad, trackSeg, bldgAt, type Road } from './world.ts';
import { put, wire, T, W, dirToHeading, lampNear } from './out.ts';

export interface Contact { kind: 'tram' | 'trolley' | 'rail'; pts: number[]; cum: number[]; len: number; yard: boolean; supports: { s: number; pull: boolean }[]; id: number; /** OSM ways it follows: tells the level at a crossing of bridges */ ways: Set<number> }
export const contacts: Contact[] = [];
const cumOf = (p: number[]) => { const c = [0]; for (let i = 2; i < p.length; i += 2) c.push(c[c.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])); return c; };
function add(kind: Contact['kind'], pts: number[], yard: boolean, id: number, ways: Set<number>) { if (pts.length < 4) return; const cum = cumOf(pts); const len = cum[cum.length - 1]; if (len < 0.5) return; contacts.push({ kind, pts, cum, len, yard, supports: [], id, ways }); }
export function at(c: { pts: number[]; cum: number[] }, s: number) {
  let i = 1; while (i < c.cum.length - 1 && c.cum[i] < s) i++;
  const a = c.cum[i - 1], b = c.cum[i], t = b > a ? Math.min(1, Math.max(0, (s - a) / (b - a))) : 0, k = i * 2;
  const dx = c.pts[k] - c.pts[k - 2], dz = c.pts[k + 1] - c.pts[k - 1], l = Math.hypot(dx, dz) || 1;
  return { x: c.pts[k - 2] + dx * t, z: c.pts[k - 1] + dz * t, tx: dx / l, tz: dz / l };
}
export const HEIGHT = { tram: 5.65, trolley: 5.75, rail: 6.1 };

// ── trams & rail: the wire is above the track
for (const t of tracks) {
  if (!t.wired) continue;
  if (t.tags.tunnel === 'yes') continue;
  add(t.kind, t.pts.slice(), t.yard, t.id, new Set([t.id]));
}

// ── trolleybus: follow every route relation as one directed path, offset to the kerb lane, round the corners, dedupe
{
  const byId = new Map(roads.map((r) => [r.id, r]));
  const used = new Set<number>();
  const pairGrid = new PointGrid<{ tx: number; tz: number }>(8);
  const emitPath = (pts: number[], id: number, ways: Set<number>) => {
    // drop stretches already covered by an earlier route (same place, same direction); snap run ends onto them
    const n = pts.length / 2; const cov: ({ x: number; z: number } | null)[] = [];
    for (let i = 0; i < n; i++) {
      const j = Math.min(n - 1, i + 1), k = Math.max(0, i - 1);
      let tx = pts[j * 2] - pts[k * 2], tz = pts[j * 2 + 1] - pts[k * 2 + 1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const q = pairGrid.near(pts[i * 2], pts[i * 2 + 1], 1.5).find((o) => o.d.tx * tx + o.d.tz * tz > 0.94);
      cov.push(q ? { x: q.x, z: q.z } : null);
    }
    let run: number[] = [];
    const flush = () => { if (run.length >= 8) { const s = simplify(run, 0.08); add('trolley', s, false, id, ways); for (let i = 0; i < run.length; i += 2) { const j = Math.min(run.length - 2, i + 2), k = Math.max(0, i - 2); const tx = run[j] - run[k], tz = run[j + 1] - run[k + 1], l = Math.hypot(tx, tz) || 1; pairGrid.add(run[i], run[i + 1], { tx: tx / l, tz: tz / l }); } } run = []; };
    for (let i = 0; i < n; i++) {
      if (!cov[i]) { if (!run.length && i > 0 && cov[i - 1]) run.push(cov[i - 1]!.x, cov[i - 1]!.z); run.push(pts[i * 2], pts[i * 2 + 1]); }
      else { if (run.length) run.push(cov[i]!.x, cov[i]!.z); flush(); }
    }
    flush();
  };
  const follow = (seq: { r: Road; dir: number }[], id: number) => {
    const P: number[] = [], ways = new Set(seq.map((q) => q.r.id));
    const flush = () => { if (P.length > 8) emitPath(smooth(resample(P, 2), 3, 2), id, ways); P.length = 0; };
    let last: number[] | null = null;
    for (const { r, dir } of seq) {
      used.add(r.id);
      const off = Math.max(r.hw - 3.1, r.oneway ? Math.min(0.6, r.hw * 0.2) : r.hw * 0.42);
      const c = dir > 0 ? r.pts : rev(r.pts);
      if (last && Math.hypot(c[0] - last[0], c[1] - last[1]) > 25) flush();
      const o = offset(c, off);
      for (let i = 0; i < o.length; i += 2) P.push(o[i], o[i + 1]);
      last = [c[c.length - 2], c[c.length - 1]];
    }
    flush();
  };
  for (const rel of loadOsm('routes') as any[]) {
    if (rel.tags?.route !== 'trolleybus' || rel.type !== 'relation') continue;
    const ws = rel.members.filter((m: any) => m.type === 'way' && !/platform|stop/.test(m.role || '')).map((m: any) => byId.get(m.ref)).filter(Boolean) as Road[];
    const seq: { r: Road; dir: number }[] = [];
    for (let i = 0; i < ws.length; i++) {
      const r = ws[i], nx = ws[i + 1], pv = ws[i - 1]; let dir = r.oneway || 0;
      const a = r.nodes[0], b = r.nodes[r.nodes.length - 1];
      if (!dir && nx) { if (nx.nodes.includes(b)) dir = 1; else if (nx.nodes.includes(a)) dir = -1; }
      if (!dir && pv) { if (pv.nodes.includes(a)) dir = 1; else if (pv.nodes.includes(b)) dir = -1; }
      seq.push({ r, dir: dir || 1 });
    }
    follow(seq, rel.id);
  }
  // wired streets that no route relation uses (depot links, diversions): both directions
  for (const r of roads) if (r.tags.trolley_wire === 'yes' && !used.has(r.id)) { follow([{ r, dir: r.oneway || 1 }], r.id); if (!r.oneway) follow([{ r, dir: -1 }], r.id); }
}

function rev(p: number[]) { const o: number[] = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; }
export function offset(p: number[], d: number) { // right-hand offset with mitred joints
  const o: number[] = [], n = p.length / 2;
  for (let i = 0; i < n; i++) {
    let nx = 0, nz = 0;
    for (const [a, b] of [[i - 1, i], [i, i + 1]]) { if (a < 0 || b >= n) continue; const dx = p[b * 2] - p[a * 2], dz = p[b * 2 + 1] - p[a * 2 + 1], l = Math.hypot(dx, dz) || 1; nx += -dz / l; nz += dx / l; }
    const l = Math.hypot(nx, nz) || 1; o.push(p[i * 2] + nx / l * d, p[i * 2 + 1] + nz / l * d);
  }
  return o;
}
export function resample(p: number[], step: number) {
  const c = cumOf(p), len = c[c.length - 1], n = Math.max(1, Math.round(len / step)), o: number[] = []; const q = { pts: p, cum: c };
  let i = 1;
  for (let k = 0; k <= n; k++) { const s = (k / n) * len; while (i < c.length - 1 && c[i] < s) i++; const a = c[i - 1], b = c[i], t = b > a ? (s - a) / (b - a) : 0; o.push(p[i * 2 - 2] + (p[i * 2] - p[i * 2 - 2]) * t, p[i * 2 - 1] + (p[i * 2 + 1] - p[i * 2 - 1]) * t); }
  void q; return o;
}
function smooth(p: number[], win: number, it: number) {
  let a = p; const n = p.length / 2;
  for (let k = 0; k < it; k++) { const o = a.slice(); for (let i = 1; i < n - 1; i++) { const w = Math.min(win, i, n - 1 - i); let x = 0, z = 0; for (let j = -w; j <= w; j++) { x += a[(i + j) * 2]; z += a[(i + j) * 2 + 1]; } o[i * 2] = x / (2 * w + 1); o[i * 2 + 1] = z / (2 * w + 1); } a = o; }
  return a;
}
export function simplify(p: number[], tol: number): number[] {
  const n = p.length / 2, keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st: [number, number][] = [[0, n - 1]];
  while (st.length) { const [a, b] = st.pop()!; let m = tol, k = -1; const dx = p[b * 2] - p[a * 2], dz = p[b * 2 + 1] - p[a * 2 + 1], l = Math.hypot(dx, dz) || 1; for (let i = a + 1; i < b; i++) { const d = Math.abs((p[i * 2] - p[a * 2]) * dz - (p[i * 2 + 1] - p[a * 2 + 1]) * dx) / l; if (d > m) { m = d; k = i; } } if (k > 0) { keep[k] = 1; st.push([a, k], [k, b]); } }
  const o: number[] = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(p[i * 2], p[i * 2 + 1]); return o;
}

// ── supports
const cSeg = new SegIndex<{ c: Contact; i: number }>();
for (const c of contacts) for (let i = 1; i < c.cum.length; i++) cSeg.add(c.pts[i * 2 - 2], c.pts[i * 2 - 1], c.pts[i * 2], c.pts[i * 2 + 1], { c, i });
cSeg.finish();

type Anchor = { t: 'pole' | 'wall'; d: number; x: number; z: number; h: number; hx: number; hz: number };
const poleAt = new PointGrid<{ h: number; l: number | null }>(16);
const sameLevel = (a: number | null, b: number | null) => (a === null || b === null ? a === b : Math.abs(a - b) < 1.2);
function findAnchor(x: number, z: number, dx: number, dz: number, max: number, rail: boolean, far = false): Anchor | null {
  if (level() !== null) { // on a bridge or ramp: a pole on the footway, else bolted to the edge of the slab
    for (let d = 1.6; d <= max; d += 0.25) { const px = x + dx * d, pz = z + dz * d, q = poleAt.near(px, pz, 1.6).find((k) => sameLevel(k.d.l, level())); if (q) return { t: 'pole', d: Math.hypot(q.x - x, q.z - z), x: q.x, z: q.z, h: q.d.h, hx: 0, hz: 0 }; if (validPole(px, pz, { track: 1.9 })) return { t: 'pole', d, x: px, z: pz, h: 0, hx: -dx, hz: -dz }; }
    const e = edgePole(x, z, dx, dz, max); return e ? { t: 'pole', d: e.d, x: e.x, z: e.z, h: 0, hx: -dx, hz: -dz } : null;
  }
  const w = wallRay(x, z, dx, dz, max + 1);
  const lim = Math.min(max, w ? w.d - 0.3 : max);
  const wallOk = w && w.d > 2 && w.d < 17 && w.b.h > 6.5 && w.b.area > 120;
  const center = wallOk ? zoneAt(x, z) === 'center' : false;
  const preferWall = wallOk && center && w!.d < 11 && rngFor('hook', Math.round(x / 40), Math.round(z / 40))() < 0.3;
  if (!preferWall) for (let d = 1.6; d <= lim; d += 0.25) {
    const px = x + dx * d, pz = z + dz * d;
    // reuse a pole that is already here
    const q = poleAt.near(px, pz, 1.6).find((k) => k.d.l === null);
    if (q) return { t: 'pole', d: Math.hypot(q.x - x, q.z - z), x: q.x, z: q.z, h: q.d.h, hx: 0, hz: 0 };
    if (validPole(px, pz, rail ? { track: 2.4, road: 0.4 } : far ? { track: 1.45, road: 0.1, wall: 0.25 } : { track: 1.7, road: 0.45 })) return { t: 'pole', d, x: px, z: pz, h: 0, hx: -dx, hz: -dz };
  }
  if (wallOk) return { t: 'wall', d: w!.d, x: x + dx * (w!.d - 0.02), z: z + dz * (w!.d - 0.02), h: bandH(w!.b, 7, 6.3), hx: w!.nx, hz: w!.nz };
  return null;
}
function standPole(a: Anchor, sx: number, sz: number, style: number, span: number): number {
  if (a.h) return a.h;
  const hdg = dirToHeading(sx - a.x, sz - a.z), dl = Math.hypot(sx - a.x, sz - a.z) || 1, hx = (sx - a.x) / dl, hz = (sz - a.z) / dl;
  const roadHere = onRoad(a.x + hx * 2.2, a.z + hz * 2.2, 0.5) || onRoad(a.x + hx * 4, a.z + hz * 4, 0.5);
  const lamp = roadHere && !lampNear(a.x, a.z, 25, hx, hz);
  const type = style === 1 ? (lamp ? T.OHL_CONC_LAMP : T.OHL_CONC) : style === 2 && !lamp ? T.OHL_LATTICE : lamp ? T.OHL_STEEL_LAMP : T.OHL_STEEL;
  const h = Math.min(8.3, 6.5 + span * 0.075);
  put(type, a.x, a.z, hdg, { p: h, v: lamp ? lampVariant(a.x, a.z) : 0 });
  poleAt.add(a.x, a.z, { h, l: level() });
  return h;
}
/** 0 = sodium, 1 = cold LED. Rebuilt avenues are LED by whole street. */
const LED = /Фонтанська дорога|Небесної Сотні|Академіка (Корольова|Глушка)|Люстдорф|Генуезьк|Великої? ?Арнаут|Балківська|Добровольського|Семена Палія|Південна дорога|Миколаївська дорога|Канатна|Проспект Шевченка|проспект Шевченка|Українських Героїв|Князя Ярослава/;
export function lampVariant(x: number, z: number): number {
  let best = 1e9, v = 0; roadSeg.near(x, z, 14, (r, d) => { if (d - r.hw < best && r.cls !== 'service') { best = d - r.hw; v = (r.name && LED.test(r.name)) || /^(trunk|motorway)/.test(r.cls) || (/^primary/.test(r.cls) && zoneAt(x, z) === 'blocks') ? 1 : 0; } }); return v;
}

const supSpacing = (c: Contact) => (c.kind === 'rail' ? 58 : 31);
let nUnder = 0, nSup = 0, nFail = 0, nBracket = 0, nWall = 0, nCenter = 0;
/** wide: a big square; look farther out and accept a tighter spot */
function trySupport(c: Contact, s: number, turn: number, wide = false): boolean {
  const p = at(c, s), rail = c.kind === 'rail';
  if (rail && bldgAt(p.x, p.z)) return false;
  setLevel(levelOf(c.ways, p.x, p.z)); if (level() === null ? decksAt(p.x, p.z, 0.6).length : 0) { nUnder++; return false; } // nothing is hung under a slab
  const hC = HEIGHT[c.kind], max = rail ? 34 : wide ? 36 : 21;
  for (const rot of Math.abs(turn) > 0.15 ? [0, 0.45, -0.45, 0.85, -0.85] : [0, 0.12, -0.12]) {
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const rx = -p.tz * cr - p.tx * sr, rz = p.tx * cr - p.tz * sr; // right-hand normal, rotated
    const R = findAnchor(p.x, p.z, rx, rz, max, rail, wide), L = findAnchor(p.x, p.z, -rx, -rz, max, rail, wide);
    if (!R && !L) continue;
    if ([R, L].some((a) => a && crossesDeck(p.x, p.z, a.x, a.z, level()))) continue; // no span over or through a slab
    // centre pole between two tracks: both sides carry a line close behind it
    const mark = (from: number, to: number) => {
      const hits: { d: number; c: Contact; x: number; z: number }[] = [];
      const ax = p.x + rx * from, az = p.z + rz * from, bx = p.x + rx * to, bz = p.z + rz * to;
      cSeg.cross(ax, az, bx, bz, (o, q, i, u) => { if ((o.c.kind === 'rail') !== rail || !sameLevel(levelOf(o.c.ways, ax + (bx - ax) * q, az + (bz - az) * q), level())) return; const c0 = o.c.cum[o.i - 1], c1 = o.c.cum[o.i]; const d = from + (to - from) * q; hits.push({ d, c: o.c, x: p.x + rx * d, z: p.z + rz * d }); o.c.supports.push({ s: c0 + (c1 - c0) * u, pull: Math.abs(turn) > 0.12 }); void i; });
      if (!hits.some((h) => h.c === c)) { hits.push({ d: 0, c, x: p.x, z: p.z }); c.supports.push({ s, pull: Math.abs(turn) > 0.12 }); }
      return hits.sort((a, b) => a.d - b.d).filter((h, i, a) => !i || h.d - a[i - 1].d > 0.4);
    };
    nSup++;
    if (rail) return railSupport(p, rx, rz, R, L, mark), true;
    const style = rngFor('ohlstyle', c.id)() < 0.3 ? 1 : zoneAt(p.x, p.z) === 'industrial' ? 2 : 0;
    if (R && L && Math.min(R.d, L.d) < 3.2 && !onRoad(p.x + rx * (R.d < L.d ? R.d : -L.d), p.z + rz * (R.d < L.d ? R.d : -L.d), 2.2)) {
      // reservation: a single pole next to / between the tracks with bracket arm(s)
      const a = R.d <= L.d ? R : L, sgn = R.d <= L.d ? 1 : -1;
      if (a.t === 'pole') {
        const hits = mark(sgn * a.d - 5.2, sgn * a.d + 5.2);
        const lo = Math.min(...hits.map((h) => h.d)) - sgn * a.d * 1, hi = Math.max(...hits.map((h) => h.d)) - sgn * a.d;
        a.hx = a.hz = 0; const top = standPole(a, p.x, p.z, style, 4); void top;
        for (const [len, side] of [[hi, 1], [-lo, -1]] as const) if (len > 0.8) put(T.BRACKET, a.x, a.z, dirToHeading(rx * side, rz * side), { p: len + 0.35, y: hC + 0.55 });
        for (const h of hits) hanger(h.x, h.z, hC, hC + 0.55, rx, rz, h.c.kind);
        nCenter++; return true;
      }
    }
    if (R && L) {
      const hits = mark(-L.d, R.d); const span = R.d + L.d;
      const hr = R.t === 'pole' ? standPole(R, p.x, p.z, style, span) : hook(R), hl = L.t === 'pole' ? standPole(L, p.x, p.z, style, span) : hook(L);
      const pull = Math.abs(turn) > 0.12;
      // span wire: pole → over each contact wire → pole, V-shaped with small sags
      let px = L.x, pz = L.z, ph = hl - 0.15, pd = -L.d;
      for (const h of [...hits, null]) {
        const nx = h ? h.x : R.x, nz = h ? h.z : R.z, nh = h ? hC + (pull ? 0.12 : 0.34) : hr - 0.15, nd = h ? h.d : R.d;
        wire(W.SPAN, px, pz, ph, nx, nz, nh, (nd - pd) * 0.006);
        px = nx; pz = nz; ph = nh; pd = nd;
      }
      const first = hits[0], lastH = hits[hits.length - 1];
      const bead = (ax: number, az: number, ah: number, bx: number, bz: number, bh: number, q: number) => put(T.INSULATOR, ax + (bx - ax) * q, az + (bz - az) * q, dirToHeading(bx - ax, bz - az), { y: ah + (bh - ah) * q });
      if (first.d + L.d > 2) { bead(L.x, L.z, hl - 0.15, first.x, first.z, hC + 0.34, 0.8 / (first.d + L.d)); bead(L.x, L.z, hl - 0.15, first.x, first.z, hC + 0.34, 1 - 0.75 / (first.d + L.d)); }
      if (R.d - lastH.d > 2) { bead(R.x, R.z, hr - 0.15, lastH.x, lastH.z, hC + 0.34, 0.8 / (R.d - lastH.d)); bead(R.x, R.z, hr - 0.15, lastH.x, lastH.z, hC + 0.34, 1 - 0.75 / (R.d - lastH.d)); }
      for (const h of hits) hanger(h.x, h.z, hC, hC + (pull ? 0.12 : 0.34), rx, rz, h.c.kind);
      return true;
    }
    // one side only
    const a = (R ?? L)!, sgn = R ? 1 : -1;
    const hits = mark(sgn > 0 ? -5 : -a.d, sgn > 0 ? a.d : 5);
    const far = Math.max(...hits.map((h) => Math.abs(h.d - sgn * a.d)));
    const ha = a.t === 'pole' ? standPole(a, p.x, p.z, style, far * 2) : hook(a);
    if (far < 8.5 && a.t === 'pole' && Math.abs(turn) < 0.3) {
      put(T.BRACKET, a.x, a.z, dirToHeading(p.x - a.x, p.z - a.z), { p: far + 0.35, y: hC + 0.55 }); nBracket++;
      for (const h of hits) hanger(h.x, h.z, hC, hC + 0.55, rx, rz, h.c.kind);
    } else for (const h of hits) wire(W.SPAN, a.x, a.z, ha - 0.15, h.x, h.z, hC + 0.1, 0.05);
    return true;
  }
  offWay(); nFail++; return false;
}
function hook(a: Anchor) { put(T.HOOK, a.x, a.z, dirToHeading(a.hx, a.hz), { y: a.h - 0.15 }); nWall++; return a.h; }
function hanger(x: number, z: number, hC: number, hS: number, rx: number, rz: number, kind: Contact['kind']) {
  if (kind === 'trolley') for (const o of [-0.3, 0.3]) wire(W.DROPPER, x + rx * o * 0.4, z + rz * o * 0.4, hS, x + rx * o, z + rz * o, hC, 0);
  else wire(W.DROPPER, x, z, hS, x, z, hC, 0);
}
const railBeams = new PointGrid<number>(32);
function railSupport(p: { x: number; z: number; tx: number; tz: number }, rx: number, rz: number, R: Anchor | null, L: Anchor | null, mark: (a: number, b: number) => { d: number; c: Contact; x: number; z: number }[]) {
  const hC = HEIGHT.rail;
  const pole = (a: Anchor) => { if (a.h || a.t !== 'pole') return; put(T.RAIL_MAST, a.x, a.z, dirToHeading(p.x - a.x, p.z - a.z), { p: 9.2 }); poleAt.add(a.x, a.z, { h: 9.2, l: level() }); };
  const r = R?.t === 'pole' ? R : null, l = L?.t === 'pole' ? L : null;
  if (r && l && r.d + l.d > 9.5 && !railBeams.near(p.x, p.z, 14).length) {
    const hits = mark(-l.d, r.d); pole(r); pole(l);
    const len = r.d + l.d, cx = (r.x + l.x) / 2, cz = (r.z + l.z) / 2;
    if (hits.length >= 2) {
      put(T.RAIL_BEAM, cx, cz, dirToHeading(rx, rz), { p: len, y: 8.5 }); for (let d = -len / 2; d <= len / 2; d += 12) railBeams.add(cx + rx * d, cz + rz * d, 1);
      for (const h of hits) { wire(W.DROPPER, h.x, h.z, 8.5, h.x, h.z, hC + 1.55, 0); put(T.INSULATOR, h.x, h.z, 0, { y: hC + 1.9, v: 1 }); wire(W.STAY, h.x, h.z, hC + 1.55, h.x + p.tx * 0.05, h.z + p.tz * 0.05, hC, 0); }
    } else { const a = r.d < l.d ? r : l; put(T.RAIL_CANT, a.x, a.z, dirToHeading(p.x - a.x, p.z - a.z), { p: a.d, y: hC }); }
    return;
  }
  const a = r && l ? (r.d < l.d ? r : l) : r ?? l; if (!a) { mark(-1, 1); return; }
  const sgn = a === r ? 1 : -1; mark(sgn > 0 ? -0.5 : -a.d, sgn > 0 ? a.d : 0.5); pole(a);
  if (a.d < 6.5) put(T.RAIL_CANT, a.x, a.z, dirToHeading(p.x - a.x, p.z - a.z), { p: a.d, y: hC });
}

for (const kind of ['tram', 'trolley', 'rail'] as const) for (const c of contacts.filter((q) => q.kind === kind).sort((a, b) => b.len - a.len)) {
  const sp = supSpacing(c); let real = 0, nextFar = 0, last = -sp * 0.55, turn = 0, lastTurnS = 0; void lastTurnS;
  let pt = at(c, 0);
  for (let s = 1; s < c.len; s += 1) {
    const q = at(c, s); turn += Math.atan2(pt.tx * q.tz - pt.tz * q.tx, pt.tx * q.tx + pt.tz * q.tz); pt = q;
    // supports already contributed by neighbouring lines
    const near = c.supports.find((u) => Math.abs(u.s - s) < 0.6); if (near) { last = real = s; turn = 0; continue; }
    const due = s - last >= sp || (kind !== 'rail' && Math.abs(turn) > 0.33 && s - last > 6.5);
    if (!due) continue;
    if (c.supports.some((u) => u.s > s && u.s - s < sp * 0.4)) continue;
    if (trySupport(c, s, turn) || (kind !== 'rail' && s - real > 44 && s >= nextFar && ((nextFar = s + 2), trySupport(c, s, turn, true)))) { last = real = s; turn = 0; } else last += 3.5; // slide along and retry
  }
}

// ── emit wires between supports
offWay();
const lvAt = (c: Contact, x: number, z: number) => { setLevel(levelOf(c.ways, x, z)); const b = baseAt(x, z), l = level(); offWay(); return { b, l }; };
let nLow = 0;
for (const c of contacts) {
  const hC = HEIGHT[c.kind];
  const sup = c.supports.map((u) => u.s).sort((a, b) => a - b).filter((s, i, a) => !i || s - a[i - 1] > 0.8);
  const knots = [0, ...c.cum, ...sup, c.len];
  const S = [0, ...sup, c.len]; for (let i = 1; i < S.length; i++) if (S[i] - S[i - 1] > 16) for (const q of [0.25, 0.5, 0.75]) knots.push(S[i - 1] + (S[i] - S[i - 1]) * q); // sag
  // follow decks and duck under slabs
  for (let s = 0; s <= c.len; s += 2.5) { const q = at(c, s); if (decksAt(q.x, q.z, 1.5).length) knots.push(s); }
  knots.sort((a, b) => a - b); const K = knots.filter((s, i, a) => !i || s - a[i - 1] > 0.05);
  const dip = (s: number) => { let i = 1; while (i < S.length - 1 && S[i] < s) i++; const a = S[i - 1], b = S[i], l = b - a; if (l < 4 || (i === 1 && !sup.length)) return 0; const t = (s - a) / l; return Math.min(0.16, l * 0.0045) * 4 * t * (1 - t); };
  const P = K.map((s) => { const q = at(c, s), v = lvAt(c, q.x, q.z), room = v.l === null ? headroom(q.x, q.z) : Infinity; let h = hC - dip(s); if (room < h) { h = Math.max(3.6, room); nLow++; } return { s, x: q.x, z: q.z, nx: -q.tz, nz: q.tx, h, b: v.b, room }; });
  for (let i = 1; i < P.length; i++) P[i].h = Math.min(P[i].h, P[i - 1].h + (P[i].s - P[i - 1].s) * 0.04); for (let i = P.length - 2; i >= 0; i--) P[i].h = Math.min(P[i].h, P[i + 1].h + (P[i + 1].s - P[i].s) * 0.04);
  { // the surface steps up where a deck begins; the wire does not: hang it over the mean level of the next few metres
    const g = P.map((p) => p.b ?? terr(p.x, p.z) + 0.05), jump = P.filter((p, i) => i > 0 && Math.abs(g[i] - g[i - 1]) > 0.12 * (p.s - P[i - 1].s) + 0.1).map((p) => p.s);
    if (jump.length) P.forEach((p, i) => { if (!jump.some((s) => Math.abs(s - p.s) < 8)) return; let m = 0, n = 0; for (let e = -7; e <= 7; e += 1) { const s = p.s + e; if (s < 0 || s > c.len) continue; const q = at(c, s); m += lvAt(c, q.x, q.z).b ?? terr(q.x, q.z) + 0.05; n++; } if (n) p.h = Math.min(p.room < Infinity ? Math.max(3.6, p.room) : 99, p.h + m / n - g[i]); });
  }
  const cut = (x: number, z: number) => c.kind === 'rail' && inRing(x, z); // stations draw their own; tram and trolley wires do run through squares
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i]; if (b.s - a.s < 0.04 || cut((a.x + b.x) / 2, (a.z + b.z) / 2)) continue; const e: [number | undefined, number | undefined] = [a.b, b.b];
    if (c.kind === 'trolley') for (const o of [-0.3, 0.3]) wire(W.CONTACT, a.x + a.nx * o, a.z + a.nz * o, a.h, b.x + b.nx * o, b.z + b.nz * o, b.h, 0, 0, e);
    else wire(W.CONTACT, a.x, a.z, a.h, b.x, b.z, b.h, 0, 0, e);
  }
  if (c.kind !== 'rail') continue;
  const hAt = (s: number) => { let i = 1; while (i < P.length - 1 && P[i].s < s) i++; const a = P[i - 1], b = P[i], t = Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s || 1))); return a.h + (b.h - a.h) * t; };
  for (let i = 1; i < S.length; i++) { // messenger + droppers
    const l = S[i] - S[i - 1]; if (l < 2) continue; let deck = false; for (let s = S[i - 1]; s <= S[i]; s += 4) { const q = at(c, s); if (decksAt(q.x, q.z, 2).length) deck = true; }
    const n = Math.max(1, Math.round(l / (deck ? 4 : 14))), sag = l > 25 ? 1.05 * Math.min(1, l / 58) : 0.1;
    const M = Array.from({ length: n + 1 }, (_, k) => { const t = k / n, s = S[i - 1] + l * t, q = at(c, s), v = lvAt(c, q.x, q.z), hc = hAt(s); let h = hC + 1.55 - sag * 4 * t * (1 - t); if (v.l === null) for (const e of [-3, 0, 3]) { const w = at(c, Math.min(c.len, Math.max(0, s + e))); h = Math.min(h, Math.max(hc + 0.12, headroom(w.x, w.z))); } return { s, x: q.x, z: q.z, b: v.b, h, hc }; });
    if (deck) for (const d of [1, -1]) for (let k = d > 0 ? 1 : n - 1; k >= 0 && k <= n; k += d) { const a = M[k - d], q = M[k], Y = (o: typeof a) => o.h + (o.b ?? terr(o.x, o.z) + 0.05); q.h = Math.max(q.hc + 0.1, Math.min(q.h, q.h - Y(q) + Y(a) + Math.abs(q.s - a.s) * 0.14)); }
    for (let k = 1; k <= n; k++) { const a = M[k - 1], b = M[k]; if (cut((a.x + b.x) / 2, (a.z + b.z) / 2)) continue; wire(W.MESSENGER, a.x, a.z, a.h, b.x, b.z, b.h, 0.02, 0, [a.b, b.b]); if (k < n && !c.yard && (!deck || k % 3 === 0) && b.h - b.hc > 0.2) wire(W.DROPPER, b.x, b.z, b.h, b.x, b.z, b.hc, 0, 0, [b.b, b.b]); }
  }
}
// frogs at tram switches
for (const n of loadOsm('nodes') as any[]) if (n.tags?.railway === 'switch') {
  const { lonToX, latToZ } = await import('../../../src/shared/coords.ts'); const x = lonToX(n.lon), z = latToZ(n.lat); let tr = false, tx = 1, tz = 0;
  trackSeg.near(x, z, 1, (t, _d, i) => { if (t.kind === 'tram') { tr = true; setLevel(levelOf(new Set([t.id]), x, z)); tx = trackSeg.bx[i] - trackSeg.ax[i]; tz = trackSeg.bz[i] - trackSeg.az[i]; } });
  if (tr) put(T.FROG, x, z, dirToHeading(tx, tz), { y: HEIGHT.tram }); offWay();
}
{ const o: string[] = []; let km = 0, depot = 0; for (const c of contacts) if (c.kind !== 'rail') { const S = [0, ...c.supports.map((u) => u.s).sort((a, b) => a - b), c.len]; for (let i = 1; i < S.length; i++) if (S[i] - S[i - 1] > 62) { let run = 0, open = 0; for (let e = S[i - 1]; e <= S[i]; e += 2) { const w = at(c, e); if (bldgAt(w.x, w.z)) run = 0; else open = Math.max(open, run += 2); } if (open <= 62) { depot++; continue; } const q = at(c, (S[i] + S[i - 1]) / 2); km += S[i] - S[i - 1]; o.push(`${c.kind} ${q.x | 0},${q.z | 0} ${(S[i] - S[i - 1]) | 0}m${inRing(q.x, q.z) ? ' ring' : decksAt(q.x, q.z).length ? ' deck' : ''}`); } } console.log(`[ohl] street wire spans > 62 m without support: ${o.length} (${km | 0} m); inside depot halls, hung from the roof: ${depot}`, o.slice(0, 40).join('; ')); }
console.log(`[ohl] contacts ${contacts.length} (${Math.round(contacts.reduce((s, c) => s + c.len, 0) / 1000)} km) supports ${nSup} (centre ${nCenter}, bracket ${nBracket}, wall hooks ${nWall}) failed ${nFail} skipped under slabs ${nUnder}, knots lowered ${nLow}`);
