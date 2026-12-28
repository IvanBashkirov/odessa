// Філармонія — the New Exchange (A. Bernardazzi, 1894–99): a Venetian-Gothic palazzo of pale and rose stone with an open loggia on Strokatoi (Bunina).
// Plan from OSM r5758629; the loggia sits between the two projecting ends where OSM has the steps and the «Літній вхід» node, 9 m deep.
// Local frame: +z = the street front (north), +x = west (towards Pushkinska/Italiiska), y = 0 the loggia floor. The street falls 6 m from west to east.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import { Frame, Mason, type LandmarkModule, type V2 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import osm from './osm.json';
import { House, apron, assemble, edges, nextFrame, outward, rectRing, type Op, step } from '../hist_lib/lib';
import { zodiac } from './zodiac';

const STONE = 0xefdfc0, ROSE = 0xdcab95, TRIM = 0xf2ecdf, MARBLE = 0xf1ece2, ROOF = 0x8c5a49, STRIPE = 'hist_stripe', DIAPER = 'hist_diaper';
/** same path walked the other way: mouldings then stand outside */
const rev = (p: number[]) => { const o: number[] = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
const LX0 = -13.82, LX1 = 15.1, CX = (LX0 + LX1) / 2, DEEP = 9, SPAN = 5.5, SP = 5.7, TOP = 13.7, EAVE = 1.45, CEIL = 11.1, MID = 4.1, BASE = -7;
const COLS = [-13.75, -8.25, -2.75, 2.75, 8.25, 13.75].map((d) => CX + d), STEP = { x0: CX - 2.35, x1: CX + 2.35, n: 11, t: 0.33, r: 0.15 };
const STEPZ = -STEP.n * STEP.t + 0.3;

async function palace(H: House, F: Frame) {
  const { b, lod } = H, poly = (osm as any).r5758629.polygons[0], ring = outward(F.ringLocal(poly.outer)), hole = F.ringLocal(poly.holes[0]);
  await H.rest(); H.doorMat = 'paint'; H.trim = TRIM; H.frame = 0x5e4632; H.glow = 0xffd896; H.trimMat = 'marble';
  const big = (x: number, w = 3.3, y = 5.0, h = 6.9): Op => ({ x, y, w, h, k: 'point', rise: w * 0.82, f: 'tracery', lights: 3, t: 0.42, tp: 0.12, tc: TRIM, tc2: ROSE, lit: 0.95 });
  const small = (x: number, y: number, w = 1.15, h = 2): Op => ({ x, y, w, h, k: 'seg', rise: 0.2, f: 'sash', t: 0.2, tc: TRIM, lit: 0.45 });
  /** two-storey palace wall: striped below MID, lozenges above */
  const wall = (L: number, low: Op[], up: Op[], rich: boolean) => {
    b.grounded(BASE + 3, 4, 0.8, () => H.wall(-L / 2, L / 2, BASE, MID, 0, low, { mat: STRIPE, c: STONE, depth: 0.45 }));
    b.shade((_x, y) => (y > TOP - 1.6 ? 0.82 : 1), () => H.wall(-L / 2, L / 2, MID, TOP, 0, up, { mat: rich ? DIAPER : STRIPE, c: STONE, depth: 0.55 }));
    if (!rich) return; H.string([L / 2, 0, -L / 2, 0], MID - 0.05, 0.4, 0.26); H.string([L / 2, 0, -L / 2, 0], TOP - 1.35, 0.2, 0.12);
    H.lombard([L / 2, 0, -L / 2, 0], TOP - 1.1, { gap: 0.86, h: 0.95, p: 0.2, point: true });
  };
  await H.rest(); for (const e of edges(ring)) { await H.rest();
    if (e.L < 0.5) continue;
    b.at({ x: e.x, z: e.z, ry: e.ry }, () => {
      const front = e.nz > 0.8 && e.z > -2, west = e.nx > 0.8 && e.x > 20, east = e.nx < -0.8 && e.x < -20;
      if (front && Math.abs(e.x - CX) < 14) return;
      if (front) {
        const gy = e.x > 0 ? 1.4 : -2.6, mid = e.x > 0 ? (e.L < 8.7 ? 0 : 0) : 0; void mid;
        if (e.x > 0) { // west end: two unequal pieces in OSM, the great window belongs to the wider part
          if (Math.abs(e.x) > 25) wall(e.L, [{ x: 0, y: gy - 0.2, w: 1.7, h: 2.55, k: 'round', f: 'door', t: 0.3, tc: TRIM, tc2: ROSE }], [big(-0.2, 3.6)], true); else wall(e.L, [small(0, gy + 0.55, 1.2, 1.7)], [big(0, 2.6, 5.4, 6.1)], true);
        } else wall(e.L, [small(-5.4, -4.4, 1.2, 1.5), small(0, -4.4, 1.2, 1.5), small(5.4, -4.2, 1.2, 1.5), small(-5.4, 0.4, 1.4, 2.4), small(0, 0.4, 1.4, 2.4), small(5.4, 0.4, 1.4, 2.4)], [big(0, 4.4, 4.9, 7.4), big(-5.5, 1.9, 5.6, 5.4), big(5.5, 1.9, 5.6, 5.4)].map((o) => (o.w < 2 ? { ...o, lights: 2 } : o)), true);
        return;
      }
      if (west || east) {
        const n = Math.max(1, Math.round(e.L / 6.6)), w = e.L / n, lo: Op[] = [], up: Op[] = []; if (e.L > 5) for (let i = 0; i < n; i++) { const x = -e.L / 2 + w * (i + 0.5); if (west) { lo.push(small(x - 1, 1.75, 1.1, 1.65), small(x + 1, 1.75, 1.1, 1.65)); up.push(big(x)); } else { lo.push(small(x - 1.5, -4.6, 1.1, 1.6), small(x + 1.5, -4.6, 1.1, 1.6), small(x - 1.5, 0.4), small(x + 1.5, 0.4)); up.push(small(x - 1.5, 5.4, 1.3, 2.6), small(x + 1.5, 5.4, 1.3, 2.6), small(x - 1.5, 9.6, 1.2, 1.9), small(x + 1.5, 9.6, 1.2, 1.9)); } }
        wall(e.L, lo, up, west); return;
      }
      H.wall(-e.L / 2, e.L / 2, BASE, TOP, 0, [], { mat: 'marble', c: 0xe6d9be });
    });
  }
  const yard = outward(hole); for (const e of edges(yard)) b.at({ x: e.x, z: e.z, ry: e.ry + Math.PI }, () => { const n = Math.max(1, Math.round(e.L / 4.2)), ops: Op[] = []; if (!lod) for (let i = 0; i < n; i++) for (const y of [0.6, 5, 9.4]) ops.push(small(-e.L / 2 + (e.L / n) * (i + 0.5), y)); H.wall(-e.L / 2, e.L / 2, BASE, TOP, 0, ops, { mat: 'marble', c: 0xe3cfa2, depth: 0.2 }); });
  // granite base that grows as the street falls
  await H.rest(); b.mat('granite', 0x8b8680); const baseRun = (p: number[], y: number) => b.sweep([[0.22, BASE], [0.22, y - 0.12], [0.1, y], [0, y]], rev(p), 0);
  baseRun([-31.55, -49, -31.35, -0.12, LX0, 0.15], -1.4); baseRun([LX1, 0.1, 31.45, -0.05, 31.65, -49], 1.35);
  // twisted columns on the street corners and beside the loggia
  await H.rest(); if (!lod) for (const [x, z] of [[31.42, -0.02], [-31.33, -0.1], [LX1 + 0.35, 0.12], [LX0 - 0.35, 0.22]]) { b.mat('marble', TRIM); b.box(x - 0.42, 0.9, z - 0.42, x + 0.42, MID + 0.36, z + 0.42, 'b'); H.colonnette(x, MID + 0.36, z, TOP - MID - 0.5, 0.52, { twist: 5, c: MARBLE }); }

  // ── loggia
  const arches: Op[] = COLS.slice(0, 5).map((x) => ({ x: x + SPAN / 2, y: SP, w: SPAN - 0.62, h: 3.5, k: 'ogee', rise: 3.5 }));
  await H.rest(); b.shade((_x, y, z) => (z > -0.3 ? (y > TOP - 1.6 ? 0.82 : 1) : 0.86), () => H.arcade(LX0, LX1, SP, TOP, 0, arches, { mat: DIAPER, c: STONE, depth: 0.92, t: 0.4, tc2: ROSE, back: true, innerY1: CEIL }));
  await H.rest(); H.string([LX1, 0, LX0, 0], TOP - 1.35, 0.2, 0.12); H.lombard([LX1, 0, LX0, 0], TOP - 1.1, { gap: 0.86, h: 0.95, p: 0.2, point: true });
  await H.rest(); if (!lod) for (const a of arches) { const y = 9.9; H.band({ x: a.x, y: y + 0.55, w: 1.35, h: 1.35, k: 'circle' }, -0.02, 0.2, 0.12, -0.02, TRIM, ROSE); b.mat('marble', 0x7d5a55); b.at({ x: a.x, y: y + 1.22, z: 0.04, rx: Math.PI / 2 }, () => b.lathe([[0.67, 0], [0.55, 0.06], [0, 0.1]], 20)); }
  await H.rest(); for (const x of COLS) for (const z of [-0.22, -0.7]) { const end = x === COLS[0] || x === COLS[5]; H.colonnette(end ? x + (x < 0 ? 0.32 : -0.32) : x, 0.55, z, SP - 0.55, 0.42, { c: MARBLE }); }
  await H.rest(); b.mat('marble', 0xe5ded0); for (const x of COLS) { const end = x === COLS[0] || x === COLS[5], cx = end ? x + (x < 0 ? 0.32 : -0.32) : x; b.box(cx - 0.42, 0, -1, cx + 0.42, 0.55, 0.08, 'b'); if (!lod) b.box(cx - 0.45, SP - 0.14, -1, cx + 0.45, SP + 0.02, 0.06, ''); }
  // podium, floor with a chequered marble field, stairs in the middle bay
  await H.rest(); b.mat('granite', 0x938d86); for (const [x0, x1] of [[LX0, STEP.x0], [STEP.x1, LX1]]) b.box(x0, BASE, -1, x1, -0.01, 0.1, 'bnt');
  await H.rest(); b.box(STEP.x0 - 0.01, -3.5, STEPZ, STEP.x0, 0, 0.1, 'btsnw'); b.box(STEP.x1, -3.5, STEPZ, STEP.x1 + 0.01, 0, 0.1, 'btsne');
  await H.rest(); b.mat('marble', 0xd9d2c4); for (let i = 0; i < STEP.n; i++) { const z = STEPZ + i * STEP.t, y = -(i + 1) * STEP.r; b.quad([STEP.x0, y, z], [STEP.x1, y, z], [STEP.x1, y + STEP.r, z], [STEP.x0, y + STEP.r, z], 0.72); b.quad([STEP.x0, y, z + STEP.t], [STEP.x1, y, z + STEP.t], [STEP.x1, y, z], [STEP.x0, y, z], 1); }
  await H.rest(); b.mat('granite', 0x938d86); b.box(STEP.x0, -4, -0.05, STEP.x1, -STEP.n * STEP.r, 0.35, 'bn');
  await H.rest(); b.mat('marble', 0xd8d0c0); b.cap([[LX0, 0.1, LX0, -DEEP, LX1, -DEEP, LX1, 0.1, STEP.x1, 0.1, STEP.x1, STEPZ, STEP.x0, STEPZ, STEP.x0, 0.1]], 0);
  await H.rest(); if (!lod) { const m = 1.05; for (let i = 0; i < 27; i++) for (let j = 0; j < 7; j++) if ((i + j) % 2) { const x = LX0 + 0.35 + i * m, z = -1.5 - j * m; if (x + m > LX1 || (x + m > STEP.x0 && x < STEP.x1 && z > STEPZ)) continue; b.color(0xa77f70); b.quad([x, 0.006, z], [x + m, 0.006, z], [x + m, 0.006, z - m], [x, 0.006, z - m]); } }
  // parapets between the columns (the west bay is level with the pavement and stays open)
  await H.rest(); if (!lod) for (const k of [0, 1, 3]) { const x0 = COLS[k] + 0.42 + (k ? 0 : 0.3), x1 = COLS[k + 1] - 0.42; b.mat('marble', 0xe9e2d5); b.box(x0, 0, -0.62, x1, 0.14, -0.3, 'b'); b.box(x0, 0.86, -0.66, x1, 1.0, -0.26, ''); const n = Math.round((x1 - x0) / 0.4), w = (x1 - x0) / n; for (let i = 0; i <= n; i++) b.lathe([[0.06, 0.14], [0.045, 0.24], [0.045, 0.72], [0.07, 0.86]], 7, { cx: x0 + w * i, cz: -0.46 }); }
  // inner walls
  const inner = (L: number, ops: Op[]) => b.shade((_x, y) => 0.92 - 0.22 * Math.max(0, Math.min(1, (y - 7) / 4)), () => H.wall(-L / 2, L / 2, 0, CEIL, 0, ops, { mat: STRIPE, c: STONE, depth: 0.4 }));
  await H.rest(); b.at({ x: CX, z: -DEEP }, () => {
    inner(LX1 - LX0, [-11, -5.5, 0, 5.5, 11].flatMap((x, i): Op[] => [i % 4 ? { x, y: 0, w: 2.3, h: 4.6, k: 'point', rise: 1.6, f: 'door', frame: 0x5a3521, t: 0.4, tp: 0.12, tc: TRIM, tc2: ROSE } : { x, y: 1.5, w: 1.9, h: 3.1, k: 'point', rise: 1.4, f: 'tracery', lights: 2, t: 0.34, tc: TRIM, tc2: ROSE, lit: 1 }, { x, y: 6.1, w: 2.2, h: 3.6, k: 'point', rise: 1.7, f: 'tracery', lights: 2, t: 0.34, tc: TRIM, tc2: ROSE, lit: 1 }]));
    H.string([14.4, 0, -14.4, 0], 5.35, 0.24, 0.12); if (!lod) for (const x of [-8.25, -2.75, 2.75, 8.25]) H.colonnette(x, 0, 0.16, CEIL - 0.6, 0.3, { c: MARBLE });
  });
  await H.rest(); for (const s of [-1, 1]) b.at({ x: s < 0 ? LX0 : LX1, z: -DEEP / 2 - 0.45, ry: s < 0 ? Math.PI / 2 : -Math.PI / 2 }, () => inner(DEEP - 0.9, [{ x: 0, y: 1.2, w: 2.2, h: 3.6, k: 'point', rise: 1.7, f: 'tracery', lights: 2, t: 0.34, tc: TRIM, tc2: ROSE, lit: 1 }]));
  // jambs closing the ends between the front plane and the side walls
  await H.rest(); b.mat(STRIPE, STONE); for (const s of [-1, 1]) b.at({ x: s < 0 ? LX0 : LX1, z: -0.4, ry: s < 0 ? Math.PI / 2 : -Math.PI / 2 }, () => H.wall(-0.62, 0.62, -0.5, TOP, 0, [], { mat: STRIPE, c: STONE }));
  // timber ceiling: beams round the painted coffers (the paintings are a separate mesh just above)
  await H.rest(); b.mat('paint', 0x7b4f31); if (lod) b.box(LX0, CEIL, -DEEP, LX1, CEIL + 0.1, -0.9, 't'); else {
    const w = (LX1 - LX0) / 6, d = (DEEP - 0.92) / 2; b.mat('paint', 0x8a5a38); for (let i = 0; i <= 6; i++) { const x = Math.min(LX1 - 0.2, Math.max(LX0 + 0.2, LX0 + w * i)); b.box(x - 0.2, CEIL - 0.42, -DEEP, x + 0.2, CEIL, -0.92, 't'); } for (let j = 0; j <= 2; j++) { const z = Math.min(-0.92 - 0.2, Math.max(-DEEP + 0.2, -DEEP + d * j)); b.box(LX0, CEIL - 0.34, z - 0.2, LX1, CEIL, z + 0.2, 't'); }
    b.color(0xc99a4e); for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { const x0 = LX0 + w * i + 0.2, z0 = -DEEP + d * j + 0.2, x1 = x0 + w - 0.4, z1 = z0 + d - 0.4; for (const [a, c, e, g] of [[x0, z0, x1, z0 + 0.09], [x0, z1 - 0.09, x1, z1], [x0, z0, x0 + 0.09, z1], [x1 - 0.09, z0, x1, z1]]) b.box(a, CEIL - 0.13, c, e, CEIL, g, 't'); }
    for (const x of COLS) for (let i = 0; i < 1; i++) b.bar([x, SP + 2.2, -1.0], [x, CEIL - 0.4, -1.9], 0.24, 0.3);
    b.mat('paint', 0x2c2a28); for (const x of [CX - 8.25, CX - 0, CX + 8.25]) { b.bar([x, CEIL - 0.3, -5], [x, 7.5, -5], 0.03); H.facet([[0.34, 7.45], [0.1, 7.75]], 6, x, -5); H.facet([[0.14, 6.45], [0.3, 6.7]], 6, x, -5); for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * Math.PI * 2; b.bar([x + Math.sin(a) * 0.33, 6.7, -5 + Math.cos(a) * 0.33], [x + Math.sin(a) * 0.36, 7.45, -5 + Math.cos(a) * 0.36], 0.035); } b.mat('glass').color(0xffe2ae, 1); H.facet([[0.29, 6.7], [0.31, 7.45]], 6, x, -5); b.mat('paint'); }
  }

  // ── great eaves on brackets, roofs
  const eave = rev([-31.55, -49.6, -31.35, -0.1, LX0, 0.2, CX, 0.05, LX1, 0.02, 31.38, -0.09, 31.7, -48]);
  await H.rest(); b.mat('paint', 0x8a5a38); b.sweep([[0.01, -0.06], [0.01, 0.18], [EAVE, 0.18]], eave, TOP); if (!lod) { b.color(0x7a4c30); H.b.mat('paint', 0x7a4c30); bracket(H, eave); }
  await H.rest(); b.mat('marble', TRIM); b.sweep([[EAVE - 0.1, 0.18], [EAVE + 0.05, 0.22], [EAVE + 0.12, 0.46], [EAVE, 0.5]], eave, TOP); b.mat('tin', ROOF); b.sweep([[EAVE, 0.5], [-0.6, 0.98]], eave, TOP);
  await H.rest(); b.mat('tin', ROOF); b.cap([ring, hole], TOP + 0.4); const hip = (x0: number, z0: number, x1: number, z1: number, r: number, y: number, inset: number) => { b.sweep([[0, 0], [-inset, r]], rectRing(x0, z0, x1, z1), y, { closed: true }); b.cap([rectRing(x0 + inset, z0 + inset, x1 - inset, z1 - inset)], y + r); };
  hip(-6.6, -47.5, 30.9, -0.6, 4.4, TOP + 0.9, 13); hip(-30.6, -47.5, -20.2, -0.8, 2.2, TOP + 0.9, 4.6); hip(-20.2, -14.4, -6.6, -0.6, 2.2, TOP + 0.9, 5.4);
}
function bracket(H: House, path: number[]) {
  const { b } = H; for (let i = 0; i < path.length - 2; i += 2) { const dx = path[i + 2] - path[i], dz = path[i + 3] - path[i + 1], L = Math.hypot(dx, dz), n = Math.round(L / 1.05), ry = Math.atan2(dz, -dx);
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; b.at({ x: path[i] + dx * t, y: TOP, z: path[i + 1] + dz * t, ry }, () => { b.box(-0.09, 0, 0, 0.09, 0.18, EAVE - 0.08, 't'); b.quad([-0.08, -0.7, 0.05], [0.08, -0.7, 0.05], [0.08, 0, EAVE * 0.7], [-0.08, 0, EAVE * 0.7]); b.quad([0.08, -0.7, 0.05], [0.08, 0, 0], [0.08, 0, EAVE * 0.7], [0.08, 0, EAVE * 0.7], 0.8); b.quad([-0.08, 0, 0], [-0.08, -0.7, 0.05], [-0.08, 0, EAVE * 0.7], [-0.08, 0, EAVE * 0.7], 0.8); }); } }
}

