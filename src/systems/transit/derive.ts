// Turns the roads service's routes and tracks into things that can be driven: closed tram circuits with every stop,
// bus / trolleybus lines as lane-graph edge sequences, train paths, zebra crossings per street edge.
// Pure TypeScript. tools/pipeline/traffic/build.ts bakes the result; the browser re-derives it only when the graph changed.
import type { Names, RoadsApi, TrackEdge, TransitRoute } from '@/systems/roads/api';

export interface LineStop {
  /** distance along the line */
  s: number;
  names: Names;
  /** where people wait */
  px: number; pz: number;
  /** index into legs */
  leg: number;
  osmId: number;
}
export interface Leg { s0: number; s1: number; dest: Names; from: Names }
/** A closed (or there-and-back) run of one route number. */
export interface TramLine { ref: string; pts: number[]; length: number; closed: boolean; legs: Leg[]; stops: LineStop[]; /** [s0,s1,blockId] stretches of single track */ single: [number, number, number][] }
export interface RoadLine { ref: string; mode: 'bus' | 'trolleybus'; dest: Names; from: Names; /** signed edge ids: +(id+1) travelled a→b, −(id+1) b→a */ edges: number[]; stops: { i: number; /** along travel in that edge */ s: number; names: Names; px: number; pz: number }[] }
export interface RailLine { id: string; dest: Names; platform: number; electrified: boolean; pts: number[]; length: number }
export interface TransitData {
  sig: string;
  trams: TramLine[]; road: RoadLine[]; rail: RailLine[]; shunt: { pts: number[]; length: number }[];
  /** zebra crossings: [edge, s along a→b, walkEdge] flattened */
  cross: number[];
}

type Src = Pick<RoadsApi, 'graph' | 'walk' | 'tracks' | 'routes'>;
export const signature = (r: Src) => { let m = 0; for (const t of r.tracks.edges) m += t.length; for (const t of r.routes) m += t.length + t.stops.length; return `v9:${r.graph.edgeCount}:${r.graph.nodeCount}:${r.walk.edgeCount}:${r.tracks.edges.length}:${r.routes.length}:${Math.round(m)}`; };

const q = (x: number, z: number) => Math.round(x * 10) + ',' + Math.round(z * 10);
const plen = (p: ArrayLike<number>) => { let l = 0; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return l; };
const rev = (p: ArrayLike<number>) => { const o: number[] = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const round = (p: number[]) => p.map((v) => Math.round(v * 100) / 100);
function project(p: ArrayLike<number>, x: number, z: number, from = 0, to = Infinity) {
  let s = 0, bd = Infinity, bs = 0, tx = 1, tz = 0;
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2], az = p[i - 1], dx = p[i] - ax, dz = p[i + 1] - az, l = Math.hypot(dx, dz);
    if (l > 0 && s + l >= from && s <= to) { const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), d = Math.hypot(ax + dx * t - x, az + dz * t - z); if (d < bd) { bd = d; bs = s + t * l; tx = dx / l; tz = dz / l; } }
    s += l;
  }
  return { s: bs, d: bd, tx, tz };
}

