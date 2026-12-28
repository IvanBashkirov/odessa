// Інститут очних хвороб ім. В. П. Філатова, Французький бульвар 49/51: the long pale main block with its columned porch behind blue spruces and roses (late 1930s, finished after the war).
// OSM: outline w335331922, three storeys. Columns, spruces and roses from the city bible; order, window rhythm and ornament are interpretation.
import type { GameContext, StaticShape, SurfacePatch } from '@/core/api';
import type { VegetationApi } from '@/systems/vegetation/api';
import { Frame, Mason, type LandmarkModule, type V2 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { House, apron, assemble, edges, nextFrame, shrink, type Op } from '../hist_lib/lib';
import { hd, tidy, walls } from '../hist_lib/blocks';
import { rose, seat, strip } from '../hist_lib/iron';
import { gable } from '../hist_lib/church';

const R = tidy((osm as any).w335331922.polygons[0].outer as number[], 0.4), CREAM = 0xf0e7d0, TRIM = 0xfbf7ea, BASE = -2.5, FL = [4.9, 4.4, 4.1], TOP = 13.4;
const MAIN = edges(R).filter((e) => e.nx < -0.8 && e.z > 3738 && e.z < 3750).sort((p, q) => q.L - p.L)[0], T: V2 = [-MAIN.nz, MAIN.nx];
export async function institute(H: House) {
  const { b, lod } = H; H.trim = TRIM; H.frame = 0xe9e4d6; H.doorMat = 'paint'; const isMain = (e: { i: number }) => e.i === MAIN.i, front = (e: { nx: number }) => e.nx < -0.8;
  await walls(H, R, { floors: FL, base: BASE, gap: 3.5, ops: (e, f, x, _i, y): Op[] => { if (isMain(e)) return f === 0 ? (Math.abs(x) < 5.4 ? [{ x, y: 0.6, w: 1.7, h: 3.7, f: Math.abs(x) < 1 ? 'door' : 'glazed', k: 'round', frame: 0x5a3a26, t: 0.2, tp: 0.1, key: true, lit: 1, rows: 3 }] : []) : [{ x, y: y + 0.8, w: 1.5, h: 2.7, t: 0.16, tp: 0.07, lit: 0.6, cols: 2, rows: 2 }]; return [{ x, y: y + (f ? 0.85 : 1.25), w: 1.55, h: f ? 2.5 : 2.6, t: front(e) ? 0.17 : 0, tp: 0.07, head: front(e) && f === 1 ? 'cornice' : undefined, lit: 0.5, cols: 2, rows: 2, key: front(e) && f === 0 }]; }, skin: (f, e) => ({ mat: f ? 'plaster' : front(e) ? 'rustic' : 'plaster', c: f ? CREAM : 0xe2d6bb, depth: 0.32 }),
    after: (e, n) => { if (!front(e) || isMain(e) || n < 2) return; for (let i = 0; i <= n; i += 1) { const x = Math.max(-e.L / 2 + 0.4, Math.min(e.L / 2 - 0.4, -e.L / 2 + (e.L / n) * i)); b.mat('stone', TRIM); b.box(x - 0.32, 5.3, 0, x + 0.32, 12.4, 0.16, ''); b.box(x - 0.4, 12.4, 0, x + 0.4, 12.75, 0.24, ''); } } });
  await H.rest(); if (!lod) { b.mat('stone', 0x8f8a81); b.sweep([[0.16, BASE], [0.16, 0.75], [0, 0.9]], R, 0, { closed: true }); H.string(R, 4.85, 0.4, 0.22, TRIM, true); } H.cornice(R, 12.75, 0.75, 0.6, { closed: true, dentils: lod ? undefined : 0.3 }); await H.rest(); b.mat('plaster', CREAM); b.sweep([[0.05, 0], [0.05, 0.8], [-0.35, 0.8], [-0.35, 0]], R, TOP + 0.1, { closed: true }); H.tinRoof(shrink(R, 0.4), TOP + 0.2, 0, 4, 1.9, 0x7d8a86);
  // porch: six giant columns, entablature with the name, pediment with an eye in rays
  const W = MAIN.L - 0.2, d = 2.6; for (let i = 0; i < 6; i++) { await H.rest(); b.at({ x: MAIN.x, z: MAIN.z, ry: MAIN.ry }, () => { const x = -W / 2 + 0.7 + ((W - 1.4) * i) / 5; if (lod) { b.mat('stone', TRIM); b.box(x - 0.42, 0.5, d - 0.42, x + 0.42, 11.4, d + 0.42, 'bt'); } else H.col('ionic', x, 0.6, d, 10.9, 1.02, { segs: 18, flutes: 18 }); }); }
  await H.rest(); b.at({ x: MAIN.x, z: MAIN.z, ry: MAIN.ry }, () => {
    b.mat('stone', 0xa6a197); for (let i = lod ? 3 : 0; i < 4; i++) b.box(-W / 2 - 0.5 - i * 0.34, BASE, 0, W / 2 + 0.5 + i * 0.34, 0.6 - i * 0.15, d + 0.75 + i * 0.36, 'bn');
    b.mat('stone', TRIM); b.box(-W / 2, 11.5, 0, W / 2, 12.8, d + 0.55, '');
  });
  await H.rest(); b.at({ x: MAIN.x, z: MAIN.z, ry: MAIN.ry }, () => {
    H.cornice([W / 2, 0, W / 2, d + 0.55, -W / 2, d + 0.55, -W / 2, 0], 12.7, 0.75, 0.65, { dentils: lod ? undefined : 0.26 });
  });
  const y = 13.45, r = 2.5; await H.rest(); b.at({ x: MAIN.x, z: MAIN.z, ry: MAIN.ry }, () => {
    gable(H, [[-W / 2 - 0.3, y], [W / 2 + 0.3, y], [0, y + r]], d + 0.35, 0.6, { c: 0xf4eddb, edge: TRIM }); b.mat('tin', 0x7d8a86); b.quad([W / 2 + 0.5, y, d], [W / 2 + 0.5, y, -3.5], [0, y + r, -3.5], [0, y + r, d]); b.quad([-W / 2 - 0.5, y, -3.5], [-W / 2 - 0.5, y, d], [0, y + r, d], [0, y + r, -3.5]); 
  });
  if (lod) return; await H.rest(); b.at({ x: MAIN.x, z: MAIN.z, ry: MAIN.ry }, () => {
    b.mat('paint', 0xd8a83c); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; b.bar([Math.cos(a) * 0.62, y + 0.95 + Math.sin(a) * 0.42, d + 0.4], [Math.cos(a) * 0.98, y + 0.95 + Math.sin(a) * 0.7, d + 0.4], 0.045); } b.mat('stone', TRIM); b.ellipsoid(0, y + 0.95, d + 0.36, 0.52, 0.26, 0.08, 16, 8); b.mat('paint', 0x4f86a8); b.ellipsoid(0, y + 0.95, d + 0.42, 0.19, 0.19, 0.06, 14, 8); b.mat('paint', 0x14181a); b.ellipsoid(0, y + 0.95, d + 0.46, 0.08, 0.08, 0.04, 10, 6);
  });
}
const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const q0 = new Frame(MAIN.x, 0, MAIN.z, hd(MAIN.ry)), g = q0.toWorld(0, 5), y0 = ctx.terrain.heightAt(g.x, g.z) + 0.14, f = new Frame(0, y0, 0, 180), fw = new Frame(MAIN.x, y0, MAIN.z, q0.heading), rng = rngFor('filatov');
    const full = new Mason('stone', TRIM), H = new House(full, 0, rng); await institute(H); await nextFrame(); const low = new Mason('stone', TRIM); await institute(new House(low, 1, rngFor('filatov'))); await nextFrame(); H.fresh();
    // garden before the porch: flagged walk, rose beds with stone kerbs, benches
    const surfaces: SurfacePatch[] = [], statics: StaticShape[] = [f.poly(R, BASE, TOP)], Y = (x: number, z: number) => { const p = fw.toWorld(x, z); return ctx.terrain.heightAt(p.x, p.z) - y0; }, W = MAIN.L - 0.2;
    full.at({ x: MAIN.x, z: MAIN.z, ry: MAIN.ry }, () => { surfaces.push(apron(ctx, full, fw, -9.5, 4.3, 9.5, 9.5, 0xc0b5a1)); surfaces.push(...strip(ctx, full, fw, [[0, 9.4], [0, 17]], 4.2, { c: 0xc0b5a1, edge: 0xe6e0d0, lift: 0.21 })); }); await H.rest();
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { await H.rest(); const x = s * (14 + k * 8.6), z = 5.4; full.at({ x: MAIN.x, z: MAIN.z, ry: MAIN.ry }, () => { const y = Y(x, z); full.mat('stone', 0xe6e0d0); for (const j of [-1, 1]) { full.box(x + j * 3.6 - 0.07, y - 0.4, z - 0.9, x + j * 3.6 + 0.07, y + 0.17, z + 0.9, 'b'); full.box(x - 3.6, y - 0.4, z + j * 0.9 - 0.07, x + 3.6, y + 0.17, z + j * 0.9 + 0.07, 'b'); } full.mat('hist_turf', 0x64803c); full.box(x - 3.53, y - 0.3, z - 0.83, x + 3.53, y + 0.1, z + 0.83, 'b'); for (let i = 0; i < 9; i++) rose(full, rng, x - 3 + i * 0.75, y + 0.04, z + (i % 2 ? 0.35 : -0.35), [0xc8344a, 0xf0e6dc, 0xe58aa0, 0xd9b23c][(i + k) % 4], 0.27 + rng() * 0.08); }); }
    for (const s of [-1, 1]) { full.at({ x: MAIN.x, z: MAIN.z, ry: MAIN.ry }, () => full.at({ x: s * 7.6, y: Y(s * 7.6, 8.6) + 0.055, z: 8.6 }, () => seat(full, 1.9))); statics.push(fw.rect(s * 7.6 - 0.95, 8.3, s * 7.6 + 0.95, 8.9, Y(s * 7.6, 8.6), Y(s * 7.6, 8.6) + 0.5, 'bench')); }
    const p = new Mason('plaster'); p.prism(shrink(R, 0.3), BASE, TOP + 1); p.at({ x: MAIN.x, z: MAIN.z, ry: MAIN.ry }, () => { p.box(-W / 2, 11.5, 0, W / 2, 14.4, 3); for (let i = 0; i < 6; i++) { const x = -W / 2 + 0.7 + ((W - 1.4) * i) / 5; p.box(x - 0.45, 0, 2.15, x + 0.45, 11.5, 3.05, 'bt'); } });
    for (let i = 0; i < 6; i++) statics.push(fw.circle(-W / 2 + 0.7 + ((W - 1.4) * i) / 5, 2.6, 0.56, 0, 11, 'stone')); for (let i = 0; i < 4; i++) { const x = W / 2 + 0.5 + i * 0.34, z1 = 3.35 + i * 0.36, z0 = i ? z1 - 0.36 : 0; surfaces.push(fw.surface([-x, z0, x, z0, x, z1, -x, z1], () => 0.6 - i * 0.15, 1, 'stone')); }
    const plants: { x: number; z: number; species: string; scale: number }[] = []; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const w = fw.toWorld(s * (10.8 + i * 6.7), 10 + (i % 2) * 1.6); plants.push({ x: w.x, z: w.z, species: 'spruce', scale: 0.8 + rng() * 0.35 }); }
    let gone = false; void ctx.when<VegetationApi>('vegetation').then((v) => { if (!gone) v.addPlanting('landmark:filatov', plants as Parameters<VegetationApi['addPlanting']>[1]); });
    const L = (u: number, v: number, y: number, i: number, r: number, kind = 'facade') => { const q = fw.toWorld(u, v); return { x: q.x, y, z: q.z, color: 0xffdcae, range: r, intensity: i, kind }; }, sg = fw.toWorld(-2.7, 0.12), nm = fw.toWorld(0, 3.17);
    return assemble(ctx, { id: 'filatov', f, full, low, proxy: p, statics, surfaces, lamps: [L(0, 1.5, 9.5, 1, 14, 'bulb'), L(-4.5, 4.5, 0.7, 0.8, 14), L(4.5, 4.5, 0.7, 0.8, 14)], done: () => { gone = true; ctx.use<VegetationApi>('vegetation')?.removePlanting('landmark:filatov'); },
      signs: [{ t: 'ІНСТИТУТ ОЧНИХ ХВОРОБ\nІМЕНІ В. П. ФІЛАТОВА', style: 'plaque', x: nm.x, y: 12.12, z: nm.z, ry: MAIN.ry, h: 0.98, w: 9.6 }, { t: '49/51\nФранцузький бульвар', style: 'house_number', x: sg.x, y: 2.5, z: sg.z, ry: MAIN.ry, h: 0.42 }] });
  },
};
export default mod; void T;
