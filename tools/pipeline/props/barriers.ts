// Barriers and gates from OSM, classified by context, plus the street fences of the private sector that nobody mapped.
import { areas, bar, barrier, counts, cross, emitBarrier, ends, gateList, wayS, blds, bldNear, gate, hwNode, hwPts, hwSegs, kindAt, landAt, log, nodes, nx, nz, put, R, rng, seedOf, yawTo, roads, type HW } from './world.ts';
import { archAt, cleared, onStreet, onTram, Pts } from './guard.ts';
import { F, Segs } from './raster.ts';
import { project, parseLength, type OsmNode, type OsmWay, type Tags } from '../../lib/osm.ts';
import { B, B_PITCH, GK } from '../../../src/systems/props/catalog.ts';
import { weighted, type Rng } from '../../../src/shared/rng.ts';

const NOTES = ['Обережно, злий собака', 'Осторожно, злая собака', 'Во дворе злая собака', 'Не ставити авто!', 'Машини не ставити']; // painted by hand, whichever language the owner thinks in
const gateNodes = new Map<number, OsmNode>(), openNodes = new Set<number>();
for (const n of nodes) { const b = n.tags?.barrier; if (!b) continue; if (/gate|lift_gate|sally|border/.test(b)) gateNodes.set(n.id, n); else if (/entrance|toll|step|kerb|yes|bollard|block|chain|bar|stile/.test(b)) openNodes.add(n.id); }
export const usedGates = new Set<number>();
/** every fence line, for "is there already a fence here" tests */
export const fenceSegs = new Segs<string>();

const DEF_H: Record<number, number> = { [B.po2]: 2.2, [B.limestone]: 2.1, [B.corrugated]: 1.9, [B.iron]: 1.8, [B.chain]: 2, [B.brick]: 2.1, [B.pipe]: 0.5, [B.picket]: 0.7, [B.plaster]: 2.2, [B.retaining]: 0.9, [B.korobka]: 3, [B.concrete_low]: 0.55, [B.slab]: 2, [B.mesh3d]: 1.75, [B.slate]: 1.75, [B.guard]: 0.75, [B.wood]: 1.7, [B.chainlow]: 0.7 };
export const defH = (k: number, r: Rng) => DEF_H[k] * (k === B.retaining ? 1 : 0.94 + r() * 0.13);

function classify(t: Tags, x: number, z: number, len: number, closed: boolean, r: Rng): number {
  const bt = t.barrier, ft = t.fence_type ?? '', m = t.material ?? t.wall ?? '', d = kindAt(x, z), h = parseLength(t.height), lu = landAt(x, z).map((l) => l.v.k), has = (...k: string[]) => lu.some((l) => k.includes(l));
  if (bt === 'guard_rail') return B.guard; if (bt === 'retaining_wall') return B.retaining; if (bt === 'chain') return B.chainlow; if (bt === 'hedge' || bt === 'kerb' || bt === 'ditch' || bt === 'step') return -1;
  if (/brick/.test(m)) return B.brick; if (/concrete/.test(m)) return h && h < 1 ? B.concrete_low : B.po2; if (/stone|masonry/.test(m)) return B.limestone;
  if (h !== undefined && h < 0.75) return bt === 'wall' ? B.concrete_low : B.pipe;
  if (/chain_link|wire/.test(ft)) return B.chain; if (/railing|bars/.test(ft)) return h && h < 1 ? B.pipe : B.iron; if (/corrugated/.test(ft)) return B.corrugated; if (/concrete/.test(ft)) return B.po2; if (/wall/.test(ft)) return B.limestone; if (ft === 'wood' || m === 'wood') return B.wood; if (ft === 'metal') return r() < 0.5 ? B.iron : B.mesh3d; if (/knee|krest/.test(ft)) return B.pipe;
  const indust = has('industrial', 'garages', 'railway', 'military', 'depot', 'construction', 'port', 'harbour', 'landfill') || d === 'industrial' || d === 'port';
  if (has('cemetery')) return bt === 'wall' ? B.limestone : B.iron;
  if (has('pitch', 'track', 'stadium', 'sports_centre')) return bt === 'wall' ? B.plaster : h && h > 2.4 ? B.chain : weighted(r, [[B.chain, 5], [B.mesh3d, 3], [B.iron, 1]]);
  if (has('construction')) return weighted(r, [[B.corrugated, 5], [B.po2, 5]]);
  if (indust) return bt === 'wall' ? weighted(r, [[B.po2, 66], [B.brick, 14], [B.limestone, 14], [B.slab, 6]]) : weighted(r, [[B.po2, 50], [B.corrugated, 20], [B.chain, 16], [B.slab, 8], [B.iron, 6]]);
  if (has('place_of_worship', 'religious', 'monastery')) return bt === 'wall' ? B.plaster : B.iron;
  if (has('school', 'kindergarten', 'hospital', 'university', 'college', 'clinic')) return bt === 'wall' ? weighted(r, [[B.po2, 5], [B.limestone, 3], [B.plaster, 2]]) : weighted(r, [[B.iron, 5], [B.mesh3d, 4], [B.chain, 1], [B.pipe, 0.4]]);
  if (has('park', 'garden', 'recreation_ground') && bt !== 'wall') return len < 60 && r() < 0.35 ? B.pipe : B.iron;
  switch (d) {
    case 'historic_center': return bt === 'wall' ? weighted(r, [[B.limestone, 6], [B.plaster, 5], [B.brick, 0.6]]) : weighted(r, [[B.iron, 8], [B.pipe, closed && len < 80 ? 4 : 0.5], [B.corrugated, 0.5]]);
    case 'moldavanka': case 'old_suburb': return bt === 'wall' ? weighted(r, [[B.limestone, 8], [B.plaster, 3], [B.brick, 1]]) : weighted(r, [[B.iron, 3], [B.corrugated, 5], [B.limestone, 2], [B.wood, 1], [B.slate, 1]]);
    case 'private': case 'village': return bt === 'wall' ? weighted(r, [[B.limestone, 35], [B.slab, 20], [B.plaster, 14], [B.corrugated, 14], [B.brick, 13]]) : weighted(r, [[B.corrugated, 46], [B.slab, 12], [B.slate, 9], [B.chain, 10], [B.wood, 6], [B.iron, 9], [B.mesh3d, 8]]);
    case 'resort': return bt === 'wall' ? weighted(r, [[B.limestone, 5], [B.plaster, 5]]) : weighted(r, [[B.iron, 6], [B.mesh3d, 2], [B.corrugated, 1]]);
    case 'khrushchyovka': case 'panel': case 'stalinist': case 'modern': if (bt === 'wall') return len < 25 ? B.concrete_low : weighted(r, [[B.limestone, 4], [B.po2, 3], [B.plaster, 2], [B.brick, 1.5]]); return closed && len < 90 ? weighted(r, [[B.pipe, 6], [B.picket, 5], [B.iron, 2]]) : weighted(r, [[B.iron, 6], [B.mesh3d, 4], [B.pipe, len < 60 ? 3 : 0.5], [B.chain, 1]]);
    default: return bt === 'wall' ? weighted(r, [[B.limestone, 6], [B.po2, 2]]) : weighted(r, [[B.iron, 5], [B.chain, 2], [B.mesh3d, 2]]);
  }
}

