// Кірха Святого Павла (H. Scheurembrandt, 1895–97; rebuilt 2005–10): three-aisled hall under one steep roof, a single tower with a green spire.
// Plan from OSM w160465495: the narrow end (porch, then tower) looks north-east to the corner of Novoselskoho; the wide end is a party wall.
// Local frame: +z = the tower front, y = 0 the pavement at the porch.
import type { GameContext } from '@/core/api';
import { Frame, Mason, type LandmarkModule, type V2 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import { House, apron, assemble, nextFrame, rectRing, type Op } from '../hist_lib/lib';

const STONE = 0xf6e9c9, TRIM = 0xf4ead2, TRIM2 = 0xd9b27a, SPIRE = 0x6f9a80, ROOF = 0x7f8a8a, WALL = 'hist_kirche';
const X = 11.95, ZF = 11.2, ZB = -21.2, EAVE = 11.6, RIDGE = 22.6;
const T = 4.6, TZ = 8.8, TF = TZ + T, TOP = 31, BEL = 22.4, PX = 3.25, PF = 17.15, FLOOR = 0.75;
const BAYS = 6, BAY = (ZF - ZB) / BAYS;

async function church(H: House) {
  const { b, lod } = H, H2 = Math.PI / 2; H.glow = 0xffd896;
  // ── long sides
  await H.rest(); for (const s of [-1, 1]) b.at({ x: s * X, z: (ZF + ZB) / 2, ry: s * H2 }, () => {
    const L = ZF - ZB, ops: Op[] = [], back = (i: number) => (s > 0 ? i : BAYS - 1 - i); // i = 0 at the front
    for (let i = 0; i < BAYS; i++) {
      const x = -L / 2 + BAY * (back(i) + 0.5);
      if (i >= BAYS - 2) continue;
      for (const d of [-0.85, 0.85]) ops.push({ x: x + d, y: 1.9, w: 0.85, h: 2.3, k: 'round', f: 'lead', t: 0.16, tc: TRIM, lit: 0.35 });
      ops.push({ x, y: 5.3, w: 2.35, h: 5.0, k: 'round', f: 'tracery', lights: 2, t: 0.3, tc: TRIM, tc2: TRIM2, lit: 0.75 });
    }
    // cross gable over the two bays by the altar
    const gx = (s > 0 ? 1 : -1) * (L / 2 - BAY), gw = BAY, gt = RIDGE - 2.2;
    for (const d of [-1, 1]) ops.push({ x: gx + d * 2.35, y: 3.2, w: 1.9, h: 6.6, k: 'round', f: 'tracery', lights: 2, t: 0.28, tc: TRIM, tc2: TRIM2, lit: 0.75 });
    ops.push({ x: gx, y: 11.4, w: 4.2, h: 4.2, k: 'circle', f: 'tracery', lights: 8, t: 0.42, tc: TRIM, tc2: TRIM2, lit: 1 });
    const o: V2[] = s > 0 ? [[-L / 2, -2], [L / 2, -2], [L / 2, EAVE], [gx, gt], [gx - gw, EAVE], [-L / 2, EAVE]] : [[-L / 2, -2], [L / 2, -2], [L / 2, EAVE], [gx + gw, EAVE], [gx, gt], [-L / 2, EAVE]];
    b.grounded(0, 3, 0.72, () => H.wall(0, 0, 0, 0, 0, ops, { mat: WALL, c: STONE, depth: 0.5, outer: o }));
    b.mat('granite', 0x8f8a80); b.sweep([[0.14, -2], [0.14, 0.75], [0, 0.95]], [L / 2, 0, -L / 2, 0], 0);
    const e0 = s > 0 ? -L / 2 : gx + gw, e1 = s > 0 ? gx - gw : L / 2;
    H.lombard([e1, 0, e0, 0], EAVE - 1.15, { c: TRIM, gap: 0.76 }); H.cornice([e1, 0, e0, 0], EAVE - 0.5, 0.5, 0.42, { c: TRIM });
    H.string([L / 2, 0, -L / 2, 0], 4.65, 0.22, 0.14, TRIM);
    // stepped buttresses
    for (let i = 0; i <= BAYS; i++) { if (i === BAYS - 1) continue; const x = Math.max(-L / 2 + 0.5, Math.min(L / 2 - 0.5, -L / 2 + BAY * (s > 0 ? i : BAYS - i))); b.mat(WALL, STONE); b.box(x - 0.5, -2, 0, x + 0.5, 5.2, 0.95, 'bn'); b.box(x - 0.42, 5.2, 0, x + 0.42, 9.2, 0.6, 'bnt'); b.mat('stone', TRIM); b.quad([x - 0.55, 5.1, 1.0], [x + 0.55, 5.1, 1.0], [x + 0.55, 5.7, 0.55], [x - 0.55, 5.7, 0.55]); b.quad([x - 0.47, 9.1, 0.66], [x + 0.47, 9.1, 0.66], [x + 0.47, 10.1, 0], [x - 0.47, 10.1, 0]); }
    // gable coping and finial
    b.mat('stone', TRIM); for (const d of [-1, 1]) b.bar([gx + d * (gw + 0.25), EAVE + 0.05, 0.02], [gx, gt + 0.32, 0.02], 0.55, 0.34); if (!lod) { b.block(gx, gt + 0.2, 0, 0.6, 0.9, 0.6, 0.06); b.bar([gx, gt + 1, 0], [gx, gt + 2.2, 0], 0.13); b.bar([gx - 0.4, gt + 1.75, 0], [gx + 0.4, gt + 1.75, 0], 0.12); }
    b.mat('tin', ROOF); const zr = -X; for (const d of [-1, 1]) { const a: [number, number, number] = [gx + d * gw, EAVE + 0.1, 0.1], c: [number, number, number] = [gx, gt + 0.12, 0.1], e: [number, number, number] = [gx, gt + 0.12, zr], q: [number, number, number] = [gx + d * gw, EAVE + 0.1, zr]; if (d > 0) b.quad(a, q, e, c); else b.quad(q, a, c, e); }
  });
  // ── front halves beside the tower, rear gable
  const slope = (x: number) => EAVE + (RIDGE - EAVE) * (1 - Math.abs(x) / X);
  await H.rest(); for (const s of [-1, 1]) {
    const c = s * 8.6, o: V2[] = s > 0 ? [[T - 0.3, -2], [X, -2], [X, EAVE], [T - 0.3, slope(T)]] : [[-X, -2], [-T + 0.3, -2], [-T + 0.3, slope(T)], [-X, EAVE]];
    b.grounded(0, 3, 0.72, () => H.wall(0, 0, 0, 0, ZF, lod ? [] : [{ x: s * 10.05, y: 5.3, w: 1.7, h: 4.6, k: 'round', f: 'tracery', lights: 2, t: 0.26, tc: TRIM, tc2: TRIM2, lit: 0.7 }, { x: s * 10.05, y: 1.9, w: 0.9, h: 2.3, k: 'round', f: 'lead', t: 0.16, tc: TRIM, lit: 0.4 }], { mat: WALL, c: STONE, outer: o, depth: 0.4 }));
    b.mat('stone', TRIM); b.bar([s * (X + 0.15), EAVE + 0.1, ZF], [s * T, slope(T) + 0.25, ZF], 0.6, 0.34);
    b.mat('granite', 0x8f8a80); b.box(s * T, -2, ZF, s * X, 0.85, ZF + 0.12, 'b');
    // corner turret of the nave
    b.at({ x: s * (X - 0.2), z: ZF - 0.2 }, () => { b.mat(WALL, STONE); b.box(-0.75, -2, -0.75, 0.75, 14.2, 0.75, 'b'); b.mat('stone', TRIM); b.box(-0.88, 13.4, -0.88, 0.88, 13.75, 0.88, ''); b.box(-0.9, 14.2, -0.9, 0.9, 14.45, 0.9, ''); b.mat('tin', SPIRE); H.facet([[0.86, 14.45], [0.4, 15.8], [0, 18]], 4); });
    // stair turret in the angle of the tower
    b.at({ x: s * 6.25, z: ZF + 0.1 }, () => { b.mat(WALL, STONE); H.facet([[1.72, -2], [1.72, 15.4]], 8); b.mat('granite', 0x8f8a80); H.facet([[1.86, -2], [1.86, 0.85], [1.72, 1]], 8); b.mat('stone', TRIM); for (const y of [4.65, 10.2, 15.2]) H.facet([[1.72, y], [1.9, y + 0.12], [1.9, y + 0.36], [1.72, y + 0.42]], 8); b.mat('tin', SPIRE); H.facet([[2.0, 15.55], [1.0, 17.6], [0.05, 21]], 8); if (!lod) { b.mat('paint', 0x3a4442); b.bar([0, 20.9, 0], [0, 22, 0], 0.06); for (const [y, a] of [[2.4, 0], [6.4, s], [9, 0], [12, s]]) b.at({ ry: (a * Math.PI) / 4 }, () => H.wall(-0.55, 0.55, y - 0.2, y + 1.9, 1.74, [{ x: 0, y, w: 0.42, h: 1.55, k: 'round', f: 'lead', t: 0.13, tc: TRIM, lit: 0.5 }], { mat: WALL, c: STONE, depth: 0.25 })); } });
    void c;
  }
  await H.rest(); b.at({ z: ZB, ry: Math.PI }, () => H.wall(0, 0, 0, 0, 0, [{ x: 0, y: 12.5, w: 4.4, h: 7, k: 'round', f: 'tracery', lights: 3, t: 0.3, tc: TRIM, lit: 1 }], { mat: WALL, c: STONE, outer: [[-X, -2], [X, -2], [X, EAVE], [0, RIDGE], [-X, EAVE]], depth: 0.4 }));
  await H.rest(); b.mat('tin', ROOF); for (const s of [-1, 1]) { const e = s * (X + 0.45), y = EAVE - 0.35, z0 = ZB - 0.1, z1 = ZF - 0.05; if (s > 0) b.quad([e, y, z1], [e, y, z0], [0, RIDGE + 0.1, z0], [0, RIDGE + 0.1, z1]); else b.quad([e, y, z0], [e, y, z1], [0, RIDGE + 0.1, z1], [0, RIDGE + 0.1, z0]); }

  // ── tower
  const sides = [0, 1, 2, 3].map((k) => k * H2), sq = (r: number) => rectRing(-r, -r, r, r);
  await H.rest(); b.at({ z: TZ }, () => {
    for (const ry of sides) b.at({ ry }, () => {
      const front = ry === 0, ops: Op[] = [];
      if (front) ops.push({ x: 0, y: 12.1, w: 4.4, h: 4.4, k: 'circle', f: 'tracery', lights: 10, t: 0.5, tp: 0.1, tc: TRIM, tc2: TRIM2, lit: 1 });
      else if (Math.abs(ry - Math.PI) > 0.1) ops.push({ x: 0, y: 17.2, w: 0, h: 0 });
      for (const x of [-2.3, 0, 2.3]) if (Math.abs(ry - Math.PI) > 0.1) ops.push({ x, y: 18.6, w: 0.95, h: 2.5, k: 'round', f: 'lead', t: 0.2, tc: TRIM, tc2: TRIM2, lit: 0.2 });
      for (const x of [-1.65, 1.65]) ops.push({ x, y: BEL + 0.7, w: 1.9, h: 6.1, k: 'round', f: lod ? 'glazed' : 'open', t: 0.34, tp: 0.09, tc: TRIM, tc2: TRIM2, lit: 0 });
      const real = ops.filter((q) => q.w > 0);
      b.grounded(0, 3, 0.72, () => H.wall(-T, T, -2, TOP, T, real, { mat: WALL, c: STONE, depth: 0.7 }));
      if (!lod) { // louvres and the middle colonnette of each belfry light
        for (const x of [-1.65, 1.65]) { b.mat('hist_beam', 0x5d5546); for (let i = 0; i < 9; i++) b.at({ x, y: BEL + 1 + i * 0.52, z: T - 0.62, rx: 0.6 }, () => b.box(-0.95, 0, -0.03, 0.95, 0.5, 0.03, '')); H.colonnette(x, BEL + 0.7, T - 0.28, 4.1, 0.24, { c: TRIM }); }
        b.mat(WALL, STONE); for (const s of [-1, 1]) b.box(s * T, -2, T, s * (T - 1.0), TOP - 1.2, T + 0.2, 'bn');
      }
    });
    b.mat('granite', 0x8f8a80); b.sweep([[0.3, -2], [0.3, 0.85], [0.2, 1.05]], sq(T), 0, { closed: true });
    for (const [y, h] of [[11.0, 0.35], [17.4, 0.4], [BEL - 0.35, 0.42]]) H.string(sq(T + 0.2), y, h, 0.2, TRIM, true);
    H.lombard(sq(T + 0.12), BEL - 1.05, { closed: true, c: TRIM, gap: 0.7, h: 0.7, p: 0.14 }); H.lombard(sq(T + 0.1), TOP - 1.35, { closed: true, c: TRIM, gap: 0.78, h: 0.85, p: 0.2 });
    H.cornice(sq(T + 0.15), TOP - 0.5, 0.6, 0.42, { closed: true, c: TRIM }); b.mat('tin', ROOF); b.cap([sq(T + 0.5)], TOP + 0.05);
    // gablets between four corner turrets, then the spire
    for (const ry of sides) b.at({ ry }, () => {
      H.wall(0, 0, 0, 0, T - 0.1, [{ x: 0, y: TOP + 0.9, w: 1.15, h: 2.1, k: 'round', f: 'lead', t: 0.18, tc: TRIM, lit: 0 }], { mat: WALL, c: STONE, outer: [[-2.9, TOP], [2.9, TOP], [0, TOP + 5.4]], depth: 0.3 });
      b.mat('stone', TRIM); for (const s of [-1, 1]) b.bar([s * 3.1, TOP + 0.02, T - 0.1], [0, TOP + 5.6, T - 0.1], 0.4, 0.26);
      b.mat('tin', SPIRE); b.quad([2.9, TOP, T - 0.15], [2.9, TOP, 1], [0, TOP + 5.35, 1], [0, TOP + 5.35, T - 0.15]); b.quad([-2.9, TOP, 1], [-2.9, TOP, T - 0.15], [0, TOP + 5.35, T - 0.15], [0, TOP + 5.35, 1]);
      b.at({ x: T - 0.55, z: T - 0.55 }, () => { b.mat(WALL, STONE); H.facet([[0.92, TOP - 0.2], [0.92, TOP + 3.1]], 8); b.mat('stone', TRIM); H.facet([[0.92, TOP + 2.9], [1.1, TOP + 3.05], [1.1, TOP + 3.3], [0.9, TOP + 3.35]], 8); b.mat('tin', SPIRE); H.facet([[1.05, TOP + 3.3], [0.45, TOP + 5.4], [0.03, TOP + 8.2]], 8); if (!lod) { b.mat('gold', 0xc99b45); b.ellipsoid(0, TOP + 8.25, 0, 0.13, 0.13, 0.13, 8, 6); b.mat('glass', 0x000000); for (let i = 0; i < 4; i++) b.at({ ry: (i * Math.PI) / 2 }, () => b.box(-0.16, TOP + 0.7, 0.9, 0.16, TOP + 2.3, 0.94, 'b')); } });
    });
    b.mat('tin', SPIRE); H.facet([[3.75, TOP + 0.1], [3.05, TOP + 3.6], [0.09, TOP + 20.4]], 8);
    if (!lod) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2, k = 1 / Math.cos(Math.PI / 8), P = (r: number, y: number): [number, number, number] => [Math.sin(a) * r * k, y, Math.cos(a) * r * k]; b.color(0x86ad94); b.tube([P(3.77, TOP + 0.1), P(3.07, TOP + 3.6), P(0.1, TOP + 20.4)], [0.07, 0.07, 0.03], 5, false); }
    b.mat('gold', 0xd9aa4c); b.ellipsoid(0, TOP + 20.6, 0, 0.3, 0.3, 0.3, 12, 8); b.bar([0, TOP + 20.8, 0], [0, TOP + 23, 0], 0.11); b.bar([-0.55, TOP + 22.2, 0], [0.55, TOP + 22.2, 0], 0.11);
  });

  // ── porch: gabled block with a stepped round portal
  const door: Op = { x: 0, y: FLOOR, w: 4.1, h: 5.6, k: 'round', f: lod ? 'door' : 'open' }, gable = 11.3;
  await H.rest(); b.grounded(0, 3, 0.72, () => H.wall(0, 0, 0, 0, PF, [door], { mat: WALL, c: STONE, depth: 0.42, outer: [[-PX, -2], [PX, -2], [PX, 7.4], [0, gable], [-PX, 7.4]] }));
  await H.rest(); for (const s of [-1, 1]) b.at({ x: s * PX, z: (PF + TF) / 2, ry: s * H2 }, () => { const w = (PF - TF) / 2; H.wall(-w, w, -2, 7.4, 0, [{ x: 0, y: 2.6, w: 0.9, h: 2.8, k: 'round', f: 'lead', t: 0.17, tc: TRIM, tc2: TRIM2, lit: 0.8 }], { mat: WALL, c: STONE, depth: 0.35 }); H.lombard([w, 0, -w, 0], 6.5, { c: TRIM, gap: 0.62, h: 0.55 }); b.mat('granite', 0x8f8a80); b.box(-w, -2, 0, w + 0.1, 0.85, 0.12, 'b'); });
  await H.rest(); b.mat('tin', SPIRE); for (const s of [-1, 1]) { const e = s * (PX + 0.3), z1 = PF - 0.05; if (s > 0) b.quad([e, 7.15, z1], [e, 7.15, TF], [0, gable + 0.05, TF], [0, gable + 0.05, z1]); else b.quad([e, 7.15, TF], [e, 7.15, z1], [0, gable + 0.05, z1], [0, gable + 0.05, TF]); }
  await H.rest(); b.mat('stone', TRIM); for (const s of [-1, 1]) b.bar([s * (PX + 0.32), 7.2, PF + 0.04], [0, gable + 0.28, PF + 0.04], 0.5, 0.3);
  await H.rest(); if (!lod) {
    for (let i = 0; i < 3; i++) { // three orders, each a step deeper and narrower
      const q: Op = { x: 0, y: FLOOR, w: 4.1 - i * 0.62, h: 5.6 - i * 0.31, k: 'round' }, z = PF - 0.4 * i; H.band(q, i ? 0 : 0, 0.31, z + (i ? 0 : 0.1), z - 0.42, i % 2 ? TRIM2 : TRIM, i % 2 ? TRIM : TRIM2);
      for (const s of [-1, 1]) if (i) H.colonnette(s * (q.w / 2 + 0.17), FLOOR, z + 0.12, springOfDoor(q), 0.21, { c: 0xe9e2d2 });
    }
    const d: Op = { x: 0, y: FLOOR, w: 2.86, h: 4.98, k: 'round', f: 'door', frame: 0x5d3a24 }, z = PF - 1.15; b.at({ z }, () => { H.wall(-2.05, 2.05, FLOOR, 6.4, 0, [d], { mat: WALL, c: STONE, depth: 0.3 }); b.mat('stone', TRIM); b.box(-1.43, FLOOR + 3.4, -0.3, 1.43, FLOOR + 3.62, 0.05, ''); });
    // cross in the gable
    b.mat('stone', TRIM); b.box(-0.12, 8.0, PF, 0.12, 9.9, PF + 0.12); b.box(-0.55, 9.05, PF, 0.55, 9.3, PF + 0.12, '');
  }
  await H.rest(); b.mat('granite', 0xa7a096); b.box(-PX, -1, PF - 1.5, PX, FLOOR, PF + 0.15, 'b'); for (let i = 1; i < 5; i++) b.box(-2.7 - i * 0.02, -1, PF, 2.7 + i * 0.02, FLOOR - i * 0.15, PF + 0.15 + i * 0.36, 'bn');
}
const springOfDoor = (q: Op) => q.h - q.w / 2;

