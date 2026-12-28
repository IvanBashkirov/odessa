// Khrushchyovkas, panel nine- and sixteen-storeys, brick blocks: every balcony belongs to somebody.
import type { Builder, Cx } from './types';
import { walls } from './common';
import { antenna, bayX, cloth, COL, dish, ends, gAt, onWall, mat, roof, roofBox, roofY, sign, sill, sovietBalcony, acUnit, type Opening } from '../kit/facade';
import type { WallPlan } from '../plan';
import { hex, mixc, mul, type Mat } from '../kit/buf';
import { machineRooms } from '../lod';

/** steel door, concrete canopy, sign with flat numbers, the bench where the whole house is discussed */
export function entrance(cx: Cx, p: WallPlan, x0: number, x1: number, y0: number, y1: number, idx: number, perEntry: number, heavy: boolean) {
  const { S } = cx, f = p.w.f; const xm = (x0 + x1) / 2, g = gAt(p.w, xm); const conc = cx.m.concrete; const w = 1.25, d = 1.55, yc = y1 + 0.28;
  S.box(f, xm - w - 0.1, xm + w + 0.1, yc, yc + 0.16, 0, d, conc, 'flrtb', 1, 0.5); S.box(f, xm - w - 0.13, xm + w + 0.13, yc + 0.16, yc + 0.2, 0, d + 0.04, mat('roof_bitumen', hex('#7A7772'), 0.4), 'flrt');
  const v = cx.h(idx, 21); if (heavy || v < 0.35) { for (const sd of [-1, 1]) S.box(f, xm + sd * w - 0.1, xm + sd * w + 0.1, g - 0.3, yc, 0.05, d - 0.15, { ...cx.m.wall, w: 0.8 }, 'flr'); } else if (v < 0.75) for (const sd of [-1, 1]) S.tube(S.p(f, xm + sd * (w - 0.05), g - 0.2, d - 0.15), S.p(f, xm + sd * (w - 0.05), yc, d - 0.15), 0.045, cx.m.dark, 6);
  S.box(f, xm - w, xm + w, g - 0.4, Math.max(y0, g + 0.06), 0.02, d + 0.1, conc, 'flrt', 1, 0.7);
  const n0 = idx * perEntry + 1; sign(cx, f, xm, yc + 0.42, 0.04, 0.3, 1.5, `Під'їзд ${idx + 1}\nкв. ${n0}–${n0 + perEntry - 1}`, 'label', 1); S.box(f, x1 + 0.12, x1 + 0.26, y0 + 1.25, y0 + 1.5, 0, 0.04, cx.m.dark, 'flrt'); // intercom
  // bench
  for (const sd of cx.h(idx, 22) < 0.6 ? [-1, 1] : [1]) bench(cx, p, xm + sd * (w + 1.25), d + 0.25, sd); if (cx.h(idx, 23) < 0.5) S.box(f, xm - w - 0.55, xm - w - 0.25, g - 0.1, g + 0.6, d - 0.4, d - 0.1, mat('metal_painted', hex('#5F7F6A'), 0.5), 'flrt');
}
function bench(cx: Cx, p: WallPlan, x: number, z: number, sd: number) { const S = cx.S, f = p.w.f, g = gAt(p.w, x); const cs = ['#4F7F9A', '#7FA05A', '#B8563E', '#C9A24A'].map(hex); const c = cs[Math.floor(cx.h(x, 3) * 4)]; const m = mat('wood_planks', c, 0.4); const x0 = x - 0.85, x1 = x + 0.85; void sd; if (x0 < 0.2 || x1 > f.len - 0.2 || onWall(cx, p, x, 0.85, g, g + 0.9, false, 0.9) !== x) return; const z0 = 0.35; void z; for (let i = 0; i < 3; i++) S.box(f, x0, x1, g + 0.43, g + 0.47, z0 + i * 0.13, z0 + i * 0.13 + 0.1, m, 'flrtb'); for (let i = 0; i < 2; i++) S.box(f, x0, x1, g + 0.62 + i * 0.16, g + 0.73 + i * 0.16, z0 - 0.09, z0 - 0.05, m, 'fktlr'); for (const q of [x0 + 0.2, x1 - 0.24]) S.box(f, q, q + 0.05, g - 0.1, g + 0.88, z0 - 0.05, z0 + 0.35, cx.m.dark, 'flr'); }