function heapPush(h: [number, number][], v: [number, number]) { let i = h.length; h.push(v); while (i) { const p = (i - 1) >> 1; if (h[p][0] <= v[0]) break; h[i] = h[p]; i = p; } h[i] = v; }
function heapPop(h: [number, number][]): [number, number] { const r = h[0], v = h.pop()!; if (h.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= h.length) break; if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++; if (h[c][0] >= v[0]) break; h[i] = h[c]; i = c; } h[i] = v; } return r; }
/** tracks as a directed graph: a state is an edge travelled one way; trains cannot turn on the spot */
class Rails {
  at = new Map<number, number[]>(); ends: { x: number; z: number; h: number }[][] = [];
  /** learned running direction per edge: +1, −1, 0 unknown, 2 both */
  run: Int8Array;
  constructor(readonly T: TrackEdge[], readonly ok: (t: TrackEdge) => boolean) {
    this.run = new Int8Array(T.length);
    T.forEach((t, i) => { if (!ok(t)) return; for (const n of [t.a, t.b]) { const l = this.at.get(n); if (l) l.push(i); else this.at.set(n, [i]); } });
  }
  /** heading when entering (end 0) / leaving (end 1) edge i travelled dir d, measured over ~4 m */
  h(i: number, d: number, end: 0 | 1) {
    const p = this.T[i].pts, n = p.length / 2, fwd = d > 0, atA = fwd ? end === 0 : end === 1; let k = 1;
    const o = atA ? 0 : n - 1, st = atA ? 1 : -1; while (k < n - 1 && Math.hypot(p[(o + st * k) * 2] - p[o * 2], p[(o + st * k) * 2 + 1] - p[o * 2 + 1]) < 4) k++;
    const dx = p[(o + st * k) * 2] - p[o * 2], dz = p[(o + st * k) * 2 + 1] - p[o * 2 + 1], a = Math.atan2(dx, -dz); return end === 0 ? a : a + Math.PI;
  }
  next(i: number, d: number): [number, number][] {
    const n = d > 0 ? this.T[i].b : this.T[i].a, h = this.h(i, d, 1), o: [number, number][] = [];
    for (const j of this.at.get(n) ?? []) for (const e of [1, -1]) { if (j === i || (e > 0 ? this.T[j].a : this.T[j].b) !== n) continue; if (Math.abs(wrap(this.h(j, e, 0) - h)) < 0.95) o.push([j, e]); }
    return o;
  }
  path(from: [number, number][], goal: (i: number, d: number) => boolean, cost: (t: TrackEdge, i: number, d: number) => number, max = 1e9): [number, number][] | null {
    const g = new Map<number, number>(), par = new Map<number, number>(), key = (i: number, d: number) => i * 2 + (d > 0 ? 1 : 0); const open: [number, number][] = [];
    for (const [i, d] of from) { g.set(key(i, d), 0); heapPush(open, [0, key(i, d)]); }
    const done = new Set<number>();
    while (open.length) {
      const [c, k] = heapPop(open);
      if (done.has(k)) continue; done.add(k); if (c > max) return null; const i = k >> 1, d = k & 1 ? 1 : -1;
      if (goal(i, d)) { const o: [number, number][] = []; let v: number | undefined = k; while (v !== undefined) { o.push([v >> 1, v & 1 ? 1 : -1]); v = par.get(v); } return o.reverse(); }
      for (const [j, e] of this.next(i, d)) { const nk = key(j, e), nc = c + cost(this.T[j], j, e); if (nc < (g.get(nk) ?? Infinity)) { g.set(nk, nc); par.set(nk, k); heapPush(open, [nc, nk]); } }
    }
    return null;
  }
  pts(p: [number, number][]) { const o: number[] = []; for (const [i, d] of p) { const r = d > 0 ? this.T[i].pts : rev(this.T[i].pts); for (let k = 0; k < r.length; k += 2) { const n = o.length; if (n && Math.hypot(r[k] - o[n - 2], r[k + 1] - o[n - 1]) < 0.05) continue; o.push(r[k], r[k + 1]); } } return o; }
}
/** drop repeated points and needle turns (map-matching leftovers) */
function clean(p: number[]) {
  const o: number[] = [];
  for (let i = 0; i < p.length; i += 2) { const n = o.length; if (n && Math.hypot(p[i] - o[n - 2], p[i + 1] - o[n - 1]) < 0.05) continue; o.push(p[i], p[i + 1]); }
  for (let pass = 0; pass < 4; pass++) for (let i = 2; i + 3 < o.length; ) { const a = Math.atan2(o[i] - o[i - 2], -(o[i + 1] - o[i - 1])), b = Math.atan2(o[i + 2] - o[i], -(o[i + 3] - o[i + 1])); if (Math.abs(wrap(b - a)) > 1.9) o.splice(i, 2); else i += 2; }
  return o;
}
const T = (uk?: string, ru?: string, en?: string): Names => ({ uk, ru, en });
const cleanName = (s?: string) => s?.replace(/^(Ст\.?|ст\.|Станція|зупинка)\s+/i, '').trim();
const DEST: Record<string, Names> = {
  аркад: T('Аркадія', 'Аркадия', 'Arcadia'), автовокзал: T('Автовокзал', 'Автовокзал', 'Bus Station'), люстдорф$: T('Люстдорф', 'Люстдорф', 'Lustdorf'), переправ: T('Рибний порт', 'Рыбный порт', 'Fishing Port'), старос: T('Старосінна площа', 'Старосенная площадь', 'Starosinna Square'),
  '11 ст. люст': T('11 ст. Люстдорфської', '11-я ст. Люстдорфской', '11th st. Liustdorfska'), '11-а ст. люст': T('11 ст. Люстдорфської', '11-я ст. Люстдорфской', '11th st. Liustdorfska'), '11-а ст. вел': T('11 ст. В. Фонтану', '11-я ст. Б. Фонтана', '11th st. Velykyi Fontan'), херсон: T('Херсонський сквер', 'Херсонский сквер', 'Khersonskyi Skver'), хаджибе: T('Хаджибейський лиман', 'Хаджибейский лиман', 'Khadzhybei Liman'),
  олекс: T('пл. Олексіївська', 'Алексеевская пл.', 'Oleksiivska Square'), слобід: T('Слобідський ринок', 'Слободской рынок', 'Slobidskyi Market'), пастера: T('вул. Пастера', 'ул. Пастера', 'Pastera Street'), шевченка$: T('Парк Шевченка', 'Парк Шевченко', 'Shevchenko Park'), застава: T('Застава', 'Застава', 'Zastava'), тирасп: T('Тираспольська площа', 'Тираспольская площадь', 'Tyraspolska Square'), кулик: T('Куликове поле', 'Куликово поле', 'Kulykove Pole'), центрол: T('Центроліт', 'Центролит', 'Tsentrolit'), козац: T('вул. Чорноморського козацтва', 'ул. Черноморского казачества', 'Chornomorskoho Kozatstva'), лузан: T('Лузанівка', 'Лузановка', 'Luzanivka'), '28 бриг': T('вул. 28-ї бригади', 'ул. 28-й бригады', '28th Brigade Street'), '411': T('411 батарея', '411-я батарея', '411th Battery'), рабін: T('вул. І. Рабіна', 'ул. И. Рабина', 'Rabina Street'), 'ж/м шкіл': T('Шкільний', 'Школьный', 'Shkilnyi'),
};
function dest(s: string | undefined, zast?: string): Names {
  const l = (s ?? '').toLowerCase(); for (const k in DEST) if (k.endsWith('$') ? l.endsWith(k.slice(0, -1)) : l.includes(k)) { const d = DEST[k]; if (k === 'застава') { const n = /\d/.exec(l)?.[0] ?? zast ?? ''; return T(`${d.uk} ${n}`.trim(), `${d.ru} ${n}`.trim(), `${d.en} ${n}`.trim()); } return d; }
  const c = cleanName(s) ?? ''; return T(c, c, c);
}

