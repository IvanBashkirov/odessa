// Бродська синагога (O. Kolovych, 1863), Zhukovskoho 18: a heavy limestone block in the Florentine-Gothic taste, small domed turrets on the corners;
// for a century the city archive. Rectangle from OSM w327659088. Local frame: +z = the street (south), +x = east (Pushkinska), y = 0 the pavement at the door.
import type { GameContext } from '@/core/api';
import { Frame, Mason, type LandmarkModule, type V2 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import { House, apron, assemble, edges, nextFrame, rectRing, type Op } from '../hist_lib/lib';

const X = 17.25, D = 26.15, STONE = 0xddcda6, TRIM = 0xe9dec2, DARK = 0xc9b78d, TOP = 14.6, BASE = -4, A = 'hist_ashlar', TW = 1.75, TT = 18.2;
const RING = rectRing(-X, -D, X, 0);
async function synagogue(H: House) {
  const { b, lod } = H; H.trim = TRIM; H.glow = 0xffd896; H.frame = 0x6a5138;
  const tall = (x: number, w = 2.3, lit = 0.6): Op => ({ x, y: 5.9, w, h: 6.1, k: 'round', f: 'tracery', lights: 2, t: 0.38, tp: 0.12, tc: TRIM, tc2: DARK, lit }), small = (x: number): Op => ({ x, y: 1.55, w: 1.35, h: 2.5, k: 'round', f: 'sash', t: 0.24, tc: TRIM, tc2: DARK, lit: 0.45 });
  await H.rest(); for (const e of edges(RING)) b.at({ x: e.x, z: e.z, ry: e.ry }, () => {
    const h = e.L / 2, south = e.nz > 0.9, east = e.nx > 0.9, n = south || e.nz < -0.9 ? 7 : 5, w = (e.L - 3.4) / n, ops: Op[] = [];
    for (let i = 0; i < n; i++) { const x = -h + 1.7 + w * (i + 0.5), m = south && i === 3; if (m) continue; if (south && (i === 2 || i === 4)) ops.push({ x: x + (i === 2 ? -0.25 : 0.25), y: 1.5, w: 1.3, h: 2.6, k: 'round', t: 0.24, tc: TRIM, tc2: DARK, lit: 0.6 }, tall(x + (i === 2 ? -0.25 : 0.25), 1.9)); else ops.push(small(x), tall(x, east || south ? 2.2 : 1.8)); }
    if (south) ops.push({ x: 0, y: 0.75, w: 2.3, h: 3.9, k: 'round', f: 'door', frame: 0x4f3524, t: 0.55, tp: 0.16, tc: TRIM, tc2: DARK }, { x: 0, y: 6.1, w: 4.0, h: 4.0, k: 'circle', f: 'tracery', lights: 8, t: 0.45, tp: 0.12, tc: TRIM, tc2: DARK, lit: 1 });
    const g = 4.4, gt = TOP + 3.4, outer: V2[] = south ? [[-h, BASE], [h, BASE], [h, TOP], [g, TOP], [g, TOP + 0.9], [0, gt], [-g, TOP + 0.9], [-g, TOP], [-h, TOP]] : [[-h, BASE], [h, BASE], [h, TOP], [-h, TOP]];
    b.grounded(-1, 3, 0.7, () => H.wall(0, 0, 0, 0, 0, ops, { mat: A, c: STONE, depth: 0.5, outer }));
    // flat buttress strips between the windows, joined by round arches under the cornice
    if (!lod) { b.mat(A, STONE); for (let i = 0; i <= n; i++) { const x = -h + 1.7 + w * i; if (south && (i === 3 || i === 4)) continue; b.box(x - 0.36, BASE, 0, x + 0.36, TOP - 1.0, 0.24, 'bn'); } if (south) for (const s of [-1, 1]) { b.box(s * 3.1 - 0.42, BASE, 0, s * 3.1 + 0.42, TOP + 0.4, 0.42, 'bn'); b.mat('stone', TRIM); H.facet([[0.5, TOP + 0.4], [0.5, TOP + 1.6], [0.6, TOP + 1.7], [0.05, TOP + 3.2]], 4, s * 3.1, 0.05); b.mat(A, STONE); } }
    const runs = south ? [[h, g], [-g, -h]] : [[h, -h]]; for (const [p, q] of runs) { H.lombard([p, 0.05, q, 0.05], TOP - 1.35, { gap: 0.82, h: 0.8, p: 0.22 }); H.cornice([p, 0, q, 0], TOP - 0.55, 0.65, 0.55); H.battlements([p, 0.05, q, 0.05], TOP + 0.08, { c: STONE, w: 0.95, h: 0.62, t: 0.4 }); }
    H.string([h, 0, -h, 0], 4.95, 0.34, 0.3);
    if (south) { b.mat('stone', TRIM); for (const s of [-1, 1]) { b.bar([s * (g + 0.2), TOP + 0.85, 0.05], [0, gt + 0.2, 0.05], 0.6, 0.34); } if (!lod) { H.lombardGable(g, TOP + 0.9, gt); } b.mat('tin', 0x7d8584); b.quad([g, TOP + 0.9, -0.02], [g, TOP + 0.9, -7], [0, gt, -7], [0, gt, -0.02]); b.quad([-g, TOP + 0.9, -7], [-g, TOP + 0.9, -0.02], [0, gt, -0.02], [0, gt, -7]); }
  });
  await H.rest(); b.mat('granite', 0x8e897f); b.sweep([[0.2, BASE], [0.2, 0.75], [0, 1.0]], RING, 0, { closed: true });
  await H.rest(); H.tinRoof(RING, TOP + 0.2, -0.45, 8.5, 2.9, 0x7d8584);
  await H.rest(); for (const [sx, z] of [[-1, 0], [1, 0], [-1, -D], [1, -D]]) b.at({ x: sx * (X - 1.25), z: z ? z + 1.25 : -1.25 }, () => {
    b.mat(A, STONE); H.facet([[TW, BASE], [TW, TOP + 0.6]], 8); b.mat('granite', 0x8e897f); H.facet([[TW + 0.2, BASE], [TW + 0.2, 0.75], [TW, 1]], 8);
    const k = Math.tan(Math.PI / 8) * TW * 2; for (let i = 0; i < 8; i++) b.at({ ry: (i * Math.PI) / 4 }, () => { H.wall(-k / 2, k / 2, TOP + 0.6, TT, TW, [{ x: 0, y: TOP + 1.25, w: 0.7, h: 1.85, k: 'round', f: 'lead', t: 0.14, lit: 0.2 }], { mat: A, c: STONE, depth: 0.25 }); });
    b.mat('stone', TRIM); for (const [y, p] of [[4.95, 0.24], [TOP - 0.5, 0.35], [TT - 0.3, 0.3]]) H.facet([[TW, y], [TW + p, y + 0.2], [TW + p, y + 0.42], [TW, y + 0.5]], 8);
    b.mat('tin', 0x6f8580); H.facet([[1.72, TT + 0.15], [1.78, TT + 0.7], [1.6, TT + 1.35], [1.15, TT + 1.95], [0.5, TT + 2.35], [0.14, TT + 2.6], [0.04, TT + 3.6]], 8); if (!lod) { b.mat('gold', 0xc79c4a); b.ellipsoid(0, TT + 3.0, 0, 0.17, 0.17, 0.17, 9, 6); }
  });
  await H.rest(); b.mat('granite', 0xa29b8d); for (let i = 0; i < 5; i++) b.box(-2 - i * 0.3, BASE, -0.3, 2 + i * 0.3, 0.75 - i * 0.15, 1.15 + i * 0.35, 'bn');
}
const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const ox = 74.45, oz = 929.75, f0 = new Frame(ox, 0, oz, 186), g = f0.toWorld(0, 2.5), f = new Frame(ox, ctx.terrain.heightAt(g.x, g.z) + 0.1, oz, 186), full = new Mason('stone', TRIM); await synagogue(new House(full, 0, rngFor('brodska'))); await nextFrame(); const low = new Mason('stone', TRIM); await synagogue(new House(low, 1, rngFor('brodska')));
    const pave = apron(ctx, full, f, -18, 0, 18.5, 12, 0xaea48f), p = new Mason('plaster'); p.prism(rectRing(-X + 0.3, -D + 0.3, X - 0.3, -0.3), BASE, TOP + 0.9); for (const [x, z] of [[-1, -1.25], [1, -1.25], [-1, -D + 1.25], [1, -D + 1.25]]) p.lathe([[TW, BASE], [TW, TT + 0.6], [0.4, TT + 2.4], [0, TT + 3]], 8, { cx: x * (X - 1.25), cz: z });
    p.quad([-4.4, TOP + 0.9, -0.3], [4.4, TOP + 0.9, -0.3], [0, TOP + 3.4, -0.3], [0, TOP + 3.4, -0.3]);
    const V = (x: number, y: number, z: number, i: number, r: number, kind = 'facade') => ({ x, y, z, color: 0xffd6a0, range: r, intensity: i, kind });
    return assemble(ctx, { id: 'brodska-synagogue', f, full, low, proxy: p, statics: [f.poly(RING, BASE, TOP)], surfaces: [pave, f.surface([-2.6, 0, 2.6, 0, 2.6, 2.7, -2.6, 2.7], (_x, z) => 0.75 - Math.max(0, Math.min(5, Math.ceil((z - 1.15) / 0.35))) * 0.15, 1, 'stone')],
      lamps: [V(-2.1, 3.3, 0.7, 1, 10, 'bulb'), V(2.1, 3.3, 0.7, 1, 10, 'bulb'), V(-10, 0.5, 3, 0.8, 18), V(10, 0.5, 3, 0.8, 18)],
      signs: [{ t: 'Бродська синагога\n1863', style: 'plaque', x: 2.35, y: 2.5, z: 0.06, h: 0.44 }, { t: '18\nвул. Святослава Караванського', style: 'house_number', x: -14.1, y: 4.35, z: 0.3, h: 0.32 }] });
  },
};
export default mod;
