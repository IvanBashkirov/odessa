// Плоский дім / «ведьмин дом» — the Rafalovych house, Vorontsovskyi provulok 4. Outline exactly from OSM w160105829: the street front and the bare
// fire wall (OSM node n5137716853 «Брандмауер») meet at 56°, and the roof falls away from the street, so just north of the fire wall's own line
// the house is a sheet of plaster with windows in it and sky behind. World-aligned frame, y = 0 the pavement at that sharp corner.
import type { GameContext } from '@/core/api';
import { Frame, Mason, type LandmarkModule, type V2 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { House, assemble, edges, nextFrame, outward, type Op } from '../hist_lib/lib';

const R = outward((osm as any).w160105829.polygons[0].outer as number[]), OCHRE = 0xe0b468, TRIM = 0xf0e4c6, YARD = 0xd9c08c, STONE = 0xe2d3b0, TIN = 0x8a5b4c;
const FL = [4.5, 4.1, 3.7], TOP = 12.3, PAR = 0.9, BASE = -6.5, SLOPE = 0.155, TIP: V2 = [-172.05, -100.51], N: V2 = [-0.8577, 0.5142];
/** height of the lean-to roof: falls away from the street front */
const roofY = (x: number, z: number) => TOP - 0.05 - SLOPE * Math.max(0, (x - TIP[0]) * N[0] + (z - TIP[1]) * N[1]);
const P = (x: number, z: number) => { for (let i = 0; i < R.length; i += 2) if (Math.hypot(R[i] - x, R[i + 1] - z) < 0.6) return [R[i], R[i + 1]]; throw new Error('flat-house: outline changed'); };
/** street wing | wing round the yard */
const A = outward([P(-172.05, -100.51), P(-176.46, -100.73), P(-186.44, -101.22), P(-189.97, -101.07), P(-197.2, -108.69), P(-201.53, -116.96), P(-206.69, -126.81), P(-216.35, -129.67), P(-212.63, -143.36), P(-192.93, -135.33), P(-183.58, -119.74)].flat());
const B = outward([P(-189.97, -101.07), P(-205.95, -102.77), P(-228.3, -104.78), P(-225.56, -118.5), P(-210.24, -115.42), P(-209.27, -112.11), P(-207.95, -109.61), P(-205.55, -107.44), P(-202.46, -106.87), P(-199.72, -106.98), P(-197.2, -108.69)].flat()), TB = 9.9;

async function flat(H: House) {
  const { b, lod } = H; H.trim = TRIM; H.frame = 0xe4dcc8;
  const isFront = (e: { nx: number; nz: number }) => e.nx > 0.8 && e.nz < -0.4, side = (ring: number[], top: (x: number, z: number) => number, inner: (x: number, z: number) => boolean) => {
    for (const e of edges(ring)) {
      if (ring === A && isFront(e)) continue; if (inner(e.x, e.z)) continue;
      const ha = top(e.a[0], e.a[1]), hb = top(e.b[0], e.b[1]), h = e.L / 2; // local +x is the a end
      b.at({ x: e.x, z: e.z, ry: e.ry }, () => {
        const fire = e.nz > 0.9, party = e.nz < -0.5 && e.x < -195, outer: V2[] = [[-h, BASE], [h, BASE], [h, ha], [-h, hb]], ops: Op[] = [];
        if (!fire && !party && e.L > 2.5) { const n = Math.max(1, Math.round(e.L / 3.3)); for (let i = 0; i < n; i++) for (const y of [0.4, 4.2, 7.6]) { const x = -h + (e.L / n) * (i + 0.5); if (y + 2.2 < Math.min(ha, hb)) ops.push({ x, y, w: 1.1, h: 1.95, t: 0, lit: 0.5 }); } }
        H.wall(0, 0, 0, 0, 0, ops, { mat: fire && e.x > -191 ? 'ashlar' : 'hist_worn', c: fire ? (e.x > -191 ? STONE : 0xd9cbab) : YARD, outer, depth: 0.22 });
        if (fire && e.x > -191 && !lod) { // the fire wall: remains of plaster, the ghost of a roof that is gone, flues, one small window somebody knocked through
          b.mat('hist_worn', 0xd8b878); if (e.L > 8) { b.quad([-h + 0.6, 3.5, 0.02], [h, 3.5, 0.02], [h, 6.6, 0.02], [-h + 3.2, 6.2, 0.02]); b.mat('stone', 0xa79c86); b.bar([-h, 5.2, 0.04], [h, 8.2, 0.04], 0.05, 0.16); }
          if (e.L > 8) H.wall(-1.0, 0.6, 7.0, 8.9, 0.015, [{ x: -0.2, y: 7.3, w: 0.75, h: 1.15, t: 0, lit: 1, cols: 1, rows: 1 }], { mat: 'plaster', c: 0xcfc4a6, depth: 0.2 });
        }
      });
    }
  };
  side(A, roofY, (x, z) => x < -190 && x > -197 && z > -108 && z < -101.5); side(B, () => TB, (x, z) => x > -197 && z > -108 && z < -101.5);
  await H.rest(); b.mat('tin', TIN); b.cap([A], roofY); b.cap([B], TB); for (const e of edges(B)) if (e.L > 2) b.at({ x: e.x, z: e.z, ry: e.ry }, () => { b.mat('tin', TIN); b.box(-e.L / 2, TB - 0.12, 0, e.L / 2, TB + 0.04, 0.35, ''); });
  // ── the front: two runs of wall that meet at a very flat angle
  const fr = edges(A).filter(isFront).sort((p, q) => q.z - p.z);
  fr.forEach((e, k) => b.at({ x: e.x, z: e.z, ry: e.ry }, () => {
    const h = e.L / 2, n = k ? 6 : 7, w = e.L / n, door = k ? 3 : 2, drop = (x: number) => (k ? -1.2 : 0) + 0 * x; // local +x runs north (downhill) or south? decided by sill height below
    H.front(e.L, FL, BASE, n, (f, x, i, y) => {
      if (f === 0) { const cellar: Op[] = k && i < n ? [{ x, y: -1.15, w: 0.95, h: 0.6, k: 'seg', rise: 0.15, t: 0, f: 'lead', lit: 0.2 }] : []; return i === door ? [{ x, y: drop(x) * 0 + (k ? -0.9 : 0.18), w: 1.6, h: k ? 4.2 : 3.2, k: 'seg', rise: 0.3, f: 'door', frame: 0x55392a, t: 0.24, key: true }] : [{ x, y: 1.35, w: 1.2, h: 2.25, t: 0.14, lit: 0.5 }, ...cellar]; }
      return [{ x, y: y + (f === 1 ? 0.75 : 0.7), w: 1.2, h: f === 1 ? 2.45 : 2.05, t: 0.17, head: f === 1 ? (i % 2 ? 'pediment' : 'cornice') : undefined, lit: 0.55 }];
    }, (f) => ({ mat: f ? 'hist_worn' : 'rustic', c: f ? OCHRE : 0xdcb676, depth: 0.32 }));
    H.gutter(k ? -h + 0.12 : h - 0.7, 0, -1, TOP);
    void w;
  }));
  const path = [TIP[0], TIP[1], fr[0].L ? P(-183.58, -119.74)[0] : 0, P(-183.58, -119.74)[1], P(-192.93, -135.33)[0], P(-192.93, -135.33)[1]];
  const out = (() => { const dx = path[2] - path[0], dz = path[3] - path[1]; return dz * -N[0] + -dx * -N[1] > 0 ? path : [path[4], path[5], path[2], path[3], path[0], path[1]]; })();
  await H.rest(); b.mat('granite', 0x8a867d); b.sweep([[0.1, BASE], [0.1, 0.55], [0, 0.7]], out, 0); H.string(out, FL[0] - 0.2, 0.32, 0.2); H.string(out, FL[0] + FL[1] - 0.1, 0.2, 0.1);
  await H.rest(); H.cornice(out, TOP - 0.45, 0.75, 0.5, { dentils: lod ? undefined : 0.13 });
  // blocking course: from the street it hides the roof completely
  await H.rest(); b.mat('hist_worn', OCHRE); b.sweep([[0, 0], [0, PAR], [-0.28, PAR], [-0.28, -0.4]], out, TOP + 0.3); b.mat('tin', 0x8d9090); b.sweep([[0.06, 0], [0.06, 0.05], [-0.34, 0.05], [-0.34, 0]], out, TOP + 0.3 + PAR);
  await H.rest(); for (const [k, i] of [[0, 3], [0, 5], [1, 1], [1, 4]]) { const e = fr[k], n = k ? 6 : 7; b.at({ x: e.x, z: e.z, ry: e.ry }, () => H.balcony(-e.L / 2 + (e.L / n) * (i + 0.5), FL[0] + 0.62, 0, 2)); }
  await H.rest(); if (!lod) for (const [x, z] of [[-193, -118], [-200, -132]]) H.chimney(x, z, roofY(x, z), 1.4);
}
const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const f = new Frame(0, ctx.terrain.heightAt(-171, -101.5) + 0.1, 0, 180), full = new Mason('stone', TRIM); await flat(new House(full, 0, rngFor('flat-house'))); await nextFrame();
    const low = new Mason('stone', TRIM); await flat(new House(low, 1, rngFor('flat-house')));
    const p = new Mason('plaster'); p.prism(A, BASE, TOP, { topH: (x, z) => roofY(x, z) - 0.2 }); p.prism(B, BASE, TB - 0.2);
    for (const e of edges(A).filter((q) => q.nx > 0.8 && q.nz < -0.4)) p.at({ x: e.x, z: e.z, ry: e.ry }, () => p.box(-e.L / 2 + 0.05, TOP - 1, -0.32, e.L / 2 - 0.05, TOP + PAR + 0.25, -0.05, ''));
    const L = (x: number, z: number, y: number) => ({ x, y, z, color: 0xffcf92, range: 11, intensity: 0.9, kind: 'bulb' });
    return assemble(ctx, { id: 'flat-house', f, full, low, proxy: p, statics: [f.poly(R, BASE, TOP)], lamps: [L(-178.7, -113.2, 3.7), L(-187.6, -128.0, 3.3)],
      signs: [{ t: '4\nВоронцовський провулок', style: 'house_number', x: -172.05 - 0.515 * 1.4 + 0.15, y: 3.6, z: -100.51 - 0.857 * 1.4 - 0.09, h: 0.34, ry: Math.atan2(-N[0], -N[1]) }, { t: 'Будинок Рафаловича', style: 'plaque', x: -172.05 - 0.515 * 6.4 + 0.15, y: 2.4, z: -100.51 - 0.857 * 6.4 - 0.09, h: 0.3, ry: Math.atan2(-N[0], -N[1]) }] });
  },
};
export default mod;
