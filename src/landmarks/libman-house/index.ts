// Будинок Лібмана (E. Mey, 1887–88), Preobrazhenska on the corner of Soborna square: pale ochre, long and even, the café on the ground floor under striped awnings, a small corner cupola with a roundel.
// Outline from OSM r5828015. World-aligned frame, y = 0 the pavement at the corner. Division into bays and the ornament are interpretation.
import type { GameContext } from '@/core/api';
import { Frame, Mason, type LandmarkModule } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { House, assemble, edges, nextFrame, outward, shrink } from '../hist_lib/lib';
import { heights, tenement, tower, type Tenement } from '../hist_lib/tenement';

const PO = (osm as any).r5828015.polygons[0], RING = outward(PO.outer as number[]), OCHRE = 0xdfc48e, CREAM = 0xf5edd9, TW = { x: -658.1, z: 364.7, ry: Math.PI / 4 - 0.02 };
const T: Tenement = {
  ring: RING, holes: PO.holes, fl: [5.0, 4.4, 4.1, 3.4], base: -2.5, gap: 3.05, wall: OCHRE, ground: 0xe8d6ae, trim: CREAM, yard: 0xd8c096, roof: 0x8e4b3a, street: (e) => (e.nz > 0.9 && e.z > 355) || (e.nx > 0.9 && e.x > -659 && e.L > 5),
  skip: (x, z) => Math.hypot(x - TW.x, z - TW.z) < 3.7,
  op: (f, x, y, i, n) => f === 0 ? (i === (n >> 1) ? [{ x, y: 0.15, w: 1.7, h: 3.7, k: 'round', f: 'door', frame: 0x54331f, t: 0.2, key: true }] : [{ x, y: 0.75, w: 1.95, h: 3.2, k: 'seg', rise: 0.3, t: 0.16, tp: 0.1, lit: 0.95 }]) : f === 1 ? [{ x, y: y + 0.65, w: 1.3, h: 2.6, t: 0.22, head: i % 3 === 1 ? 'pediment' : 'cornice', lit: 0.6 }] : f === 2 ? [{ x, y: y + 0.65, w: 1.25, h: 2.4, k: 'seg', rise: 0.2, t: 0.2, key: true, lit: 0.55 }] : [{ x, y: y + 0.6, w: 1.2, h: 1.9, t: 0.17, lit: 0.5 }],
  pilasters: { order: 'tuscan', D: 0.46, every: 1 }, balcony: (f, i) => (f === 1 && i % 3 === 1) || (f === 2 && i % 6 === 4), garland: (f, i) => f === 2 && i % 3 === 1, brackets: 0.8, parapet: 0.5,
};
const Y = heights(T), TOP = Y[4];
export async function libman(H: House) {
  const { b, lod } = H; H.frame = 0x7a4f35; await tenement(H, T);
  await H.rest(); tower(H, T, { ...TW, R: 2.5, n: 8, extra: 3.4, segs: 16, domeC: 0x74897f, dome: [[2.85, 0], [2.7, 0.7], [2.45, 1.5], [1.95, 2.3], [1.2, 2.95], [0.6, 3.3], [0.6, 4.1], [0.8, 4.2], [0.35, 4.8], [0.05, 5.1], [0.04, 6.6]], out: (i) => i < 3 || i > 5,
    op: (f, y, k, i) => f < 4 && (i === 2 || i === 6) ? [] : f === 0 ? (i === 0 ? [{ x: 0, y: 0.15, w: k * 0.7, h: 3.7, k: 'round', f: 'door', frame: 0x54331f, t: 0.16, key: true }] : [{ x: 0, y: 0.75, w: k * 0.66, h: 3.1, k: 'round', t: 0.15, key: true, lit: 1 }]) : f === 4 ? (i % 2 ? [{ x: 0, y: y + 1.0, w: 0.9, h: 1.7, k: 'round', t: 0.14, key: true, lit: 0.8 }] : [{ x: 0, y: y + 1.05, w: 1.45, h: 1.45, k: 'circle', f: 'glazed', t: 0.18, lit: 1, cols: 2, rows: 2 }]) : [{ x: 0, y: y + 0.65, w: k * 0.6, h: f === 3 ? 1.9 : 2.5, k: f === 2 ? 'seg' : 'round', rise: f === 2 ? 0.2 : undefined, t: 0.15, key: true, lit: 0.8 }] });
  // striped awnings of the café
  if (!lod) for (const e of edges(RING)) { if (!T.street(e)) continue; await H.rest(); b.at({ x: e.x, z: e.z, ry: e.ry }, () => { const n = Math.round(e.L / T.gap), w = e.L / n; for (let i = 0; i < n; i++) { const x = -e.L / 2 + w * (i + 0.5), wx = e.x + x * Math.cos(e.ry), wz = e.z - x * Math.sin(e.ry); if (T.skip(wx, wz) || i === n >> 1 || Math.hypot(wx - TW.x, wz - TW.z) > 17) continue; const m = 9, W = 2.3; b.mat('paint'); for (let j = 0; j < m; j++) { const x0 = x - W / 2 + (W * j) / m, x1 = x0 + W / m; b.color(j % 2 ? 0xf3ead6 : 0x8e2f35); b.quad([x0, 2.95, 1.35], [x1, 2.95, 1.35], [x1, 3.85, 0.1], [x0, 3.85, 0.1]); b.quad([x0, 3.83, 0.1], [x1, 3.83, 0.1], [x1, 2.93, 1.34], [x0, 2.93, 1.34], 0.7); b.quad([x0, 2.68, 1.36], [x1, 2.68, 1.36], [x1, 2.95, 1.36], [x0, 2.95, 1.36]); b.quad([x1, 2.68, 1.35], [x0, 2.68, 1.35], [x0, 2.95, 1.35], [x1, 2.95, 1.35]); } b.color(0x2b2d2c); for (const s of [-1, 1]) b.bar([x + (s * W) / 2, 2.8, 0.05], [x + (s * W) / 2, 2.93, 1.33], 0.03); } }); }
}
const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const y0 = ctx.terrain.heightAt(-656, 367.5) + 0.1, f = new Frame(0, y0, 0, 180), full = new Mason('stone', CREAM); await libman(new House(full, 0, rngFor('libman'))); await nextFrame(); const low = new Mason('stone', CREAM); await libman(new House(low, 1, rngFor('libman')));
    const p = new Mason('plaster'); p.prism(shrink(RING, 0.3), T.base, TOP + 0.9, { holes: T.holes }); p.lathe([[2.35, T.base], [2.35, TOP + 3.6], [2.1, TOP + 5.3], [0.6, TOP + 7], [0, TOP + 9]], 8, { cx: TW.x, cz: TW.z });
    const FT = new Frame(TW.x, y0, TW.z, 180 - (TW.ry * 180) / Math.PI), at = (x: number, z: number) => { const q = FT.toWorld(x, z); return { x: q.x, z: q.z }; }, V = (x: number, y: number, z: number, i: number, r: number, kind = 'facade') => ({ x, y, z, color: 0xffd29a, range: r, intensity: i, kind });
    return assemble(ctx, { id: 'libman-house', f, full, low, proxy: p, statics: [f.poly(RING, T.base, TOP), f.circle(TW.x, TW.z, 2.55, T.base, TOP)],
      lamps: [{ ...V(0, 4.4, 0, 1, 12, 'bulb'), ...at(0, 3.1) }, V(-668, 2.4, 366.0, 0.9, 13), V(-654.6, 2.4, 355, 0.9, 13)],
      signs: [{ t: 'Кав’ярня Лібмана', style: 'plaque', ...at(0, 2.78), ry: TW.ry, y: 4.33, h: 0.32 }, { t: '23\nвул. Преображенська', style: 'house_number', x: -653.9, z: 338, ry: Math.PI / 2 - 0.13, y: 4.2, h: 0.32 }] });
  },
};
export default mod;
