// Свято-Успенський монастир, 16-та станція Великого Фонтану (1824): white churches under pale-blue and gold domes in a garden above the sea, a round bell tower standing on the holy gate.
// Outlines from OSM: gate w331539933 with the tower w517328838 (50 m), Dormition church w331539635, St Nicholas w331539376, Life-giving Spring w202564251, water chapel w331539962.
// The lane really runs through the gate. World-aligned frame, y = 0 the ground at the gate. Facade divisions and dome shapes are interpretation.
import type { GameContext, StaticShape } from '@/core/api';
import { Frame, Mason, type LandmarkModule, type V2, type V3 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { House, assemble, edges, nextFrame, outward, shrink, type Op } from '../hist_lib/lib';
import { leaf } from '../hist_lib/iron';
import { GOLD, PALE, SKY, TRIM, WHITE, cupola, nave, portico } from '../hist_lib/church';

const O = (id: string) => outward((osm as any)[id].polygons[0].outer as number[]);
const DORM = O('w331539635'), NIK = O('w331539376'), SPR = O('w202564251'), CHAP = O('w331539962');
const BASE = -2.5;
const GATE = { x: 270.25, z: 12097.6, ry: Math.atan2(-0.268, -0.963) };
const mid = (r: number[]): V2 => { let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; } return [x / (r.length / 2), z / (r.length / 2)]; };

