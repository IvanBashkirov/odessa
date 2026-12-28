// Low-voltage poles and drops in the private sector / Moldavanka, cables between buildings in the centre and the blocks.
import { roads, validPole, zoneAt, wallSeg, wallRay, wallFree, bandH, bldgs, bldgsNear, inPark, bldgAt, PointGrid, type Bldg } from './world.ts';
import { put, wire, spanFree, T, W, lampNear, dirToHeading, poleGrid } from './out.ts';
import { buildChains, MAJOR } from './net.ts';
import { onWay, offWay, inRing } from './levels.ts';
import { rngFor } from '../../../src/shared/rng.ts';
import { pointAlong, distToSegSq } from '../../../src/shared/geom.ts';

let nP = 0, nD = 0, nC = 0, nT = 0;
const served = new Set<Bldg>();
for (const c of buildChains(roads.filter((r) => /residential|unclassified|living_street|service|tertiary$/.test(r.cls) && r.tags.service !== 'parking_aisle' && r.tags.service !== 'drive-through' && !r.tags.tunnel && !r.tags.bridge))) {
  if (c.len < (c.cls === 'service' ? 55 : 30)) continue; const m = pointAlong(c.pts, c.len / 2), zone = zoneAt(m.x, m.z); if (inPark(m.x, m.z)) continue;
  if (!(zone === 'private' || zone === 'village' || zone === 'moldavanka')) continue; if (MAJOR.test(c.cls) && zone === 'moldavanka') continue; if (zone === 'moldavanka' && c.hw >= 4) continue;
  const rg = rngFor('util', c.ids[0]); const s0 = rg() < 0.5 ? 1 : -1; const wood = zone === 'village' ? rg() < 0.35 : rg() < 0.55; const four = rg() < 0.75; const sp = 34 + rg() * 5;
  let prev: { x: number; z: number; h: number; ax: number; az: number } | null = null; let k = 0, last = -99;
  for (let d = 6; d < c.len - 2;) {
    const p = pointAlong(c.pts, d); onWay(p.x, p.z, p.tx, p.tz); let q: { x: number; z: number; s: number } | null = null;
    for (const s of [s0, -s0]) { for (let e = c.hw * 0.7; e < c.hw + 3.5 && !q; e += 0.25) { const x = p.x - p.tz * s * e, z = p.z + p.tx * s * e; if (validPole(x, z, { road: 0.25, occ: 1.4, wall: 0.3 })) q = { x, z, s }; } if (q) break; }
    if (!q) { d += 3; if (d - last > 70) prev = null; continue; }
    const hx = p.tz * q.s, hz = -p.tx * q.s; // toward the road
    if (poleGrid.near(q.x, q.z, 13).length && k === 0) { d += 9; k = 0; if (d > c.len) break; }
    const lampHere = k % 2 === 0 && !lampNear(q.x, q.z, 24) && c.tags.lit !== 'no'; const trafo = !lampHere && k > 1 && k % 23 === 9;
    put(trafo ? T.POLE_TRAFO : wood ? (lampHere ? T.WOOD_LAMP : T.WOOD) : lampHere ? T.UTIL_CONC_LAMP : T.UTIL_CONC, q.x, q.z, dirToHeading(hx, hz), { v: 0 }); if (trafo) nT++; nP++; const h = wood || trafo ? 7.55 : 8.0;
    // crossarm runs across the lane direction: insulators at ±0.25/±0.6 along the normal
    if (prev) { const L = Math.hypot(q.x - prev.x, q.z - prev.z); if (L < 72) { const sg = L * L * 0.00052 + 0.12; for (const o of four ? [-0.6, -0.25, 0.25, 0.6] : [-0.3, 0.3]) wire(W.LV, prev.x + prev.ax * o, prev.z + prev.az * o, prev.h, q.x + hx * o, q.z + hz * o, h, sg * (0.9 + 0.2 * rngFor('sg', k, o, c.ids[0])()), 0); if (rngFor('tel', c.ids[0])() < 0.6) wire(W.CABLE, prev.x, prev.z, prev.h - 1.1, q.x, q.z, h - 1.15, sg * 1.5, 1); } }
    prev = { x: q.x, z: q.z, h, ax: hx, az: hz };
    // service drops to the nearest unserved houses
    let drops = 0; for (const b of bldgsNear(q.x, q.z, 26).filter((b) => b.area > 32 && b.levels <= 3 && !served.has(b)).map((b) => { let bd = 1e9, bx = 0, bz = 0; for (let i = 0, j = b.ring.length - 2; i < b.ring.length; j = i, i += 2) { const g = distToSegSq(q!.x, q!.z, b.ring[j], b.ring[j + 1], b.ring[i], b.ring[i + 1]); if (g.d2 < bd) { bd = g.d2; bx = b.ring[j] + (b.ring[i] - b.ring[j]) * g.t; bz = b.ring[j + 1] + (b.ring[i + 1] - b.ring[j + 1]) * g.t; } } return { b, d: Math.sqrt(bd), bx, bz }; }).sort((a, b) => a.d - b.d)) { if (b.d > 26 || b.d < 1.5 || drops >= 4) continue; served.add(b.b); drops++; nD++; const hh = Math.min(b.b.h - 0.25, b.b.levels <= 1 ? 2.95 : 5.2); if (!wallFree(b.bx, b.bz, hh)) continue; wire(W.SERVICE, q.x, q.z, h - 0.1, b.bx, b.bz, Math.max(2.6, hh), 0.12 + b.d * 0.028, 0); if (b.d > 8 && drops < 3) wire(W.SERVICE, q.x, q.z, h - 0.35, b.bx + 0.12, b.bz + 0.12, Math.max(2.5, hh - 0.12), 0.16 + b.d * 0.03, 0); }
    last = d; k++; d += sp;
  }
  offWay();
}
// ── cables across streets in the historic fabric
const crossed = new PointGrid<number>(32);
for (const c of buildChains(roads.filter((r) => /residential|tertiary$|secondary$|living_street|unclassified/.test(r.cls)))) for (let d = 14; d < c.len - 8; d += 9) {
  const p = pointAlong(c.pts, d), z0 = zoneAt(p.x, p.z); if (z0 !== 'center' && z0 !== 'moldavanka') continue; const rg = rngFor('xc', Math.round(p.x), Math.round(p.z)); if (rg() > (z0 === 'center' ? 0.2 : 0.28)) continue; if (crossed.near(p.x, p.z, 13).length) continue;
  const sk = (rg() - 0.5) * 0.5, nx = -p.tz * Math.cos(sk) - p.tx * Math.sin(sk), nz = p.tx * Math.cos(sk) - p.tz * Math.sin(sk); const A = wallRay(p.x, p.z, nx, nz, 19), B = wallRay(p.x, p.z, -nx, -nz, 19); if (!A || !B || A.b === B.b || A.b.h < 4 || B.b.h < 4) continue;
  if (!spanFree(p.x + nx * A.d, p.z + nz * A.d, p.x - nx * B.d, p.z - nz * B.d)) continue; crossed.add(p.x, p.z, 1); const top = Math.min(A.b.h, B.b.h) - 0.6, h = bandH(B.b, Math.min(top, 6.4 + rg() * 7), 5.9); if (h < 5.7 || A.b.h < 6.1) continue; const L = A.d + B.d, n = 1 + Math.floor(rg() * 3); const ha = bandH(A.b, h + (rg() - 0.4) * 1.4, 5.7);
  for (let i = 0; i < n; i++) { const o = i * 0.18; wire(i === 0 && rg() < 0.45 ? W.BUNDLE : W.CABLE, p.x + nx * A.d + p.tx * o, p.z + nz * A.d + p.tz * o, ha - i * 0.12, p.x - nx * B.d - p.tx * o * 2, p.z - nz * B.d - p.tz * o * 2, h - i * 0.3, L * (0.022 + rg() * 0.03), 1); } nC++;
}
// ── inside courtyards and between block roofs
for (const b of bldgs) {
  const z0 = zoneAt(b.cx, b.cz); const old = z0 === 'center' || z0 === 'moldavanka'; const blk = z0 === 'blocks' && b.levels >= 4 && b.area > 280; if (!old && !blk) continue; const rg = rngFor('yc', b.id, b.cx); if (rg() > (old ? 0.55 : 0.6)) continue;
  const n = b.ring.length / 2, tries = 5; for (let t = 0; t < tries; t++) { const i = Math.floor(rg() * n), j = (i + 1) % n; const ax = b.ring[i * 2], az = b.ring[i * 2 + 1], dx = b.ring[j * 2] - ax, dz = b.ring[j * 2 + 1] - az, l = Math.hypot(dx, dz); if (l < 3) continue; let nx = -dz / l, nz = dx / l; const q = 0.25 + rg() * 0.5, x = ax + dx * q, z = az + dz * q; if (bldgAt(x + nx * 0.4, z + nz * 0.4) === b) { nx = -nx; nz = -nz; } if (bldgAt(x + nx * 0.4, z + nz * 0.4)) continue;
    const hit = wallRay(x + nx * 0.3, z + nz * 0.3, nx, nz, old ? 24 : 75); if (!hit || hit.d < 4 || hit.b.h < 3.2 || (!old && (hit.b.levels < 4 || hit.d < 15))) continue; const ex = x + nx * (hit.d + 0.3), ez = z + nz * (hit.d + 0.3); if (!spanFree(x, z, ex, ez)) continue; let h1: number, h2: number; if (old) { h1 = bandH(b, 3.4 + rg() * 6); h2 = bandH(hit.b, 3.4 + rg() * 6); if (!wallFree(x, z, h1 - 0.5) || !wallFree(ex, ez, h2 - 0.5)) continue; } else { h1 = b.h + 0.4; h2 = hit.b.h + 0.4; } const sg = hit.d * (0.02 + rg() * 0.025), m = 1 + (rg() < 0.5 ? 1 : 0) + (old && rg() < 0.3 ? 1 : 0); for (let k = 0; k < m; k++) wire(k === 0 && rg() < 0.3 ? W.BUNDLE : W.CABLE, x + dx / l * k * 0.3, z + dz / l * k * 0.3, h1 - k * 0.15, ex - dx / l * k * 0.5, ez - dz / l * k * 0.5, h2 - k * 0.2, sg * (1 + k * 0.25), 1); nC++;
    if (old && rg() < 0.35 && !inRing(x, z) && !lampNear(x, z, 14)) { const y = Math.min(4.6, bandH(b, 3.9)); if (y > 2.4 && wallFree(x, z, y)) put(T.LAMP_WALL, x + nx * 0.03, z + nz * 0.03, dirToHeading(nx, nz), { y }); } break; }
}
void wallSeg; console.log(`[utility] poles ${nP} (trafo ${nT}) drops ${nD} cable runs ${nC}`);