const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const cx = -1298, cz = 564, f0 = new Frame(cx, 0, cz, 50.2), g = f0.toWorld(0, 19), f = new Frame(cx, ctx.terrain.heightAt(g.x, g.z) + 0.07, cz, 50.2);
    const full = new Mason(WALL, STONE); await church(new House(full, 0, rngFor('kirche'))); await nextFrame();
    const low = new Mason(WALL, STONE); await church(new House(low, 1, rngFor('kirche')));
    const pave = apron(ctx, full, f, -13, 11.3, 13, 26.5, 0xb3a894);
    const p = new Mason('plaster'), i = 0.3; p.prism(rectRing(-X + i, ZB + i, X - i, ZF - i), -1, EAVE - 0.4); p.quad([X - i, EAVE - 0.4, ZF - i], [X - i, EAVE - 0.4, ZB + i], [0, RIDGE - 0.4, ZB + i], [0, RIDGE - 0.4, ZF - i]); p.quad([-X + i, EAVE - 0.4, ZB + i], [-X + i, EAVE - 0.4, ZF - i], [0, RIDGE - 0.4, ZF - i], [0, RIDGE - 0.4, ZB + i]);
    for (const z of [ZF - i, ZB + i]) p.quad([-X + i, EAVE - 0.4, z], [X - i, EAVE - 0.4, z], [0, RIDGE - 0.4, z], [0, RIDGE - 0.4, z]);
    p.at({ z: TZ }, () => { p.prism(rectRing(-T + i, -T + i, T - i, T - i), -1, TOP); new House(p, 1, rngFor('x')).facet([[3.4, TOP], [2.8, TOP + 3.6], [0.1, TOP + 20]], 8); for (const x of [-1, 1]) for (const z of [-1, 1]) p.lathe([[0.75, TOP], [0.75, TOP + 3.2], [0, TOP + 8]], 6, { cx: x * 4.05, cz: z * 4.05 }); });
    p.prism([-PX + i, TF, PX - i, TF, PX - i, PF - 0.4, -PX + i, PF - 0.4], -1, 7.2, { topH: (x) => (Math.abs(x) < 0.1 ? 11 : 7.2) }); for (const s of [-1, 1]) p.lathe([[1.5, -1], [1.5, 15.4], [0, 20.8]], 8, { cx: s * 6.25, cz: ZF });
    const lamps = [[-2.6, 3.4, PF + 0.7], [2.6, 3.4, PF + 0.7]].map(([x, y, z]) => ({ x, y, z, color: 0xffcf90, range: 12, intensity: 1.0, kind: 'bulb' }));
    return assemble(ctx, { id: 'kirche', f, full, low, proxy: p,
      lamps: [...lamps, { x: -7, y: 1, z: 19, color: 0xffdcaa, range: 26, intensity: 1.2, kind: 'facade' }, { x: 7, y: 1, z: 19, color: 0xffdcaa, range: 26, intensity: 1.2, kind: 'facade' }, { x: 0, y: BEL + 2, z: TF + 1.5, color: 0xffcf90, range: 14, intensity: 1, kind: 'facade' }],
      statics: [f.poly([X, ZF, X, ZB, -X, ZB, -X, ZF, -8, 12.9, -T, 13.4, -PX, TF, -PX, PF, -2.05, PF, -2.05, PF - 1.15, 2.05, PF - 1.15, 2.05, PF, PX, PF, PX, TF, T, 13.4, 8, 12.9], -2, 20)],
      surfaces: [pave, f.surface([-2.8, PF - 1.3, 2.8, PF - 1.3, 2.8, PF + 1.75, -2.8, PF + 1.75], (_x, z) => FLOOR - Math.max(0, Math.min(4, Math.ceil((z - PF - 0.15) / 0.36))) * 0.15, 1, 'stone')],
      signs: [{ t: 'Німецька євангелічно-лютеранська\nцерква Святого Павла, 1897', style: 'plaque', x: -2.65, y: 2.3, z: PF + 0.05, h: 0.6, w: 0.95 }, { t: '68\nвул. Новосельського', style: 'house_number', x: 4.0, y: 3.1, z: TF + 0.23, h: 0.3 }] });
  },
};
export default mod;