/** holy gate, church of Borys and Hlib above it, and the round bell tower */
async function gate(H: House) {
  const { b, lod } = H, W = 10.1, D = 7.8, h = 11.4, PW = 2.35, PH = 6.3;
  const P = (fn: () => void) => b.at({ x: GATE.x, z: GATE.z, ry: GATE.ry }, fn);
  for (const s of [0, 1]) { await H.rest(); P(() => b.at({ ry: s * Math.PI }, () => {
    const ops: Op[] = [{ x: 0, y: BASE + 0.02, w: PW * 2, h: PH - BASE, k: 'round', f: 'open', t: 0.42, tp: 0.2, key: true }, ...(lod ? [] : [-7.2, 7.2]).flatMap((x): Op[] => [{ x, y: 1.6, w: 1.3, h: 3.0, k: 'round', t: 0.2, tp: 0.09, key: true, lit: 0.6 }]), ...[-7.2, 0, 7.2].map((x): Op => ({ x, y: 7.5, w: x ? 1.3 : 1.5, h: 2.5, k: 'round', t: 0.2, tp: 0.1, key: true, lit: 0.9 }))];
    H.wall(-W, W, BASE, h, D, ops, { mat: 'plaster', c: WHITE, depth: 0.5 }); H.string([W, D, -W, D], 6.75, 0.36, 0.24, TRIM); H.cornice([W, -0.01, W, D, -W, D, -W, -0.01], h - 0.7, 0.8, 0.65, { dentils: lod ? undefined : 0.24 });
    for (const x of lod ? [] : [-9.6, -4.6, -3.3, 3.3, 4.6, 9.6]) { H.col('tuscan', x, 0.6, D, 6.1, 0.62, { pilaster: true, depth: 0.2 }); H.col(Math.abs(x) < 5 ? 'ionic' : 'tuscan', x, 7.1, D, h - 7.8, 0.56, { pilaster: true, depth: 0.18 }); }
    b.mat('granite', 0x9b968c); for (const k of [-1, 1]) b.box(k * (PW + 0.42), BASE, D - 0.2, k * (W + 0.15), 0.6, D + 0.26, 'bn');
    // gable with a gold-ground icon of the Dormition, two icons beside the arch
    const y = h + 0.1; H.wall(0, 0, 0, 0, D - 0.3, [], { mat: 'plaster', c: PALE, outer: [[-5, y], [5, y], [4.6, y + 0.8], [2.6, y + 1.5], [1.6, y + 2.6], [0, y + 3.1], [-1.6, y + 2.6], [-2.6, y + 1.5], [-4.6, y + 0.8]] }); b.mat('stone', TRIM); const g: V2[] = [[5.1, 0], [4.7, 0.85], [2.65, 1.6], [1.65, 2.7], [0, 3.25]]; for (const k of [-1, 1]) for (let i = 0; i < 4; i++) b.bar([k * g[i][0], y + g[i][1], D - 0.35], [k * g[i + 1][0], y + g[i + 1][1], D - 0.35], 0.32, 0.5);
    if (!lod) { const icon = (x: number, yy: number, w: number, hh: number) => { b.mat('gold', GOLD); b.box(x - w / 2, yy, D - 0.3, x + w / 2, yy + hh, D + 0.06, ''); b.mat('paint', 0x27477e); b.box(x - w * 0.22, yy + hh * 0.08, D, x + w * 0.22, yy + hh * 0.6, D + 0.08, 'b'); b.mat('paint', 0xb98a62); b.ellipsoid(x, yy + hh * 0.72, D + 0.06, w * 0.13, w * 0.16, 0.03, 8, 5); b.mat('stone', TRIM); for (const k of [-1, 1]) b.box(x + k * w * 0.5 - 0.07, yy - 0.07, D - 0.3, x + k * w * 0.5 + 0.07, yy + hh + 0.07, D + 0.12, ''); b.box(x - w / 2 - 0.07, yy + hh, D - 0.3, x + w / 2 + 0.07, yy + hh + 0.13, D + 0.14, ''); b.box(x - w / 2 - 0.07, yy - 0.13, D - 0.3, x + w / 2 + 0.07, yy, D + 0.14, ''); }; icon(0, y + 0.5, 1.4, 1.7); }
  })); }
  await H.rest(); P(() => {
    for (const s of [-1, 1]) b.at({ x: s * W, ry: (s * Math.PI) / 2 }, () => H.wall(-D, D, BASE, h, 0, (lod ? [] : [-4.4, 0, 4.4]).flatMap((x): Op[] => [{ x, y: 1.6, w: 1.2, h: 3.0, k: 'round', t: 0.18, lit: 0.5 }, { x, y: 7.5, w: 1.2, h: 2.4, k: 'round', t: 0.18, lit: 0.8 }]), { mat: 'plaster', c: WHITE, depth: 0.4 }));
    // vaulted passage
    const n = lod ? 6 : 14, r = PW, sp = PH - r, arc: V2[] = [[r, BASE], [r, sp]]; for (let i = 1; i < n; i++) { const a = (i / n) * Math.PI; arc.push([Math.cos(a) * r, sp + Math.sin(a) * r]); } arc.push([-r, sp], [-r, BASE]); b.mat('plaster', PALE); for (let i = 0; i < arc.length - 1; i++) { const p = arc[i], q = arc[i + 1]; b.quad([q[0], q[1], D - 0.45], [q[0], q[1], -D + 0.45], [p[0], p[1], -D + 0.45], [p[0], p[1], D - 0.45], 0.86); }
    b.mat('tin', 0x7f9c93); b.box(-W, h - 0.1, -D, W, h + 0.12, D, 'b');
    // wrought-iron leaves standing open inside the passage
    if (!lod) for (const s of [-1, 1]) { b.at({ x: s * (r - 0.16), y: 0.1, z: D - 0.75, ry: (Math.PI / 2) * 0.94 * s }, () => leaf(b, s * 2.2, 3.5, { rise: 0.75 })); b.mat('paint', 0x24302c); for (const y of [0.45, 3.0]) b.box(s * (r - 0.18), y, D - 0.84, s * r, y + 0.09, D - 0.68, ''); }
  });
  // the tower: a blind drum, the bells behind eight open arches, a lantern, the gold dome
  const T = 12, tier = (R: number, y0: number, y1: number, op: (k: number, i: number) => Op[], d: number, c = WHITE) => { const k = Math.tan(Math.PI / T) * R * 2; if (lod) { b.mat('plaster', c); b.lathe([[R, y0], [R, y1]], T); b.mat('stone', TRIM); b.lathe([[R, y1 - 0.7], [R + 0.8, y1 - 0.1], [R - 0.8, y1 + 0.3]], T); if (y0 > 20) { b.mat('glass', 0); for (let i = 0; i < T; i++) b.at({ ry: (i * Math.PI * 2) / T }, () => b.quad([-k * 0.3, 22.6, R + 0.03], [k * 0.3, 22.6, R + 0.03], [k * 0.3, 28, R + 0.03], [-k * 0.3, 28, R + 0.03])); } return; } for (let i = 0; i < T; i++) b.at({ ry: (i * Math.PI * 2) / T }, () => { H.wall(-k / 2, k / 2, y0, y1, R, op(k, i), { mat: 'plaster', c, depth: d }); if (!lod) H.col('tuscan', k / 2, y0 + 0.7, R - 0.16, y1 - y0 - 1.4, 0.55, { pilaster: true, depth: 0.32 }); }); b.mat('stone', TRIM); H.facet([[R, y1 - 0.75], [R + 0.35, y1 - 0.65], [R + 0.45, y1 - 0.3], [R + 0.85, y1 - 0.1], [R + 0.85, y1 + 0.12], [R - 0.8, y1 + 0.3]], T); H.facet([[R + 0.35, y0], [R + 0.35, y0 + 0.55], [R, y0 + 0.7]], T); };
  const PP = async (fn: () => void) => { await H.rest(); P(fn); };
  await PP(() => tier(5.0, h, 21.2, (k, i) => (i % 2 ? [{ x: 0, y: h + 3.1, w: 1.25, h: 3.9, k: 'round', t: 0.2, tp: 0.1, key: true, lit: 0.7 }] : [{ x: 0, y: h + 4.2, w: 1.3, h: 1.3, k: 'circle', f: 'glazed', t: 0.18, lit: 0.6 }]), 0.4));
  await PP(() => tier(4.55, 21.3, 30.6, (k) => [{ x: 0, y: 22.6, w: k * 0.6, h: 5.9, k: 'round', f: 'open', t: 0.18, tp: 0.1, key: true }], 0.7, PALE));
  await PP(() => { b.mat('plaster', WHITE); b.lathe([[0.001, 22.3], [4.2, 22.3]], 12); b.lathe([[4.2, 29.7], [0.001, 29.7]], 12); if (!lod) { b.mat('paint', 0x8a6a3c); const bell = (x: number, z: number, y: number, r: number) => b.lathe([[r, y], [r * 0.93, y + r * 0.18], [r * 0.68, y + r * 0.62], [r * 0.56, y + r * 1.25], [r * 0.42, y + r * 1.5], [r * 0.12, y + r * 1.6], [r * 0.1, y + r * 1.9]], r > 1 ? 16 : 9, { cx: x, cz: z }); bell(0, 0, 25.0, 1.15); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; bell(Math.sin(a) * 2.6, Math.cos(a) * 2.6, 26.2, 0.5 + (i % 3) * 0.12); } b.mat('hist_beam', 0x6a4a30); for (let i = 0; i < 3; i++) b.at({ ry: (i * Math.PI) / 3 }, () => b.box(-4.1, 27.3, -0.12, 4.1, 27.58, 0.12, '')); } });
  await PP(() => cupola(H, 0, 0, 31.0, 3.5, 5.6, { n: 12, gold: true }));
}
export async function monastery(H: House) {
  const { b, lod } = H; H.trim = TRIM; H.glow = 0xffd48c; H.frame = 0xd9d2c0; await gate(H);
  const west = (nx: number, nz: number) => nx < -0.8 && Math.abs(nz) < 0.6;
  // Dormition church: classical, one broad blue dome, portico to the west, small belfry over it
  { await nave(H, DORM, 9.4, { gap: 4.8, door: west }); const [x, z] = mid(DORM), e = edges(DORM).find((k) => west(k.nx, k.nz))!, ax: V2 = [-e.nx, -e.nz]; b.at({ x: e.x, z: e.z, ry: e.ry }, () => portico(H, 9.6, 7.2, 3.0)); await H.rest(); cupola(H, x + ax[0] * 2.5, z + ax[1] * 2.5, 11.1, 4.9, 4.4, { n: 12, onion: false, ry: e.ry }); await H.rest(); cupola(H, e.x + ax[0] * 4, e.z + ax[1] * 4, 10.4, 1.5, 3.4, { n: 8, gold: true, ry: e.ry }); }
  // St Nicholas: five domes, the great one gold
  { await nave(H, NIK, 10.4, { gap: 5.3, door: west }); const [x, z] = mid(NIK), e = edges(NIK).find((k) => west(k.nx, k.nz))!, u: V2 = [-e.nx, -e.nz], v: V2 = [-u[1], u[0]]; cupola(H, x, z, 12.0, 3.6, 5.0, { n: 12, gold: true, ry: e.ry }); for (const p of [-1, 1]) for (const q of [-1, 1]) { await H.rest(); cupola(H, x + u[0] * p * 8 + v[0] * q * 5.6, z + u[1] * p * 8 + v[1] * q * 5.6, 11.8, 1.55, 3.6, { n: 8, ry: e.ry }); } b.at({ x: e.x, z: e.z, ry: e.ry }, () => portico(H, 6.2, 5.2, 2.0)); }
  // Life-giving Spring: the long one with the round altar end
  { await nave(H, SPR, 8.6, { gap: 5.3, door: west }); const e = edges(SPR).filter((k) => west(k.nx, k.nz)).sort((p, q) => q.L - p.L)[0], u: V2 = [-e.nx, -e.nz]; for (const [d, r, g] of [[8, 1.6, 1], [21, 4.0, 0], [34, 1.6, 1]]) { await H.rest(); cupola(H, e.x + u[0] * d, e.z + u[1] * d, 10.2, r, r > 3 ? 4.6 : 3.2, { n: r > 3 ? 12 : 8, gold: !!g, onion: r < 3, ry: e.ry }); } b.at({ x: e.x, z: e.z, ry: e.ry }, () => portico(H, 7, 5.4, 2.4)); }
  // water-blessing chapel: open arches on eight posts, a blue dome
  { await H.rest(); const [x, z] = mid(CHAP), n = 8, R = 4.6, k = Math.tan(Math.PI / n) * R * 2; b.at({ x, z, ry: 0.3 }, () => { for (let i = 0; i < n; i++) b.at({ ry: (i * Math.PI * 2) / n }, () => H.wall(-k / 2, k / 2, BASE, 5.2, R, [{ x: 0, y: BASE + 0.02, w: k * 0.62, h: 3.9 - BASE, k: 'round', f: 'open', t: 0.18, tp: 0.09, key: true }], { mat: 'plaster', c: WHITE, depth: 0.55 })); b.mat('stone', TRIM); H.facet([[R, 4.7], [R + 0.5, 5.1], [R + 0.5, 5.35], [R - 0.6, 5.5]], n); b.mat('plaster', PALE); b.lathe([[R - 0.3, 5.1], [0.001, 5.1]], n); b.mat('tin', SKY); H.facet([[R + 0.3, 5.35], [R - 0.4, 6.5], [2.0, 7.3]], n); b.mat('granite', 0xb7b2a6); b.lathe([[1.5, BASE], [1.5, 0.75], [1.7, 0.85], [1.7, 0.98], [1.35, 0.98], [1.25, 0.8], [0.001, 0.8]], lod ? 8 : 18); b.lathe([[0.22, 0.8], [0.16, 1.6], [0.6, 1.85], [0.55, 1.95], [0.001, 1.9]], lod ? 6 : 12); }); cupola(H, x, z, 7.3, 1.7, 2.4, { n: 8, gold: true }); }
}
const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const y0 = ctx.terrain.heightAt(270.2, 12097) + 0.05, f = new Frame(0, y0, 0, 180);
    const full = new Mason('stone', TRIM); await monastery(new House(full, 0, rngFor('uspenskyi'))); await nextFrame(); const low = new Mason('stone', TRIM); await monastery(new House(low, 1, rngFor('uspenskyi')));
    const G = new Frame(GATE.x, y0, GATE.z, 180 - (GATE.ry * 180) / Math.PI), p = new Mason('plaster'); for (const [r, h] of [[DORM, 9.8], [NIK, 10.8], [SPR, 9]] as const) p.prism(shrink(r, 0.3), BASE, h + 1);
    p.at({ x: GATE.x, z: GATE.z, ry: GATE.ry }, () => { for (const s of [-1, 1]) p.box(s * 2.7, BASE, -7.5, s * 9.8, 11.3, 7.5); p.box(-2.7, 6.6, -7.5, 2.7, 11.3, 7.5, 'b'); p.lathe([[4.8, 11], [4.8, 21], [4.4, 21.3], [4.4, 31], [3.3, 31], [3.3, 36.6], [3.8, 38.5], [2.6, 41.3], [0.4, 45], [0, 48]], 10); });
    const [dx, dz] = mid(DORM), [nx, nz] = mid(NIK), [cx, cz] = mid(CHAP); p.lathe([[4.7, 10], [4.7, 15.6], [3.6, 19], [0.9, 20.5], [0, 24]], 10, { cx: dx + 2.4, cz: dz - 0.8 }); p.lathe([[3.4, 11], [3.4, 17], [3.9, 19], [2.4, 22.5], [0, 26]], 10, { cx: nx, cz: nz }); p.lathe([[4.4, 5], [4, 6.4], [1.7, 7.4], [1.7, 9.8], [0, 14]], 8, { cx, cz });
    const statics: StaticShape[] = [f.poly(DORM, BASE, 10), f.poly(NIK, BASE, 11), f.poly(SPR, BASE, 9), f.circle(cx, cz, 1.75, BASE, 1, 'stone')]; for (const s of [-1, 1]) statics.push(G.rect(s > 0 ? 2.35 : -10.1, -7.8, s > 0 ? 10.1 : -2.35, 7.8, BASE, 11.4));
    const V = (x: number, y: number, z: number, i: number, r: number, kind = 'facade') => ({ x, y, z, color: 0xffd6a0, range: r, intensity: i, kind }), gl = (x: number, z: number) => { const q = G.toWorld(x, z); return q; }, n1 = gl(0, 11), s1 = gl(0, -11), in1 = gl(0, 0), pl = gl(-7.1, 7.99);
    return assemble(ctx, { id: 'uspenskyi-monastery', f, full, low, proxy: p, statics, lamps: [V(in1.x, 5.2, in1.z, 1, 14, 'bulb'), V(n1.x, 0.5, n1.z, 1, 20), V(s1.x, 0.5, s1.z, 1, 20), V(in1.x, 24.5, in1.z, 1, 12), V(292, 1, 12192, 1, 20), V(284, 1, 12148, 1, 20)],
      signs: [{ t: 'Свято-Успенський\nчоловічий монастир', style: 'plaque', x: pl.x, y: 5.6, z: pl.z, ry: GATE.ry, h: 0.62 }] });
  },
};
export default mod; void (0 as unknown as V3);
