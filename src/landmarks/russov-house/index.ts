// Будинок Руссова (V. Shmidt, L. Chernyhov, 1897–1900), Sadova 21 on Soborna square: rose walls under a crust of cream stucco, caryatids, the domed corner of Haievskyi's pharmacy.
// Burned in 2009, rebuilt since. Outline from OSM w160458342. World-aligned frame, y = 0 the pavement at the corner. Division into bays and the ornament are interpretation.
import type { GameContext } from '@/core/api';
import { Frame, Mason, sculpt, type LandmarkModule, type V2 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { House, assemble, figures, nextFrame, outward, shrink, type Op } from '../hist_lib/lib';
import { heights, tenement, tower, type Tenement } from '../hist_lib/tenement';
import { caryatid } from '../bristol/caryatid';

const RING = outward((osm as any).w160458342.polygons[0].outer as number[]), CREAM = 0xf6ecd8, ROSE = 0xc98a7e;
const TW = { x: -708.35, z: 357.5, ry: Math.atan2(-0.36, 0.93) };
/** middle bays of the two fronts: x, z on the wall, facing, half width */
const BAYS = [{ x: -692.0, z: 361.75, ry: Math.atan2(-0.11, 0.994), w: 4.1 }, { x: -723.3, z: 349.05, ry: Math.atan2(-0.62, 0.785), w: 3.3 }];
const T: Tenement = {
  ring: RING, holes: [], fl: [5.4, 4.6, 4.3, 3.5], base: -2.5, gap: 3.5, wall: ROSE, ground: 0xe9d9be, trim: CREAM, yard: 0xd9c19c, roof: 0x6c7f78, street: (e) => e.nz > 0.5,
  skip: (x, z) => Math.hypot(x - TW.x, z - TW.z) < 4.35 || BAYS.some((b) => Math.hypot(x - b.x, z - b.z) < b.w + 0.75),
  op: (f, x, y, i) => f === 0 ? [{ x, y: 0.7, w: 2.3, h: 3.75, k: 'round', t: 0.22, tp: 0.12, key: true, lit: 0.9, cols: 2, rows: 2 }] : f === 1 ? [{ x, y: y + 0.65, w: 1.4, h: 2.85, t: 0.24, head: i % 2 ? 'pediment' : 'cornice', lit: 0.6 }] : f === 2 ? [{ x, y: y + 0.65, w: 1.4, h: 2.6, k: 'seg', rise: 0.25, t: 0.22, key: true, lit: 0.55 }] : [{ x, y: y + 0.6, w: 1.3, h: 2.0, k: 'round', t: 0.18, lit: 0.5 }],
  pilasters: { order: 'ionic', D: 0.52, every: 1 }, balcony: (f, i) => f === 1 ? i % 2 === 0 : f === 2 && i % 4 === 1, garland: (f, i) => f === 2 && i % 2 === 0, brackets: 0.9, parapet: 0.6,
};
const Y = heights(T), TOP = Y[4];
export async function russov(H: House) {
  const { b, lod } = H, A = caryatid(); H.frame = 0x6d4a35; await tenement(H, T);
  for (const [j, B] of BAYS.entries()) {
    const P = (fn: () => void) => b.at({ x: B.x, z: B.z, ry: B.ry }, fn), z = 0.65, W = B.w, sh = W * 0.55; await H.rest();
    P(() => {
      H.wall(-W, W, T.base, Y[1], z, [{ x: 0, y: 0.2, w: 2.2, h: 3.9, k: 'round', f: 'door', frame: 0x4a2c20, t: 0.24, key: true }], { mat: 'rustic', c: T.ground, depth: 0.5 });
      H.wall(-W, W, Y[1], TOP, z, [1, 2, 3].flatMap((f) => [-sh, sh].flatMap((x): Op[] => [{ x, y: Y[f] + 0.6, w: 1.35, h: f === 3 ? 2.1 : 2.85, k: f === 2 ? 'seg' : 'round', rise: f === 2 ? 0.25 : undefined, t: 0.2, tp: 0.12, key: true, lit: 0.8 }])), { mat: 'plaster', c: ROSE, depth: 0.4 });
      for (const s of [-1, 1]) b.at({ x: s * W, z: z / 2 - 0.1, ry: (s * Math.PI) / 2 }, () => { H.wall(-z / 2 - 0.1, z / 2 + 0.1, T.base, Y[1], 0, [], { mat: 'rustic', c: T.ground }); H.wall(-z / 2 - 0.1, z / 2 + 0.1, Y[1], TOP, 0, [], { mat: 'plaster', c: ROSE }); });
      for (const [y, h, p] of [[Y[1] - 0.2, 0.42, 0.28], [Y[3] - 0.12, 0.32, 0.18]]) H.string([W, 0, W, z, -W, z, -W, 0], y, h, p); H.cornice([W, 0, W, z, -W, z, -W, 0], TOP - 0.4, 0.95, 0.85, { dentils: lod ? undefined : 0.18 });
      for (const x of [-W + 0.35, 0, W - 0.35]) H.col('corinthian', x, Y[1] + 0.35, z, Y[3] - Y[1] - 0.5, 0.54, { pilaster: true, depth: 0.2 });
      // curved gable with a cartouche
      const y = TOP + 0.55, g: V2[] = [[W, 0], [W - 0.25, 0.9], [W * 0.62, 1.35], [W * 0.5, 2.5], [W * 0.25, 3.2], [0, 3.4]]; H.wall(0, 0, 0, 0, z - 0.15, [{ x: 0, y: y + 0.9, w: 1.25, h: 1.25, k: 'circle', f: 'glazed', t: 0.24, lit: 1 }], { mat: 'plaster', c: ROSE, outer: [...g.map(([x, v]) => [-x, y + v] as V2), ...g.slice(0, -1).reverse().map(([x, v]) => [x, y + v] as V2)].reverse(), depth: 0.25 }); b.mat('stone', CREAM); for (const s of [-1, 1]) for (let i = 0; i < g.length - 1; i++) b.bar([s * g[i][0], y + g[i][1] + 0.05, z - 0.2], [s * g[i + 1][0], y + g[i + 1][1] + 0.05, z - 0.2], 0.3, 0.42); b.box(-W, y - 0.1, z - 0.9, W, y + 0.7, z - 0.16, 'bs');
      if (!lod) { for (const s of [-1, 1]) { b.ellipsoid(s * 1.0, y + 1.5, z - 0.08, 0.16, 0.7, 0.14, 6, 5); b.lathe([[0.2, y + 0.8], [0.12, y + 1.0], [0.3, y + 1.45], [0.24, y + 1.65], [0.05, y + 1.75], [0, y + 2.05]], 9, { cx: s * (W - 0.4), cz: z - 0.3 }); } for (let i = 0; i < 7; i++) b.at({ y: y + 3.3, z: z - 0.15, rz: -((i - 3) / 3) * 1.15 }, () => b.ellipsoid(0, 0.38, 0, 0.1, 0.4, 0.1, 6, 5)); }
      // balcony on brackets or on the caryatids
      b.box(-W + 0.5, Y[1] - 0.05, z, W - 0.5, Y[1] + 0.24, z + 1.35, ''); b.box(-W + 0.55, Y[1] + 0.95, z + 1.1, W - 0.55, Y[1] + 1.08, z + 1.32, ''); for (const s of [-1, 1]) b.box(s * (W - 0.67) - 0.11, Y[1] + 0.95, z, s * (W - 0.67) + 0.11, Y[1] + 1.08, z + 1.2, ''); if (!lod) { const n = Math.round((W * 2 - 1.3) / 0.34); for (let i = 0; i <= n; i++) b.lathe([[0.06, 0], [0.1, 0.2], [0.045, 0.46], [0.07, 0.72]].map(([r, v]) => [r, v + Y[1] + 0.24] as V2), 5, { cx: -W + 0.65 + ((W * 2 - 1.3) * i) / n, cz: z + 1.21 }); }
      b.mat('granite', 0x86827b); for (const s of [-1, 1]) b.box(s * 1.35, T.base, 0, s * W, 0.65, z + 0.1, 'bn'); b.box(-1.5, T.base, 0, 1.5, 0.2, z + 0.7, 'bn');
    });
    if (j === 0) for (const s of [-1, 1]) { await H.rest(); P(() => { const S = (Y[1] - 0.05 - 1.35) / 1.86, zz = z + 0.72; b.mat('granite', 0x9a958c); b.block(s * 2.1, T.base, zz, 0.86, -T.base + 1.15, 0.86, 0.03); b.block(s * 2.1, 1.15, zz, 0.98, 0.15, 0.98, 0.03, true); b.mat('stone', CREAM); if (lod) { b.lathe([[0.4, 1.3], [0.25, Y[1]]], 6, { cx: s * 2.1, cz: zz }); return; } b.at({ x: s * 2.1, y: 1.34, z: zz - 0.02, sx: -s * S, sy: S, sz: S }, () => { sculpt(b, A.f, A.bounds, 0.034); }); }); }
    else P(() => { b.mat('stone', CREAM); for (const s of [-1, 1]) { b.box(s * 2.1 - 0.2, Y[1] - 0.8, z, s * 2.1 + 0.2, Y[1] - 0.05, z + 0.95, ''); b.box(s * 2.1 - 0.17, Y[1] - 1.5, z, s * 2.1 + 0.17, Y[1] - 0.8, z + 0.5, ''); } });
  }
  await H.rest(); tower(H, T, { ...TW, R: 3.1, n: 10, extra: 3.6, segs: 20, domeC: 0x7c918a, dome: [[3.5, 0], [3.35, 0.9], [2.95, 2.0], [2.3, 3.1], [1.5, 3.9], [0.95, 4.4], [0.95, 5.6], [1.25, 5.75], [0.95, 6.4], [0.3, 7.1], [0.07, 7.5], [0.05, 9.2]], out: (i) => i < 3 || i > 7,
    op: (f, y, k, i) => f < 4 && (i === 2 || i === 8) ? [] : f === 0 ? (i === 0 ? [{ x: 0, y: 0.2, w: k * 0.7, h: 3.9, k: 'round', f: 'door', frame: 0x4a2c20, t: 0.16, key: true }] : [{ x: 0, y: 0.7, w: k * 0.7, h: 3.4, k: 'round', t: 0.16, key: true, lit: 1 }]) : f === 4 ? [{ x: 0, y: y + 1.0, w: k * 0.5, h: 1.8, k: 'round', t: 0.14, key: true, lit: 0.7 }] : [{ x: 0, y: y + 0.65, w: k * 0.62, h: f === 3 ? 2.1 : 2.8, k: f === 2 ? 'seg' : 'round', rise: f === 2 ? 0.22 : undefined, t: 0.15, key: true, lit: 0.8 }] });
  await H.rest(); if (!lod) b.at({ x: TW.x, z: TW.z, ry: TW.ry }, () => { b.mat('paint', 0xc9a250); b.ellipsoid(0, TOP + 12.2, 0, 0.2, 0.2, 0.2, 9, 6); for (let i = 0; i < 5; i++) b.at({ ry: ((i - 2) * Math.PI) / 5 }, () => { b.mat('stone', CREAM); b.lathe([[0.34, TOP + 5.0], [0.42, TOP + 5.35], [0.3, TOP + 5.75], [0.001, TOP + 5.85]], 10, { cz: 3.05 }); b.mat('glass', 0); b.lathe([[0.001, 0], [0.26, 0]], 10, { cz: 0 }); }); });
}
const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    await figures(); const y0 = ctx.terrain.heightAt(-709.5, 361.5) + 0.1, f = new Frame(0, y0, 0, 180), full = new Mason('stone', CREAM); await russov(new House(full, 0, rngFor('russov'))); await nextFrame(); const low = new Mason('stone', CREAM); await russov(new House(low, 1, rngFor('russov')));
    const p = new Mason('plaster'); p.prism(shrink(RING, 0.3), T.base, TOP + 1); p.lathe([[2.9, T.base], [2.9, TOP + 3.8], [2.6, TOP + 6], [0.9, TOP + 8.3], [0.9, TOP + 10], [0, TOP + 11.4]], 8, { cx: TW.x, cz: TW.z }); for (const B of BAYS) p.at({ x: B.x, z: B.z, ry: B.ry }, () => { p.box(-B.w + 0.15, T.base, -0.5, B.w - 0.15, TOP + 0.5, 0.5); p.box(-B.w * 0.5, TOP, -0.2, B.w * 0.5, TOP + 3.4, 0.4); p.box(-B.w + 0.6, Y[1], 0.5, B.w - 0.6, Y[1] + 1, 1.9, ''); });
    const F = (o: { x: number; z: number; ry: number }) => new Frame(o.x, y0, o.z, 180 - (o.ry * 180) / Math.PI), F0 = F(BAYS[0]), F1 = F(BAYS[1]), FT = F(TW), at = (g: Frame, x: number, z: number) => { const q = g.toWorld(x, z); return { x: q.x, z: q.z }; }, V = (g: Frame, x: number, y: number, z: number, i: number, r: number, kind = 'bulb') => ({ ...at(g, x, z), y, color: 0xffd29a, range: r, intensity: i, kind });
    return assemble(ctx, { id: 'russov-house', f, full, low, proxy: p, statics: [f.poly(RING, T.base, TOP), f.circle(TW.x, TW.z, 3.15, T.base, TOP), F0.rect(-4.1, -1, 4.1, 0.7, T.base, TOP), F1.rect(-3.3, -1, 3.3, 0.7, T.base, TOP), ...[-1, 1].map((s) => F0.circle(s * 2.1, 1.37, 0.5, T.base, 5, 'stone'))],
      lamps: [V(F0, 0, 4.7, 1.4, 1, 11), V(FT, 0, 4.9, 3.9, 1, 12), V(F1, 0, 4.7, 1.3, 0.9, 10), V(F0, 8, 0.5, 2.4, 0.8, 15, 'glow')],
      signs: [{ t: 'Аптека Гаєвського', style: 'plaque', ...at(FT, 0, 3.42), ry: TW.ry, y: 4.72, h: 0.42 }, { t: 'Будинок Руссова\n1900', style: 'plaque', ...at(F0, 3.1, 0.66), ry: BAYS[0].ry, y: 2.5, h: 0.42 }, { t: '21\nвул. Садова', style: 'house_number', ...at(F0, -3.1, 0.66), ry: BAYS[0].ry, y: 4.3, h: 0.32 }] });
  },
};
export default mod;