export function deriveTransit(R: Src): TransitData {
  const out: TransitData = { sig: signature(R), trams: [], road: [], rail: [], shunt: [], cross: [] };
  const tr = R.tracks.edges;
  // ───────────────────────────── trams
  const rails = new Rails(tr, (t) => t.kind === 'tram');
  const seg = new Map<string, [number, number]>();
  tr.forEach((t, i) => { if (t.kind !== 'tram') return; const p = t.pts; for (let k = 2; k < p.length; k += 2) { const a = q(p[k - 2], p[k - 1]), b = q(p[k], p[k + 1]); seg.set(a + '|' + b, [i, 1]); seg.set(b + '|' + a, [i, -1]); } });
  const match = (r: ArrayLike<number>) => { const o: [number, number][] = []; for (let k = 2; k < r.length; k += 2) { const h = seg.get(q(r[k - 2], r[k - 1]) + '|' + q(r[k], r[k + 1])); if (h && (!o.length || o[o.length - 1][0] !== h[0] || o[o.length - 1][1] !== h[1])) o.push(h); } return o; };
  const tramRoutes = R.routes.filter((r) => r.mode === 'tram' && r.pts.length > 8);
  const M = new Map<TransitRoute, [number, number][]>();
  for (const r of tramRoutes) { const m = match(r.pts); M.set(r, m); for (const [i, d] of m) rails.run[i] = rails.run[i] === 0 || rails.run[i] === d ? d : 2; }
  const cost = (t: TrackEdge, i: number, d: number) => t.length * (rails.run[i] === -d ? 8 : rails.run[i] === 0 ? 1.3 : 1) * (t.service === 'yard' ? 2 : 1);
  /** rail curve from the end of A to the start of B (terminal loop) */
  const link = (A: ArrayLike<number>, a: [number, number], B: ArrayLike<number>, b: [number, number], max: number): number[] | null => {
    const ax = A[A.length - 2], az = A[A.length - 1], gap = Math.hypot(ax - B[0], az - B[1]);
    const ha = Math.atan2(ax - A[A.length - 4], -(az - A[A.length - 3])), hb = Math.atan2(B[2] - B[0], -(B[3] - B[1]));
    if (gap < 1.5 && Math.abs(wrap(ha - hb)) < 1) return [];
    const p = rails.path([a], (i, d) => i === b[0] && d === b[1], cost, max); if (!p) return null;
    const L = rails.pts(p); // cut to A end … B start
    const s0 = project(L, ax, az, 0, tr[a[0]].length + 1).s, s1 = project(L, B[0], B[1], Math.max(s0 + 1, plen(L) - tr[b[0]].length - 1)).s; if (s1 <= s0) return null;
    const o: number[] = []; let s = 0; for (let i = 0; i < L.length; i += 2) { if (i) s += Math.hypot(L[i] - L[i - 2], L[i + 1] - L[i - 1]); if (s > s0 + 0.3 && s < s1 - 0.3) o.push(L[i], L[i + 1]); } return o;
  };
  const repair = (r: TransitRoute): number[] => { // long straight jumps over unmapped pieces → follow the rails instead
    const p = Array.from(r.pts), m = M.get(r)!; let bad = false; for (let k = 2; k + 3 < p.length; k += 2) { const a = Math.atan2(p[k] - p[k - 2], -(p[k + 1] - p[k - 1])), b = Math.atan2(p[k + 2] - p[k], -(p[k + 3] - p[k + 1])); if (Math.abs(wrap(a - b)) > 1.4) bad = true; }
    if (!bad || m.length < 3) return p;
    const via = rails.path([m[0]], (i, d) => i === m[m.length - 1][0] && d === m[m.length - 1][1], cost); return via ? rails.pts(via) : p;
  };
  const byRef = new Map<string, TransitRoute[]>(); for (const r of tramRoutes) { const l = byRef.get(r.ref); if (l) l.push(r); else byRef.set(r.ref, [r]); }
  const allStops = tramRoutes.flatMap((r) => r.stops.map((s) => ({ ...s, r })));
  for (const [ref, rs] of byRef) {
    const A = rs[0]; let B: TransitRoute | null = rs[1] ?? null; const pa = repair(A), ma = match(pa); let pb = B ? repair(B) : null, mb = pb ? match(pb) : null; if (!ma.length) continue;
    // 13 has both directions tagged with the same from/to: trust the geometry
    if (!pb) { // only one direction mapped (31): come back over the opposite track
      const starts = ma[0], ends = ma[ma.length - 1]; void starts; const goal = (i: number, d: number) => { const t = tr[i], n = d > 0 ? t.pts.length - 2 : 0; return Math.hypot(t.pts[n] - pa[0], t.pts[n + 1] - pa[1]) < 160; }; const p = rails.path([ends], goal, cost);
      if (p) { const all = rails.pts(p), h = project(all, pa[pa.length - 2], pa[pa.length - 1], 0, tr[ends[0]].length + 1).s, o: number[] = []; let s = 0; for (let i = 0; i < all.length; i += 2) { if (i) s += Math.hypot(all[i] - all[i - 2], all[i + 1] - all[i - 1]); if (s > h - 0.2) o.push(all[i], all[i + 1]); } pb = o; mb = p; }
    }
    if (!pb || !mb?.length) continue;
    const l1 = link(pa, ma[ma.length - 1], pb, mb[0], 14000), l2 = link(pb, mb[mb.length - 1], pa, ma[0], 14000);
    const pts: number[] = []; const legs: Leg[] = []; const add = (p: ArrayLike<number>) => { for (let i = 0; i < p.length; i++) pts.push(p[i]); };
    const da = dest(A.to), db = dest(A.from);
    add(pa); const s1 = plen(pts); legs.push({ s0: 0, s1, dest: da, from: db }); add(l1 ?? []); add([pb[0], pb[1]]); const s2 = plen(pts); add(pb.slice(2)); const s3 = plen(pts); legs.push({ s0: s2, s1: s3, dest: db, from: da }); add(l2 ?? []); if (l2) add([pa[0], pa[1]]);
    const P = clean(pts), L = plen(P), k = L / plen(pts); legs.forEach((g) => { g.s0 *= k; g.s1 *= k; });
    const line: TramLine = { ref, pts: round(P), length: L, closed: !!l1 && !!l2, legs, stops: [], single: [] };
    const put = (st: { x: number; z: number; px: number; pz: number; names: Names; osmId: number }, leg: number, tol: number) => { const g = legs[leg], h = project(P, st.x, st.z, g.s0 - 40, g.s1 + 40); if (h.d < tol && !line.stops.some((o) => Math.abs(o.s - h.s) < 55)) line.stops.push({ s: h.s, names: { uk: cleanName(st.names?.uk), ru: cleanName(st.names?.ru), en: st.names?.en }, px: st.px, pz: st.pz, leg, osmId: st.osmId }); };
    for (const st of A.stops) put(st, 0, 25); if (B) for (const st of B.stops) put(st, 1, 25);
    // stops other numbers serve on the same rails, same way (31 uses 26's and 27's; several relations miss some)
    if (!B || line.stops.length < 12) for (const st of allStops) for (const leg of [0, 1]) { const h = project(P, st.x, st.z, legs[leg].s0, legs[leg].s1), hr = project(st.r.pts, st.x, st.z); if (h.d < 2.5 && h.tx * hr.tx + h.tz * hr.tz > 0.6) put(st, leg, 2.5); }
    line.stops.sort((a, b) => a.s - b.s); line.stops = line.stops.filter((s) => s.names.uk || s.names.ru);
    out.trams.push(line);
  }
  // single track: rail edges some line uses both ways
  const both = new Set<number>(); const uses = new Map<number, number>();
  const rm = out.trams.map((l) => { const m = matchAll(l.pts); for (const u of m) { const v = u.d > 0 ? 1 : 2; uses.set(u.i, (uses.get(u.i) ?? 0) | v); } return m; });
  function matchAll(p: number[]) { const o: { i: number; d: number; s: number; e: number }[] = []; let s = 0; for (let k = 2; k < p.length; k += 2) { const l = Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]); const h = seg.get(q(p[k - 2], p[k - 1]) + '|' + q(p[k], p[k + 1])); if (h) { const t = o[o.length - 1]; if (t && t.i === h[0] && t.d === h[1] && s - t.e < 1) t.e = s + l; else o.push({ i: h[0], d: h[1], s, e: s + l }); } s += l; } return o; }
  for (const [i, v] of uses) if (v === 3) both.add(i);
  // merge adjacent both-way edges into blocks (union by shared node)
  const nodeBlock = new Map<number, number>(), blk = new Map<number, number>(); let nb = 0;
  for (const i of both) { if (blk.has(i)) continue; const id = nb++; const st = [i]; while (st.length) { const e = st.pop()!; if (blk.has(e)) continue; blk.set(e, id); for (const n of [tr[e].a, tr[e].b]) { if (nodeBlock.has(n)) continue; const near = (rails.at.get(n) ?? []); if (near.length > 2) { nodeBlock.set(n, id); } for (const j of near) if (both.has(j) && !blk.has(j) && near.length <= 2) st.push(j); } } }
  out.trams.forEach((l, li) => { for (const u of rm[li]) { const b = blk.get(u.i); if (b === undefined) continue; const t = l.single[l.single.length - 1]; if (t && t[2] === b && u.s - t[1] < 3) t[1] = u.e; else l.single.push([u.s, u.e, b]); } });

  // ───────────────────────────── buses, trolleybuses, marshrutkas → edge sequences
  const G = R.graph;
  for (const r of R.routes) {
    if (r.mode !== 'tram' && !(r.continuous && r.stops.length > 1)) continue; // unusable in OSM
    if (r.mode === 'tram' || r.pts.length < 6 || r.length < 3000 || r.ref === 'N3277' || r.ref === '748' || r.ref === '232а' || r.ref === '232a') continue;
    const seq: number[] = []; const L = plen(r.pts); let miss = 0; const p = r.pts; let k = 2, s = 0, acc = 0;
    const step = 4;
    for (let d = 2; d < L; d += step) {
      while (k < p.length - 2 && acc + Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]) < d) { acc += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]); k += 2; }
      const sl = Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]) || 1, t = (d - acc) / sl, x = p[k - 2] + (p[k] - p[k - 2]) * t, z = p[k - 1] + (p[k + 1] - p[k - 1]) * t, tx = (p[k] - p[k - 2]) / sl, tz = (p[k + 1] - p[k - 1]) / sl; s = d;
      let be = 0, bd = 2.2; const last = seq[seq.length - 1];
      for (const i of G.edgesIn(x, z, 3)) { const e = G.edge(i); if (e.cls === 'pedestrian' || e.cls === 'track') continue; const h = project(e.pts, x, z), c = h.tx * tx + h.tz * tz; if (Math.abs(c) < 0.8) continue; const dir = c > 0 ? 1 : -1; if ((dir > 0 ? e.lanesF : e.lanesB) === 0) continue; const v = dir * (i + 1), sc = h.d - (v === last ? 0.3 : 0); if (sc < bd) { bd = sc; be = v; } }
      if (!be) { miss++; continue; } if (be !== last) { if (seq.length > 1 && seq[seq.length - 2] === be) continue; seq.push(be); }
    }
    void s;
    // stitch: consecutive edges must share a node, otherwise ask the router
    const full: number[] = []; let broken = 0;
    for (const v of seq) {
      if (full.length) { const u = full[full.length - 1], eu = G.edge(Math.abs(u) - 1), ev = G.edge(Math.abs(v) - 1), n0 = u > 0 ? eu.b : eu.a, n1 = v > 0 ? ev.a : ev.b;
        if (n0 !== n1) { const to = G.sample(ev.id, v > 0 ? ev.length * 0.5 : ev.length * 0.5), fr = G.sample(eu.id, u > 0 ? eu.length * 0.99 : eu.length * 0.01); const w = G.route(fr, to); if (w && w.length < 900 && w.edges[0]?.edge === eu.id) { for (const h of w.edges.slice(1, -1)) full.push(h.dir * (h.edge + 1)); const last = w.edges[w.edges.length - 1]; if (last.dir * (last.edge + 1) !== v) { broken++; continue; } } else { broken++; continue; } } }
      full.push(v);
    }
    if (full.length < 12) continue;
    // keep the longest connected run
    let best: [number, number] = [0, 0], a0 = 0; for (let i = 1; i <= full.length; i++) { const ok = i < full.length && (() => { const u = full[i - 1], v = full[i], eu = G.edge(Math.abs(u) - 1), ev = G.edge(Math.abs(v) - 1); return (u > 0 ? eu.b : eu.a) === (v > 0 ? ev.a : ev.b) && Math.abs(u) !== Math.abs(v); })(); if (!ok) { if (i - a0 > best[1] - best[0]) best = [a0, i]; a0 = i; } }
    const run = full.slice(best[0], best[1]); if (run.length < 40) continue;
    const line: RoadLine = { ref: r.ref, mode: r.mode as 'bus', dest: dest(r.to ?? r.names.uk?.split(/ [-—] |=>/).pop()), from: dest(r.from ?? r.names.uk?.replace(/^[^:]*:\s*/, '').split(/ [-—] |=>/)[0]), edges: run, stops: [] };
    const near = r.stops.length > 3 ? r.stops : R.routes.filter((o) => o.mode !== 'tram' && o !== r).flatMap((o) => o.stops);
    let cum = 0; const seen: { c: number; id: number }[] = [];
    run.forEach((v, i) => { const e = G.edge(Math.abs(v) - 1); const pp = v > 0 ? e.pts : rev(e.pts), L = e.length; const [x0, z0, x1, z1] = [Math.min(e.pts[0], e.pts[e.pts.length - 2]) - 30, Math.min(e.pts[1], e.pts[e.pts.length - 1]) - 30, Math.max(e.pts[0], e.pts[e.pts.length - 2]) + 30, Math.max(e.pts[1], e.pts[e.pts.length - 1]) + 30];
      for (const st of near) { if (st.x < x0 || st.x > x1 || st.z < z0 || st.z > z1) continue; const h = project(pp, st.px, st.pz); if (h.d > e.width / 2 + 7 || h.s < 0.5 || h.s > L - 0.5) continue; const right = (st.px - st.x) * -h.tz + (st.pz - st.z) * h.tx; const side = h.d < 1 ? 1 : right; if (side < -0.5) continue; if (near !== r.stops && side <= 0) continue; const c = cum + h.s; if (seen.some((o) => Math.abs(o.c - c) < 120 || (o.id === st.osmId && Math.abs(o.c - c) < 400))) continue; seen.push({ c, id: st.osmId }); line.stops.push({ i, s: h.s, names: { uk: cleanName(st.names?.uk), ru: cleanName(st.names?.ru), en: st.names?.en }, px: st.px, pz: st.pz }); }
      cum += L; });
    line.stops.sort((a, b) => a.i - b.i || a.s - b.s); (line as any)._dbg = { miss, broken }; out.road.push(line);
  }

  // ───────────────────────────── railway
  const rr = new Rails(tr, (t) => t.kind === 'rail');
  const nodeXZ = (n: number) => { const t = tr[rr.at.get(n)![0]]; return t.a === n ? [t.pts[0], t.pts[1]] : [t.pts[t.pts.length - 2], t.pts[t.pts.length - 1]]; };
  const heads: number[] = [], far: number[] = [];
  for (const [n, l] of rr.at) { if (l.length !== 1) continue; const [x, z] = nodeXZ(n), t = tr[l[0]]; if (Math.abs(x) < 80 && z > 2270 && z < 2330) heads.push(n); else if (!t.service && Math.hypot(x, z - 2400) > 14000) far.push(n); }
  { const seenN = new Set<string>(); for (let i = far.length - 1; i >= 0; i--) { const [x, z] = nodeXZ(far[i]), k = Math.round(x / 400) + ',' + Math.round(z / 400); if (seenN.has(k)) far.splice(i, 1); else seenN.add(k); } }
  heads.sort((a, b) => nodeXZ(a)[0] - nodeXZ(b)[0]);
  const RC = (t: TrackEdge) => t.length * (t.service === 'yard' ? 3 : t.service ? 2 : 1) * (t.electrified ? 1 : 1.5);
  const names = (x: number, z: number): Names => (z < -20000 && x < -5000 ? T('Київ-Пасажирський', 'Киев-Пассажирский', 'Kyiv') : z < -20000 ? T('Вознесенськ', 'Вознесенск', 'Voznesensk') : x < -13000 && z < 0 ? T('Подільськ', 'Подольск', 'Podilsk') : T('Білгород-Дністровський', 'Белгород-Днестровский', 'Bilhorod-Dnistrovskyi'));
  heads.forEach((h, hi) => { for (const f of far) { const e = rr.at.get(h)![0], d = tr[e].a === h ? 1 : -1, fe = rr.at.get(f)![0], fd = tr[fe].b === f ? 1 : -1; const p = rr.path([[e, d]], (i, dd) => i === fe && dd === fd, RC); if (!p) continue; const P = clean(rr.pts(p)), [x, z] = nodeXZ(f); out.rail.push({ id: `${hi}>${f}`, dest: names(x, z), platform: hi + 1, electrified: tr[fe].electrified, pts: round(P), length: plen(P) }); } });
  // port shunting: the longest smooth runs that start at a buffer stop in the harbour
  const cand: { pts: number[]; length: number }[] = [];
  for (const [n, l] of rr.at) { if (l.length !== 1) continue; const [x, z] = nodeXZ(n); if (x < -400 || x > 3200 || z > -300 || z < -4200) continue; const e = l[0], d = tr[e].a === n ? 1 : -1; const run: [number, number][] = [[e, d]]; let len = tr[e].length; const seen = new Set([e]); while (len < 900) { const [i, dd] = run[run.length - 1]; const h = rr.h(i, dd, 1); const nx = rr.next(i, dd).filter(([j]) => !seen.has(j)).sort((a, b) => Math.abs(wrap(rr.h(a[0], a[1], 0) - h)) - Math.abs(wrap(rr.h(b[0], b[1], 0) - h)))[0]; if (!nx) break; seen.add(nx[0]); run.push(nx); len += tr[nx[0]].length; } if (len > 380) cand.push({ pts: round(clean(rr.pts(run))), length: len }); }
  cand.sort((a, b) => b.length - a.length);
  for (const c of cand) { if (out.shunt.length >= 5) break; const mx = c.pts[c.pts.length >> 1 & ~1], mz = c.pts[(c.pts.length >> 1 & ~1) + 1]; if (out.shunt.every((o) => { const h = project(o.pts, mx, mz); return h.d > 25; })) out.shunt.push(c); }

  // ───────────────────────────── zebra crossings
  /** 734 mapped crossings name no road: take every carriageway whose centre line the walkers cut or reach (halves end on it) */
  const overRoads = (m: ArrayLike<number>, id: number) => {
    const n = m.length, ax = m[0], az = m[1], L = Math.hypot(m[n - 2] - ax, m[n - 1] - az); if (L < 1) return; const ux = (m[n - 2] - ax) / L, uz = (m[n - 1] - az) / L, mx = ax + ux * L / 2, mz = az + uz * L / 2;
    for (const j of G.edgesIn(mx, mz, L / 2 + 4)) { const e = G.edge(j); if (e.cls === 'service' || e.cls === 'track' || e.cls === 'pedestrian' || e.layer !== 0) continue; const p = e.pts; let s = 0;
      for (let k = 2; k < p.length; k += 2) { const dx = p[k] - p[k - 2], dz = p[k + 1] - p[k - 1], l = Math.hypot(dx, dz); if (l < 1e-6) continue; const D = ux * dz - uz * dx; if (Math.abs(D) / l > 0.5) { const t = ((p[k - 2] - ax) * dz - (p[k - 1] - az) * dx) / D, u = ((p[k - 2] - ax) * uz - (p[k - 1] - az) * ux) / D; if (t > -1.5 && t < L + 1.5 && u >= 0 && u <= 1) { out.cross.push(j, Math.round((s + u * l) * 10) / 10, id); break; } } s += l; } }
  };
  for (let i = 0; i < R.walk.edgeCount; i++) { const w = R.walk.edge(i); if (w.kind !== 'crossing') continue; if (w.road < 0) { overRoads(w.pts, i); continue; } const e = G.edge(w.road); if (e.cls === 'service' || e.cls === 'track') continue; const m = w.pts, k = m.length >> 1 & ~1; const x = m.length > 4 ? m[k] : (m[0] + m[m.length - 2]) / 2, z = m.length > 4 ? m[k + 1] : (m[1] + m[m.length - 1]) / 2; const h = project(e.pts, x, z); if (h.d < e.width) out.cross.push(w.road, Math.round(h.s * 10) / 10, i); }
  return out;
}
