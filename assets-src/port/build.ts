// Port data step: data/raw/osm -> src/landmarks/<area>/{manifest.json,data.json,index.ts}
//   pnpm exec tsx assets-src/port/build.ts
import fs from 'node:fs';
import { loadOsm, project, toPolygons } from '../../tools/lib/osm.ts';
import { ringArea, ringCentroid, pointInRing, distToSegSq } from '../../src/shared/geom.ts';
import { geoToWorld, worldToGeo } from '../../src/shared/coords.ts';
import { rngFor } from '../../src/shared/rng.ts';

const r1 = (v: number) => Math.round(v * 100) / 100;
interface Area { id: string; name: string; box: [number, number, number, number]; wh: string[]; drop?: string[] }
const AREAS: Area[] = [
  { id: 'port_containers', name: 'Контейнерний термінал, Карантинний мол', box: [1080, -600, 1850, 600], wh: ['w208385134', 'w208385136', 'w214768231', 'w522277353', 'w208385126', 'w329346089', 'w208385122', 'w208385133'] },
  { id: 'port_karantyn', name: 'Карантинна гавань і Платонівський мол', box: [430, -200, 1130, 480], wh: ['w202299173', 'w202336399', 'w214768224', 'w329351343', 'w214768228'] },
  { id: 'port_nova', name: 'Нова гавань, Потапівський мол', box: [-230, -820, 262, -270], wh: ['w42344743', 'w148350372', 'w163286012', 'w202299163'] },
  { id: 'port_practical', name: 'Практична гавань', box: [-790, -1100, -20, -540], wh: ['w202299162', 'w202299172', 'w202280654', 'w491144032', 'w491144035', 'w491144036', 'w491144037', 'w214767176'] },
  { id: 'port_peresyp', name: 'Хлібна гавань, Пересип', box: [-1130, -2460, -560, -1100], wh: ['w148350370', 'w148350373', 'w148350375', 'w148350371', 'w148350377', 'w202280661', 'w202299164', 'w202334170', 'w202334171', 'w202299171', 'w202334172', 'w202280676'] },
  { id: 'port_oil', name: 'Нафтова гавань', box: [-1110, -2960, -250, -2540], wh: ['w148350369', 'w222610701', 'w222610720', 'w222610715'] },
];
const CONVEYORS: Record<string, string> = { w202301992: 'port_peresyp', w202301993: 'port_peresyp', w202334173: 'port_peresyp' };

const coast: number[][] = loadOsm('coastline').filter((e) => e.type === 'way').map((e: any) => project(e.geometry));
const roadsL = loadOsm('highways').filter((e: any) => e.type === 'way' && !['footway', 'path', 'steps'].includes(e.tags.highway)).map((e: any) => project(e.geometry));
const water: number[][] = loadOsm('areas').filter((e) => e.tags?.natural === 'water' && e.tags?.water === 'harbour').flatMap((e) => toPolygons(e).map((p) => p.outer));
const blds = loadOsm('buildings').flatMap((e) => (e.tags?.['building:part'] && !e.tags.building ? [] : toPolygons(e).map((p) => ({ id: e.type[0] + e.id, tags: e.tags ?? {}, ring: p.outer, c: ringCentroid(p.outer), A: Math.abs(ringArea(p.outer)) }))));
const inBox = (b: Area['box'], x: number, z: number) => x > b[0] && x < b[2] && z > b[1] && z < b[3];
function nearSeg(lines: number[][], x: number, z: number) {
  let best = { d: 1e9, x: 0, z: 0, tx: 1, tz: 0 };
  for (const l of lines) for (let i = 2; i < l.length; i += 2) { const q = distToSegSq(x, z, l[i - 2], l[i - 1], l[i], l[i + 1]); if (q.d2 < best.d * best.d) { const L = Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]) || 1; best = { d: Math.sqrt(q.d2), x: l[i - 2] + (l[i] - l[i - 2]) * q.t, z: l[i - 1] + (l[i + 1] - l[i - 1]) * q.t, tx: (l[i] - l[i - 2]) / L, tz: (l[i + 1] - l[i - 1]) / L }; } }
  return best;
}
const inBuilding = (x: number, z: number, m: number) => blds.some((b) => Math.abs(b.c.x - x) < 160 && Math.abs(b.c.z - z) < 160 && (pointInRing(x, z, b.ring) || nearSeg([[...b.ring, b.ring[0], b.ring[1]]], x, z).d < m));
const nearCoast = new Map<string, number[][]>();
function minRect(r: number[]) {
  let best: any = { A: 1e18 };
  for (let i = 0; i < r.length; i += 2) {
    const j = (i + 2) % r.length, L = Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]); if (L < 2) continue; const ux = (r[j] - r[i]) / L, uz = (r[j + 1] - r[i + 1]) / L;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let k = 0; k < r.length; k += 2) { const a = r[k] * ux + r[k + 1] * uz, b = -r[k] * uz + r[k + 1] * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const A = (a1 - a0) * (b1 - b0); if (A < best.A) { const a = (a0 + a1) / 2, b = (b0 + b1) / 2; best = { A, x: a * ux - b * uz, z: a * uz + b * ux, L: a1 - a0, D: b1 - b0, ang: Math.atan2(uz, ux) }; }
  }
  if (best.L < best.D) { [best.L, best.D] = [best.D, best.L]; best.ang += Math.PI / 2; }
  return { x: r1(best.x), z: r1(best.z), L: r1(best.L), D: r1(best.D), ry: Math.round(-best.ang * 1e4) / 1e4 }; // rotation.y so that local +X runs along the length
}

