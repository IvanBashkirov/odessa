// Potemkin Stairs — 192 steps, 10 flights, flaring from 13.4 m to 21.6 m between stepped stone parapets on arcades.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import { Mason, defineMaterial, disposeTree, type LandmarkModule } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import { STAIR, STAIR_Z1, dukeFrame, halfWidth, stairDrop, GRANITE, STONE, LIME } from '../primorsky_lib/site';

defineMaterial('stairstone', { tex: ['concrete'], roughness: 0.88, normalScale: 0.6 });
const B = 5; // parapet blocks per flight
const wallW = (z: number) => STAIR.wallTop + (STAIR.wallBottom - STAIR.wallTop) * ((z - STAIR.z0) / (STAIR_Z1 - STAIR.z0));
interface Block { z0: number; z1: number; top: number; pier: boolean }
/** stepped parapet: level along each landing, big blocks down each flight */
function blocks(): Block[] {
  const out: Block[] = [{ z0: 10.4, z1: STAIR.z0 + 0.6, top: 1.0, pier: true }];
  let z = STAIR.z0, y = 0;
  STAIR.flights.forEach((n, f) => {
    const drop = n * STAIR.riser, a = z + 0.6, e = z + STAIR.run + 0.6;
    for (let i = 0; i < B; i++) out.push({ z0: a + ((e - a) * i) / B, z1: a + ((e - a) * (i + 1)) / B, top: 1.0 - y - (drop * (i + 1)) / B, pier: false });
    y += drop; z += STAIR.run;
    const L = f < 9 ? STAIR.landing : 2.4;
    out.push({ z0: z + 0.6, z1: z + L + (f < 9 ? 0.6 : 0), top: 1.0 - y, pier: true });
    z += L;
  });
  return out;
}