const houseNum = (x: number, z: number) => bldNear(x, z, 45, (b) => !!b.num)?.num;
function gateKind(bk: number, w: number, road: HW | undefined, d: string, r: Rng): number {
  if (w < 1.8) return bk === B.iron || bk === B.mesh3d ? GK.wicket_iron : GK.wicket;
  if (bk === B.iron || bk === B.plaster) return GK.iron; if (bk === B.chain || bk === B.mesh3d) return GK.chain;
  if (bk === B.po2) return weighted(r, [[GK.sheet, 5], [GK.slide, 3], [GK.soviet, 4]]);
  if (d === 'private' || d === 'village' || d === 'moldavanka') return !road && w > 4 ? GK.sheet_wicket : weighted(r, [[GK.sheet, 6], [GK.slide, 1.5]]);
  return weighted(r, [[GK.sheet, 5], [GK.soviet, 2], [GK.iron, 3]]);
}

export function osmBarriers() {
  let nOpen = 0, dropped = 0; const list = areas.filter((e): e is OsmWay => e.type === 'way' && !!e.tags?.barrier && /^(wall|fence|retaining_wall|city_wall|guard_rail|chain|yes|w)$/.test(e.tags.barrier) && e.geometry?.length > 1);
  const L: { w: OsmWay; p: number[]; cum: number[]; len: number; kind: number; r: Rng; h: number }[] = [];
  for (const w of list) { const p = project(w.geometry), cum = [0]; for (let i = 2; i < p.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])); const len = cum[cum.length - 1]; if (len < 0.6) continue; const r = rng(w.id), m = Math.floor(p.length / 4) * 2, closed = w.nodes[0] === w.nodes[w.nodes.length - 1]; const kind = classify(w.tags!, p[m], p[m + 1], len, closed, r); if (kind < 0) continue; let h = parseLength(w.tags!.height) ?? 0; if (!(h > 0.25 && h < 5) || h === 2 || h === 1 && kind !== B.concrete_low) h = defH(kind, r); if (kind === B.pipe || kind === B.picket) h = Math.min(h, 0.85); L.push({ w, p, cum, len, kind, r, h }); fenceSegs.add(p, 'w' + w.id); }
  for (const { w, p, cum, len, kind, r, h } of L) {
    const low = h < 1; const ops: { s: number; w: number; g?: OsmNode; hw?: HW }[] = [], at = (s: number) => { let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const l = cum[i] - cum[i - 1] || 1, t = Math.max(0, Math.min(1, (s - cum[i - 1]) / l)); return { x: p[i * 2 - 2] + (p[i * 2] - p[i * 2 - 2]) * t, z: p[i * 2 - 1] + (p[i * 2 + 1] - p[i * 2 - 1]) * t, tx: (p[i * 2] - p[i * 2 - 2]) / l, tz: (p[i * 2 + 1] - p[i * 2 - 1]) / l }; };
    w.nodes.forEach((id, i) => { const g = gateNodes.get(id), hs = hwNode.get(id)?.filter((v) => !v.bridge); if (g) { usedGates.add(id); const hw = hs?.sort((a, b) => b.hw - a.hw)[0]; const lift = g.tags!.barrier === 'lift_gate'; ops.push({ s: cum[i], w: hw ? (hw.foot ? 1.15 : Math.max(3.4, Math.min(7, hw.hw * 2))) : lift ? 4 : r() < 0.5 ? 1.05 : weighted(r, [[3.4, 3], [4.6, 5]]), g, hw }); } else if (hs?.length || openNodes.has(id)) { const hw = hs?.sort((a, b) => b.hw - a.hw)[0]; ops.push({ s: cum[i], w: hw ? (hw.foot ? 1.8 : hw.hw * 2 + 0.6) : 2, hw }); } });
    for (let i = 0; i + 3 < p.length; i += 2) for (const s of hwSegs.near(Math.min(p[i], p[i + 2]) - 1, Math.min(p[i + 1], p[i + 3]) - 1, Math.max(p[i], p[i + 2]) + 1, Math.max(p[i + 1], p[i + 3]) + 1)) { const v = s[4]; if (v.bridge) continue; const ax = p[i + 2] - p[i], az = p[i + 3] - p[i + 1], bx = s[2] - s[0], bz = s[3] - s[1], D = ax * bz - az * bx; if (Math.abs(D) < 1e-6) continue; const t = ((s[0] - p[i]) * bz - (s[1] - p[i + 1]) * bx) / D, u = ((s[0] - p[i]) * az - (s[1] - p[i + 1]) * ax) / D; if (t < 0 || t > 1 || u < 0 || u > 1) continue; const sin = Math.max(0.35, Math.abs(D) / (Math.hypot(ax, az) * Math.hypot(bx, bz))), S = cum[i / 2] + t * Math.hypot(ax, az); if (ops.some((o) => Math.abs(o.s - S) < o.w / 2 + 1.2)) continue; ops.push({ s: S, w: (v.foot ? 1.8 : v.hw * 2 + 0.6) / sin, hw: v }); }
    ops.sort((a, b) => a.s - b.s); nOpen += ops.length;
    // gates
    for (const o of ops) { if (o.w > len * 0.95) o.w = len * 0.9; let c = Math.max(o.w / 2, Math.min(len - o.w / 2, o.s)); // keep gates off corners: slide to the longer neighbouring segment
      let i = 1; while (i < cum.length - 1 && cum[i] < o.s - 1e-3) i++; const segs = [i, i + 1].filter((k) => k < cum.length && cum[k] - cum[k - 1] > 0.5 && (Math.abs(cum[k] - o.s) < 0.01 || Math.abs(cum[k - 1] - o.s) < 0.01 || (cum[k - 1] < o.s && cum[k] > o.s))); if (segs.length) { const k = segs.sort((a, b) => cum[b] - cum[b - 1] - cum[a] + cum[a - 1])[0], a = cum[k - 1], b = cum[k]; if (b - a > o.w) c = Math.max(a + o.w / 2, Math.min(b - o.w / 2, o.s)); else if (o.g) { o.w = Math.max(1, b - a); c = (a + b) / 2; } } o.s = c;
      if (!o.g || low) continue; const q = at(c), d = kindAt(q.x, q.z), yaw = Math.atan2(-q.tz, q.tx), lift = o.g.tags!.barrier === 'lift_gate', id = 'n' + o.g.id;
      if (lift) { put('lift_gate', q.x - q.tx * o.w * 0.5, q.z - q.tz * o.w * 0.5, yaw, o.hw?.priv ? 0 : r() < 0.7 ? 1 : 0, { id }); if (r() < 0.5) booth(q.x, q.z, q.tx, q.tz, o.w, r); continue; }
      const k = gateKind(kind, o.w, o.hw, d, r); const open = o.hw ? (o.hw.foot ? 0.85 : o.hw.priv && r() < 0.5 ? 0 : 0.95) : 0; const note = !o.hw && (d === 'private' || d === 'village' || d === 'moldavanka') && r() < 0.16 ? NOTES[Math.floor(r() * 5)] : undefined; gate(k, q.x, q.z, yaw + (r() < 0.5 && !o.hw ? Math.PI : 0), o.w, Math.max(1.6, Math.min(2.4, h)), seedOf(o.g.id, 3), k === GK.slide && o.hw ? 1 : open, id, !o.hw && r() < 0.8 ? houseNum(q.x, q.z) : undefined, note); }
    // runs between openings
    let s0 = 0; const runs: [number, number][] = []; for (const o of ops) { if (o.s - o.w / 2 > s0 + 0.1) runs.push([s0, o.s - o.w / 2]); s0 = Math.max(s0, o.s + o.w / 2); } if (len > s0 + 0.1) runs.push([s0, len]);
    for (const [a, b] of runs) { // sample out what lies in houses / carriageways
      const pts: [number, number, number][] = [[at(a).x, at(a).z, a]]; for (let i = 1; i < cum.length - 1; i++) if (cum[i] > a + 0.05 && cum[i] < b - 0.05) pts.push([p[i * 2], p[i * 2 + 1], cum[i]]); pts.push([at(b).x, at(b).z, b]);
      let cur: number[] = [pts[0][0], pts[0][1]]; const flush = () => { if (cur.length >= 4) barrier(kind, h, cur, B_PITCH[kind], seedOf(w.id), 'w' + w.id); cur = []; };
      for (let i = 0; i + 1 < pts.length; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 1.5)), nxx = -(z1 - z0) / (l || 1), nzz = (x1 - x0) / (l || 1); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; const A = R.at(x + nxx * 0.7, z + nzz * 0.7), C = R.at(x - nxx * 0.7, z - nzz * 0.7), M = R.at(x, z); const bad = (M & F.BLD && (A | C) & F.BLD) || (A & F.BLD && C & F.BLD) || M & F.WATER || (M & F.ROAD && A & F.ROAD && C & F.ROAD); const ex = x0 + ((x1 - x0) * (k + 1)) / n, ez = z0 + ((z1 - z0) * (k + 1)) / n, sx = x0 + ((x1 - x0) * k) / n, sz = z0 + ((z1 - z0) * k) / n; if (bad) { dropped++; flush(); } else { if (!cur.length) cur = [sx, sz]; const c = cur.length; if (k > 0 && c >= 4) { cur[c - 2] = ex; cur[c - 1] = ez; } else cur.push(ex, ez); } } }
      flush(); }
  }
  log('osm barriers', L.length, 'openings', nOpen, 'dropped pieces', dropped);
}
export function booth(x: number, z: number, tx: number, tz: number, w: number, r: Rng) { for (const s of [1, -1]) { const px = x + tx * s * (w / 2 + 1.6), pz = z + tz * s * (w / 2 + 1.6); if (R.free(px, pz, 1.1, F.BLD | F.ROAD | F.RAIL | F.OCC | F.WALK)) { put('guard_booth', px, pz, yawTo(-tx * s, -tz * s), Math.floor(r() * 3), { box: [1.8, 1.6] }); return; } } }

