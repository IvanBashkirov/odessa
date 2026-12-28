// Головна синагога «Ор Самеах» (F. Morandi, 1850-ті), Yevreiska 25 on the corner of Rishelievska: a long Florentine block of pale sand, two tiers of round arches,
// the prayer hall's great twin windows upstairs, a restrained attic with the Tablets of the Law. A sports hall for decades, a synagogue again since 1996.
// Rectangle from OSM w38072380. Local frame: +z = Yevreiska (north), +x = west, so Rishelievska is at -x; y = 0 the pavement at the door.
import type { GameContext } from '@/core/api';
import { Frame, Mason, type LandmarkModule } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import { House, assemble, edges, nextFrame, rectRing, type Op } from '../hist_lib/lib';

const X = 21.85, D = 26.15, SAND = 0xe2cfa4, TRIM = 0xf0e5cb, DARK = 0xd2ba8a, TOP = 15.0, BASE = -4, A = 'hist_ashlar', F1 = 5.4, CW = 6.6, CZ = 0.55;
const RING = rectRing(-X, -D, X, 0);
async function shul(H: House) {
  const { b, lod } = H; H.trim = TRIM; H.glow = 0xffd896; H.frame = 0x6b4f36;
  const big = (x: number, w = 2.5): Op => ({ x, y: F1 + 1.15, w, h: 6.3, k: 'round', f: 'tracery', lights: 2, t: 0.36, tp: 0.12, tc: TRIM, tc2: DARK, key: true, lit: 0.85 });
  const low = (x: number): Op => ({ x, y: 1.55, w: 1.5, h: 2.75, k: 'round', f: 'sash', t: 0.3, tp: 0.1, tc: TRIM, tc2: DARK, key: true, lit: 0.5 });
  for (const e of edges(RING)) {
    await H.rest(); const north = e.nz > 0.9, east = e.nx < -0.9, street = north || east, h = e.L / 2, ops: Op[] = [], xs: number[] = [];
    if (north) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) xs.push(s * (CW + 2.75 + i * 4.75)); else { const n = 5, w = (e.L - 2.4) / n; for (let i = 0; i < n; i++) xs.push(-h + 1.2 + w * (i + 0.5)); }
    const blank = e.nx > 0.9; if (!blank) for (const x of xs) { ops.push(big(x, street ? 2.5 : 2.1)); if (street) ops.push(low(x)); }
    b.at({ x: e.x, z: e.z, ry: e.ry }, () => {
      b.grounded(-1, 3, 0.75, () => { H.wall(-h, h, BASE, F1, 0, ops.filter((o) => o.y < F1), { mat: street ? A : 'hist_worn', c: SAND, depth: 0.5 }); H.wall(-h, h, F1, TOP, 0, ops.filter((o) => o.y > F1), { mat: street ? 'plaster' : 'hist_worn', c: street ? 0xe8d8b2 : SAND, depth: 0.5 }); });
      if (!street) return;
      H.string([h, 0, -h, 0], F1 - 0.2, 0.42, 0.3); H.string([h, 0, -h, 0], F1 + 0.85, 0.2, 0.14);
      if (!lod) { H.lombard([h, 0.04, -h, 0.04], TOP - 1.5, { gap: 0.86, h: 0.75, p: 0.2 }); b.mat(A, TRIM); for (const x of [-h + 0.5, h - 0.5]) for (let y = 1, i = 0; y < TOP - 1.7; y += 0.52, i++) b.box(x - (i % 2 ? 0.36 : 0.5), y, 0, x + (i % 2 ? 0.36 : 0.5), y + 0.47, 0.1, 'n');
        // slim half-columns between the great windows
        const m = xs.slice().sort((p, q) => p - q); for (let i = 0; i < m.length - 1; i++) if (m[i + 1] - m[i] < 6) H.col('corinthian', (m[i] + m[i + 1]) / 2, F1 + 1.05, 0.02, TOP - 1.7 - F1 - 1.05, 0.44, { pilaster: true, depth: 0.14 }); }
      H.cornice([h, 0, -h, 0], TOP - 0.6, 0.95, 0.85, { dentils: lod ? undefined : 0.19 });
    });
  }
  // ── the entrance bay, standing forward: three doors, a rose between two great windows, the attic
  await H.rest(); b.at({ z: CZ }, () => {
    const door = (x: number, w: number, hh: number): Op => ({ x, y: 0.75, w, h: hh, k: 'round', f: 'door', frame: 0x4d3322, t: 0.42, tp: 0.15, tc: TRIM, tc2: DARK, key: true });
    b.grounded(-1, 3, 0.75, () => H.wall(-CW, CW, BASE, F1, 0, [door(0, 2.1, 3.95), door(-4.1, 1.7, 3.6), door(4.1, 1.7, 3.6)], { mat: A, c: SAND, depth: 0.6 }));
    H.wall(-CW, CW, F1, TOP + 0.2, 0, [big(-4.35, 2.3), big(4.35, 2.3), { x: 0, y: F1 + 1.75, w: 4.2, h: 4.2, k: 'circle', f: 'tracery', lights: 6, t: 0.5, tp: 0.16, tc: TRIM, tc2: DARK, lit: 1 }], { mat: 'plaster', c: 0xe8d8b2, depth: 0.55 });
    H.string([CW, 0, -CW, 0], F1 - 0.2, 0.42, 0.34); H.string([CW, 0, -CW, 0], F1 + 0.85, 0.2, 0.16); H.lombard([CW, 0.04, -CW, 0.04], TOP - 1.5, { gap: 0.88, h: 0.75, p: 0.2 }); H.cornice([CW, -CZ, CW, 0, -CW, 0, -CW, -CZ], TOP - 0.6, 1.0, 0.9, { dentils: lod ? undefined : 0.19 });
    if (!lod) for (const x of [-6.1, -2.55, 2.55, 6.1]) H.col('corinthian', x, F1 + 1.05, 0.02, TOP - 1.7 - F1 - 1.05, 0.6, { pilaster: true, depth: 0.18 });
    // attic: a plain raised panel, scrolls at its ends, the Tablets on top
    b.mat('plaster', 0xe8d8b2); b.box(-4.6, TOP + 0.3, -1.1, 4.6, TOP + 2.1, 0.1, 'b'); H.cornice([4.6, -1.1, 4.6, 0.1, -4.6, 0.1, -4.6, -1.1], TOP + 1.95, 0.42, 0.32); b.mat('stone', TRIM); b.box(-3.9, TOP + 0.62, 0.1, 3.9, TOP + 1.72, 0.17, ''); b.box(-1.5, TOP + 2.3, -0.8, 1.5, TOP + 2.75, 0.2, 'b');
    for (const s of [-1, 1]) { if (!lod) { const spiral: [number, number, number][] = []; for (let i = 0; i <= 14; i++) { const t = i / 14; spiral.push([s * (4.7 + 1.75 * t), TOP + 0.55 + 1.35 * (1 - t) * (1 - t), -0.25]); } b.tube(spiral, 0.2, 6); b.lathe([[0.001, -0.2], [0.42, -0.2], [0.42, 0.2], [0.001, 0.2]].map(([r, v]) => [r, v + TOP + 0.55] as [number, number]), 10, { cx: s * 6.3, cz: -0.25 }); }
      H.wall(0, 0, 0, 0, 0.12, [], { mat: 'stone', c: 0xfaf4e6, outer: [[s * 0.42 - 0.38, TOP + 2.75], [s * 0.42 + 0.38, TOP + 2.75], [s * 0.42 + 0.38, TOP + 4.0], [s * 0.42 + 0.27, TOP + 4.27], [s * 0.42, TOP + 4.38], [s * 0.42 - 0.27, TOP + 4.27], [s * 0.42 - 0.38, TOP + 4.0]] }); b.mat('stone', 0xfaf4e6); b.box(s * 0.42 - 0.38, TOP + 2.75, -0.22, s * 0.42 + 0.38, TOP + 4.05, 0.11, 'b'); if (!lod) { b.mat('paint', 0xb08a3e); for (let i = 0; i < 5; i++) b.box(s * 0.42 - 0.24, TOP + 3.0 + i * 0.22, 0.12, s * 0.42 + 0.24, TOP + 3.06 + i * 0.22, 0.14, 'n'); } }
  });
  for (const s of [-1, 1]) { await H.rest(); b.at({ x: s * CW, z: CZ / 2, ry: (s * Math.PI) / 2 }, () => H.wall(-CZ / 2, CZ / 2, BASE, TOP, 0, [], { mat: A, c: SAND })); }
  await H.rest(); b.mat('granite', 0x8e897f); b.sweep([[0.18, BASE], [0.18, 0.75], [0, 1.0]], RING, 0, { closed: true }); for (const s of [-1, 1]) b.box(s * 5.0, BASE, 0, s * (CW + 0.15), 0.8, CZ + 0.18, 'bn');
  await H.rest(); H.tinRoof(RING, TOP + 0.3, -0.3, 8.8, 3.1, 0x8a918f); if (!lod) for (const [x, z] of [[-15, -17], [14, -18], [4, -21]]) { b.mat('hist_worn', 0xd8c7a0); b.box(x - 0.35, TOP + 2, z - 0.5, x + 0.35, TOP + 3.9, z + 0.5); b.mat('stone', 0xb9b2a4); b.box(x - 0.43, TOP + 3.9, z - 0.58, x + 0.43, TOP + 4.04, z + 0.58, ''); };
  await H.rest(); b.mat('granite', 0xa29b8d); for (let i = 0; i < 5; i++) b.box(-5.05 - i * 0.3, BASE, 0, 5.05 + i * 0.3, 0.75 - i * 0.15, CZ + 0.9 + i * 0.34, 'bn');
  if (!lod) { for (const x of [-6.0, 6.0]) { b.mat('paint', 0x2a2d2a); b.at({ x, y: 3.2, z: CZ }, () => { b.bar([0, 0.4, 0], [0, 0.55, 0.45], 0.05); b.box(-0.15, -0.12, 0.3, 0.15, -0.06, 0.6, ''); b.lathe([[0.2, 0.4], [0.05, 0.56], [0, 0.6]], 6, { cz: 0.45 }); b.mat('glass').color(0xffe2ae, 1); b.box(-0.12, -0.06, 0.33, 0.12, 0.4, 0.57, 'bt'); }); } H.gutter(-X + 1.3, 0.05, 0.1, TOP - 0.7); H.gutter(X - 1.3, 0.05, 0.1, TOP - 0.7); }
}
export { shul };
const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const ox = -112, oz = 1106.8, hd = 4.72, f0 = new Frame(ox, 0, oz, hd), g = f0.toWorld(0, 3.5), f = new Frame(ox, ctx.terrain.heightAt(g.x, g.z) + 0.1, oz, hd);
    const full = new Mason('stone', TRIM); await shul(new House(full, 0, rngFor('main-synagogue'))); await nextFrame(); const low = new Mason('stone', TRIM); await shul(new House(low, 1, rngFor('main-synagogue')));
    const p = new Mason('plaster'); p.prism(rectRing(-X + 0.3, -D + 0.3, X - 0.3, -0.3), BASE, TOP + 0.3); p.box(-CW + 0.2, BASE, -1, CW - 0.2, TOP + 0.3, CZ - 0.25); p.box(-4.4, TOP, -1, 4.4, TOP + 2.2, 0); p.box(-0.75, TOP + 2, -0.2, 0.75, TOP + 4.2, 0.05);
    const V = (x: number, y: number, z: number, i: number, r: number, kind = 'facade') => ({ x, y, z, color: 0xffd6a0, range: r, intensity: i, kind });
    return assemble(ctx, { id: 'main-synagogue', f, full, low, proxy: p, statics: [f.poly(RING, BASE, TOP), f.rect(-CW, -1, CW, CZ, BASE, TOP)], surfaces: [f.surface([-6.3, 0, 6.3, 0, 6.3, CZ + 2.3, -6.3, CZ + 2.3], (_x, z) => 0.75 - Math.max(0, Math.min(5, Math.ceil((z - CZ - 0.9) / 0.34))) * 0.15, 1, 'stone')],
      lamps: [V(-6, 3.35, CZ + 0.5, 1, 11, 'bulb'), V(6, 3.35, CZ + 0.5, 1, 11, 'bulb'), V(-13.5, 0.5, 3, 0.8, 18), V(13.5, 0.5, 3, 0.8, 18)],
      signs: [{ t: 'Головна синагога «Ор Самеах»', style: 'plaque', x: 0, y: TOP + 1.17, z: CZ + 0.19, h: 0.62 }, { t: '25\nвул. Єврейська', style: 'house_number', x: -X + 2.2, y: 4.4, z: 0.07, h: 0.32 }] });
  },
};
export default mod;