for (const ar of AREAS) {
  const D: any = { id: ar.id, silos: [], tanks: [], galleries: [], warehouses: [], cranes: [], sts: [], yard: [], blocks: [], wagons: [], masts: [], heaps: [], ships: [], vehicles: [] };
  const sup: string[] = [];
  for (const b of blds) {
    if (!inBox(ar.box, b.c.x, b.c.z)) continue;
    const n = b.ring.length / 2; let per = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; per += Math.hypot(b.ring[i * 2] - b.ring[j * 2], b.ring[i * 2 + 1] - b.ring[j * 2 + 1]); }
    const circ = 4 * Math.PI * b.A / per / per, lv = Number(b.tags['building:levels'] ?? 0), num = Number(b.id.slice(1)) % 1e6;
    if (circ > 0.93 && n >= 12 && b.A > 28) {
      const r = Math.sqrt(b.A / Math.PI), white = b.tags.man_made === 'storage_tank'; sup.push(b.id);
      const grain = lv >= 13 || /^w7699568/.test(b.id);
      if (grain) D.silos.push({ x: r1(b.c.x), z: r1(b.c.z), r: r1(r), h: ar.id === 'port_peresyp' ? 31 : ar.id === 'port_containers' ? (r > 8 ? 27 : 24) : 20, steel: ar.id !== 'port_peresyp', id: num });
      else D.tanks.push({ x: r1(b.c.x), z: r1(b.c.z), r: r1(r), h: r1(r < 5 ? 8 + (num % 3) : Math.min(16, 9 + r * 0.4 + (white ? 1 : 0))), id: num });
    } else if (ar.wh.includes(b.id)) {
      const q = minRect(b.ring); D.warehouses.push({ ...q, h: lv >= 8 ? 21 : lv >= 3 ? 11.5 : lv === 2 ? 9 : q.D > 30 ? 9.5 : 6.5, id: num, multi: b.id === 'w163286012' ? 4 : 0 }); sup.push(b.id);
    } else if (CONVEYORS[b.id] === ar.id) sup.push(b.id);
  }
  const occupied: { x: number; z: number; r: number }[] = [];
  const free = (x: number, z: number, r: number) => !inBuilding(x, z, r) && !occupied.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r) && nearSeg(coast, x, z).d > r * 0.6 && nearSeg(roadsL, x, z).d > Math.min(r, 5) + 3 && !water.some((w) => pointInRing(x, z, w));
  // cranes
  for (const e of loadOsm('nodes')) if (e.type === 'node' && e.tags?.man_made === 'crane') {
    const p = geoToWorld(e.lat, e.lon); if (!inBox(ar.box, p.x, p.z)) continue; if (occupied.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 13)) continue;
    const s = nearSeg(coast, p.x, p.z); let nx = s.x - p.x, nz = s.z - p.z; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; // toward the water
    const isSts = e.tags['crane:type'] === 'portal_crane';
    const g = rngFor('crane', e.id % 1e6);
    if (isSts) { const big = p.x > 1500, gap = big ? 5 : 4; D.sts.push({ x: r1(s.x - nx * gap), z: r1(s.z - nz * gap), ry: r1(Math.atan2(-nz, nx)), s: big ? 1 : 0.72 }); occupied.push({ x: p.x, z: p.z, r: 14 }); continue; }
    // cranes near a quay stand on the quay rails; those further inland keep their mapped place
    const px = s.d < 26 ? s.x - nx * 9.5 : p.x, pz = s.d < 26 ? s.z - nz * 9.5 : p.z, face = Math.atan2(-nz, nx);
    D.cranes.push({ x: r1(px), z: r1(pz), ry: r1(face), yaw: r1((g() - 0.5) * 2.2 + (g() < 0.25 ? 1.6 : 0)), c: Math.floor(g() * 8), v: g() < 0.5 ? 0 : 1, move: g() < 0.22 ? 1 : 0 }); occupied.push({ x: px, z: pz, r: 9 });
  }
  // yard gantries + container blocks between crane rail pairs
  if (ar.id === 'port_containers') {
    const rail = new Map(loadOsm('rail').filter((e) => e.type === 'way').map((e: any) => [e.id, project(e.geometry)]));
    const pairs: [number, number][] = [[1035205222, 1035205223], [1035205224, 1035205225], [1035205226, 1035205227], [1035205228, 1035205229], [1035205230, 1035205231], [1035205232, 1035205233], [1035205234, 1035205235], [1035205240, 1035205247]];
    const g = rngFor('blocks');
    const block = (ax: number, az: number, bx: number, bz: number, w: number, cranes: number, dens = 1) => {
      const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, ang = Math.atan2(ux, uz); // rotation.y turning +Z onto u
      const rows = Math.min(8, Math.floor((w - 5) / 2.75)); D.blocks.push({ x: r1(ax), z: r1(az), ux: r1(ux * 1e3) / 1e3, uz: r1(uz * 1e3) / 1e3, L: r1(L), rows, w: r1(w), dens, seed: D.blocks.length + 1 });
      for (let k = 0; k < cranes; k++) { const s = L * ((k + 0.3 + g() * 0.4) / cranes); D.yard.push({ x: r1(ax + ux * s), z: r1(az + uz * s), ry: r1(ang), s: r1(w / 23.5) }); }
      for (let s = 0; s <= L; s += 14) occupied.push({ x: ax + ux * s, z: az + uz * s, r: w / 2 + 1 });
    };
    pairs.forEach(([a, b], i) => { const A = rail.get(a)!, B = rail.get(b)!; let B0 = [B[0], B[1]], B1 = [B[B.length - 2], B[B.length - 1]]; const A0 = [A[0], A[1]], A1 = [A[A.length - 2], A[A.length - 1]]; if (Math.hypot(A0[0] - B0[0], A0[1] - B0[1]) > Math.hypot(A0[0] - B1[0], A0[1] - B1[1])) [B0, B1] = [B1, B0]; const L = Math.hypot(A1[0] - A0[0], A1[1] - A0[1]); const nx = -(A1[1] - A0[1]) / L, nz = (A1[0] - A0[0]) / L, w = Math.abs((B0[0] - A0[0]) * nx + (B0[1] - A0[1]) * nz); console.log('  block', i, 'gauge', w.toFixed(1), 'L', L.toFixed(0)); block((A0[0] + B0[0]) / 2, (A0[1] + B0[1]) / 2, (A1[0] + B1[0]) / 2, (A1[1] + B1[1]) / 2, w, i === 7 ? 3 : 1); });
    // open stacks on the new eastern yard, parallel to the last pair
    const A = rail.get(1035205240)!; const L = Math.hypot(A[A.length - 2] - A[0], A[A.length - 1] - A[1]); const ux = (A[A.length - 2] - A[0]) / L, uz = (A[A.length - 1] - A[1]) / L, s = uz > 0 ? 1 : -1, tx = s > 0 ? A[0] : A[A.length - 2], tz = s > 0 ? A[1] : A[A.length - 1], dx = ux * s, dz = uz * s;
    for (const [off, a, b, w] of [[-26, 20, 280, 22], [-60, 60, 270, 22], [60, 10, 280, 18]] as number[][]) block(tx + dz * off + dx * a, tz - dx * off + dz * a, tx + dz * off + dx * b, tz - dx * off + dz * b, w, 0, 0.8);
    block(tx + dz * 12 - dx * 250, tz - dx * 12 - dz * 250, tx + dz * 12 - dx * 30, tz - dx * 12 - dz * 30, 24, 1, 0.7);
  }
  // silo galleries: chain over the tops, a work tower, a line to the quay with a ship loader
  const groups: any[][] = [];
  for (const s of D.silos) { const g = groups.filter((q) => q.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < (o.r + s.r) * 1.7)); const m = [s, ...g.flat()]; for (const q of g) groups.splice(groups.indexOf(q), 1); groups.push(m); }
  for (const G of groups) {
    if (G.length < 4) continue; let mx = 0, mz = 0; for (const s of G) { mx += s.x / G.length; mz += s.z / G.length; } let a = 0, b = 0, c = 0; for (const s of G) { a += (s.x - mx) ** 2; b += (s.x - mx) * (s.z - mz); c += (s.z - mz) ** 2; }
    const th = 0.5 * Math.atan2(2 * b, a - c), ux = Math.cos(th), uz = Math.sin(th), pr = (s: any) => (s.x - mx) * ux + (s.z - mz) * uz, pw = (s: any) => -(s.x - mx) * uz + (s.z - mz) * ux;
    const med = G.map(pw).sort((p, q) => p - q), spread = med[med.length - 1] - med[0], rows = spread > G[0].r * 1.4 ? [G.filter((s) => pw(s) < 0), G.filter((s) => pw(s) >= 0)] : [G]; const top = G[0].h + (G[0].steel ? G[0].r * 0.5 : 0) + 3.2; const ends: number[][] = [];
    for (const R of rows) { if (R.length < 2) continue; R.sort((p, q) => pr(p) - pr(q)); for (let i = 1; i < R.length; i++) D.galleries.push({ a: [R[i - 1].x, top, R[i - 1].z], b: [R[i].x, top, R[i].z], w: 2.6 }); ends.push([R[R.length - 1].x, R[R.length - 1].z, R[0].x, R[0].z]); }
    if (!ends.length) continue; // tower at the end nearest to the quay
    const e0 = [ends.reduce((p, q) => p + q[0], 0) / ends.length, ends.reduce((p, q) => p + q[1], 0) / ends.length], e1 = [ends.reduce((p, q) => p + q[2], 0) / ends.length, ends.reduce((p, q) => p + q[3], 0) / ends.length], d0 = nearSeg(coast, e0[0], e0[1]).d, d1 = nearSeg(coast, e1[0], e1[1]).d, sg = d0 < d1 ? 1 : -1, E = sg > 0 ? e0 : e1, tw = [E[0] + ux * sg * (G[0].r + 8), E[1] + uz * sg * (G[0].r + 8)];
    if (nearSeg(coast, tw[0], tw[1]).d < 8) continue; D.towers ??= []; D.towers.push({ x: r1(tw[0]), z: r1(tw[1]), ry: r1(-th), h: r1(top + 9) }); occupied.push({ x: tw[0], z: tw[1], r: 8 }); for (const e of ends) D.galleries.push({ a: [sg > 0 ? e[0] : e[2], top, sg > 0 ? e[1] : e[3]], b: [r1(tw[0]), top, r1(tw[1])], w: 2.6 });
    const q = nearSeg(coast, tw[0], tw[1]); if (q.d < 170) { const nx = (q.x - tw[0]) / q.d, nz = (q.z - tw[1]) / q.d; D.galleries.push({ a: [r1(tw[0]), top - 6, r1(tw[1])], b: [r1(q.x - nx * 7), 17, r1(q.z - nz * 7)], w: 3 }); D.loaders ??= []; D.loaders.push({ x: r1(q.x - nx * 7), z: r1(q.z - nz * 7), ry: r1(Math.atan2(-nz, nx)) }); occupied.push({ x: q.x, z: q.z, r: 10 }); }
  }
  if (ar.id === 'port_peresyp') for (const e of loadOsm('buildings')) if (CONVEYORS['w' + e.id]) { const q = minRect(toPolygons(e)[0].outer); if (e.id === 202334173) { D.galleries.push({ a: [-955, 17, -2391], b: [-1034, 20, -2396], w: 5 }, { a: [-1034, 20, -2396], b: [-1088, 23, -2365], w: 5 }, { a: [-1088, 23, -2365], b: [-1083, 23, -2230], w: 5 }, { a: [-1083, 23, -2230], b: [-1080, 14, -2168], w: 5 }); continue; } if (e.id === 202301993) { D.galleries.push({ a: [-1144, 24, -2155], b: [-1118, 20, -2115], w: 4 }, { a: [-1118, 20, -2115], b: [-1026, 16, -2115], w: 4 }); continue; } const dx = Math.cos(-q.ry) * q.L / 2, dz = Math.sin(-q.ry) * q.L / 2; D.galleries.push({ a: [r1(q.x - dx), 15, r1(q.z - dz)], b: [r1(q.x + dx), 15, r1(q.z + dz)], w: r1(Math.min(6, q.D)) }); }
  // wagons on port sidings
  const rg = rngFor(ar.id, 'wagons');
  for (const e of loadOsm('rail') as any[]) {
    if (e.type !== 'way' || !['rail', 'disused'].includes(e.tags.railway) || e.tags.usage === 'main' || e.tags.tunnel || e.tags.bridge) continue; const p = project(e.geometry); let L = 0; for (let i = 2; i < p.length; i += 2) L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); if (L < 70 || rg() < 0.35) continue;
    const kinds = ar.id === 'port_oil' ? [1, 1, 1, 0] : [0, 0, 1, 2, 2], kind = kinds[Math.floor(rg() * kinds.length)], len = [15.0, 12.9, 14.3][kind], base = Math.floor(rg() * 4); let s = 12 + rg() * L * 0.3; const end = Math.min(L - 12, s + len * (4 + Math.floor(rg() * 12)));
    for (; s + len < end; s += len) { let d = s + len / 2, x = 0, z = 0, tx = 0, tz = 1; for (let i = 2; i < p.length; i += 2) { const l = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); if (d <= l) { x = p[i - 2] + (p[i] - p[i - 2]) * d / l; z = p[i - 1] + (p[i + 1] - p[i - 1]) * d / l; tx = (p[i] - p[i - 2]) / l; tz = (p[i + 1] - p[i - 1]) / l; break; } d -= l; }
      if (!inBox(ar.box, x, z) || nearSeg(roadsL, x, z).d < 9 || inBuilding(x, z, 2) || D.wagons.some((w: any) => Math.hypot(w.x - x, w.z - z) < 4.2) || (ar.id === 'port_karantyn' && z > 220 && x < 700)) continue; D.wagons.push({ x: r1(x), z: r1(z), ry: r1(Math.atan2(tx, tz)), k: kind, c: (base + (rg() < 0.3 ? 1 : 0)) % 4 }); occupied.push({ x, z, r: 5 }); } }
  // cargo heaps
  const HEAPS: Record<string, number[][]> = {
    port_karantyn: [[884, -112, 14, 7, 0], [905, -66, 13, 6, 0], [862, -72, 11, 6, 1], [930, -28, 9, 4, 1], [738, 158, 11, 5, 2], [930, 318, 12, 5.5, 3], [1012, 352, 12, 5, 3], [1090, 382, 10, 4.5, 2], [650, -20, 11, 5, 1], [690, -58, 11, 5, 0]],
    port_nova: [[62, -742, 9, 4, 2], [20, -690, 9, 4, 2], [115, -585, 10, 5, 1], [90, -545, 10, 5, 1], [60, -508, 9, 4, 3], [0, -520, 10, 4, 0]],
    port_peresyp: [[-852, -1712, 17, 8, 3], [-880, -1640, 15, 7, 3], [-830, -1660, 16, 8, 2], [-800, -1640, 13, 6, 2], [-930, -1650, 14, 6, 0], [-930, -1600, 13, 6, 0], [-990, -1700, 12, 5, 1], [-1000, -1580, 15, 7, 1], [-720, -1210, 13, 6, 0], [-680, -1130, 12, 5, 0], [-705, -1270, 12, 5, 1]],
    port_practical: [[-690, -1090, 12, 5, 2], [-450, -1040, 12, 5, 2], [-330, -1015, 9, 4, 1]],
  };
  for (const h of HEAPS[ar.id] ?? []) { let ok = false; for (const k of [1, 0.75, 0.55]) if (!ok && free(h[0], h[1], h[2] * k)) { D.heaps.push({ x: h[0], z: h[1], r: r1(h[2] * k), h: r1(h[3] * k), k: h[4] }); occupied.push({ x: h[0], z: h[1], r: h[2] * k }); ok = true; } if (!ok) console.log('  heap blocked', h[0], h[1]); }
  // floodlight masts along the quays and through the yards
  for (const l of coast) for (let i = 2; i < l.length; i += 2) { const L = Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]); if (L < 50) continue; const tx = (l[i] - l[i - 2]) / L, tz = (l[i + 1] - l[i - 1]) / L, n = Math.round(L / 85); for (let k = 0; k < n; k++) for (const s of [1, -1]) { const d = (k + 0.5) / n * L, x = l[i - 2] + tx * d - tz * 19 * s, z = l[i - 1] + tz * d + tx * 19 * s; if (!inBox(ar.box, x, z) || water.some((w) => pointInRing(x, z, w)) || !free(x, z, 1.4) || !landSide(x, z)) continue; D.masts.push({ x: r1(x), z: r1(z), h: 28 }); occupied.push({ x, z, r: 40 }); } }
  for (let x = ar.box[0] + 30; x < ar.box[2]; x += 95) for (let z = ar.box[1] + 30; z < ar.box[3]; z += 95) { if (!landSide(x, z) || !free(x, z, 1.4) || nearSeg(coast, x, z).d < 24) continue; if (ar.id === 'port_karantyn' && (z > 330 || (x < 640 && z > 150))) continue; if (ar.id === 'port_nova' && x < 20 && z > -480) continue; if (ar.id === 'port_practical' && z > -800 && x < -560) continue; if (ar.id === 'port_peresyp' && x < -1060) continue; if (ar.id === 'port_oil' && x < -1000) continue; D.masts.push({ x: r1(x), z: r1(z), h: 28 }); occupied.push({ x, z, r: 40 }); }
  // yard vehicles beside the service roads
  const vg = rngFor(ar.id, 'veh'); for (const l of roadsL) for (let i = 2; i < l.length; i += 2) { const L = Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]), x = (l[i] + l[i - 2]) / 2, z = (l[i + 1] + l[i - 1]) / 2; if (L < 40 || !inBox(ar.box, x, z) || !landSide(x, z) || vg() > 0.5) continue; const tx = (l[i] - l[i - 2]) / L, tz = (l[i + 1] - l[i - 1]) / L, px = x - tz * 5.5, pz = z + tx * 5.5; if (inBuilding(px, pz, 4) || occupied.some((o) => Math.hypot(o.x - px, o.z - pz) < Math.min(o.r, 14) + 4) || nearSeg(coast, px, pz).d < 8 || nearSeg(roadsL, px, pz).d < 4) continue; if (ar.id === 'port_karantyn' && (z > 330 || x < 640 && z > 60)) continue; D.vehicles.push({ x: r1(px), z: r1(pz), ry: r1(Math.atan2(tx, tz)), k: ar.id === 'port_containers' && vg() < 0.4 ? 1 : 0, c: Math.floor(vg() * 4), load: vg() < 0.6 ? 1 : 0 }); }
  // moored ships: point on the coastline, offset to the water side
  const SHIPS: Record<string, any[]> = {
    port_containers: [{ t: 'box', at: [1762, -140], L: 208 }, { t: 'tug', at: [1176, 105] }],
    port_karantyn: [{ t: 'bulk', at: [1062, 362], L: 172, hull: 0x7a3a30, open: 3, cargo: 0x4a3a34 }, { t: 'tug', at: [660, -45] }, { t: 'tug', at: [632, -15] }],
    port_nova: [{ t: 'bulk', at: [128, -583], L: 186, hull: 0x2f4a5c, open: 1, cargo: 0xc9a24a }, { t: 'bulk', at: [100, -546 - 0], L: 0 }].filter((s) => s.L !== 0),
    port_practical: [{ t: 'tug', at: [-330, -590] }, { t: 'tug', at: [-365, -620] }, { t: 'tug', at: [-400, -650] }, { t: 'bulk', at: [-150, -575], L: 140, hull: 0x3f5f50 }],
    port_peresyp: [{ t: 'bulk', at: [-812, -1830], L: 190, hull: 0x24323c, open: 0, cargo: 0xd0ac58 }, { t: 'bulk', at: [-800, -2222], L: 130, hull: 0x8a4032 }],
    port_oil: [{ t: 'tug', at: [-400, -2470] }],
  };
  for (const s of SHIPS[ar.id] ?? []) { const q = nearSeg(coast, s.at[0], s.at[1]); let nx = -q.tz, nz = q.tx; if (landSide(q.x + nx * 12, q.z + nz * 12)) { nx = -nx; nz = -nz; } const B = s.t === 'box' ? 30 : s.t === 'tug' ? 9 : s.L * 0.155, off = B / 2 + 2.2; D.ships.push({ ...s, at: undefined, x: r1(q.x + nx * off), z: r1(q.z + nz * off), ry: Math.round(Math.atan2(-q.tz, q.tx) * 1e4) / 1e4 }); }
  const cx = (ar.box[0] + ar.box[2]) / 2, cz = (ar.box[1] + ar.box[3]) / 2, g = worldToGeo(cx, cz), dir = `src/landmarks/${ar.id}`; fs.mkdirSync(dir, { recursive: true });
  D.x = r1(cx); D.z = r1(cz); fs.writeFileSync(`${dir}/data.json`, JSON.stringify(D));
  const radius = Math.round(Math.hypot(ar.box[2] - ar.box[0], ar.box[3] - ar.box[1]) / 2);
  const box = (x: number, z: number, r: number) => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]].map(([a, b]) => { const q = worldToGeo(a, b); return [+q.lat.toFixed(6), +q.lon.toFixed(6)]; });
  const veg = [...D.heaps.map((h: any) => box(h.x, h.z, h.r)), ...D.cranes.map((h: any) => box(h.x, h.z, 8)), ...D.masts.map((h: any) => box(h.x, h.z, 2)), ...D.vehicles.map((h: any) => box(h.x, h.z, 6)), ...D.blocks.map((b: any) => { const w = b.w / 2 + 2, c = [[0, -w], [b.L, -w], [b.L, w], [0, w]]; return c.map(([s, t]) => { const q = worldToGeo(b.x + b.ux * s - b.uz * t, b.z + b.uz * s + b.ux * t); return [+q.lat.toFixed(6), +q.lon.toFixed(6)]; }); })];
  fs.writeFileSync(`${dir}/manifest.json`, JSON.stringify({ id: ar.id, name: ar.name, lat: +g.lat.toFixed(6), lon: +g.lon.toFixed(6), radius, loadDistance: 5200, lowDistance: 120, suppressOsm: sup.map((s) => ({ type: 'way', id: Number(s.slice(1)) })), clear: { vegetation: veg, props: veg, vehicles: veg, buildings: [] } }, null, 1));
  fs.writeFileSync(`${dir}/index.ts`, `// Data-driven port area; edit assets-src/port/build.ts and src/landmarks/port_lib/area.ts, not this file.\nimport { portArea } from '../port_lib/area';\nimport data from './data.json';\nexport default portArea(data as any);\n`);
  console.log(ar.id, Object.entries(D).filter(([, v]) => Array.isArray(v)).map(([k, v]: any) => k + ':' + v.length).join(' '), 'suppress', sup.length);
}
function landSide(x: number, z: number): boolean { // natural=coastline keeps land on the left (sea to the right)
  const q = nearSeg(coast, x, z); return (x - q.x) * q.tz - (z - q.z) * q.tx > 0;
}