/** gates that stand on a street or path without a mapped fence */
export function looseGates() {
  let n = 0, atWall = 0; for (const g of gateNodes.values()) {
    if (usedGates.has(g.id)) continue; const hw = hwNode.get(g.id)?.filter((v) => !v.bridge).sort((a, b) => b.hw - a.hw)[0]; if (!hw) continue; const x = nx(g), z = nz(g), q = hwSegs.nearest(x, z, 3, (v) => v === hw); if (!q) continue;
    const r = rng(g.id), ax = -q.tz, az = q.tx, yaw = Math.atan2(-az, ax), id = 'n' + g.id, d = kindAt(x, z); // gate line runs across the way
    if (g.tags!.barrier === 'lift_gate') { const w = Math.max(3.4, hw.hw * 2); put('lift_gate', x - (ax * w) / 2, z - (az * w) / 2, yaw, hw.priv ? 0 : r() < 0.7 ? 1 : 0, { id }); if (r() < 0.45) booth(x, z, ax, az, w, r); n++; continue; }
    const probe = (s: number) => { for (let t = 0.4; t < 9; t += 0.4) if (R.at(x + ax * s * t, z + az * s * t) & F.BLD) return t; return 9; }; const a = probe(-1), b = probe(1), inside = !!(R.at(x, z) & F.BLD) || hw.pass;
    // a gate node on the wall of a house or garage without a yard arch: the building draws that door itself
    if (!archAt(x, z, 1) && (inside || [-2, -1.4, -0.7, 0.7, 1.4, 2].some((t) => R.at(x + q.tx * t, z + q.tz * t) & F.BLD))) { atWall++; continue; }
    if (inside || a + b < 4.6) { const w = inside ? (hw.foot ? 1.5 : 2.9) : Math.max(1, a + b - 0.1), c = inside ? 0 : (b - a) / 2; gate(GK.iron_arch, x + ax * c, z + az * c, yaw, w, inside ? 2.9 : 2.3, seedOf(g.id), 0.95, id); n++; continue; }
    const w = hw.foot ? 1.15 : Math.max(3.2, Math.min(6.5, hw.hw * 2)), kind = d === 'private' || d === 'village' ? weighted(r, [[B.corrugated, 5], [B.slab, 2], [B.limestone, 2]]) : d === 'industrial' || d === 'port' ? B.po2 : B.iron, h = defH(kind, r);
    gate(gateKind(kind, w, hw, d, r), x, z, yaw, w, Math.min(2.2, h), seedOf(g.id), hw.foot ? 0.85 : hw.priv && r() < 0.45 ? 0 : 0.95, id);
    for (const [s, m] of [[-1, a], [1, b]]) { const e = m < 9 ? m : w / 2 + 2.4; if (e - w / 2 < 0.5) continue; const x0 = x + ax * s * (w / 2), z0 = z + az * s * (w / 2), x1 = x + ax * s * e, z1 = z + az * s * e; if (R.at((x0 + x1) / 2, (z0 + z1) / 2) & (F.ROAD | F.BLD)) continue; barrier(kind, h, s < 0 ? [x1, z1, x0, z0] : [x0, z0, x1, z1], B_PITCH[kind], seedOf(g.id), id); } n++;
  } log('loose gates', n, 'skipped at solid walls', atWall);
}