const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const fx = 169.2, fz = 813.3, f0 = new Frame(fx, 0, fz, 5.6), g = f0.toWorld(LX1 - 1, 0.6), f = new Frame(fx, ctx.terrain.heightAt(g.x, g.z) + 0.12, fz, 5.6);
    const full = new Mason('stone', TRIM); await palace(new House(full, 0, rngFor('philharmonic')), f); await nextFrame();
    const low = new Mason('stone', TRIM); await palace(new House(low, 1, rngFor('philharmonic')), f);
    const pave = apron(ctx, full, f, -31, 0.05, 31.3, 15.5, 0xb7aa98);
    const p = new Mason('plaster'); p.prism(rectRing(LX1, -48, 31.1, -0.4), BASE, TOP); p.prism(rectRing(-31, -48, -19.8, -0.5), BASE, TOP); p.prism(rectRing(-20, -14.8, LX0, -0.4), BASE, TOP); p.prism(rectRing(-7, -48, LX1, -DEEP - 0.3), BASE, TOP); p.prism(rectRing(LX0, -14.8, -7, -DEEP - 0.3), BASE, TOP); p.box(LX0, CEIL + 0.15, -DEEP, LX1, TOP, -0.2, ''); p.box(LX0, 9.4, -0.8, LX1, CEIL + 0.2, -0.2, 't');
    for (const x of COLS) { p.box(x - 0.2, 0, -0.85, x + 0.2, SP, -0.1, 'b'); p.box(x - 0.9, SP, -0.8, x + 0.9, 7.6, -0.2, 'b'); p.box(x - 1.7, 7.6, -0.8, x + 1.7, 9.4, -0.2, 'b'); }
    p.sweep([[-0.6, 0.3], [EAVE - 0.1, 0.3], [EAVE - 0.1, 0.45], [-0.6, 0.6]], rev([-31.5, -49, -31.35, -0.1, LX0, 0.1, LX1, 0.02, 31.38, -0.09, 31.7, -48]), TOP); p.lathe([[9, TOP + 0.5], [4, TOP + 5]], 4, { cx: 12, cz: -24 });
    // the painted ceiling
    const tex = await step('zodiac', zodiac), geo = new THREE.BufferGeometry(), P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [], w = (LX1 - LX0) / 6, d = (DEEP - 0.92) / 2;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) { const x0 = LX1 - w * (i + 1), x1 = x0 + w, z0 = -DEEP + d * j, z1 = z0 + d, k = P.length / 3; P.push(x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1); for (let q = 0; q < 4; q++) N.push(0, -1, 0); const u0 = i / 6, u1 = (i + 1) / 6, v0 = 1 - (j + 1) / 2, v1 = 1 - j / 2; U.push(u1, v0, u0, v0, u0, v1, u1, v1); I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
    const mat = ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 })), ceil = new THREE.Mesh(geo, mat); ceil.name = 'philharmonic:zodiac'; ceil.applyMatrix4(f.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, CEIL - 0.02, 0))); ceil.receiveShadow = true;
    const statics: StaticShape[] = [f.rect(LX1, -49, 31.6, 0.1, BASE, TOP), f.rect(-31.5, -49, -19.8, 0.1, BASE, TOP), f.rect(-19.9, -15, LX0, 0.1, BASE, TOP), f.rect(-7.4, -49, LX1, -DEEP, BASE, TOP), f.rect(LX0, -15.2, -7.4, -DEEP, BASE, TOP), f.rect(-20, -49, -7.4, -42.2, BASE, TOP),
      ...COLS.map((x) => f.rect(x - 0.42, -1, x + 0.42, 0.08, 0, SP, 'stone')), ...[0, 1, 3].map((k) => f.segment(COLS[k], -0.46, COLS[k + 1], -0.46, 0.36, -0.2, 1.0, 'stone')), f.rect(LX0, -0.9, STEP.x0, 0.1, BASE, -0.25, 'stone'), f.rect(STEP.x1, -0.9, COLS[4], 0.1, BASE, -0.25, 'stone')];
    const LF: number[] = [LX0, 0.1, LX0, -DEEP, LX1, -DEEP, LX1, 0.1, STEP.x1, 0.1, STEP.x1, STEPZ, STEP.x0, STEPZ, STEP.x0, 0.1], V = (x: number, y: number, z: number, i = 1, r = 13) => ({ x, y, z, color: 0xffce8a, range: r, intensity: i, kind: 'bulb' }), W: V2[] = [[-24, 3], [24, 3]];
    return assemble(ctx, { id: 'philharmonic', f, full, low, proxy: p, extra: [ceil], done: () => { tex.dispose(); mat.dispose(); }, statics,
      surfaces: [pave, f.surface(LF, 0, 0.6, 'stone'), f.surface([STEP.x0, STEPZ, STEP.x1, STEPZ, STEP.x1, 0.4, STEP.x0, 0.4], (_x, z) => -Math.min(STEP.n, Math.floor((z - STEPZ) / STEP.t) + 1) * STEP.r, 1, 'stone')],
      lamps: [V(CX - 8.25, 7, -5, 1.1), V(CX, 7, -5, 1.1), V(CX + 8.25, 7, -5, 1.1), ...W.map(([x, z]) => ({ x, y: x > 0 ? 1.8 : -2.8, z, color: 0xffdcaa, range: 20, intensity: 0.9, kind: 'glow' }))],
      signs: [{ t: 'Одеська обласна філармонія\nімені Давида Ойстраха', style: 'plaque', x: CX + 2.8, y: 2.3, z: -DEEP + 0.32, h: 0.62 }, { t: 'Нова біржа\nархітектор О. Бернардацці, 1899', style: 'plaque', x: LX1 + 1.3, y: 2.7, z: 0.2, h: 0.5 }, { t: '15\nвул. Ніни Строкатої', style: 'house_number', x: 30.2, y: 3.7, z: 0.12, h: 0.3 },
        { t: 'Філармонійний оркестр\nСимфонічний вечір\nсерпень, 19:00', style: 'poster', x: CX - 8.25, y: 2.4, z: -DEEP + 0.42, h: 1.5 }, { t: 'Органна та камерна музика\nКаси — вхід ліворуч', style: 'poster', x: CX + 8.25, y: 2.4, z: -DEEP + 0.42, h: 1.5 }] });
  },
};
export default mod;