function make(ctx: GameContext, F: ReturnType<typeof dukeFrame>, lod: 0 | 1) {
  const b = new Mason('stairstone', GRANITE), rng = rngFor('potemkin');
  const ground = (x: number, z: number) => { const p = F.toWorld(x, z); return ctx.terrain.heightAt(p.x, p.z) - F.y; };
  const paint = () => b.color(rng() < 0.3 ? 0xbcb0a3 : rng() < 0.5 ? 0xacafa5 : 0xb4b0a6, 0.92 + rng() * 0.14);
  let z = STAIR.z0, y = 0;
  const N = lod ? 1 : 11;
  STAIR.flights.forEach((n, f) => {
    const t = STAIR.run / n;
    for (let i = 0; i < n; i++) {
      const h0 = halfWidth(z) + 0.05, h1 = halfWidth(z + t) + 0.05, y2 = y - STAIR.riser, last = i === n - 1, sh = (i % 2) * 0.5;
      for (let k = 0; k < N + (lod ? 0 : 1); k++) {
        const u0 = Math.max(-1, -1 + (2 * (k - sh)) / N), u1 = Math.min(1, -1 + (2 * (k + 1 - sh)) / N);
        if (u1 - u0 < 1e-3) continue;
        paint();
        const a = u0 * h0, c = u1 * h0, d = u0 * h1, e = u1 * h1, ed0 = u0 < -0.97 ? 0.6 : 1, ed1 = u1 > 0.97 ? 0.6 : 1;
        b.quad([a, y2, z], [c, y2, z], [c, y, z], [a, y, z], [0.7, 0.7, 0.96, 0.96]); // riser
        if (!last) b.quad([d, y2, z + t], [e, y2, z + t], [c, y2, z], [a, y2, z], [1.16 * ed0, 1.16 * ed1, 0.5 * ed1, 0.5 * ed0]); // tread, bright nosing, dark root
      }
      z += t; y -= STAIR.riser;
    }
    // landing: starts at the foot of the last riser
    const zs = z - t, ze = f < 9 ? z + STAIR.landing : z + 4.4, zl = f < 9 ? STAIR.landing : 4.4, rows = lod ? 1 : 5;
    for (let r = 0; r < rows; r++) for (let k = 0; k < N; k++) {
      const za = zs + ((ze - zs) * r) / rows, zb = zs + ((ze - zs) * (r + 1)) / rows, h0 = halfWidth(za) + 0.05, h1 = halfWidth(zb) + 0.05, u0 = -1 + (2 * k) / N, u1 = -1 + (2 * (k + 1)) / N;
      b.color(rng() < 0.4 ? 0xb8b0a4 : 0xaeaca3, 0.93 + rng() * 0.12);
      b.quad([u0 * h1, y, zb], [u1 * h1, y, zb], [u1 * h0, y, za], [u0 * h0, y, za], r === 0 ? [1, 1, 0.75, 0.75] : 1);
    }
    z = f < 9 ? z + zl : z;
  });
  // ── parapets
  const bl = blocks(), statics: StaticShape[] = [];
  for (const s of [-1, 1]) for (const q of bl) {
    const zm = (q.z0 + q.z1) / 2, hi = halfWidth(zm), w = wallW(Math.max(STAIR.z0, zm)), slope = (halfWidth(q.z1) - halfWidth(q.z0)) / (q.z1 - q.z0);
    const ry = Math.atan(slope) * s, L = q.z1 - q.z0, x = s * (hi + w / 2);
    const gnd = Math.min(ground(s * (hi + w + 0.5), q.z0), ground(s * (hi + w + 0.5), q.z1), -stairDrop(q.z1)) - 1.2;
    b.at({ x, z: zm, ry }, () => {
      b.mat('ashlar', STONE).color(STONE, 0.95 + rng() * 0.08);
      const inner = -stairDrop(Math.min(q.z1, STAIR_Z1)) - 0.3;
      b.shade((_X, Y) => { const g = -stairDrop(zm); return Y < q.top - 0.4 && Y > g - 0.2 ? 0.86 : 1; }, () => { b.box(-w / 2, gnd, -L / 2, w / 2, q.top - 0.2, L / 2, lod ? 'b' : 'bt'); });
      void inner;
      b.mat('stone', LIME).color(LIME, 0.94 + rng() * 0.08);
      // coping slab(s) with a light-catching chamfer
      const m = lod ? 1 : q.pier && L > 4 ? 3 : 1;
      for (let i = 0; i < m; i++) b.block(0, q.top - 0.2, -L / 2 + (L * (i + 0.5)) / m, w + 0.16, 0.2, L / m - 0.015, lod ? 0 : 0.045, true);
      if (!lod && q.pier) {
        // outer string course marking each landing
        b.box(s * (w / 2), q.top - 1.45, -L / 2, s * (w / 2 + 0.12), q.top - 1.25, L / 2, '');
      }
    });
    const ring = [[-w / 2, -L / 2], [w / 2, -L / 2], [w / 2, L / 2], [-w / 2, L / 2]].flatMap(([lx, lz]) => [x + lx * Math.cos(ry) + lz * Math.sin(ry), zm - lx * Math.sin(ry) + lz * Math.cos(ry)]);
    if (!lod) statics.push(F.poly(ring, gnd, q.top, 'stone'));
  }
  // ── arcades: blind arches of the transverse galleries on the outer faces
  if (!lod) {
    let za = STAIR.z0 + STAIR.run + 0.6, yy = -STAIR.flights[0] * STAIR.riser;
    for (let f = 0; f < 9; f++) {
      for (const s of [-1, 1]) for (const part of [0, 1]) {
        // under the landing (0) and under the upper half of the next flight (1)
        const w = part ? 2.6 : 3.7, zc = za + (part ? STAIR.landing + 1.7 : STAIR.landing / 2), top = yy - (part ? 2.1 : 1.55), xo = s * (halfWidth(zc) + wallW(zc));
        const g = ground(xo + s * 0.6, zc), h = Math.min(top - g, 5.2);
        if (h < 1.5) continue;
        const slope = (STAIR.halfBottom - STAIR.halfTop - 0.55) / (STAIR_Z1 - STAIR.z0);
        b.at({ x: xo + s * 0.03, z: zc, ry: s * (Math.PI / 2) + s * Math.atan(slope) * 1 }, () => {
          const op = { x: 0, y: g - 0.3, w, h: Math.min(h + 0.3, w / 2 + 3.4), arch: h > w / 2 + 0.4, rise: h > w / 2 + 0.4 ? undefined : h * 0.45 };
          b.mat('stone', 0xcdbd97); b.wall(-w / 2 - 0.45, w / 2 + 0.45, g - 0.6, op.y + op.h + 0.45, 0.22, [op], 0.2);
          b.box(-w / 2 - 0.45, op.y + op.h + 0.45, 0, w / 2 + 0.45, op.y + op.h + 0.46, 0.22, 'b');
          for (const e of [-1, 1]) b.box(e * (w / 2 + 0.45), g - 0.6, 0, e * (w / 2 + 0.44), op.y + op.h + 0.45, 0.22, 'b');
          b.mat('ashlar', 0x6d6350); b.shade((_x, Y) => (F ? Math.max(0.25, 0.75 - (Y - g) * 0.12) : 1), () => { b.quad([-w / 2, op.y, 0.03], [w / 2, op.y, 0.03], [w / 2, op.y + op.h, 0.03], [-w / 2, op.y + op.h, 0.03]); });
        });
      }
      yy -= STAIR.flights[f + 1] * STAIR.riser; za += STAIR.landing + STAIR.run;
    }
  }
  return { b, statics };
}

const mod: LandmarkModule = {
  build(ctx) {
    const F = dukeFrame(ctx, 0.05);
    const hi = make(ctx, F, 0), lo = make(ctx, F, 1);
    const object = hi.b.build(ctx, { frame: F, name: 'potemkin' });
    const low = lo.b.build(ctx, { frame: F, name: 'potemkin-low' });
    low.traverse((o) => { o.castShadow = false; });
    const h0 = STAIR.halfTop, h1 = STAIR.halfBottom;
    const surfaces = [F.surface([-h0 - 0.2, 10.4, h0 + 0.2, 10.4, h0 + 0.2, STAIR.z0, h1 + 0.2, STAIR_Z1, h1 + 0.2, STAIR_Z1 + 4.4, -h1 - 0.2, STAIR_Z1 + 4.4, -h1 - 0.2, STAIR_Z1, -h0 - 0.2, STAIR.z0], (_x, z) => -stairDrop(z), 1.2, 'stone')];
    return { object, low, collision: { statics: hi.statics, surfaces }, dispose() { disposeTree(object); disposeTree(low); } };
  },
};
export default mod;
void THREE;