/** Частный сектор: every plot has its own fence on the street line, its own colour and its own gate. */
export function privateFences() {
  let plots = 0, sides = 0; const g = roads.graph, HOUSE = new Set(['private_house', 'dacha', 'moldavanka', 'shed', 'garage']); const line = new Segs<string>(16);
  for (let i = 0; i < g.edgeCount; i++) {
    const e = g.edge(i); if (!['residential', 'unclassified', 'living_street', 'service', 'tertiary', 'track'].includes(e.cls as string) || e.length < 16 || e.bridge || e.tunnel) continue; const P = e.pts, mid = Math.floor(P.length / 4) * 2, kd = kindAt(P[mid], P[mid + 1]); if (kd !== 'private' && kd !== 'village' && kd !== 'old_suburb' && kd !== 'moldavanka') continue;
    for (const side of [1, -1]) {
      const wk = side > 0 ? e.walkR : e.walkL, off = e.width / 2 + Math.max(wk ? wk + 0.45 : e.cls === 'service' || e.cls === 'track' ? 1.1 : 1.9, 0.9); // samples along the street every 1.5 m
      const S: { x: number; z: number; tx: number; tz: number; ok: boolean; b: string }[] = []; let acc = 0; for (let k = 0; k + 3 < P.length; k += 2) { const dx = P[k + 2] - P[k], dz = P[k + 3] - P[k + 1], l = Math.hypot(dx, dz) || 1e-6, tx = dx / l, tz = dz / l; for (; acc < l; acc += 1.5) { const x = P[k] + tx * acc - tz * off * side, z = P[k + 1] + tz * acc + tx * off * side, ix = -tz * side, iz = tx * side; let ok = R.free(x, z, 0.5, F.BLD | F.ROAD | F.WALK | F.PATH | F.RAIL | F.WATER | F.OCC | F.SPORT), b = ''; if (ok) { const h = bldNear(x + ix * 10, z + iz * 10, 21, (q) => HOUSE.has(q.fam)); if (!h) ok = false; else b = h.id; } if (ok) for (let t = -off + e.width / 2 + 0.4; t <= 6; t += 0.8) if (R.at(x + ix * t, z + iz * t) & F.ROAD && t > 0) { ok = false; break; } if (ok && (fenceSegs.nearest(x, z, 5.5, () => true) || line.nearest(x, z, 3, (v) => v !== i + '|' + side))) ok = false; S.push({ x, z, tx, tz, ok, b }); } acc -= l; }
      // cut into plots by the nearest house
      for (let a = 0; a < S.length;) { if (!S[a].ok) { a++; continue; } let b = a; while (b + 1 < S.length && S[b + 1].ok && (S[b + 1].b === S[a].b || b - a < 5) && b - a < 22) b++; const m = b - a + 1; if (m >= 3) { const r = rng(S[a].b, i * 2 + (side > 0 ? 1 : 0)), kind = weighted(r, kd === 'moldavanka' || kd === 'old_suburb' ? [[B.limestone, 40], [B.corrugated, 26], [B.plaster, 14], [B.slab, 6], [B.brick, 6], [B.wood, 5]] : [[B.corrugated, 40], [B.slab, 15], [B.limestone, 13], [B.slate, 8], [B.brick, 7], [B.plaster, 5], [B.chain, 6], [B.wood, 4], [B.iron, 4]]) as number, h = defH(kind, r), end = Math.min(S.length - 1, b + 1), q = S[end], jl = Math.hypot(q.x - S[b].x, q.z - S[b].z), pts: number[] = []; for (let k = a; k <= b; k++) pts.push(S[k].x, S[k].z); if (jl < 2.5 && S[end].ok) pts.push(q.x, q.z); plot(pts, kind, h, r, S[a].b, kd, m >= 5, -S[a].tz * side, S[a].tx * side); line.add(pts, i + '|' + side); plots++; } a = b + 1; }
      sides++;
    }
  } log('private fences: plots', plots, 'street sides', sides);
}
/** межа: back and side fences between neighbours. Plots = Voronoi cells of the dwelling houses, cut where a house, path or street is. */
export function plotLines() {
  const H = blds.filter((b) => (b.fam === 'private_house' || b.fam === 'dacha') && b.area > 38), G = new Map<string, number[]>(), C = 48; H.forEach((h, i) => { const k = Math.floor(h.cx / C) + '_' + Math.floor(h.cz / C), l = G.get(k); if (l) l.push(i); else G.set(k, [i]); });
  let n = 0; const stop = F.BLD | F.ROAD | F.WALK | F.PATH | F.WATER | F.OCC | F.RAIL | F.SPORT;
  H.forEach((h, i) => {
    const nb: number[] = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const j of G.get(Math.floor(h.cx / C) + a + '_' + (Math.floor(h.cz / C) + b)) ?? []) if (j !== i && Math.hypot(H[j].cx - h.cx, H[j].cz - h.cz) < 46) nb.push(j);
    for (const j of nb) { if (j < i) continue; const q = H[j], dx = q.cx - h.cx, dz = q.cz - h.cz, d = Math.hypot(dx, dz); if (d < 5) continue; const mx = (h.cx + q.cx) / 2, mz = (h.cz + q.cz) / 2, tx = -dz / d, tz = dx / d; const lim = Math.sqrt(Math.max(0, 25 * 25 - (d * d) / 4)); let t0 = -lim, t1 = lim;
      for (const k of nb) { if (k === j) continue; const ex = H[k].cx - h.cx, ez = H[k].cz - h.cz, r = (ex * ex + ez * ez) / 2 - ((mx - h.cx) * ex + (mz - h.cz) * ez), c = tx * ex + tz * ez; if (Math.abs(c) < 1e-6) { if (r < 0) t1 = t0; continue; } if (c > 0) t1 = Math.min(t1, r / c); else t0 = Math.max(t0, r / c); } if (t1 - t0 < 3) continue;
      const r = rng(h.id, j), kind = weighted(r, [[B.slate, 34], [B.chain, 26], [B.wood, 12], [B.corrugated, 16], [B.limestone, 9], [B.slab, 4]]) as number, hh = defH(kind, r) * 0.88, seed = seedOf(h.id, j); let s = NaN; const end = (e: number) => { if (e - s > 2.4) { barrier(kind, hh, [mx + tx * s, mz + tz * s, mx + tx * e, mz + tz * e], B_PITCH[kind], seed, 0); n++; } s = NaN; };
      let last = t0; for (let t = t0; t <= t1; t += 0.5) { const x = mx + tx * t, z = mz + tz * t, ok = !(R.at(x, z) & stop) && !(R.at(x + tz * 0.6, z - tx * 0.6) & (F.BLD | F.ROAD)) && !(R.at(x - tz * 0.6, z + tx * 0.6) & (F.BLD | F.ROAD)) && !fenceSegs.nearest(x, z, 1.6, () => true); if (ok) { if (isNaN(s)) s = t; } else if (!isNaN(s)) end(t - 0.25); last = t; } if (!isNaN(s)) end(last); }
  }); log('plot lines', n);
}
function simplify(p: number[]): number[] { const o = [p[0], p[1]]; for (let i = 2; i < p.length - 2; i += 2) { const a = o[o.length - 2], b = o[o.length - 1], l = Math.hypot(p[p.length - 2] - a, 0) + 1e-6; void l; const dx = p[i] - a, dz = p[i + 1] - b, ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], c = Math.abs(dx * ez - dz * ex) / (Math.hypot(dx, dz) * Math.hypot(ex, ez) || 1); if (c > 0.02) o.push(p[i], p[i + 1]); } o.push(p[p.length - 2], p[p.length - 1]); return o; }
function plot(pts: number[], kind: number, h: number, r: Rng, id: string, kd: string, withGate: boolean, ix: number, iz: number) {
  const seed = seedOf(id, 5), n = pts.length / 2, cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1])); const len = cum[n - 1], put1 = (p: number[]) => { if (p.length >= 4) barrier(kind, h, simplify(p), B_PITCH[kind], seed, 0); };
  if (!withGate || len < 7) { put1(pts); } else {
    const w = len > 9.5 ? weighted(r, [[4.5, 6], [3.3, 2], [1.05, 2]]) : 1.05, c = w / 2 + 0.6 + r() * (len - w - 1.2), a = c - w / 2, b = c + w / 2, at = (s: number) => { let i = 1; while (i < n - 1 && cum[i] < s) i++; const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); return [pts[i * 2 - 2] + (pts[i * 2] - pts[i * 2 - 2]) * t, pts[i * 2 - 1] + (pts[i * 2 + 1] - pts[i * 2 - 1]) * t]; }, A = at(a), C = at(b), L = [...pts.slice(0, 2)], Q = [...C]; for (let i = 1; i < n; i++) { if (cum[i] < a - 0.2) L.push(pts[i * 2], pts[i * 2 + 1]); if (cum[i] > b + 0.2) Q.push(pts[i * 2], pts[i * 2 + 1]); } L.push(...A); put1(L); put1(Q);
    // yaw so that +Z looks at the street
    let dx = C[0] - A[0], dz = C[1] - A[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; let yaw = Math.atan2(-dz, dx); if (Math.sin(yaw) * ix + Math.cos(yaw) * iz > 0) yaw += Math.PI; const b0 = bldNear((A[0] + C[0]) / 2 + ix * 10, (A[1] + C[1]) / 2 + iz * 10, 22, (q) => !!q.num); gate(w < 2 ? (kind === B.iron ? GK.wicket_iron : GK.wicket) : w > 4 ? GK.sheet_wicket : kind === B.iron ? GK.iron : r() < 0.25 ? GK.slide : GK.sheet, (A[0] + C[0]) / 2, (A[1] + C[1]) / 2, yaw, l, Math.max(1.75, Math.min(2.2, h)), seed, 0, 0, b0?.num, r() < 0.14 ? NOTES[Math.floor(r() * 5)] : undefined);
  }
  void kd;
}
void hwPts;