function entries(p: WallPlan) { const o = new Map<number, number>(); let n = 0; const k: number[] = []; p.col.forEach((c, i) => { if (c === COL.STAIR) k.push(i); }); k.reverse().forEach((c) => o.set(c, n++)); return o; }
function endWall(cx: Cx, p: WallPlan, i: number) { // blank gable: faded mural stripe or a painted slogan is rare; mostly bare with a patched seam
  const { S, P, b } = cx, f = p.w.f; if (p.open || p.w.nh >= 0 || f.len < 8) return; const h = cx.h(i, 77); if (h < 0.16) { const cs = ['#7FA6C2', '#C9A46A', '#B9786A', '#8FAF8A'].map(hex); const c = cs[Math.floor(cx.h(i, 78) * 4)]; const m = { ...cx.m.wall, c, w: 0.8 }; const x0 = f.len * 0.32, x1 = f.len * 0.68; S.face(f, x0, x1, P.yF + 1.5, b.top - 1, 0.012, m, P.yF); } else if (h < 0.4) { const x = f.len * (0.3 + 0.4 * cx.h(i, 79)); for (let k = 0; k < P.L; k++) if (cx.h(i, k, 80) < 0.45) S.face(f, x - 1.6, x + 1.6, P.fy(k) + 0.1, P.fy(k + 1) - 0.1, 0.05, { ...mat('stucco_white', hex(['#E3DDCE', '#D9C7A6', '#C9D3D6'][k % 3]), 0.2) }, 0); }
}
/** private wall insulation: one flat in ten is wrapped in polystyrene of its own colour */
function patches(cx: Cx, p: WallPlan, share: number) { const { S, P } = cx, f = p.w.f; if (!p.open) return; const cs = ['#E8DCC0', '#D9C7A6', '#C9D3D6', '#E6CF8E', '#D9B99A'].map(hex); for (let k = 0; k < P.L; k++) for (let c = 0; c + 1 < p.n; c += 2) { if (cx.h(c + p.seed, k, 81) > share) continue; if (p.col[c] !== COL.WIN || p.gnd[c] !== 0 && k === 0) continue; const c1 = p.col[c + 1] === COL.WIN ? c + 1 : c; const m = mat('stucco_white', cs[Math.floor(cx.h(c, k, 82) * 5)], 0.25); const x0 = bayX(p, c) + 0.05, x1 = bayX(p, c1 + 1) - 0.05, y0 = P.fy(k) + 0.02, y1 = P.fy(k + 1) - 0.02; const hs = k ? cx.s.hs : cx.s.h0; const ws = Math.min(cx.s.winW, p.bw - 0.45), yb = P.fy(k) + cx.s.sill, yt = yb + Math.min(cx.s.winH, hs - 0.5); const z = 0.055; S.box(f, x0, x1, y0, yb, 0, z, m, 'flrb'); S.box(f, x0, x1, yt, y1, 0, z, m, 'flrtb'); let x = x0; for (let q = c; q <= c1; q++) { const xm = bayX(p, q + 0.5); S.box(f, x, xm - ws / 2, yb, yt, 0, z, m, 'flr'); x = xm + ws / 2; } S.box(f, x, x1, yb, yt, 0, z, m, 'flr'); } }
function seams(cx: Cx, p: WallPlan, m: Mat) { const { S, P, b } = cx, f = p.w.f; if (p.w.nh >= 0) return; for (let k = 1; k <= P.L; k++) S.face(f, 0, f.len, P.fy(k) - 0.03, P.fy(k) + 0.03, 0.006, m, 0); for (let c = 0; c <= p.n; c += p.open ? 1 : 2) { const x = Math.min(f.len - 0.04, Math.max(0.04, bayX(p, c))); S.face(f, x - 0.028, x + 0.028, P.yF, b.top - 0.3, 0.0065, m, 0); } }
function roofStuff(cx: Cx) { const { b, P } = cx; const y = b.roof === 'flat' ? b.top + 0.02 : b.top + 0.6; const main = P.walls.find((q) => q.col.includes(COL.STAIR)) ?? P.walls[P.main]; const f = main.w.f; let dep = 12; for (const w of b.walls) if (w.f.nx * f.nx + w.f.nz * f.nz < -0.9) { const mx = w.f.X(w.f.len / 2, 0) - f.X(f.len / 2, 0), mz = w.f.Z(w.f.len / 2, 0) - f.Z(f.len / 2, 0); const d = -(mx * f.nx + mz * f.nz); if (d > 5 && d < 30) dep = d; } const n = Math.max(1, Math.floor(f.len / 9)); for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n) * f.len, z = -dep * (0.42 + 0.2 * cx.h(i, 31)); roofBox(cx, f.X(x, z), f.Z(x, z), y - 0.7, y + 0.95, 0.9, 0.55, f.rx, f.rz, cx.m.wall, cx.m.concrete); if (cx.h(i, 32) < 0.7) antenna(cx, f.X(x + 1.4, z + 1), y - 0.4, f.Z(x + 1.4, z + 1), 2 + cx.h(i, 33) * 1.5); } return { f, dep }; }

