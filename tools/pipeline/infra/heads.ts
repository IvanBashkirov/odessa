// After every lamp and pole stands: light the dark stretches that are left, then bring lanterns that would hang inside a
// crown down below the leaves (and below 8 m on narrow old streets).
import { roads, underCrown, validPole, wallRay, wallFree, zoneAt, inPark, roadSeg, MAJOR } from './world.ts';
import { insts, lampNear, lampGrid, poleGrid, put, T, dirToHeading, headingToDir } from './out.ts';
import { LAMP_INFO } from '../../../src/systems/infra/format.ts';
import { lampVariant } from './ohl.ts';
import { buildChains } from './net.ts';
import { onWay, offWay, inFront, inView, inRing, level } from './levels.ts';
import { pointAlong } from '../../../src/shared/geom.ts';

const HOST = new Set<number>([T.OHL_STEEL, T.OHL_CONC, T.OHL_LATTICE, T.WOOD, T.UTIL_CONC]);
const hosted = new Set<object>(), dark = { pole: 0, post: 0, wall: 0, none: 0, samples: 0, before: 0, after: 0 };
const SP = 32, R = 21;
const lit = (x: number, z: number) => lampGrid.near(x, z, R).length > 0;
for (const c of buildChains(roads.filter((r) => r.cls !== 'service' && r.cls !== 'busway' && r.tags.lit !== 'no' && !r.tags.tunnel))) {
  if (c.len < 20) continue; const m = pointAlong(c.pts, c.len / 2), zone = zoneAt(m.x, m.z); if ((zone === 'village' || zone === 'other') && !MAJOR.test(c.cls) && c.lit !== 'yes') continue;
  let k = 0;
  for (let d = 8; d < c.len - 4; d += 8) {
    const p = pointAlong(c.pts, d); dark.samples++; if (lit(p.x, p.z)) continue; dark.before++; if (inRing(p.x, p.z) || inView(p.x, p.z)) continue;
    onWay(p.x, p.z, p.tx, p.tz); let done = false; const s0 = k % 2 ? 1 : -1;
    const near = level() === null ? poleGrid.near(p.x, p.z, c.hw + 9).filter((q) => HOST.has(q.d.i.type) && q.d.i.b === undefined && !hosted.has(q.d.i)) : [];
    for (const q of near) { const l = Math.hypot(p.x - q.x, p.z - q.z) || 1, along = (q.x - p.x) * p.tx + (q.z - p.z) * p.tz, hx = (p.x + p.tx * along - q.x) / l, hz = (p.z + p.tz * along - q.z) / l, n = Math.hypot(hx, hz); if (n < 0.2) continue; hosted.add(q.d.i); put(T.LAMP_ARM, q.x, q.z, dirToHeading(hx / n, hz / n), { y: 7.2, v: lampVariant(q.x, q.z) }); dark.pole++; done = true; break; }
    for (const s of [s0, -s0]) { if (done) break; const nx = -p.tz * s, nz = p.tx * s; for (let e = c.hw * 0.8; e < c.hw + 7; e += 0.25) { const x = p.x + nx * e, z = p.z + nz * e; if (inFront(x, z) || !validPole(x, z, { road: 0.3, occ: 1.2 })) continue; put(T.LAMP_CONC, x, z, dirToHeading(-nx, -nz), { v: lampVariant(x, z) }); dark.post++; done = true; break; } }
    if (level() === null) for (const s of [s0, -s0]) { if (done) break; const nx = -p.tz * s, nz = p.tx * s, w = wallRay(p.x, p.z, nx, nz, c.hw + 8); if (!w || w.b.h < 6.2) continue; const x = p.x + nx * w.d, z = p.z + nz * w.d; if (!wallFree(x, z, 5.6) || inRing(x, z)) continue; put(T.LAMP_ARM, x + w.nx * 0.03, z + w.nz * 0.03, dirToHeading(w.nx, w.nz), { y: 5.6, v: lampVariant(x, z) }); dark.wall++; done = true; }
    offWay(); if (done) k++; else dark.none++;
  }
  for (let d = 8; d < c.len - 4; d += 8) { const p = pointAlong(c.pts, d); if (!lit(p.x, p.z)) dark.after++; }
}
void SP; void inPark; void lampNear;
console.log('[heads] road samples farther than 21 m from any lamp:', dark);

let low = 0, moved = 0, still = 0; const hist: Record<string, number> = {};
const BARE: Record<number, number> = { [T.OHL_STEEL_LAMP]: T.OHL_STEEL, [T.OHL_CONC_LAMP]: T.OHL_CONC, [T.WOOD_LAMP]: T.WOOD, [T.UTIL_CONC_LAMP]: T.UTIL_CONC };
for (const i of insts.slice()) {
  const L = LAMP_INFO[i.type]; if (!L || L.kind !== 'cobra') continue; const h0 = i.type === T.LAMP_ARM ? i.y : L.h, D = headingToDir(i.hdg);
  let cap = Math.min(underCrown(i.x + D.x * L.arm, i.z + D.z * L.arm), underCrown(i.x + D.x * (L.arm - 1), i.z + D.z * (L.arm - 1)));
  const zone = zoneAt(i.x, i.z); if (zone === 'center' || zone === 'moldavanka') { let hw = 0; roadSeg.near(i.x, i.z, 12, (r, d) => { if (d < r.hw + 4) hw = Math.max(hw, r.hw); }); if (hw < 6.5) cap = Math.min(cap, 7.4); }
  if (cap >= h0 - 0.05) continue; if (cap < 4.9) still++; const h = Math.max(4.9, cap); low++; hist[Math.floor(h)] = (hist[Math.floor(h)] ?? 0) + 1;
  if (BARE[i.type]) { put(T.LAMP_ARM, i.x, i.z, i.hdg, { y: h, v: i.v, b: i.b, seed: i.seed }); i.type = BARE[i.type]; moved++; } else if (i.type === T.LAMP_ARM) i.y = h; else i.p = h;
}
console.log(`[heads] lanterns lowered under crowns or to 7.4 m on narrow streets: ${low} (re-hung on their pole ${moved}); crown lower than 4.9 m: ${still}`, hist);