const segD = (s: ArrayLike<any>, x: number, z: number) => { const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2)); return Math.hypot(s[0] + dx * t - x, s[1] + dz * t - z); };
const LOW = new Set<number>([B.pipe, B.picket, B.concrete_low, B.guard, B.chainlow, B.korobka]);
/** No fence may just stop. Free ends get, in this order: a return to the wall or fence they point at, a gate where a drive or path passes between two of them, an end pier. */
export function closeEnds(late = false) {
  const walls = new Segs<string>(16), doors = new Pts<[number, number]>(), posts = new Pts<[number, number]>(); let ret = 0, gates = 0, wickets = 0, piers = 0;
  for (const b of blds) { walls.add([...b.ring, b.ring[0], b.ring[1]], b.id); const p = b.ring, n = p.length; for (const e of b.E ?? []) { const i = e.e * 2, j = (i + 2) % n, l = Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1]) || 1; doors.add([p[i] + ((p[j] - p[i]) * e.t) / l, p[i + 1] + ((p[j + 1] - p[i + 1]) * e.t) / l]); } }
  const post = (g: (typeof gateList)[0]) => { const c = Math.cos(g.yaw), s = -Math.sin(g.yaw); for (const k of [-0.5, 0.5]) posts.add([g.x + c * g.w * k, g.z + s * g.w * k]); }; gateList.forEach(post);
  const free = (e: (typeof ends)[0]) => { for (const _ of posts.near(e.x, e.z, 0.65)) return false; for (const s of walls.near(e.x - 0.5, e.z - 0.5, e.x + 0.5, e.z + 0.5)) if (segD(s, e.x, e.z) < 0.4) return false; for (const s of bar.near(e.x - 0.4, e.z - 0.4, e.x + 0.4, e.z + 0.4)) if (s[4] !== e.run && segD(s, e.x, e.z) < 0.35) return false; return true; };
  const hit = (e: (typeof ends)[0], max: number) => { const x1 = e.x + e.ox * max, z1 = e.z + e.oz * max, x0 = Math.min(e.x, x1), x2 = Math.max(e.x, x1), z0 = Math.min(e.z, z1), z2 = Math.max(e.z, z1); let best = max, k = 0; const t = (s: ArrayLike<any>) => { const ax = x1 - e.x, az = z1 - e.z, bx = s[2] - s[0], bz = s[3] - s[1], D = ax * bz - az * bx; if (Math.abs(D) < 1e-9) return Infinity; const a = ((s[0] - e.x) * bz - (s[1] - e.z) * bx) / D, u = ((s[0] - e.x) * az - (s[1] - e.z) * ax) / D; return a > 0 && a <= 1 && u >= 0 && u <= 1 ? a * max : Infinity; }; for (const s of walls.near(x0, z0, x2, z2)) { const a = t(s); if (a < best) { best = a; k = 1; } } for (const s of bar.near(x0, z0, x2, z2)) if (s[4] !== e.run) { const a = t(s); if (a < best) { best = a; k = 2; } } return k ? { d: best, x: e.x + e.ox * best, z: e.z + e.oz * best } : null; };
  /** may a piece of fence stand between the two points? */
  const open = (x0: number, z0: number, x1: number, z1: number) => { for (const s of wayS.near(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1))) if (cross(x0, z0, x1, z1, s)) return false; const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(l / 0.4)); for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n; if (cleared(x, z) || archAt(x, z, 0.2) || onStreet(x, z, 0.3, false) || onTram(x, z, 1.2) || (i < n && R.at(x, z) & (F.ROAD | F.RAIL | F.WATER | F.WALK))) return false; } for (const _ of doors.near(x1, z1, 1.1)) return false; return true; };
  let L = ends.slice().filter(free); const before = L.length;
  if (late) { for (const e of ends) if (!e.first && !(e.row[3] & 8) && free(e)) { e.row[3] |= 8; piers++; } log('late runs closed by a pier', piers); counts.ends_piers_late = piers; return; } // runs added after the main pass
  // 1. returns: straight on, or to the nearest wall round the corner
  for (const e of L) { const h = hit(e, LOW.has(e.kind) ? 1.6 : 3.4); let to: [number, number] | null = h ? [h.x, h.z] : null; if (!to) { let bd = 1.7; for (const s of walls.near(e.x - 1.7, e.z - 1.7, e.x + 1.7, e.z + 1.7)) { const d = segD(s, e.x, e.z); if (d < bd) { const dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1, ((e.x - s[0]) * dx + (e.z - s[1]) * dz) / (dx * dx + dz * dz || 1))); bd = d; to = [s[0] + dx * t, s[1] + dz * t]; } } } if (!to || Math.hypot(to[0] - e.x, to[1] - e.z) < 0.13 || !open(e.x, e.z, to[0], to[1])) continue; emitBarrier(e.kind, e.h, [e.x, e.z, to[0], to[1]], e.pitch, e.seed, e.id, true); ret++; }
  // 2. gates between two ends that look at each other, where something passes
  L = L.filter(free); const at = new Pts<[number, number, number]>(); L.forEach((e, i) => at.add([e.x, e.z, i])); const used = new Set<number>();
  L.forEach((e, i) => {
    if (used.has(i) || LOW.has(e.kind)) return; let bj = -1, bd = 8; for (const [x, z, j] of at.near(e.x, e.z, 8)) { if (j === i || used.has(j) || LOW.has(L[j].kind)) continue; const d = Math.hypot(x - e.x, z - e.z); if (d < 1 || d >= bd) continue; const dx = (x - e.x) / d, dz = (z - e.z) / d; if (dx * e.ox + dz * e.oz < 0.8 || -(dx * L[j].ox + dz * L[j].oz) < 0.8) continue; bd = d; bj = j; } if (bj < 0) return;
    const q = L[bj], mx = (e.x + q.x) / 2, mz = (e.z + q.z) / 2; let road: string | null = null, foot = false; for (const s of wayS.near(Math.min(e.x, q.x), Math.min(e.z, q.z), Math.max(e.x, q.x), Math.max(e.z, q.z))) if (cross(e.x, e.z, q.x, q.z, s)) { if (s[4].road) road = s[4].cls; else foot = true; } const r = rng(e.seed, i);
    if (!road && !foot) { if (bd < 6 && open(e.x, e.z, q.x, q.z)) { emitBarrier(e.kind, e.h, [e.x, e.z, q.x, q.z], e.pitch, e.seed, e.id, true); ret++; used.add(i); used.add(bj); } return; }
    if (road && road !== 'service' && road !== 'track') return; if (!road && bd > 3.4) return; const n0 = gateList.length, k = road ? gateKind(e.kind, bd, undefined, kindAt(mx, mz), r) : e.kind === B.iron || e.kind === B.plaster ? GK.wicket_iron : e.kind === B.chain || e.kind === B.mesh3d ? GK.chain : GK.wicket;
    if (gate(k === GK.sheet_wicket ? GK.sheet : k, mx, mz, Math.atan2(-(q.z - e.z), q.x - e.x), bd, Math.max(1.6, Math.min(2.3, e.h)), seedOf(e.seed, i), k === GK.slide ? 1 : 0.95, 0)) { post(gateList[n0]); used.add(i); used.add(bj); road ? gates++ : wickets++; }
  });
  // 3. piers. The first bay of a run always has its post; the last needs the flag
  let raw = 0; for (const e of ends) { if (!free(e)) continue; if (!e.first) e.row[3] |= 8; piers++; } void raw;
  Object.assign(counts, { ends_free_before: before, ends_returned: ret, ends_gates: gates, ends_wickets: wickets, ends_piers: piers }); log('fence ends: free', before, '-> returns', ret, 'gates', gates, 'wickets', wickets, 'closed by a pier', piers);
}