export const khrushchyovka: Builder = (cx) => {
  const { b, s, P } = cx; const panelled = s.variant === 1; const seam = mat('concrete', hex('#8F8B82'), 0.8); const ent = P.walls.map(entries); const per = P.L * 4; const whiteRing = cx.h(41) < 0.5;
  walls(cx, {
    depth: 0.12, doorKind: 'metal', doorW: 1.15, doorH: 2.1, shopSigns: true,
    win: (p, o: Opening, c, k, bal) => { if (!bal) sill(cx, p, o, cx.m.tin, 0.09, 0.03, 0.03); if (whiteRing && !panelled) { const m = mat('stucco_white', hex('#E9E5DA'), 0.7); const z = 0.004, f = p.w.f, t = 0.1; cx.S.face(f, o.x0 - t, o.x0, o.y0 - t, o.y1 + t, z, m); cx.S.face(f, o.x1, o.x1 + t, o.y0 - t, o.y1 + t, z, m); cx.S.face(f, o.x0, o.x1, o.y1, o.y1 + t, z, m); } const h = cx.h(c * 13 + p.seed, k, 71); if (h < 0.09 && !bal) acUnit(cx, p.w.f, o.x1 + 0.6 < p.w.f.len ? o.x1 + 0.5 : o.x0 - 0.5, o.y0 - 0.35); else if (h > 0.95) dish(cx, p.w.f, o.x0 - 0.25, o.y0 + 0.3, 0.28); if (k === 0 && h > 0.5 && h < 0.8) { const f = p.w.f; cloth(cx.I, f, o.x0, o.x1, o.y0, o.y1, -0.02, hex('#D8D4C8'), 5); } },
    balcony: (p, c, k) => sovietBalcony(cx, p, c, k, 0.85, { side: false, glazeShare: 0.62, top: k === P.L - 1 }),
    doorway: (p, x0, x1, y0, y1, c) => entrance(cx, p, x0, x1, y0, y1, ent[P.walls.indexOf(p)].get(c) ?? 0, per, false),
    wall: (p, i) => { if (p.w.nh >= 0) return; if (panelled) seams(cx, p, seam); patches(cx, p, 0.05); endWall(cx, p, i); },
  });
  roof(cx, s.eave, { gutter: false }); roofStuff(cx); void b; void mul;
};
export const panel: Builder = (cx) => {
  const { b, s, P } = cx; const seam = mat('concrete', hex('#8A867D'), 0.9); const ent = P.walls.map(entries); const per = P.L * 4; const acc: Mat = { ...cx.m.wall, c: mixc(s.wall, s.wall2, 0.75) }; void acc;
  walls(cx, {
    depth: 0.12, doorKind: 'metal', doorW: 1.2, doorH: 2.15,
    win: (p, o, c, k, bal) => { if (!bal) sill(cx, p, o, cx.m.tin, 0.07, 0.02, 0.03); const h = cx.h(c * 13 + p.seed, k, 71); if (h < 0.1 && !bal) acUnit(cx, p.w.f, o.x1 + 0.55 < p.w.f.len ? o.x1 + 0.45 : o.x0 - 0.45, o.y0 - 0.45); else if (h > 0.965) dish(cx, p.w.f, o.x0 - 0.2, o.y0 + 0.2, 0.28); },
    balcony: (p, c, k) => sovietBalcony(cx, p, c, k, 0.75, { side: true, glazeShare: 0.72, uniform: true, top: k === P.L - 1 }),
    doorway: (p, x0, x1, y0, y1, c) => entrance(cx, p, x0, x1, y0, y1, ent[P.walls.indexOf(p)].get(c) ?? 0, per, true),
    wall: (p, i) => { if (p.w.nh >= 0) return; seams(cx, p, seam); patches(cx, p, 0.045); endWall(cx, p, i); },
  });
  roof(cx, 0, { parapet: 0.5 }); liftRooms(cx); roofStuff2(cx); void b;
};
function liftRooms(cx: Cx) { const { b } = cx; for (const r of machineRooms(b, cx.P)) { roofBox(cx, r.x, r.z, b.top - 0.6, b.top + r.h, r.w, r.d, r.dx, r.dz, cx.m.wall, cx.m.concrete); antenna(cx, r.x, b.top + r.h, r.z, 3); } }
function roofStuff2(cx: Cx) { const { b, P } = cx; const f = P.walls[P.main].w.f; const n = Math.max(1, Math.floor(f.len / 7)); for (let i = 0; i < n; i++) { const x = ((i + 0.3) / n) * f.len, z = -4 - cx.h(i, 34) * 2; roofBox(cx, f.X(x, z), f.Z(x, z), b.top - 0.6, b.top + 0.6, 0.8, 0.5, f.rx, f.rz, cx.m.concrete, cx.m.tin); } }

