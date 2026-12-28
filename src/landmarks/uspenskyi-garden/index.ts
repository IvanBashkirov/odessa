// The grounds of the Dormition monastery: paved forecourt before the holy gate, the lane with its rose beds, a walled garden with thujas round a well, the path to the monks' cemetery.
// Lane, buildings, wall line and cemetery (w389575136) are OSM; garden wall, beds, well, tap and benches are interpretation.
import type { GameContext, StaticShape, SurfacePatch } from '@/core/api';
import type { VegetationApi } from '@/systems/vegetation/api';
import { Frame, Mason, type LandmarkModule, type V2 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import { House, apron, assemble, nextFrame } from '../hist_lib/lib';
import { leaf, pier, railing, rose, seat, strip, wallShape, well } from '../hist_lib/iron';

const GATE = { x: 270.25, z: 12097.6, ry: Math.atan2(-0.268, -0.963) }, GH = 180 - (GATE.ry * 180) / Math.PI;
/** along the lane: t metres from the gate's south side, q metres to its west */
const A: V2 = [274.0, 12110.5], D: V2 = [0.2355, 0.9719], P = (t: number, q: number): V2 => [A[0] + D[0] * t - D[1] * q, A[1] + D[1] * t + D[0] * q], RY = Math.atan2(D[0], D[1]);
const ROSES = [0xc8344a, 0xf0e6dc, 0xe58aa0, 0xd9b23c, 0xb3233a], WALL = 0xf0ebde;
/** garden: t from-to, q from-to, middle paths */
const G = { t0: 5, t1: 39, q0: 5.2, q1: 25.5 }, TM = (G.t0 + G.t1) / 2, QM = (G.q0 + G.q1) / 2;

const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const y0 = ctx.terrain.heightAt(GATE.x, GATE.z) + 0.05, f = new Frame(0, y0, 0, 180), Y = (x: number, z: number) => ctx.terrain.heightAt(x, z) - y0, fg = new Frame(GATE.x, y0, GATE.z, GH), rng = rngFor('uspenskyi-garden');
    const full = new Mason('stone', WALL), H = new House(full, 0, rng), b = full, statics: StaticShape[] = [], surfaces: SurfacePatch[] = [], on = (t: number, q: number, fn: () => void, turn = 0) => { const p = P(t, q); b.at({ x: p[0], y: Y(p[0], p[1]), z: p[1], ry: RY + turn }, fn); };
    // forecourt: limestone flags beside the mapped footways, setts on the lane between its kerbs
    for (const [x0, z0, x1, z1, c, mat, lift] of [[-13.5, 7.9, -3.25, 18.6, 0xc4b8a2, 'tiles', 0.205], [3.25, 7.9, 13.5, 18.6, 0xc4b8a2, 'tiles', 0.205], [-2.95, -7.9, 2.95, 19.2, 0xa79f92, 'sett', 0.075]] as const) { await H.rest(); b.at({ x: GATE.x, z: GATE.z, ry: GATE.ry }, () => { surfaces.push(apron(ctx, b, fg, x0, z0, x1, z1, c, mat, lift)); }); }
    b.at({ x: GATE.x, z: GATE.z, ry: GATE.ry }, () => { b.mat('stone', 0xd8d0be); const yy = (x: number, z: number) => { const p = fg.toWorld(x, z); return Y(p.x, p.z); }; for (const s of [-1, 1]) { b.box(Math.min(s * 3.3, s * 13.6), -0.5, 18.5, Math.max(s * 3.3, s * 13.6), yy(s * 8, 18.6) + 0.23, 18.75, 'b'); b.box(s * 13.55 - 0.12, -0.6, 7.9, s * 13.55 + 0.12, yy(s * 13.5, 13) + 0.23, 18.75, 'b'); } });
    // stone tubs, benches and two lamps on the forecourt
    for (const s of [-1, 1]) { await H.rest(); b.at({ x: GATE.x, z: GATE.z, ry: GATE.ry }, () => {
      const g = (x: number, z: number) => { const p = fg.toWorld(x, z); return Y(p.x, p.z) + 0.205; };
      for (const z of [9.4]) b.at({ x: s * 4.6, y: g(s * 4.6, z), z }, () => { b.mat('stone', 0xe2dac8); b.lathe([[0.34, 0], [0.34, 0.08], [0.24, 0.14], [0.42, 0.42], [0.52, 0.66], [0.56, 0.72], [0.48, 0.74], [0.44, 0.62], [0, 0.62]], 14); for (let i = 0; i < 4; i++) rose(b, rng, Math.sin(i * 1.7) * 0.22, 0.56, Math.cos(i * 1.7) * 0.22, ROSES[(i + (s > 0 ? 1 : 0)) % 5], 0.2); });
      for (const z of [12.6, 16.2]) { b.at({ x: s * 11.2, y: g(s * 11.2, z), z, ry: (-s * Math.PI) / 2 }, () => seat(b, 1.9)); statics.push(fg.rect(s * 11.2 - 0.3, z - 0.95, s * 11.2 + 0.3, z + 0.95, g(s * 11.2, z), g(s * 11.2, z) + 0.5, 'bench')); }
      b.mat('hist_turf', 0x6a7f45); const y = g(s * 8.4, 14.6) - 0.03; b.box(s * 8 - 1.9, y - 0.2, 12.2, s * 8 + 1.9, y + 0.1, 17.4, 'b'); b.mat('stone', 0xe9e4d8); for (const k of [-1, 1]) { b.box(s * 8 + k * 1.95 - 0.08, y - 0.2, 12.1, s * 8 + k * 1.95 + 0.08, y + 0.18, 17.5, 'b'); b.box(s * 8 - 2, y - 0.2, 14.8 + k * 2.65 - 0.08, s * 8 + 2, y + 0.18, 14.8 + k * 2.65 + 0.08, 'b'); }
      for (let i = 0; i < 12; i++) rose(b, rng, s * 8 + ((i % 3) - 1) * 1.1 + (rng() - 0.5) * 0.3, y + 0.05, 12.8 + Math.floor(i / 3) * 1.3 + (rng() - 0.5) * 0.3, ROSES[(i + (i % 3)) % 5], 0.24 + rng() * 0.08); });
    }
    // the lane south of the gate, church doors, cemetery path
    surfaces.push(...strip(ctx, b, f, [P(-5.2, 0.2), P(7, 0)], 7.2, { c: 0xbdb19c, lift: 0.212, edge: 0xe6dfd0 })); const lane = [P(6.6, 0), P(30, 0), P(60, 0), P(90, 0), P(124, 0)]; surfaces.push(...strip(ctx, b, f, lane, 5.0, { c: 0xbdb19c, edge: 0xe6dfd0 })); await H.rest();
    surfaces.push(...strip(ctx, b, f, [[283.5, 12144.6], [288.6, 12143.2]], 5, { c: 0xbdb19c }), ...strip(ctx, b, f, [[294.5, 12188.6], [297.5, 12187.9]], 5, { c: 0xbdb19c })); await H.rest();
    const cem: V2[] = [P(92, -2.4), [309, 12197.4], [336, 12189.4], [345, 12189.0], [354.4, 12190.4]]; surfaces.push(...strip(ctx, b, f, cem, 2.2, { c: 0xc9bfa9, mat: 'tiles', edge: 0xf2eee4 })); await H.rest();
    // iron wicket and two piers at the cemetery side
    const cw = Math.atan2(-(12190.4 - 12189), 9.4); b.at({ x: 355.4, y: Y(355.4, 12190.6), z: 12190.6, ry: cw }, () => { for (const s of [-1, 1]) b.at({ z: s * 1.35 }, () => pier(b, 0.44, 1.75)); b.at({ z: -1.1, ry: -0.5 }, () => b.at({ ry: -Math.PI / 2 }, () => leaf(b, 1.05, 1.35, { rise: 0.2 }))); b.at({ z: 1.1, ry: 0.6 }, () => b.at({ ry: Math.PI / 2 }, () => leaf(b, 1.05, 1.35, { rise: 0.2 }))); });
    for (const s of [-1, 1]) { const x = 355.4 + Math.sin(cw) * s * 1.35, z = 12190.6 + Math.cos(cw) * s * 1.35; statics.push(f.circle(x, z, 0.26, Y(x, z) - 0.2, Y(x, z) + 1.9, 'stone')); }
    // rose beds along the lane, east side all the way, west side where the garden is not
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const t = 3.5 + i * 9.5; if (s > 0 && t < 44) continue; if (s < 0 && ((t > 27 && t < 40) || (t > 72))) continue; await H.rest(); on(t, s * 3.75, () => {
      b.mat('stone', 0xe9e4d8); for (const k of [-1, 1]) { b.box(k * 0.7 - 0.08, -0.3, -3.4, k * 0.7 + 0.08, 0.2, 3.4, 'b'); b.box(-0.78, -0.3, k * 3.4 - 0.08, 0.78, 0.2, k * 3.4 + 0.08, 'b'); } b.mat('hist_turf', 0x5f7d3a); b.box(-0.64, -0.1, -3.32, 0.64, 0.13, 3.32, 'b'); for (let j = 0; j < 8; j++) rose(b, rng, (rng() - 0.5) * 0.6, 0.08, -2.9 + j * 0.82, ROSES[(i + j + (s > 0 ? 2 : 0)) % 5], 0.26 + rng() * 0.1); }); }
    // walled garden: low white wall with iron panels, two iron gates on the lane side axis
    const run = async (t0: number, q0: number, t1: number, q1: number, gate = false) => {
      const L = Math.hypot(t1 - t0, q1 - q0), n = Math.max(1, Math.round(L / 3.4)), at = (k: number): V2 => [t0 + ((t1 - t0) * k) / n, q0 + ((q1 - q0) * k) / n];
      for (let k = 0; k < n; k++) { await H.rest(); const [ta, qa] = at(k), [tb, qb] = at(k + 1), a = P(ta, qa), c = P(tb, qb), dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz), ya = Math.min(Y(a[0], a[1]), Y(c[0], c[1])), top = Math.max(Y(a[0], a[1]), Y(c[0], c[1])) + 0.62;
        b.at({ x: (a[0] + c[0]) / 2, z: (a[1] + c[1]) / 2, ry: Math.atan2(-dz, dx) }, () => { b.mat('plaster', WALL); b.grounded(ya, ya + 0.7, 0.72, () => b.box(-l / 2, ya - 0.5, -0.16, l / 2, top, 0.16, 'bt')); b.mat('stone', 0xe7e0d0); b.box(-l / 2, top, -0.22, l / 2, top + 0.08, 0.22, 'we'); });
        const u: V2 = [dx / l, dz / l]; railing(b, [a[0] + u[0] * 0.2, a[1] + u[1] * 0.2], [c[0] - u[0] * 0.2, c[1] - u[1] * 0.2], () => top, { from: 0.08, h: 0.95, gap: 0.17 }); statics.push(wallShape(f, a, c, 0.34, ya - 0.5, top + 1)); }
      for (let k = 0; k <= n; k++) { if (!gate && k === n) continue; const [t, q] = at(k); on(t, q, () => pier(b, 0.42, 1.75, { ball: k === 0 || k === n })); }
    };
    const gw = 1.35; await run(G.t0, G.q0, TM - gw, G.q0, true); await run(TM + gw, G.q0, G.t1, G.q0, true); await run(G.t1, G.q0, G.t1, G.q1); await run(G.t1, G.q1, G.t0, G.q1); await run(G.t0, G.q1, G.t0, G.q0);
    on(TM, G.q0, () => { for (const s of [-1, 1]) b.at({ z: s * (gw - 0.24), ry: s * 1.12 }, () => b.at({ ry: (s * Math.PI) / 2 }, () => leaf(b, 1.08, 1.75, { rise: 0.35 }))); });
    // cross paths and a round court with the well
    const cross = [[[TM, 2.4], [TM, G.q1 - 0.8]], [[G.t0 + 0.9, QM], [G.t1 - 0.9, QM]]] as const; for (const [p, q] of cross) { surfaces.push(...strip(ctx, b, f, [P(p[0], p[1]), P(q[0], q[1])], 2.0, { c: 0xc9bfa9, edge: 0xf2eee4, lift: cross[0][0] === p ? 0.08 : 0.075 })); await H.rest(); }
    { const N = 20; on(TM, QM, () => { b.mat('tiles', 0xc0b49e); b.lathe([[3.6, -0.2], [3.6, 0.16], [3.45, 0.16], [3.45, 0.1], [0.001, 0.12]], N); well(b); }); const [x, z] = P(TM, QM), y = Y(x, z); statics.push(f.circle(x, z, 1.02, y - 0.2, y + 1, 'stone')); const ring: number[] = []; for (let i = 0; i < N; i++) ring.push(x + Math.cos((i / N) * 6.2832) * 3.5, z + Math.sin((i / N) * 6.2832) * 3.5); surfaces.push(f.surface(ring, () => y + 0.12, 0.4, 'tiles')); }
    // four beds of roses, a bench against each arm of the cross
    for (const s of [-1, 1]) for (const k of [-1, 1]) { const tc = TM + s * 9.2, qc = QM + k * 5.4; on(tc, qc, () => { b.mat('stone', 0xe9e4d8); for (const j of [-1, 1]) { b.box(j * 2.7 - 0.08, -0.4, -4.6, j * 2.7 + 0.08, 0.2, 4.6, 'b'); b.box(-2.78, -0.4, j * 4.6 - 0.08, 2.78, 0.2, j * 4.6 + 0.08, 'b'); } b.mat('hist_turf', 0x64803c); b.box(-2.62, -0.2, -4.52, 2.62, 0.12, 4.52, 'b'); }); for (let r = 0; r < 3; r++) { await H.rest(); for (let j = 0; j < 6; j++) on(tc - 3.8 + j * 1.52 + (rng() - 0.5) * 0.3, qc + (r - 1) * 1.6 + (rng() - 0.5) * 0.3, () => rose(b, rng, 0, 0.06, 0, ROSES[(r + (s + 1) + k + 2) % 5], 0.3 + rng() * 0.12)); } }
    for (const s of [-1, 1]) for (const k of [-1, 1]) { const t = TM + s * 2.5, q = QM + k * 2.45, turn = Math.atan2(k, -s); on(t, q, () => seat(b, 1.7), turn); const [x, z] = P(t, q); statics.push(f.circle(x, z, 0.5, Y(x, z), Y(x, z) + 0.5, 'bench')); }
    // water tap by the gate's south side, a little shrine-like niche with a tin roof
    on(-1.2, 5.2, () => { b.mat('plaster', WALL); b.box(-0.55, -0.5, -0.3, 0.55, 1.75, 0.3, 'b'); b.mat('tin', 0x7f9c93); for (const s of [-1, 1]) b.quad([-0.7, 1.7, s * 0.45], [0.7, 1.7, s * 0.45], [0.7, 2.1, 0], [-0.7, 2.1, 0]), b.quad([-0.7, 2.1, 0], [0.7, 2.1, 0], [0.7, 1.7, s * 0.45], [-0.7, 1.7, s * 0.45], 0.8); b.mat('paint', 0x5d8fb5); b.box(-0.36, 0.72, 0.28, 0.36, 1.5, 0.315, ''); b.mat('stone', 0xd9d1bd); b.box(-0.42, 0.3, 0.28, 0.42, 0.5, 0.75, ''); b.mat('paint', 0xb08a48); b.bar([0, 1.05, 0.3], [0, 1.05, 0.48], 0.045); b.bar([0, 1.06, 0.47], [0, 0.95, 0.47], 0.035); b.bar([-0.07, 1.12, 0.4], [0.07, 1.12, 0.4], 0.03); }, -Math.PI / 2);
    { const [x, z] = P(-1.2, 5.2); statics.push(f.circle(x, z, 0.5, Y(x, z) - 0.2, Y(x, z) + 2, 'stone')); }
    for (const [x, z] of [[318, 12196.8], [333, 12192.6]]) { b.at({ x, y: Y(x, z), z, ry: Math.PI + 0.28 }, () => seat(b, 1.9)); statics.push(f.circle(x, z, 0.5, Y(x, z), Y(x, z) + 0.5, 'bench')); }
    await nextFrame();
    const low = new Mason('tiles', 0xc4b8a2); { const q = (x: number, z: number) => { const p = fg.toWorld(x, z); return [p.x, Y(p.x, p.z) + 0.2, p.z] as [number, number, number]; }; low.quad(q(-13.5, 18.6), q(13.5, 18.6), q(13.5, 7.9), q(-13.5, 7.9)); low.mat('plaster', WALL); for (const [a, c] of [[P(G.t0, G.q0), P(G.t1, G.q0)], [P(G.t1, G.q0), P(G.t1, G.q1)], [P(G.t1, G.q1), P(G.t0, G.q1)], [P(G.t0, G.q1), P(G.t0, G.q0)]]) low.bar([a[0], Y(a[0], a[1]) + 0.3, a[1]], [c[0], Y(c[0], c[1]) + 0.3, c[1]], 0.35, 0.8); }
    const proxy = new Mason('plaster'); for (const [a, c] of [[P(G.t0, G.q0), P(TM - gw, G.q0)], [P(TM + gw, G.q0), P(G.t1, G.q0)], [P(G.t1, G.q0), P(G.t1, G.q1)], [P(G.t1, G.q1), P(G.t0, G.q1)], [P(G.t0, G.q1), P(G.t0, G.q0)]]) proxy.bar([a[0], Y(a[0], a[1]) + 0.3, a[1]], [c[0], Y(c[0], c[1]) + 0.3, c[1]], 0.3, 0.75); { const [x, z] = P(TM, QM); proxy.box(x - 1.2, Y(x, z) + 2.2, z - 0.8, x + 1.2, Y(x, z) + 2.6, z + 0.8, ''); }
    // planting: thujas inside the wall, a pair by the forecourt, a row along the cemetery path
    const plants: { x: number; z: number; species: string; scale?: number }[] = [], put = (p: V2, species: string, scale: number) => plants.push({ x: p[0], z: p[1], species, scale });
    for (let i = 0; i < 9; i++) { const t = G.t0 + 1.6 + (i * (G.t1 - G.t0 - 3.2)) / 8; put(P(t, G.q1 - 1.5), 'thuja', 0.95 + rng() * 0.25); if (i % 2 === 0 && Math.abs(t - TM) > 2.5) put(P(t, G.q0 + 1.3), 'thuja', 0.6 + rng() * 0.12); } for (const q of [0.28, 0.72]) for (const t of [G.t0 + 1.6, G.t1 - 1.6]) put(P(t, G.q0 + (G.q1 - G.q0) * q), 'thuja', 0.85 + rng() * 0.2);
    for (const s of [-1, 1]) { const p = fg.toWorld(s * 12.3, 9.4); put([p.x, p.z], 'thuja', 0.95); } for (let i = 0; i < 5; i++) put([304 + i * 7.6, 12201.4 - i * 2.2], 'thuja', 0.8 + rng() * 0.25); put(P(TM - 9.2, QM - 9), 'apricot', 0.8);
    let gone = false; void ctx.when<VegetationApi>('vegetation').then((v) => { if (!gone) v.addPlanting('landmark:uspenskyi-garden', plants as Parameters<VegetationApi['addPlanting']>[1]); });
    const V = (p: V2, y: number, r: number) => ({ x: p[0], y: Y(p[0], p[1]) + y, z: p[1], color: 0xffd6a0, range: r, intensity: 0.8, kind: 'glow' });
    return assemble(ctx, { id: 'uspenskyi-garden', f, full, low, proxy, statics, surfaces, lamps: [V(P(TM, QM), 1.6, 12), V(P(40, 3), 1.5, 14)], done: () => { gone = true; ctx.use<VegetationApi>('vegetation')?.removePlanting('landmark:uspenskyi-garden'); } });
  },
};
export default mod;
