// Свято-Троїцький собор, Катерининська 55-А, the Greek church (1804–1808, Francesco Frapolli; wings 1840 and 1875, rebuilt by Todorov 1900–1908): shell limestone, Ionic porches, one dome, a bell tower with a spire at the west door.
// OSM: outline w160099639, dome w489068838, tower w489068837. The cross plan, four-column fronts, pilasters, single dome, spire and the stone are from uk.wikipedia; proportions and colours are interpretation.
import type { GameContext } from '@/core/api';
import { Frame, Mason, type LandmarkModule } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { House, apron, assemble, edges, nextFrame, outward, shrink, type Op } from '../hist_lib/lib';
import { GOLD, cross, cupola, nave, portico } from '../hist_lib/church';

const R = outward((osm as any).w160099639.polygons[0].outer as number[]), STONE = 0xe9dcb8, TRIM = 0xfaf5e6, PANEL = 0xf3ead2, ROOF = 0x5f7f74, DOME = 0x5c8577, BASE = -2.5, H0 = 9.6;
const WEST = Math.atan2(-0.9951, -0.0985), FRONT = { x: -228.6, z: 1304.45 }, TW = { x: -220.35, z: 1305.05 }, DM = { x: -189.7, z: 1307.55 };
const SIDES = edges(R).filter((e) => Math.abs(e.nz) > 0.9 && e.L > 13 && e.L < 15 && (e.z < 1290 || e.z > 1326));
export async function greek(H: House) {
  const { b, lod } = H; H.trim = TRIM; H.glow = 0xffd48c; H.doorMat = 'paint'; H.frame = 0xe4decb;
  await nave(H, R, H0, { gap: 4.4, wall: STONE, panel: PANEL, roof: ROOF, mat: 'hist_ashlar', ionic: true, door: (nx) => nx < -0.9 });
  await H.rest(); b.at({ x: FRONT.x, z: FRONT.z, ry: WEST }, () => portico(H, 10.6, 7.6, 2.6, { order: 'ionic', D: 0.86, back: 9, panel: PANEL, roof: ROOF }));
  for (const e of SIDES) { await H.rest(); b.at({ x: e.x, z: e.z, ry: e.ry }, () => portico(H, 9.4, 7.6, 0.75, { order: 'ionic', D: 0.8, back: 10, panel: PANEL, roof: ROOF })); }
  // bell tower: rusticated cube, open tier, small drum and a gilt spire
  const at = (fn: () => void) => b.at({ x: TW.x, z: TW.z, ry: WEST }, fn), S = 3.75; for (let k = 0; k < 4; k++) { await H.rest(); at(() => b.at({ ry: (k * Math.PI) / 2 }, () => { H.wall(-S, S, H0, 14.6, S, [{ x: 0, y: 11.3, w: 1.7, h: 1.7, k: 'circle', f: 'glazed', t: 0.22, tp: 0.1, lit: 0.8 }], { mat: 'hist_ashlar', c: STONE, depth: 0.35 }); H.wall(-3.3, 3.3, 14.6, 21.4, 3.3, [{ x: 0, y: 15.6, w: 2.5, h: 4.7, k: 'round', f: 'open', t: 0.28, tp: 0.12, key: true }], { mat: 'hist_ashlar', c: STONE, depth: 0.75 }); if (!lod) for (const x of [-2.75, -1.95, 1.95, 2.75]) H.col('ionic', x, 15.1, 3.3, 5.4, 0.56, { pilaster: true, depth: 0.16 }); })); }
  await H.rest(); at(() => { const sq = (s: number) => outward([-s, -s, s, -s, s, s, -s, s]); H.cornice(sq(S), 14, 0.7, 0.5, { closed: true }); H.cornice(sq(3.3), 20.8, 0.8, 0.6, { closed: true, dentils: lod ? undefined : 0.22 }); b.mat('plaster', PANEL); b.box(-3, 15.2, -3, 3, 15.4, 3, 'b'); b.box(-3, 20.6, -3, 3, 20.7, 3, 't'); b.mat('tin', ROOF); b.box(-S, 14.6, -S, S, 14.75, S, 'b'); b.box(-3.3, 21.5, -3.3, 3.3, 21.7, 3.3, 'b'); if (!lod) { b.mat('paint', 0x8a6a3c); const bell = (x: number, z: number, y: number, r: number) => b.lathe([[r, y], [r * 0.93, y + r * 0.18], [r * 0.68, y + r * 0.62], [r * 0.56, y + r * 1.25], [r * 0.1, y + r * 1.6], [r * 0.08, y + r * 2.2]], 12, { cx: x, cz: z }); bell(0, 0, 17.3, 0.85); for (const x of [-1, 1]) bell(x * 1.8, 0, 17.9, 0.42); b.mat('paint', 0x5d4632); b.box(-2.6, 19.1, -0.1, 2.6, 19.3, 0.1, ''); } });
  await H.rest(); const r = 1.9, n = 8, k = Math.tan(Math.PI / n) * r * 2; at(() => { for (let i = 0; i < n; i++) b.at({ ry: (i * Math.PI * 2) / n }, () => H.wall(-k / 2, k / 2, 21.6, 25.2, r, [{ x: 0, y: 22.5, w: 0.62, h: 1.9, k: 'round', t: 0.1, tp: 0.06, lit: 0.9, cols: 1, rows: 3 }], { mat: 'plaster', c: PANEL, depth: 0.2 })); b.mat('stone', TRIM); H.facet([[r, 24.7], [r + 0.35, 25], [r + 0.35, 25.2], [r - 0.2, 25.4]], n); b.mat('tin', DOME); b.lathe([[r + 0.1, 25.3], [r, 25.8], [1.45, 26.5], [0.72, 27.1], [0.5, 27.6]], lod ? 6 : 16); b.mat('gold', GOLD); b.lathe([[0.5, 27.6], [0.56, 27.75], [0.4, 27.9], [0.02, 34.6]], lod ? 4 : 10); cross(H, 34.5, 1.8); });
  // the dome on its drum over the crossing
  await H.rest(); b.mat('plaster', PANEL); b.at({ x: DM.x, z: DM.z, ry: WEST }, () => { b.box(-6.2, H0, -6.2, 6.2, 12.6, 6.2, 'b'); H.cornice(outward([-6.2, -6.2, 6.2, -6.2, 6.2, 6.2, -6.2, 6.2]), 12.2, 0.55, 0.4, { closed: true }); }); cupola(H, DM.x, DM.z, 12.8, 5.1, 4.8, { n: 12, onion: false, c: DOME, wall: PANEL, stars: false, ry: WEST });
}
const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const fw0 = new Frame(FRONT.x, 0, FRONT.z, 180 - (WEST * 180) / Math.PI), g = fw0.toWorld(0, 3.6), y0 = ctx.terrain.heightAt(g.x, g.z) + 0.14, f = new Frame(0, y0, 0, 180), fw = new Frame(FRONT.x, y0, FRONT.z, fw0.heading);
    const full = new Mason('stone', TRIM); await greek(new House(full, 0, rngFor('greek'))); await nextFrame(); const low = new Mason('stone', TRIM); await greek(new House(low, 1, rngFor('greek')));
    let sf: ReturnType<typeof apron>; full.at({ x: FRONT.x, z: FRONT.z, ry: WEST }, () => { sf = apron(ctx, full, fw, -8, 0.1, 8, 7, 0xbdb29f); });
    const p = new Mason('plaster'); p.prism(shrink(R, 0.3), BASE, H0 + 1.6); p.lathe([[5, 11], [5, 17.6], [4.6, 20.4], [2.6, 22.4], [0, 25]], 10, { cx: DM.x, cz: DM.z }); p.at({ x: TW.x, z: TW.z, ry: WEST }, () => { p.box(-3.6, 9, -3.6, 3.6, 21.5, 3.6); p.lathe([[1.9, 21], [1.9, 25.4], [0.5, 27.4], [0, 34]], 6); }); p.at({ x: FRONT.x, z: FRONT.z, ry: WEST }, () => p.box(-5.3, 7.5, 0, 5.3, 9.4, 3));
    const st = (o: { x: number; z: number; ry: number }, W: number, d: number) => { const q = new Frame(o.x, y0, o.z, 180 - (o.ry * 180) / Math.PI); return { s: [0, 1, 2].map((i) => { const x = W / 2 + 0.4 + i * 0.3, z1 = d + 0.5 + i * 0.33, z0 = i ? z1 - 0.33 : 0; return q.surface([-x, z0, x, z0, x, z1, -x, z1], () => 0.45 - i * 0.15, 1, 'granite'); }), c: [0, 1, 2, 3].map((i) => q.circle(-W / 2 + 0.4 + ((W - 0.8) * i) / 3, d, 0.46, 0, 7, 'stone')) }; };
    const parts = [st({ ...FRONT, ry: WEST }, 10.6, 2.6), ...SIDES.map((e) => st(e, 9.4, 0.75))], L = (u: number, v: number, y: number, i: number, r: number, kind = 'facade') => { const q = fw.toWorld(u, v); return { x: q.x, y, z: q.z, color: 0xffd6a0, range: r, intensity: i, kind }; }, sg = fw.toWorld(-5.9, 0.12);
    return assemble(ctx, { id: 'greek-church', f, full, low, proxy: p, statics: [f.poly(R, BASE, H0), ...parts.flatMap((q) => q.c)], surfaces: [sf!, ...parts.flatMap((q) => q.s)], lamps: [L(0, 1.4, 5.6, 1, 12, 'bulb'), L(-4, 4.4, 0.6, 0.8, 16), L(4, 4.4, 0.6, 0.8, 16), L(0, -8.2, 18, 1, 10)],
      signs: [{ t: 'Свято-Троїцький собор\nГрецька церква · 1808', style: 'plaque', x: sg.x, y: 2.2, z: sg.z, ry: WEST, h: 0.55 }] });
  },
};
export default mod;