export const brickBlock: Builder = (cx) => {
  const { b, s, P, S } = cx; const ent = P.walls.map(entries); const per = P.L * 3; const band = { ...cx.m.wall, c: s.wall2 };
  walls(cx, {
    depth: 0.14, doorKind: 'metal', doorW: 1.2, doorH: 2.15,
    win: (p, o, c, k, bal) => { if (!bal) sill(cx, p, o, cx.m.tin, 0.08, 0.03, 0.03); const h = cx.h(c * 13 + p.seed, k, 71); if (h < 0.1 && !bal) acUnit(cx, p.w.f, o.x1 + 0.6 < p.w.f.len ? o.x1 + 0.5 : o.x0 - 0.5, o.y0 - 0.4); },
    balcony: (p, c, k) => sovietBalcony(cx, p, c, k, 0.95, { side: p.col[c] === COL.LOGGIA, glazeShare: 0.7, uniform: true, top: k === P.L - 1 }),
    doorway: (p, x0, x1, y0, y1, c) => entrance(cx, p, x0, x1, y0, y1, ent[P.walls.indexOf(p)].get(c) ?? 0, per, true),
    wall: (p) => { if (p.w.nh >= 0) return; const f = p.w.f, e = ends(cx, p.w); for (let k = 1; k <= P.L; k += cx.h(5) < 0.5 ? 1 : 3) S.profile(f, 0, f.len, P.fy(k) - 0.12, [0, 0, 0.03, 0, 0.03, 0.2, 0, 0.2], band, e.ml, e.mr); patches(cx, p, 0.03); },
  });
  roof(cx, 0, { parapet: 0.6 }); liftRooms(cx); roofStuff2(cx); void b; void roofY;
};
export const sanatorium: Builder = (cx) => {
  const { P, S, s } = cx; const band = { ...cx.m.wall, c: s.wall2 };
  walls(cx, { depth: 0.12, doorKind: 'wood', doorW: 2, doorH: 2.4, win: (p, o, _c, _k, bal) => { if (!bal) sill(cx, p, o, cx.m.tin, 0.08); },
    balcony: (p, c, k) => { const f = p.w.f, x0 = bayX(p, c) + 0.05, x1 = bayX(p, c + 1) - 0.05, y = P.fy(k); S.box(f, x0, x1, y - 0.16, y, 0, 1.3, cx.m.trim, 'flrtb', 1, 0.5); S.box(f, x0, x1, y + 0.12, y + 0.95, 1.22, 1.27, band, 'fktlr'); S.box(f, x0 - 0.05, x0 + 0.07, y, P.fy(k + 1) - 0.16, 0, 1.3, cx.m.trim, 'flr'); },
    doorway: (p, x0, x1, _y0, y1) => S.box(p.w.f, x0 - 1.4, x1 + 1.4, y1 + 0.3, y1 + 0.55, 0, 2.6, cx.m.trim, 'flrtb') });
  roof(cx, 0, { parapet: 0.6 });
};
