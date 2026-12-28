// Builds graph.json + graph.bin, passages.json, bridges.json from the network model.
import fs from 'node:fs';
import path from 'node:path';
import KDBush from 'kdbush';
import { zlibSync } from 'fflate';
import { loadOsm, names } from '../../lib/osm.ts';
import { lonToX, latToZ } from '../../../src/shared/coords.ts';
import { polylineLength, distToSegSq } from '../../../src/shared/geom.ts';
import { ROAD_CLASSES, SURFACES, type Names } from '../../../src/systems/roads/api.ts';
import { WALK_KINDS, TRACK_KINDS, BEDS, offsetPolyline, type GraphHeader } from '../../../src/systems/roads/graph.ts';
import * as F from '../../../src/systems/roads/graph.ts';
import { profile, rev, type Net, type Way } from './net.ts';

export const OUT = path.resolve('public/data/roads');

export interface CarEdge { w: Way; a: number; b: number; pts: number[]; ys: number[] | null; len: number; i0: number; i1: number; trimA: number; trimB: number; attach: { s: number; osm: number; crossing: boolean; signal: boolean }[]; sf: number; sb: number; id: number }
export interface CarNode { osm: number; x: number; z: number; edges: number[]; sig: number }

export function buildGraph(net: Net, log = console.log) {
  const { ways } = net;
  const tagAt = new Map<number, Record<string, string>>();
  for (const n of net.nodes) tagAt.set(n.id, n.tags);
  const isSig = (n: number) => { const t = tagAt.get(n); return !!t && (t.highway === 'traffic_signals' || t.crossing === 'traffic_signals' && t.highway === 'crossing'); };
  const cars = ways.filter((w) => w.kind === 'car');
  const foots = ways.filter((w) => w.kind === 'foot' || w.kind === 'steps');
  const use = new Map<number, number>(), fuse = new Map<number, number>();
  for (const w of cars) w.nodes.forEach((n, i) => use.set(n, (use.get(n) ?? 0) + (i === 0 || i === w.nodes.length - 1 ? 1 : 1) + (i === 0 || i === w.nodes.length - 1 ? 0.5 : 0)));
  for (const w of foots) w.nodes.forEach((n) => fuse.set(n, (fuse.get(n) ?? 0) + 1));

  // ── car edges
  const nodes: CarNode[] = [], nid = new Map<number, number>(), edges: CarEdge[] = [];
  const nodeOf = (osm: number) => { let i = nid.get(osm); if (i === undefined) { i = nodes.length; nid.set(osm, i); const p = net.nodeXZ.get(osm)!; nodes.push({ osm, x: p[0], z: p[1], edges: [], sig: -1 }); } return i; };
  for (const w of cars) {
    let s = 0;
    for (let i = 1; i < w.nodes.length; i++) {
      const last = i === w.nodes.length - 1;
      if (!last && !(use.get(w.nodes[i])! >= 2) && tagAt.get(w.nodes[i])?.highway !== 'traffic_signals' && !w.nodes.slice(s, i).includes(w.nodes[i])) continue;
      const { pts, ys } = profile(net, w, s, i);
      const e: CarEdge = { w, a: nodeOf(w.nodes[s]), b: nodeOf(w.nodes[i]), pts, ys, len: polylineLength(pts), i0: s, i1: i, trimA: 0, trimB: 0, attach: [], sf: -1, sb: -1, id: edges.length };
      nodes[e.a].edges.push(e.id); if (e.b !== e.a) nodes[e.b].edges.push(e.id);
      let d = 0;
      for (let k = s + 1; k < i; k++) {
        d += Math.hypot(w.pts[k * 2] - w.pts[k * 2 - 2], w.pts[k * 2 + 1] - w.pts[k * 2 - 1]);
        const n = w.nodes[k], t = tagAt.get(n), cr = t?.highway === 'crossing' && t.crossing !== 'no';
        if (cr || fuse.has(n)) e.attach.push({ s: d, osm: n, crossing: !!cr, signal: isSig(n) });
      }
      edges.push(e); s = i;
    }
  }
  log(`car graph: ${nodes.length} nodes, ${edges.length} edges`);

  // ── trims
  const small = (w: Way) => w.cls === 'service' || w.cls === 'track' || w.cls === 'pedestrian';
  const outDir = (e: CarEdge, end: 'a' | 'b') => {
    const p = e.pts, n = p.length; let x = 0, z = 0, d = 0;
    if (end === 'a') for (let i = 2; i < n && d < 6; i += 2) { x = p[i] - p[0]; z = p[i + 1] - p[1]; d = Math.hypot(x, z); }
    else for (let i = n - 4; i >= 0 && d < 6; i -= 2) { x = p[i] - p[n - 2]; z = p[i + 1] - p[n - 1]; d = Math.hypot(x, z); }
    const l = Math.hypot(x, z) || 1; return [x / l, z / l];
  };
  const endsAt = (n: number) => {
    const o: { e: CarEdge; end: 'a' | 'b'; dx: number; dz: number; ang: number }[] = [];
    for (const id of nodes[n].edges) for (const end of ['a', 'b'] as const) if (edges[id][end] === n) { const [dx, dz] = outDir(edges[id], end); o.push({ e: edges[id], end, dx, dz, ang: Math.atan2(dz, dx) }); }
    return o.sort((p, q) => p.ang - q.ang);
  };
  // side margins (kerb openings) per edge: [aL, aR, bL, bR]
  const margins = edges.map(() => [0, 0, 0, 0]);
  for (let n = 0; n < nodes.length; n++) {
    const E = endsAt(n);
    for (const p of E) {
      let trim = 0;
      for (const q of E) {
        if (q === p) continue;
        const cos = p.dx * q.dx + p.dz * q.dz, crs = p.dx * q.dz - p.dz * q.dx, sin = Math.abs(crs);
        if (cos < -0.94) continue;
        const need = Math.min(16, (q.e.w.width / 2 + (p.e.w.width / 2) * Math.max(0, cos)) / Math.max(0.3, sin));
        const onRight = crs > 0; // clockwise seen from above (z down) = right of outward direction
        const k = p.end === 'a' ? (onRight ? 1 : 0) : (onRight ? 2 : 3); // outward from b: right side = left of a→b
        margins[p.e.id][k] = Math.max(margins[p.e.id][k], need + (small(q.e.w) ? 2 : 6));
        if (!small(q.e.w) || small(p.e.w)) trim = Math.max(trim, need);
      }
      if (trim) trim += small(p.e.w) ? 0.5 : 2.5;
      if (p.end === 'a') p.e.trimA = trim; else p.e.trimB = trim;
    }
  }

  // ── signal junctions
  const sigNodes = nodes.map((_, i) => i).filter((i) => tagAt.get(nodes[i].osm)?.highway === 'traffic_signals' || (isSig(nodes[i].osm)));
  const mids: { x: number; z: number; e: CarEdge; s: number }[] = [];
  for (const e of edges) for (const a of e.attach) if (a.signal) { const p = net.nodeXZ.get(a.osm)!; mids.push({ x: p[0], z: p[1], e, s: a.s }); }
  const pool = [...sigNodes.map((i) => ({ x: nodes[i].x, z: nodes[i].z, n: i })), ...mids.map((m) => ({ x: m.x, z: m.z, n: -1 }))];
  const cl = new Array(pool.length).fill(-1); const junctions: { id: number; x: number; z: number; r: number; nodes: number[] }[] = [];
  for (let i = 0; i < pool.length; i++) {
    if (cl[i] >= 0) continue;
    const id = junctions.length; let cx = pool[i].x, cz = pool[i].z; const mem = [i]; cl[i] = id;
    for (let grown = true; grown;) { grown = false; for (let j = 0; j < pool.length; j++) if (cl[j] < 0 && Math.hypot(pool[j].x - cx, pool[j].z - cz) < 34) { cl[j] = id; mem.push(j); cx = mem.reduce((s, k) => s + pool[k].x, 0) / mem.length; cz = mem.reduce((s, k) => s + pool[k].z, 0) / mem.length; grown = true; } }
    junctions.push({ id, x: +cx.toFixed(1), z: +cz.toFixed(1), r: +Math.max(8, ...mem.map((k) => Math.hypot(pool[k].x - cx, pool[k].z - cz) + 6)).toFixed(1), nodes: mem.map((k) => pool[k].n).filter((n) => n >= 0) });
    for (const k of mem) if (pool[k].n >= 0) nodes[pool[k].n].sig = id;
  }
  const principal = junctions.map((j) => {
    let best = 99, ang = 0;
    for (const n of j.nodes) for (const p of endsAt(n)) { const r = ROAD_CLASSES.indexOf(p.e.w.cls as any); if (r < best) { best = r; ang = p.ang; } }
    return ang;
  });
  for (const e of edges) for (const dir of [1, -1]) {
    const nEnd = dir > 0 ? e.b : e.a, sig = nodes[nEnd].sig;
    if (sig < 0 || (dir > 0 ? e.w.lanesF : e.w.lanesB) === 0 || small(e.w) && e.w.cls !== 'service') continue;
    const J = junctions[sig]; const [dx, dz] = outDir(e, dir > 0 ? 'b' : 'a');
    const N = nodes[nEnd];
    const far = Math.hypot(N.x - J.x, N.z - J.z);
    if (far > 4 && -(dx * (J.x - N.x) + dz * (J.z - N.z)) < 0) continue; // leaving the junction
    const st = nodes[dir > 0 ? e.a : e.b]; if (J.nodes.length > 1 && Math.hypot(st.x - J.x, st.z - J.z) < far) continue;
    let d = Math.abs(((Math.atan2(dz, dx) - principal[sig]) % Math.PI + Math.PI) % Math.PI); d = Math.min(d, Math.PI - d);
    const v = sig * 2 + (d < Math.PI / 4 ? 0 : 1);
    if (dir > 0) e.sf = v; else e.sb = v;
  }
  log(`signal junctions: ${junctions.length}`);

  // ── kerb spans
  const stops = net.nodes.filter((n) => n.tags.highway === 'bus_stop' || n.tags.public_transport === 'platform');
  const stopKd = new KDBush(stops.length); for (const s of stops) stopKd.add(s.x, s.z); stopKd.finish();
  const spans: number[] = [], spanp: number[] = [0];
  for (const e of edges) for (const side of [0, 1]) {
    const m = margins[e.id]; let a = m[side], b = e.len - m[2 + side];
    const blocks: [number, number][] = [];
    for (const t of e.attach) blocks.push([t.s - (t.crossing ? 6 : 3), t.s + (t.crossing ? 5 : 3)]);
    if (!small(e.w) && b > a) {
      const mx = (e.pts[0] + e.pts[e.pts.length - 2]) / 2, mz = (e.pts[1] + e.pts[e.pts.length - 1]) / 2;
      for (const k of stopKd.within(mx, mz, e.len / 2 + 25)) {
        const q = stops[k]; let s = 0, bd = 14, bs = -1, right = false;
        for (let i = 0; i + 3 < e.pts.length; i += 2) { const r = distToSegSq(q.x, q.z, e.pts[i], e.pts[i + 1], e.pts[i + 2], e.pts[i + 3]); const l = Math.hypot(e.pts[i + 2] - e.pts[i], e.pts[i + 3] - e.pts[i + 1]); if (Math.sqrt(r.d2) < bd) { bd = Math.sqrt(r.d2); bs = s + l * r.t; right = (q.x - e.pts[i]) * -(e.pts[i + 3] - e.pts[i + 1]) + (q.z - e.pts[i + 1]) * (e.pts[i + 2] - e.pts[i]) >= 0; } s += l; }
        if (bs >= 0 && right === (side === 1)) blocks.push([bs - 14, bs + 14]);
      }
    }
    blocks.sort((p, q) => p[0] - q[0]);
    for (const [x, y] of blocks) { if (x - a > 2.5) spans.push(a, Math.min(x, b)); a = Math.max(a, y); if (a >= b) break; }
    if (b - a > 2.5) spans.push(a, b);
    spanp.push(spans.length);
  }

  // ── walking network
  type WN = { x: number; z: number }; const wn: WN[] = []; const wkey = new Map<string, number>();
  type WE = { a: number; b: number; k: number; w: number; pts: number[]; ys: number[] | null; r: number; j: number }; const we: WE[] = [];
  const addN = (x: number, z: number, key?: string) => { if (key) { const o = wkey.get(key); if (o !== undefined) return o; } wn.push({ x, z }); if (key) wkey.set(key, wn.length - 1); return wn.length - 1; };
  const K = (k: string) => WALK_KINDS.indexOf(k as any);
  const addE = (a: number, b: number, kind: string, w: number, pts: number[] | null = null, ys: number[] | null = null, r = -1, j = -1) => { if (a === b) return; we.push({ a, b, k: K(kind), w, pts: pts ?? [wn[a].x, wn[a].z, wn[b].x, wn[b].z], ys, r, j }); };
  const osmN = (n: number) => { const p = net.nodeXZ.get(n)!; return addN(p[0], p[1], 'o' + n); };
  for (const w of foots) {
    let s = 0;
    for (let i = 1; i < w.nodes.length; i++) {
      if (i < w.nodes.length - 1 && fuse.get(w.nodes[i])! < 2 && !use.has(w.nodes[i])) continue;
      const { pts, ys } = profile(net, w, s, i);
      addE(osmN(w.nodes[s]), osmN(w.nodes[i]), w.kind === 'steps' ? 'steps' : w.cls === 'crossing' ? 'crossing' : w.cls === 'sidewalk' ? 'sidewalk' : 'footway', w.width, pts, ys);
      s = i;
    }
  }
  const sideEnds = edges.map(() => ({ aL: -1, aR: -1, bL: -1, bR: -1, street: false }));
  const sub = (p: number[], ys: number[] | null, s0: number, s1: number) => {
    const o: number[] = [], oy: number[] = []; let d = 0;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) || 1e-6;
      const at = (t: number) => { o.push(p[i] + (p[i + 2] - p[i]) * t, p[i + 1] + (p[i + 3] - p[i + 1]) * t); if (ys) oy.push(ys[i / 2] + (ys[i / 2 + 1] - ys[i / 2]) * t); };
      if (!o.length && s0 <= d + l) at(Math.max(0, (s0 - d) / l));
      if (o.length) { if (s1 <= d + l) { at(Math.min(1, (s1 - d) / l)); return { pts: o, ys: ys ? oy : null }; } at(1); }
      d += l;
    }
    if (o.length < 4) { const n = p.length; return { pts: [p[n - 4], p[n - 3], p[n - 2], p[n - 1]], ys: null }; }
    return { pts: o, ys: ys ? oy : null };
  };
  for (const e of edges) {
    const w = e.w, S = sideEnds[e.id];
    if (w.tunnel) continue;
    if (w.walkL > 0 || w.walkR > 0) {
      const s0 = Math.min(e.trimA + 1, e.len * 0.45), s1 = e.len - Math.min(e.trimB + 1, e.len * 0.45);
      const cuts = e.attach.filter((t) => t.s > s0 + 0.5 && t.s < s1 - 0.5);
      const ids: Record<string, number[]> = { L: [], R: [] };
      for (const side of ['L', 'R'] as const) {
        const ww = side === 'L' ? w.walkL : w.walkR; if (!ww) continue;
        const off = (w.width / 2 + Math.min(ww / 2, 2.6) + (ww > 5 ? 0.6 : 0)) * (side === 'R' ? 1 : -1);
        const list = [s0, ...cuts.map((c) => c.s), s1]; let prev = -1;
        for (let i = 0; i < list.length; i++) {
          const q = i === 0 ? sub(e.pts, null, s0, Math.min(e.len, s0 + 0.5)) : null;
          const seg = i > 0 ? sub(e.pts, e.ys, list[i - 1], list[i]) : null;
          const op = seg ? offsetPolyline(seg.pts, off) : offsetPolyline(q!.pts, off);
          const n = seg ? addN(op[op.length - 2], op[op.length - 1]) : addN(op[0], op[1]);
          if (seg) { op[0] = wn[prev].x; op[1] = wn[prev].z; addE(prev, n, 'sidewalk', Math.min(ww, 5), op, seg.ys, e.id); }
          ids[side].push(n); prev = n;
        }
        if (side === 'L') { S.aL = ids.L[0]; S.bL = prev; } else { S.aR = ids.R[0]; S.bR = prev; }
      }
      cuts.forEach((c, i) => {
        const N = osmN(c.osm); const j = c.signal ? nearestJ(junctions, wn[N].x, wn[N].z) : -1;
        for (const side of ['L', 'R']) if (ids[side].length) addE(ids[side][i + 1], N, 'crossing', 3.5, null, null, e.id, j);
      });
    } else {
      S.street = true;
      const cuts = e.attach; let ps = 0, pn = osmN(nodes[e.a].osm);
      for (const c of [...cuts, { s: e.len, osm: nodes[e.b].osm }]) { const n = osmN(c.osm); const g = sub(e.pts, e.ys, ps, c.s); addE(pn, n, w.cls === 'pedestrian' ? 'plaza' : 'street', w.width, g.pts, g.ys, e.id); ps = c.s; pn = n; }
    }
  }
  for (let n = 0; n < nodes.length; n++) {
    const E = endsAt(n).filter((p) => !p.e.w.tunnel); if (!E.length) continue;
    // looking outward from the node: right side / left side endpoint
    const R = (p: (typeof E)[0]) => { const S = sideEnds[p.e.id]; return p.end === 'a' ? S.aR : S.bL; };
    const L = (p: (typeof E)[0]) => { const S = sideEnds[p.e.id]; return p.end === 'a' ? S.aL : S.bR; };
    const street = (p: (typeof E)[0]) => sideEnds[p.e.id].street;
    const hasStreet = E.some(street) || fuse.has(nodes[n].osm);
    const C = hasStreet ? osmN(nodes[n].osm) : -1;
    const cross = tagAt.get(nodes[n].osm)?.highway === 'crossing';
    E.forEach((p, i) => {
      const q = E[(i + 1) % E.length]; // next clockwise (z down → increasing atan2 = clockwise)
      if (E.length === 1) { if (!street(p) && R(p) >= 0 && L(p) >= 0) addE(R(p), L(p), 'corner', 2, null, null, p.e.id); if (C >= 0 && !street(p)) { if (R(p) >= 0) addE(R(p), C, 'corner', 2); if (L(p) >= 0) addE(L(p), C, 'corner', 2); } return; }
      if (!street(p) && !street(q) && R(p) >= 0 && L(q) >= 0) addE(R(p), L(q), 'corner', 2.5);
      if (C >= 0) {
        if (!street(p) && R(p) >= 0 && (street(q) || L(q) < 0 || fuse.has(nodes[n].osm))) addE(R(p), C, 'corner', 2);
        if (!street(q) && L(q) >= 0 && street(p)) addE(L(q), C, 'corner', 2);
      }
      if (E.length >= 3 && !street(p) && R(p) >= 0 && L(p) >= 0 && !small(p.e.w)) {
        const s0 = p.end === 'a' ? 0 : p.e.len, near = p.e.attach.some((t) => t.crossing && Math.abs(t.s - s0) < 34);
        if (!near) addE(R(p), L(p), 'crossing', 3, null, null, p.e.id, nodes[n].sig);
      }
    });
    if (cross && E.length === 2 && C < 0) { const p = E[0]; if (R(p) >= 0 && L(p) >= 0) addE(R(p), L(p), 'crossing', 3.5, null, null, p.e.id, nodes[n].sig); }
  }
  log(`walk graph: ${wn.length} nodes, ${we.length} edges`);

  // ── tracks
  const tracks = ways.filter((w) => w.kind === 'rail'); const tuse = new Map<number, number>();
  for (const w of tracks) w.nodes.forEach((n) => tuse.set(n, (tuse.get(n) ?? 0) + 1));
  const tnid = new Map<number, number>(); const tn = (o: number) => tnid.get(o) ?? (tnid.set(o, tnid.size), tnid.size - 1);
  const te: { w: Way; a: number; b: number; pts: number[]; ys: number[] | null }[] = [];
  for (const w of tracks) { let s = 0; for (let i = 1; i < w.nodes.length; i++) { if (i < w.nodes.length - 1 && tuse.get(w.nodes[i])! < 2) continue; const p = profile(net, w, s, i); te.push({ w, a: tn(w.nodes[s]), b: tn(w.nodes[i]), ...p }); s = i; } }

  // ── routes
  const wayById = new Map<number, Way>(); for (const w of ways) if (w.kind !== 'steps') wayById.set(w.id, w);
  const ptag = new Map(net.nodes.map((n) => [n.id, n]));
  const routes: any[] = []; const rg: number[] = [];
  // raw-node network used to bridge gaps in the relations
  const nets = new Map<string, Map<number, [number, number][]>>();
  const netFor = (tram: boolean) => { const k = tram ? 't' : 'c'; let m = nets.get(k); if (m) return m; nets.set(k, (m = new Map())); const add = (a: number, b: number, l: number) => { let v = m!.get(a); if (!v) m!.set(a, (v = [])); v.push([b, l]); }; for (const w of ways) if (tram ? w.cls === 'tram' : w.kind === 'car' && w.cls !== 'track') { const f = w.cls === 'service' ? 1.6 : 1; for (let i = 0; i + 1 < w.nodes.length; i++) { const l = Math.hypot(w.pts[i * 2 + 2] - w.pts[i * 2], w.pts[i * 2 + 3] - w.pts[i * 2 + 1]) * f; add(w.nodes[i], w.nodes[i + 1], l); if (tram || !w.oneway) add(w.nodes[i + 1], w.nodes[i], l); } } return m; };
  /** shortest way through the network between two raw nodes, null beyond `max` metres */
  const bridgeGap = (tram: boolean, from: number, to: Set<number>, max: number): number[] | null => {
    const m = netFor(tram), dist = new Map([[from, 0]]), prev = new Map<number, number>(), done = new Set<number>(), heap: [number, number][] = [[0, from]];
    while (heap.length) { let bi = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[bi][0]) bi = i; const [d, n] = heap[bi]; heap[bi] = heap[heap.length - 1]; heap.pop(); if (done.has(n)) continue; done.add(n); if (d > max) return null; if (to.has(n)) { const o = [n]; let q = n; while (prev.has(q)) o.push((q = prev.get(q)!)); return o.reverse(); } for (const [b, l] of m.get(n) ?? []) if (d + l < (dist.get(b) ?? Infinity)) { dist.set(b, d + l); prev.set(b, n); heap.push([d + l, b]); } }
    return null;
  };
  for (const r of loadOsm('routes')) {
    if (r.type !== 'relation' || r.tags?.type !== 'route' || !/^(tram|trolleybus|bus|share_taxi)$/.test(r.tags.route ?? '')) continue;
    const t = r.tags; const line: number[] = []; let tail = -1, gaps = 0, filled = 0; const nodesSeq: number[] = [];
    const ws = r.members.filter((m) => m.type === 'way' && !/platform|stop/.test(m.role)).map((m) => wayById.get(m.ref)).filter((w): w is Way => !!w);
    ws.forEach((w, i) => {
      let N = w.nodes, P = w.pts;
      // members listed out of order: if one of the next few continues from here, this one is a stray
      if (tail >= 0 && !N.includes(tail)) for (let j = i + 1; j < Math.min(ws.length, i + 7); j++) if (ws[j].nodes[0] === tail || ws[j].nodes[ws[j].nodes.length - 1] === tail) return;
      const next = ws[i + 1];
      const flip = () => { N = N.slice().reverse(); P = rev(P); };
      if (N[0] === N[N.length - 1] && tail >= 0) { // roundabout: rotate + cut
        const a = N.indexOf(tail); if (a > 0) { const n2 = N.slice(0, -1), p2 = P.slice(0, -2); N = [...n2.slice(a), ...n2.slice(0, a), n2[a]]; P = [...p2.slice(a * 2), ...p2.slice(0, a * 2), p2[a * 2], p2[a * 2 + 1]]; }
        if (next) { const b = N.findIndex((n, k) => k > 0 && next.nodes.includes(n)); if (b > 0) { N = N.slice(0, b + 1); P = P.slice(0, b * 2 + 2); } }
      } else if (tail >= 0) {
        if (N[N.length - 1] === tail) flip();
        else if (N[0] !== tail) {
          const k = N.indexOf(tail);
          if (k > 0) { // joins mid-way
            const fwd = next && next.nodes.some((n) => N.indexOf(n) > k); if (fwd || w.oneway) { N = N.slice(k); P = P.slice(k * 2); } else { N = N.slice(0, k + 1); P = P.slice(0, k * 2 + 2); flip(); }
          } else {
            const x = line[line.length - 2], z = line[line.length - 1];
            const dd = Math.min(Math.hypot(P[0] - x, P[1] - z), Math.hypot(P[P.length - 2] - x, P[P.length - 1] - z));
            const via = bridgeGap(t.route === 'tram', tail, new Set(w.oneway && t.route !== 'tram' ? [N[0]] : [N[0], N[N.length - 1]]), dd * 2.2 + 250);
            if (via) { for (const id of via) { const q = net.nodeXZ.get(id)!; line.push(q[0], q[1]); } filled++; if (via[via.length - 1] !== N[0]) flip(); } else {
            if (!w.oneway && Math.hypot(P[P.length - 2] - x, P[P.length - 1] - z) < Math.hypot(P[0] - x, P[1] - z)) flip();
            if (Math.hypot(P[0] - x, P[1] - z) > 3) gaps++;
            }
          }
        }
      } else if (next && !next.nodes.includes(N[N.length - 1]) && next.nodes.includes(N[0])) flip();
      for (let k = 0; k < N.length; k++) { if (line.length && Math.hypot(P[k * 2] - line[line.length - 2], P[k * 2 + 1] - line[line.length - 1]) < 0.05) continue; line.push(P[k * 2], P[k * 2 + 1]); }
      tail = N[N.length - 1];
    });
    if (line.length < 4) continue;
    const L = polylineLength(line);
    const project1 = (x: number, z: number, from: number) => { let s = 0, best = 1e9, bs = 0; for (let i = 0; i + 3 < line.length; i += 2) { const l = Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]); if (s + l >= from) { const q = distToSegSq(x, z, line[i], line[i + 1], line[i + 2], line[i + 3]); const pen = q.d2 + ((s + l * q.t - from) * 0.004) ** 2; if (pen < best && s + l * q.t >= from - 1) { best = pen; bs = s + l * q.t; } } s += l; } return { s: bs, d: Math.sqrt(best) }; };
    const at = (s: number) => { for (let i = 0; i + 3 < line.length; i += 2) { const dx = line[i + 2] - line[i], dz = line[i + 3] - line[i + 1], l = Math.hypot(dx, dz) || 1e-6; if (s <= l || i + 5 >= line.length) { const q = Math.min(1, s / l); return [line[i] + dx * q, line[i + 1] + dz * q, dx / l, dz / l]; } s -= l; } return [0, 0, 1, 0]; };
    const mem = r.members.filter((m) => m.type === 'node');
    let st = mem.filter((m) => /^stop/.test(m.role)); const pf = mem.filter((m) => /^platform/.test(m.role)).map((m) => ptag.get(m.ref)).filter((n) => !!n) as any[];
    if (st.length < 2) st = mem.filter((m) => /^platform/.test(m.role) || !m.role);
    const out: any[] = []; let from = 0;
    for (const m of st) {
      const n = ptag.get(m.ref); const p = n ? [n.x, n.z] : m.lat ? [lonToX(m.lon!), latToZ(m.lat)] : net.nodeXZ.get(m.ref); if (!p) continue;
      const q = project1(p[0], p[1], from); if (q.d > 60) continue; from = q.s;
      const c = at(q.s); let nm = names(n?.tags);
      let best: any = null, bd = 45; for (const f of [...pf]) { const d = Math.hypot(f.x - c[0], f.z - c[1]); if (d < bd) { bd = d; best = f; } }
      if (!best) for (const k of stopKd.within(c[0], c[1], 40)) { const f = stops[k]; if ((f.x - c[0]) * -c[3] + (f.z - c[1]) * c[2] < 0) continue; const d = Math.hypot(f.x - c[0], f.z - c[1]); if (d < bd) { bd = d; best = f; } }
      if (!nm.uk && best) nm = names(best.tags);
      const off = r.tags.route === 'tram' ? 2.6 : 6;
      out.push({ s: +q.s.toFixed(1), x: +c[0].toFixed(2), z: +c[1].toFixed(2), px: +(best ? best.x : c[0] - c[3] * off).toFixed(2), pz: +(best ? best.z : c[1] + c[2] * off).toFixed(2), names: nm, osmId: m.ref });
    }
    let inferred = false;
    if (out.length < 2) { // the relation lists no stops: use the mapped ones on the right-hand kerb
      inferred = true; out.length = 0; const c1: { s: number; f: any; c: number[] }[] = []; const near = new Set<number>();
      for (let s = 0; s < L; s += 25) { const p = at(s); for (const k of stopKd.within(p[0], p[1], 24)) near.add(k); }
      for (const k of near) { const f = stops[k]; let s = 0; for (let i = 0; i + 3 < line.length; i += 2) { const dx = line[i + 2] - line[i], dz = line[i + 3] - line[i + 1], l = Math.hypot(dx, dz) || 1e-6; const q = distToSegSq(f.x, f.z, line[i], line[i + 1], line[i + 2], line[i + 3]); const side = (f.x - line[i]) * -dz + (f.z - line[i + 1]) * dx; if (q.d2 < 16 * 16 && side >= -l) c1.push({ s: s + l * q.t, f, c: at(s + l * q.t) }); s += l; } }
      c1.sort((a, b) => a.s - b.s); let last = -1e9; for (const { s, f, c } of c1) { if (s - last < 120) continue; last = s; out.push({ s: +s.toFixed(1), x: +c[0].toFixed(2), z: +c[1].toFixed(2), px: +f.x.toFixed(2), pz: +f.z.toFixed(2), names: names(f.tags), osmId: f.id ?? 0 }); }
    }
    const p0 = rg.length / 2; for (const v of line) rg.push(v);
    routes.push({ id: r.id, mode: t.route === 'share_taxi' ? 'bus' : t.route, ref: t.ref ?? '', names: names(t), from: t.from, to: t.to, colour: t.colour, continuous: gaps === 0, ...(filled ? { filledGaps: filled } : {}), ...(inferred ? { stopsInferred: true } : {}), length: +L.toFixed(1), stops: out, p0, p1: rg.length / 2 });
  }
  log(`routes: ${routes.length} (${routes.filter((r) => r.mode === 'tram').length} tram), discontinuous: ${routes.filter((r) => !r.continuous).map((r) => r.mode + r.ref).join(' ')} | gap-filled: ${routes.filter((r) => r.filledGaps).map((r) => r.mode + r.ref + 'x' + r.filledGaps).join(' ')} | inferred stops: ${routes.filter((r) => r.stopsInferred).map((r) => r.mode + r.ref + ':' + r.stops.length).join(' ')}`);

  if (process.argv.includes('--shard')) return { nodes, edges, junctions };
  // ── write
  const NM: (Names | null)[] = [null], nmap = new Map<string, number>();
  const nameId = (n: Names | null) => { if (!n) return 0; const k = JSON.stringify(n); let i = nmap.get(k); if (i === undefined) { i = NM.length; NM.push(n); nmap.set(k, i); } return i; };
  const A: Record<string, [string, number[]]> = {};
  const put = (name: string, type: string, v: number[]) => { A[name] = [type, v]; };
  const poly = (pre: string, list: { pts: number[]; ys: number[] | null }[], gn: string, pn: string, yn: string, yon: string) => {
    const g: number[] = [], p: number[] = [0], y: number[] = [], yo: number[] = [];
    for (const l of list) { for (const v of l.pts) g.push(v); p.push(g.length / 2); if (l.ys) { yo.push(y.length); for (const v of l.ys) y.push(v); } else yo.push(-1); }
    put(gn, 'f32', g); put(pn, 'u32', p); put(yn, 'f32', y); put(yon, 'i32', yo);
  };
  put('nx', 'f32', nodes.map((n) => n.x)); put('nz', 'f32', nodes.map((n) => n.z)); put('nsig', 'i32', nodes.map((n) => n.sig));
  const col = (n: string, t: string, f: (e: CarEdge) => number) => put(n, t, edges.map(f));
  col('ea', 'u32', (e) => e.a); col('eb', 'u32', (e) => e.b); col('eid', 'u32', (e) => e.w.id); col('ec', 'u8', (e) => ROAD_CLASSES.indexOf(e.w.cls as any)); col('en', 'u16', (e) => nameId(e.w.names));
  col('ew', 'f32', (e) => e.w.width); col('elf', 'u8', (e) => e.w.lanesF); col('elb', 'u8', (e) => e.w.lanesB); col('es', 'u8', (e) => e.w.speed); col('esu', 'u8', (e) => SURFACES.indexOf(e.w.surface)); col('ely', 'i8', (e) => e.w.layer);
  col('ef', 'u16', (e) => { const w = e.w; return (w.oneway ? F.F_ONEWAY : 0) | (w.bridge ? F.F_BRIDGE : 0) | (w.tunnel ? F.F_TUNNEL : 0) | (w.passage ? F.F_PASSAGE : 0) | (w.tram ? F.F_TRAM : 0) | (w.trolley ? F.F_TROLLEY : 0) | (w.lit ? F.F_LIT : 0) | (w.restricted ? F.F_RESTRICTED : 0) | (w.parkL ? F.F_PARKL : 0) | (w.parkR ? F.F_PARKR : 0); });
  col('ewl', 'f32', (e) => e.w.walkL); col('ewr', 'f32', (e) => e.w.walkR); col('el', 'f32', (e) => e.len); col('eta', 'f32', (e) => e.trimA); col('etb', 'f32', (e) => e.trimB); col('esf', 'i32', (e) => e.sf); col('esb', 'i32', (e) => e.sb);
  poly('e', edges, 'eg', 'ep', 'ey', 'eyo'); put('spans', 'f32', spans); put('spanp', 'u32', spanp);
  put('wnx', 'f32', wn.map((n) => n.x)); put('wnz', 'f32', wn.map((n) => n.z)); put('wa', 'u32', we.map((e) => e.a)); put('wb', 'u32', we.map((e) => e.b)); put('wk', 'u8', we.map((e) => e.k)); put('ww', 'f32', we.map((e) => e.w)); put('wl', 'f32', we.map((e) => polylineLength(e.pts))); put('wr', 'i32', we.map((e) => e.r)); put('wj', 'i32', we.map((e) => e.j));
  poly('w', we, 'wg', 'wp', 'wy', 'wyo');
  const svc: (string | null)[] = [null, ...new Set(tracks.map((w) => w.service).filter((s): s is string => !!s))];
  put('ta', 'u32', te.map((e) => e.a)); put('tb', 'u32', te.map((e) => e.b)); put('tid', 'u32', te.map((e) => e.w.id)); put('tk', 'u8', te.map((e) => TRACK_KINDS.indexOf(e.w.cls as any))); put('tsv', 'u8', te.map((e) => Math.max(0, svc.indexOf(e.w.service)))); put('tbd', 'u8', te.map((e) => BEDS.indexOf(e.w.bed ?? 'ballast'))); put('tly', 'i8', te.map((e) => e.w.layer)); put('tl', 'f32', te.map((e) => polylineLength(e.pts)));
  put('tf', 'u8', te.map((e) => (/contact_line|yes/.test(e.w.tags.electrified ?? '') || e.w.cls === 'tram' ? 1 : 0) | (e.w.bridge ? 2 : 0) | (e.w.tunnel ? 4 : 0)));
  poly('t', te, 'tg', 'tp', 'ty', 'tyo'); put('rg', 'f32', rg);
  const CT: Record<string, any> = { f32: Float32Array, u32: Uint32Array, i32: Int32Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array };
  const parts: Buffer[] = []; let off = 0; const arrays: GraphHeader['arrays'] = [];
  for (const [name, [type, v]] of Object.entries(A)) { const ta = CT[type].from(v); arrays.push({ name, type: type as any, offset: off, length: ta.length }); const b = Buffer.from(ta.buffer); parts.push(b); off += b.length; const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; } }
  fs.mkdirSync(OUT, { recursive: true });
  const w8 = (f: string, d: any) => { const p = path.join(OUT, f); try { if (fs.readFileSync(p).equals(Buffer.from(d))) return; } catch { /* new */ } fs.writeFileSync(p + '.tmp', d); fs.renameSync(p + '.tmp', p); };
  const zg = zlibSync(Buffer.concat(parts), { level: 7 }); w8('graph.bin', Buffer.from(zg));
  w8('graph.json', JSON.stringify({ version: 2, z: true, arrays, names: NM, junctions, routes, trackServices: svc } satisfies GraphHeader));
  const R2 = (p: ArrayLike<number>) => Array.from(p, (v) => Math.round(v * 100) / 100);
  w8('passages.json', JSON.stringify({ passages: ways.filter((w) => w.passage).map((w) => ({ osmId: w.id, cls: w.cls, width: R2([w.width])[0], height: w.kind === 'rail' ? 5.5 : w.kind === 'car' ? 3.5 : 2.8, pts: R2(w.pts) })) }));
  w8('bridges.json', JSON.stringify({ bridges: ways.filter((w) => w.bridge).map((w) => { const p = profile(net, w); return { osmId: w.id, name: w.tags['bridge:name'] ?? w.tags.name ?? null, layer: w.layer, width: w.width, kind: w.kind === 'rail' ? 'rail' : w.kind === 'car' && w.cls !== 'pedestrian' ? 'road' : 'foot', pts: R2(p.pts), ys: R2(p.ys!) }; }) }));
  log(`graph.bin ${(off / 1e6).toFixed(1)} MB raw, ${(zg.length / 1e6).toFixed(1)} MB deflated`);
  return { nodes, edges, junctions };
}
function nearestJ(js: { id: number; x: number; z: number }[], x: number, z: number) { let b = -1, bd = 45; for (const j of js) { const d = Math.hypot(j.x - x, j.z - z); if (d < bd) { bd = d; b = j.id; } } return b; }
