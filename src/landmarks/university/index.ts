// Одеський університет — the main building on Dvorianska (Zmiienka) 2: long classicist front, columned centre. Outline from OSM w160458215,
// the middle of the projecting centre is the OSM entrance node n3903485157. World-aligned frame, y = 0 the pavement at that door.
import type { GameContext } from '@/core/api';
import { Frame, Mason, entablature, pediment, type LandmarkModule } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { House, apron, assemble, edges, nextFrame, outward, rectRing, shrink, type Op } from '../hist_lib/lib';

const RING = outward((osm as any).w160458215.polygons[0].outer as number[]), WALL = 0xe9cf93, TRIM = 0xf5efdf, YARD = 0xe2cf9f, ROOF = 0x7c8a80;
const FL = [4.7, 5.0, 4.3], TOP = 14, BASE = -3.5, NX = 0.665, NZ = 0.747, C = { x: -742.75, z: 69.6 }, HD = 138.35, W = 9.4;

async function uni(H: House, F: Frame) {
  const { b, lod } = H; H.trim = TRIM; H.glow = 0xffd896; const E = edges(RING), front = (e: { nx: number; nz: number; x: number; z: number }) => e.nx * NX + e.nz * NZ > 0.95 && Math.abs(F.toLocal(e.x, e.z).z) < 8;
  const rows = (rich: boolean) => (f: number, x: number, i: number, y: number): Op[] => (f === 0 ? [{ x, y: 1.35, w: 1.35, h: 2.4, k: 'round', t: rich ? 0.16 : 0, key: rich, lit: 0.45 }] : f === 1 ? [{ x, y: y + 0.95, w: 1.35, h: 2.75, t: rich ? 0.2 : 0.12, head: rich ? (i % 2 ? 'pediment' : 'cornice') : undefined, lit: 0.6 }] : [{ x, y: y + 0.8, w: 1.3, h: 2.2, t: rich ? 0.18 : 0.1, lit: 0.5 }]);
  await H.rest(); for (const e of E) b.at({ x: e.x, z: e.z, ry: e.ry }, () => {
    const h = e.L / 2, st = front(e), mid = st && Math.abs(F.toLocal(e.x, e.z).x) < 9; if (mid) return;
    H.front(e.L, FL, BASE, e.L < 2.6 ? 0 : Math.max(1, Math.round(e.L / 3.5)), rows(st), (f) => ({ mat: st && !f ? 'rustic' : st ? 'plaster' : 'hist_worn', c: st ? WALL : YARD, depth: st ? 0.32 : 0.2 }));
    if (st) { H.gutter(-h + 0.4, 0, 0, TOP); H.gutter(h - 0.4, 0, 0, TOP); }
  });
  await H.rest(); b.mat('granite', 0x8d8a82); b.sweep([[0.12, BASE], [0.12, 0.7], [0, 0.85]], RING, 0, { closed: true }); H.string(RING, FL[0] - 0.2, 0.36, 0.2, TRIM, true); H.string(RING, FL[0] + FL[1] - 0.1, 0.2, 0.1, TRIM, true);
  await H.rest(); H.cornice(RING, TOP - 0.5, 1.1, 0.75, { closed: true, dentils: lod ? undefined : 0.2 }); H.tinRoof(RING, TOP + 0.55, 0.7, 5.2, 2.5, ROOF);
  // ── centre: arcaded ground floor, six giant half-columns, pediment
  await H.rest(); b.at(F.matrix.clone().setPosition(F.x, 0, F.z), () => {
    const bay = (W * 2 - 1.6) / 5, xs = [-2, -1, 0, 1, 2].map((i) => i * bay), cols = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((i) => i * bay), z = 0.35;
    H.wall(-W, W, BASE, FL[0], z, xs.map((x, i): Op => (i === 2 ? { x, y: 0.62, w: 1.9, h: 3.35, k: 'round', f: 'door', frame: 0x5a3521, t: 0.26, key: true } : { x, y: 1.35, w: 1.45, h: 2.5, k: 'round', t: 0.2, key: true, lit: 0.6 })), { mat: 'rustic', c: WALL, depth: 0.42 });
    H.wall(-W, W, FL[0], TOP + 0.05, z, xs.flatMap((x): Op[] => [{ x, y: FL[0] + 0.85, w: 1.5, h: 3.1, k: 'round', t: 0.22, key: true, lit: 0.9 }, { x, y: FL[0] + FL[1] + 0.7, w: 1.35, h: 2.1, t: 0.16, lit: 0.6 }]), { mat: 'plaster', c: WALL, depth: 0.36 });
    for (const s of [-1, 1]) b.at({ x: s * W, z: z - 1.6, ry: (s * Math.PI) / 2 }, () => H.wall(-1.7, 1.6, BASE, TOP, 0, [], { mat: 'plaster', c: WALL }));
    b.mat('stone', TRIM); b.box(-W - 0.2, FL[0] - 0.1, z - 0.3, W + 0.2, FL[0] + 0.32, z + 1.0, ''); for (const x of cols) H.col('ionic', x, FL[0] + 0.32, z + 0.42, TOP - FL[0] - 0.32, 0.86, { segs: 16 });
    b.mat('rustic', WALL); for (const x of cols) b.box(x - 0.6, BASE, z, x + 0.6, FL[0] - 0.1, z + 0.9, 'bn');
    const p = [W + 0.1, z - 1.8, W + 0.1, z + 0.95, -W - 0.1, z + 0.95, -W - 0.1, z - 1.8]; b.mat('stone', TRIM); if (lod) b.sweep([[0, 0], [0.1, 0.9], [0.7, 1.7], [0, 1.8]], p, TOP); else entablature(b, p, TOP, { h: 1.75, proj: 0.75, dentils: true });
    b.box(-W, TOP, z - 1.8, W, TOP + 1.7, z + 0.9, 'bs'); b.mat('plaster', WALL); pediment(b, TOP + 1.75, z + 0.95, W * 2 + 0.4, 3.0, 9, { t: 0.55, proj: 0.7, roof: 'tin', roofColor: ROOF, dentils: !lod });
    b.mat('stone', TRIM); b.box(-0.42, TOP + 3.95, z + 0.55, 0.42, TOP + 5.05, z + 1.72, ''); b.box(-0.5, TOP + 5.05, z + 0.47, 0.5, TOP + 5.18, z + 1.8, '');
    H.band({ x: 0, y: TOP + 2.35, w: 1.5, h: 1.5, k: 'circle' }, -0.02, 0.2, z + 0.75, z + 0.4, TRIM); b.mat('glass', 0xffc46b); b.at({ y: TOP + 3.1, z: z + 0.62, rx: Math.PI / 2 }, () => b.lathe([[0.75, 0], [0, 0.01]], 18));
    b.mat('granite', 0xa39d92); for (let i = 0; i < 4; i++) b.box(-2.2 - i * 0.3, BASE, z, 2.2 + i * 0.3, 0.6 - i * 0.15, z + 1.25 + i * 0.36, 'bn');
  });
}
const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const y0 = ctx.terrain.heightAt(C.x + NX * 2, C.z + NZ * 2) + 0.08, F = new Frame(C.x, y0, C.z, HD), f = new Frame(0, y0, 0, 180);
    const full = new Mason('stone', TRIM); await uni(new House(full, 0, rngFor('university')), F); await nextFrame(); const low = new Mason('stone', TRIM); await uni(new House(low, 1, rngFor('university')), F);
    const p = new Mason('plaster'); p.prism(shrink(RING, 0.3), BASE, TOP + 0.4); p.sweep([[0.5, 0], [-5, 2.6]], RING, TOP + 0.2, { closed: true }); p.at(F.matrix.clone().setPosition(F.x, 0, F.z), () => { p.box(-W + 0.2, BASE, -2, W - 0.2, TOP + 1.6, 0.3); p.prism(rectRing(-W, -8, W, 1.4), TOP + 1.2, TOP + 1.8, { topH: () => TOP + 1.8 }); p.quad([-W, TOP + 1.8, 1.2], [W, TOP + 1.8, 1.2], [0, TOP + 4.8, 1.2], [0, TOP + 4.8, 1.2]); for (const k of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]) p.box(k * 3.44 - 0.35, 0, 0.4, k * 3.44 + 0.35, TOP, 1.1); });
    const at = (x: number, y: number, z: number, i: number, r: number, kind = 'bulb') => { const q = F.toWorld(x, z); return { x: q.x, y, z: q.z, color: 0xffd6a0, range: r, intensity: i, kind }; }, sg = (x: number, z: number) => { const q = F.toWorld(x, z); return { x: q.x, z: q.z, ry: Math.PI - (HD * Math.PI) / 180 }; };
    // the apron is built in the front's own frame
    const ap = new Mason('tiles'), pave = apron(ctx, ap, F, -30, -3.8, 30, 7, 0xb3a995), g = ap.build(ctx, { frame: F, name: 'university-apron' }); g.userData.shadow = 'none';
    return assemble(ctx, { id: 'university', f, full, low, proxy: p, extra: [g], statics: [f.poly(RING, BASE, TOP), F.rect(-W, -3, W, 1.25, 0.62, TOP), F.rect(-W, -3, -2.3, 1.25, BASE, 1), F.rect(2.3, -3, W, 1.25, BASE, 1)],
      surfaces: [pave, F.surface([-2.6, 0, 2.6, 0, 2.6, 3.05, -2.6, 3.05], (_x, z) => 0.6 - Math.max(0, Math.min(4, Math.ceil((z - 1.6) / 0.36))) * 0.15, 1, 'stone')],
      lamps: [at(-1.72, 3.2, 1.5, 1, 11), at(1.72, 3.2, 1.5, 1, 11), at(-7, 0.5, 4.5, 0.9, 20, 'facade'), at(7, 0.5, 4.5, 0.9, 20, 'facade')],
      signs: [{ t: 'Одеський національний університет\nімені І. І. Мечникова', style: 'plaque', ...sg(1.72, 1.28), y: 2.4, h: 0.62, w: 0.95 }, { t: '2\nвул. Всеволода Змієнка', style: 'house_number', ...sg(-1.72, 1.28), y: 2.9, h: 0.34 }] });
  },
};
export default mod;
