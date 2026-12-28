// Hotel Londonska, Prymorskyi 11 (F. Boffo, 1826-28; hotel since 1846): pale yellow Renaissance front with white surrounds and a glazed iron canopy.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import { Mason, Frame, disposeTree, castIronLamp, PROFILES, type LandmarkModule, type V3 } from '@/systems/landmarks/kit';
import { ringArea } from '@/shared/geom';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { dukeFrame } from '../primorsky_lib/site';
import { classicBuilding, type FacadeStyle } from '../primorsky_lib/facade';
import { plaque, registerLamps } from '../primorsky_lib/parts';

const POLY = (osm as any).r6438649.polygons[0] as { outer: number[]; holes: number[][] };
const TRIM = 0xf6f1e4, X0 = -173.1, X1 = -117.7, ZF = -20.25, XC = (X0 + X1) / 2, FL = [4.4, 4.7, 3.9];
const STYLE: FacadeStyle = {
  wall: 0xf0dca4, trim: TRIM, floors: FL, bay: 3.7, rustic: true, cornice: 1.25, dentils: true,
  win: [{ w: 1.4, h: 2.6, sill: 0.95, arch: true, keystone: true }, { w: 1.35, h: 2.7, sill: 0.8, head: 'pediment' }, { w: 1.3, h: 2.0, sill: 0.85, head: 'cornice' }],
  roof: { h: 2.2, inset: 4.4, color: 0x8b9490 }, attic: 0.7,
};
const mod: LandmarkModule = {
  build(ctx: GameContext) {
    const D = dukeFrame(ctx), at = D.toWorld(XC, ZF + 3), y = ctx.terrain.heightAt(at.x, at.z) + 0.2;
    const F = new Frame(D.x, y, D.z, D.heading), W = new Frame(0, y, 0, 180);
    // local outline: straight street front; the courtyard is joined to the back wall by a hairline cut so that one ring describes the whole block
    const hole = F.ringLocal(POLY.holes[0]), pts: number[][] = [[X1, ZF], [X0, ZF], [-175.2, -72.4], [-146.95, -73.68]];
    const h: number[][] = []; for (let i = 0; i < hole.length; i += 2) h.push([hole[i], hole[i + 1]]);
    // walk the courtyard from its back wall round to its back wall
    if (Math.abs(h[0][0] + 133.3) < 1 && Math.abs(h[1][0] + 160.6) < 1) { pts.push([-146.95, -63.8], ...h.slice(1), h[0], [-146.85, -63.8]); }
    pts.push([-146.85, -73.68], [-120.0, -74.9]);
    let ring = pts.flatMap(([x, z]) => { const p = F.toWorld(x, z); return [p.x, p.z]; });
    if (ringArea(ring) < 0) { const r: number[] = []; for (let i = ring.length - 2; i >= 0; i -= 2) r.push(ring[i], ring[i + 1]); ring = r; }
    const isFront = (a: number[], c: number[]) => { const p = F.toLocal(a[0], a[1]), q = F.toLocal(c[0], c[1]); return Math.abs(p.z - ZF) < 0.1 && Math.abs(q.z - ZF) < 0.1; };
    const n = ring.length / 2, front = Array.from({ length: n }, (_, i) => i).filter((i) => isFront([ring[i * 2], ring[i * 2 + 1]], [ring[((i + 1) % n) * 2], ring[((i + 1) % n) * 2 + 1]]));
    const shell = (lod: 0 | 1) => { const b = new Mason(); classicBuilding(b, ring, STYLE, (_i, _L, a, c) => {
      if (isFront(a, c)) return 'front'; const p = F.toLocal(a[0], a[1]), q = F.toLocal(c[0], c[1]);
      return Math.abs(p.x - q.x) < 0.02 && Math.abs(p.x + 146.9) < 0.1 ? 'skip' : 'plain'; }, rngFor('londonska'), { lod, base: -2.5, doors: front }); return b; };
    const object = new THREE.Group(), low = new THREE.Group();
    object.add(shell(0).build(ctx, { frame: W, name: 'londonska' })); low.add(shell(1).build(ctx, { frame: W, name: 'londonska-low', shadow: false }));

    // entrance: steps, glazed marquise on scrolled brackets, balcony above
    const b = new Mason(), E = new Frame(F.toWorld(XC, ZF).x, y, F.toWorld(XC, ZF).z, D.heading);
    b.mat('granite', 0x9b958b); b.box(-2.1, -1, 0, 2.1, 0.1, 1.5); b.box(-2.4, -1, 0, 2.4, -0.05, 1.85);
    b.mat('iron', 0x26332f);
    const zc = 3.0, wc = 3.3, yc = 3.75;
    b.bar([-wc, yc, zc], [wc, yc, zc], 0.07, 0.16); for (const x of [-wc, wc]) b.bar([x, yc + 0.35, 0], [x, yc, zc], 0.07, 0.1);
    for (let i = 1; i < 8; i++) { const x = -wc + (2 * wc * i) / 8; b.bar([x, yc + 0.35, 0], [x, yc, zc], 0.035, 0.06); }
    for (let i = 0; i < 33; i++) { const x = -wc + (2 * wc * i) / 32; b.bar([x, yc - 0.05, zc], [x, yc - (i % 2 ? 0.2 : 0.3), zc], 0.02); }
    for (const x of [-2.6, 2.6]) { b.tube([[x, yc - 1.1, 0.05], [x, yc - 0.95, 0.5], [x, yc - 0.5, 1.1], [x, yc - 0.02, 2.2]] as V3[], 0.03, 6); const s: V3[] = []; for (let i = 0; i <= 14; i++) { const a = i * 0.62, r = 0.34 * (1 - i / 17); s.push([x, yc - 0.45 + Math.sin(a) * r, 0.42 + Math.cos(a) * r]); } b.tube(s, 0.017, 5); }
    b.mat('clearglass', 0xd8ebe6); b.quad([-wc, yc + 0.02, zc], [wc, yc + 0.02, zc], [wc, yc + 0.37, 0], [-wc, yc + 0.37, 0]);
    b.mat('stone', TRIM); b.box(-3.9, FL[0] + 0.05, 0, 3.9, FL[0] + 0.3, 1.15, ''); b.sweep(PROFILES.string(0.2, 0.12), [3.9, 0, 3.9, 1.15, -3.9, 1.15, -3.9, 0], FL[0] + 0.1);
    for (const x of [-3.3, 3.3]) b.block(x, FL[0] - 0.55, 0.4, 0.3, 0.6, 0.8, 0.05);
    b.mat('iron', 0x26332f); const yb = FL[0] + 0.3; for (const [p, q] of [[[-3.85, 0], [-3.85, 1.1]], [[-3.85, 1.1], [3.85, 1.1]], [[3.85, 1.1], [3.85, 0]]]) { b.bar([p[0], yb + 0.95, p[1]], [q[0], yb + 0.95, q[1]], 0.05); b.bar([p[0], yb + 0.1, p[1]], [q[0], yb + 0.1, q[1]], 0.03); const L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.round(L / 0.14); for (let i = 0; i <= m; i++) { const x = p[0] + ((q[0] - p[0]) * i) / m, z = p[1] + ((q[1] - p[1]) * i) / m; b.bar([x, yb + 0.1, z], [x, yb + 0.95, z], 0.016); } }
    const lp: V3[] = []; for (const x of [-4.6, 4.6]) b.at({ x, y: -0.1, z: 2.2 }, () => { for (const g of castIronLamp(b, { globes: 3, h: 3.2 })) lp.push([g[0] + x, g[1] - 0.1, g[2] + 2.2]); });
    object.add(b.build(ctx, { frame: E, name: 'londonska-porch' }));
    plaque(ctx, object, E, 'ЛОНДОНСЬКА', 0, FL[0] + FL[1] + 0.3, 0.06, 0.62, 0, 5.2);
    const undo = registerLamps(ctx, 'landmark:londonska', [...lp.filter((_, i) => i % 3 === 0).map((p) => { const w = E.toWorld(p[0], p[2]); return { x: w.x, y: y + p[1], z: w.z, color: 0xffce96, range: 14, intensity: 1, kind: 'facade' }; }), ...[-20, 20].map((x) => { const w = E.toWorld(x, 2); return { x: w.x, y: y + 0.6, z: w.z, color: 0xffd9a6, range: 13, intensity: 0.7, kind: 'facade' }; })]);
    const statics: StaticShape[] = [{ kind: 'poly', ring, y0: y - 3, y1: y + 14.5, tag: 'building' }, ...[-4.6, 4.6].map((x) => E.circle(x, 2.2, 0.25, 0, 3.2, 'lamp'))];
    return { object, low, collision: { statics, surfaces: [E.surface([-2.1, 0, 2.1, 0, 2.1, 1.5, -2.1, 1.5], 0.1, 0.4, 'stone')] }, dispose() { undo(); disposeTree(object); disposeTree(low); } };
  },
};
export default mod;
