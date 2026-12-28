// Historic centre (1830–1914): plastered limestone, moulded window surrounds, wrought-iron balconies, heavy cornice, tin roof.
// Also used for moldavanka street fronts and stalinka through options.
import type { Builder, Cx } from './types';
import { walls } from './common';
import { acUnit, antenna, archTrim, balconyAt, bayX, chimneys, cloth, COL, dish, dormer, drainpipe, ends, gasPipe, gAt, GND, ironBalcony, mat, onWall, pane, rake, roof, sign, sill, surround, vines, WIN, type Opening } from '../kit/facade';
import { galleryPosts, galleryStair, type WallPlan } from '../plan';
import { hex, mixc, mul, type Mat } from '../kit/buf';

export const historic: Builder = (cx) => {
  const { b, s, P, S } = cx; const rich = s.rich; const v = s.variant; const trim = cx.m.trim; const pat = [1, 3, 2, 1, 0][v % 5]; const TOP = b.top;
  const heads = headScheme(v, rich); const archGround = s.groundTex === 'stone_rusticated' && v % 3 === 0; const archTopFloor = P.L >= 3 && v % 7 === 3; const segmental = v % 11 === 5; void segmental;
  walls(cx, {
    depth: 0.17, doorKind: 'wood', doorW: 1.6, doorH: 3.1,
    shape: (p, o, _c, k) => { if (p.w.cls !== 'S') return; if (k === 0 && archGround || k === P.L - 1 && archTopFloor && k > 0) { o.arch = true; o.y1 = Math.min(o.y1 + 0.2, P.fy(k + 1) - 0.35); } },
    win: (p, o, c, k, bal) => {
      const street = p.w.cls === 'S';
      if (!street) { if (!bal) sill(cx, p, o, { ...trim, c: mixc(s.wall, trim.c, 0.4) }, 0.07); clutter(cx, p, o, c, k, 0.05); return; }
      if (!bal) sill(cx, p, o, trim, 0.11, 0.17);
      if (k === 0 && s.groundTex === 'stone_rusticated') { if (!o.arch) S.box(p.w.f, (o.x0 + o.x1) / 2 - 0.13, (o.x0 + o.x1) / 2 + 0.13, o.y1 - 0.02, o.y1 + 0.42, 0, 0.09, { ...cx.m.ground, l: trim.l }, 'flrtb'); }
      else if (rich > 0.22 || k > 0) { surround(cx, p, o, trim, o.arch ? 1 : heads[Math.min(k, heads.length - 1)], 0.15, 0.055); if (!bal && rich > 0.6 && k > 0 && s.sill > 0.6) S.box(p.w.f, o.x0, o.x1, o.y0 - 0.55, o.y0 - 0.16, 0, 0.035, trim, 'flrtb'); }
      clutter(cx, p, o, c, k, 0.02);
    },
    balcony: (p, c, k) => { const street = p.w.cls === 'S'; const w = Math.min(p.bw * 0.92, 2.6), xm = bayX(p, c + 0.5); ironBalcony(cx, p, xm - w / 2, xm + w / 2, P.fy(k) + 0.02, street ? 0.95 : 0.85, street ? pat : 0, street); if (cx.h(c, k, 88) < 0.35) flowers(cx, p, xm - w / 2 + 0.1, xm + w / 2 - 0.1, P.fy(k) + 0.55, 0.92, c + k); if (!street && cx.h(c, k, 89) < 0.5) line(cx, p, xm - w / 2, xm + w / 2, P.fy(k) + 1.75, 1.05, c + k); },
    doorway: (p, x0, x1, y0, y1) => { if (p.w.cls === 'S' || rich > 0.7) { surround(cx, p, { x0, x1, y0, y1, st: 0, c: 0, k: 0 }, trim, rich > 0.5 ? 2 : 1, 0.22, 0.09); } else canopyTin(cx, p, x0 - 0.3, x1 + 0.3, y1 + 0.25, 0.9); },
    wall: (p, i) => { const w = p.w, f = w.f; if (w.nh >= 0 || w.ring && f.len < 1) return; const e = ends(cx, w); const street = w.cls === 'S';
      // string course over the ground storey, optional ones above
      if (street) { S.profile(f, 0, f.len, P.fy(1) - 0.16, [0, 0, 0.05, 0.03, 0.12, 0.1, 0.12, 0.17, 0, 0.21], trim, e.ml, e.mr, e.cl, e.cr); if (rich > 0.55 && P.L > 2) S.profile(f, 0, f.len, P.yAttic - s.hs - 0.1, [0, 0, 0.07, 0.04, 0.07, 0.12, 0, 0.15], trim, e.ml, e.mr, e.cl, e.cr); }
      cornice(cx, p, street ? rich : 0.1, e);
      if (street && rich > 0.6) pilasters(cx, p, v % 2 === 0);
      if (street && rich > 0.3) quoins(cx, p);
      if (p.arches.length && street) archTrim(cx, p, trim); if (street && p.arches.length) gateLeaves(cx, p);
      const pc = v % 3 === 0 ? hex('#8C9196') : v % 3 === 1 ? mul(s.wall, 0.86) : hex('#6E5F50'); if (f.len > 4) { drainpipe(cx, w, 0.28, TOP - 0.55, 0.42, pc); if (f.len > 22) drainpipe(cx, w, f.len - 0.28, TOP - 0.55, 0.42, pc); }
      if (street && rich > 0.72 && f.len > 11 && f.len < 40) attic(cx, p);
      if (!street && w.f.len > 5) court(cx, p, i); if (street) wires(cx, p);
      basement(cx, p); },
  });
  const info = roof(cx, 0.44, { soffit: false }); const nc = 1 + Math.floor(b.area / 170); chimneys(cx, info, Math.min(6, nc), mat(v % 2 ? 'brick_red' : 'plaster_worn', v % 2 ? hex('#D8C0B4') : hex('#D8C9A3'), 0.7), 1.2);
  if (info.kind === 'pitched') { P.walls.forEach((p) => { if (p.w.cls === 'S' && p.w.f.len > 9 && b.roofH > 1.6) { const n = Math.floor(p.w.f.len / 11); for (let i = 0; i < n; i++) dormer(cx, info, p, ((i + 0.5 + (cx.h(i, 5) - 0.5) * 0.3) * p.w.f.len) / n, 1.9); } }); if (info.ridges.length) { const [a] = info.ridges[Math.floor(cx.h(3) * info.ridges.length)]; antenna(cx, a[0], a[1], a[2], 2.2); } }
};
/** which head goes over the windows of each storey: [ground, first, …] */
function headScheme(v: number, rich: number): number[] { if (rich < 0.3) return [0, 0, 0, 0, 0]; const a = [[4, 2, 1, 0], [1, 1, 1, 0], [4, 3, 1, 4], [0, 2, 3, 1], [4, 1, 0, 0], [4, 4, 4, 4]][v % 6]; return [...a, 0]; }
export function clutter(cx: Cx, p: WallPlan, o: Opening, c: number, k: number, pr: number) { const h = cx.h(c * 17 + p.seed, k, 71); if (h < pr) acUnit(cx, p.w.f, o.x1 + 0.55 < p.w.f.len - 0.5 ? o.x1 + 0.62 : o.x0 - 0.62, o.y0 - 0.1); else if (h > 1 - pr * 0.7 && k > 0) dish(cx, p.w.f, o.x1 + 0.2, o.y0 + 0.4, 0.3); }
export function cornice(cx: Cx, p: WallPlan, rich: number, e: ReturnType<typeof ends>, scale = 1) {
  const { S, b } = cx, f = p.w.f, m = cx.m.trim, y = b.top; const k = scale;
  if (rich > 0.3) { S.profile(f, 0, f.len, y - 0.98 * k, [0, 0, 0.04, 0.02, 0.04, 0.1, 0, 0.12], m, e.ml, e.mr, e.cl, e.cr); }
  S.profile(f, 0, f.len, y - 0.62 * k, [0, 0, 0.07, 0.03, 0.09, 0.14, 0.16 * k, 0.2, 0.34 * k, 0.24, 0.34 * k, 0.36, 0.42 * k, 0.4, 0.46 * k, 0.5, 0.46 * k, 0.55, 0, 0.6], m, e.ml, e.mr, e.cl, e.cr);
  if (rich > 0.45 && f.len > 1.5 && !S.lite) { const st = 0.55, n = Math.floor((f.len - 0.4) / st), x0 = (f.len - (n - 1) * st) / 2; for (let i = 0; i < n; i++) { const x = x0 + i * st; S.box(f, x - 0.08, x + 0.08, y - 0.62 * k - 0.1, y - 0.38 * k, 0.05, 0.3 * k, m, 'flrb', 0.95, 0.5); } }
}
function pilasters(cx: Cx, p: WallPlan, all: boolean) { const { S, P, b } = cx, f = p.w.f, m = cx.m.trim; const y0 = P.fy(1) + 0.05, y1 = b.top - 0.98; if (y1 - y0 < 3) return; const xs: number[] = [0.32, f.len - 0.32]; if (all && p.bw > 2.7) for (let c = 1; c < p.n; c++) { if (p.col[c] === COL.BALC || p.col[c - 1] === COL.BALC) continue; xs.push(bayX(p, c)); } for (const x of xs) { if (x < 0.25 || x > f.len - 0.25) continue; S.box(f, x - 0.19, x + 0.19, y0 + 0.3, y1 - 0.35, 0, 0.07, m, 'flr'); S.box(f, x - 0.25, x + 0.25, y0, y0 + 0.3, 0, 0.11, m, 'flrt'); S.box(f, x - 0.25, x + 0.25, y1 - 0.35, y1 - 0.12, 0, 0.12, m, 'flrtb'); S.box(f, x - 0.3, x + 0.3, y1 - 0.12, y1, 0, 0.16, m, 'flrtb'); } }
function quoins(cx: Cx, p: WallPlan) { if (cx.s.rich > 0.6) return; const { S, P, b } = cx, f = p.w.f; if (f.len < 5) return; const m = cx.m.trim; let y = P.fy(1) + 0.1, i = 0; const y1 = b.top - 0.75; while (y < y1 - 0.3) { const w = i & 1 ? 0.36 : 0.56; S.box(f, 0, w, y, y + 0.34, 0, 0.045, m, 'frtb'); S.box(f, f.len - w, f.len, y, y + 0.34, 0, 0.045, m, 'fltb'); y += 0.42; i++; } }
/** stepped attic with the building year on the axis of the facade — every other tenement house has one */
function attic(cx: Cx, p: WallPlan) { const { S, b, s } = cx, f = p.w.f, m = cx.m.trim; const xc = f.len / 2, w = Math.min(2.6, f.len * 0.14), y = b.top - 0.04; const wm = cx.m.wall; const z0 = 0.05, z1 = 0.4; S.box(f, xc - w, xc + w, y, y + 1.25, z0 - 0.3, z1 - 0.06, wm, 'flrtk'); S.box(f, xc - w - 0.12, xc + w + 0.12, y + 1.25, y + 1.42, z0 - 0.36, z1 + 0.04, m, 'flrtbk'); for (const sd of [-1, 1]) { S.box(f, xc + sd * (w + 0.55) - 0.55, xc + sd * (w + 0.55) + 0.55, y, y + 0.7, z0 - 0.25, z1 - 0.1, wm, 'flrtk'); S.box(f, xc + sd * w - 0.16, xc + sd * w + 0.16, y, y + 1.25, z1 - 0.06, z1, m, 'flr'); const ux = xc + sd * (w + 0.85); const X = f.X(ux, 0.15), Z = f.Z(ux, 0.15); S.cyl(X, Z, y + 0.7, y + 0.82, 0.16, 0.12, 8, m); S.cyl(X, Z, y + 0.82, y + 1.1, 0.1, 0.24, 8, m); S.cyl(X, Z, y + 1.1, y + 1.42, 0.24, 0.02, 8, m, false); }
  const P0 = S.p(f, xc - w, y + 1.42, z1 - 0.06), P1 = S.p(f, xc + w, y + 1.42, z1 - 0.06), P2 = S.p(f, xc, y + 1.42 + w * 0.42, z1 - 0.06); S.tri(P0, P1, P2, m, [0, 0, w * 2, 0, w, 1]); S.tri(S.p(f, xc + w, y + 1.42, -0.2), S.p(f, xc - w, y + 1.42, -0.2), S.p(f, xc, y + 1.42 + w * 0.42, -0.2), wm, [0, 0, w * 2, 0, w, 1]); rake(cx, f, xc - w - 0.1, y + 1.42, xc, y + 1.44 + w * 0.42, m, true, 0.1, z1 + 0.02); rake(cx, f, xc, y + 1.44 + w * 0.42, xc + w + 0.1, y + 1.42, m, false, 0.1, z1 + 0.02);
  const yr = b.rec.y && b.rec.y < 1920 ? b.rec.y : 1872 + Math.floor(cx.h(9, 9) * 41); sign(cx, f, xc, y + 0.68, z1 - 0.045, 0.5, w * 1.5, String(yr), 'plaque', 1); void s; }
export function gateLeaves(cx: Cx, p: WallPlan) { // wrought-iron gate leaves, folded open against the tunnel walls or half closed on quiet houses
  for (const a of p.arches) { const h = cx.h(p.seed, a.pass, 31); if (h < 0.45) continue; const S = cx.S, f = p.w.f; const g = Math.min(gAt(p.w, a.x0), gAt(p.w, a.x1)); const y1 = cx.b.base + a.h - (a.x1 - a.x0) / 2 - 0.05; const H = y1 - g; if (H < 1.4) continue; for (const [x, z] of [[a.x0 + 0.06, -0.5], [a.x1 - 0.06, -0.5]] as const) { const A = S.p(f, x, g + 0.05, z), B = S.p(f, x, g + 0.05, z - 1.35); const i = cx.I; ironWrap(i, A, B, H - 0.1, 5, cx.s.iron); } } }
import { iron as ironWrap } from '../kit/facade';
export function canopyTin(cx: Cx, p: WallPlan, x0: number, x1: number, y: number, d: number) { const S = cx.S, f = p.w.f, m = mat('roof_tin', cx.s.roof, 0.6); S.quad(S.p(f, x0, y, d), S.p(f, x1, y, d), S.p(f, x1, y + 0.35, 0), S.p(f, x0, y + 0.35, 0), m); S.quad(S.p(f, x0, y + 0.33, 0), S.p(f, x1, y + 0.33, 0), S.p(f, x1, y - 0.02, d), S.p(f, x0, y - 0.02, d), m, undefined, 0.5); for (const x of [x0 + 0.06, x1 - 0.06]) S.tube(S.p(f, x, y - 0.55, 0.02), S.p(f, x, y - 0.02, d - 0.08), 0.02, cx.m.dark, 4); }
export function flowers(cx: Cx, p: WallPlan, x0: number, x1: number, y: number, z: number, k: number) { if (cx.S.lite) return; const S = cx.S, f = p.w.f; S.box(f, x0, x1, y, y + 0.16, z, z + 0.18, mat('metal_painted', hex('#8A5A40'), 0.3), 'flrtb'); const cs = ['#6E8B4E', '#C24A4A', '#D977A0', '#7FA05A', '#E2C26A'].map(hex); const n = Math.round((x1 - x0) / 0.22); for (let i = 0; i < n; i++) { const x = x0 + 0.1 + ((x1 - x0 - 0.2) * i) / Math.max(1, n - 1); const h = 0.14 + cx.h(k, i, 3) * 0.16; S.cyl(f.X(x, z + 0.09), f.Z(x, z + 0.09), y + 0.14, y + 0.14 + h, 0.11, 0.03, 5, mat('stucco_white', cs[(i + k) % 5], 0.2), false, 0.6, cx.h(i) * 6, cx.h(i) * 6 + 6.283); } }
export function line(cx: Cx, p: WallPlan, x0: number, x1: number, y: number, z: number, k: number) { laundry(cx, p.w.f, x0, x1, y, z, k); }
import { laundry } from '../kit/facade';
/** courtyard wall: gas pipe, vines, glazed wooden gallery, outside stairs in poorer houses */
export function court(cx: Cx, p: WallPlan, i: number) { const { b, P } = cx, f = p.w.f; wastePipe(cx, p, i); const h = cx.h(i, 91); if (h < 0.45) gasPipe(cx, p, P.yF + s0(cx) , hex('#D2A53A')); if (cx.h(i, 92) < 0.16) vines(cx, p, 0.5, Math.min(f.len - 0.5, 4 + cx.h(i, 93) * 5), b.base + Math.min(b.H - 0.8, 4 + cx.h(i, 94) * 5)); if (P.L >= 2 && f.len > 6 && cx.h(i, 95) < 0.22 && !p.col.includes(COL.BALC)) gallery(cx, p, 1, true); }
/** cast-iron waste pipe down a yard wall, with its bend at the top */
export function wastePipe(cx: Cx, p: WallPlan, i: number) { if (cx.S.lite || p.w.f.len < 4 || cx.h(i, 191) > 0.6) return; const c = Math.floor(cx.h(i, 192) * Math.max(1, p.n - 1)) + 1; const x = p.n > 1 ? bayX(p, c) : p.w.f.len - 0.6; if (x < 0.5 || x > p.w.f.len - 0.5) return; drainpipe(cx, p.w, x, cx.b.top - 0.5, 0.3, hex(cx.h(i, 193) < 0.5 ? '#6B5A4C' : '#7C7A72')); }
const s0 = (cx: Cx) => Math.min(2.95, cx.s.h0 - 0.5);
/** wooden gallery along a courtyard wall at storey k (posts, plank floor, railing, often glazed) with an outside stair */
export function gallery(cx: Cx, p: WallPlan, k: number, glazed: boolean) {
  const { S, P, G, I } = cx, f = p.w.f; const d = 1.35, x0 = 0.25, x1 = f.len - 0.25; if (x1 - x0 < 3) return; const y = P.fy(k) - 0.02; const cols = ['#7A5A40', '#6E8A7A', '#8A6A4A', '#5F7F9A', '#9A8A6A'].map(hex); const c = cols[Math.floor(cx.h(p.seed, 5) * cols.length)]; const w = mat('wood_planks', c, 0.7), fl = mat('wood_planks', hex('#8A7A64'), 0.8); const top = Math.min(P.fy(k + 1) - 0.25, y + 2.75);
  S.box(f, x0, x1, y - 0.16, y, 0, d, fl, 'flrtb', 1, 0.5); for (const x of galleryPosts(P, p, x0, x1)) S.box(f, x - 0.06, x + 0.06, gAt(p.w, x) - 0.3, y - 0.16, d - 0.14, d - 0.02, w, 'flrk'); const n = Math.max(2, Math.round((x1 - x0) / 2.4)); for (let i = 0; i <= n; i++) { const x = x0 + 0.06 + ((x1 - x0 - 0.12) * i) / n; const g = gAt(p.w, x); void g; S.box(f, x - 0.055, x + 0.055, y, top, d - 0.13, d - 0.02, w, 'flrk'); if (i < n) { const xn = x0 + 0.06 + ((x1 - x0 - 0.12) * (i + 1)) / n; const gl = glazed && cx.h(i, p.seed, 6) < 0.75; if (gl) { S.box(f, x + 0.05, xn - 0.05, y, y + 0.9, d - 0.1, d - 0.05, w, 'fk'); pane(G, f, x + 0.05, xn - 0.05, y + 0.9, top - 0.1, d - 0.07, WIN.glazing, i, k, p.seed); } else { cloth(I, f, x + 0.05, xn - 0.05, y + 0.08, y + 0.98, d - 0.07, c, 0); if (cx.h(i, 44) < 0.5) line(cx, p, x + 0.1, xn - 0.1, y + 2, d + 0.1, i + 3); } } }
  S.quad(S.p(f, x0 - 0.15, top, d + 0.25), S.p(f, x1 + 0.15, top, d + 0.25), S.p(f, x1 + 0.15, top + 0.38, 0), S.p(f, x0 - 0.15, top + 0.38, 0), mat('roof_tin', cx.s.roof, 0.8)); S.quad(S.p(f, x0 - 0.15, top + 0.36, 0), S.p(f, x1 + 0.15, top + 0.36, 0), S.p(f, x1 + 0.15, top - 0.02, d + 0.25), S.p(f, x0 - 0.15, top - 0.02, d + 0.25), w, undefined, 0.5);
  outsideStair(cx, p, y, d, w);
}
/** straight stair parallel to the wall, down from one end of the gallery */
export function outsideStair(cx: Cx, p: WallPlan, y: number, d: number, m: Mat) { const { S, I } = cx, f = p.w.f; const q = galleryStair(cx.P, p, y); if (!q || S.lite) return; const { xTop, dir, n, run, rise } = q; const z0 = d + 0.02, z1 = d + 0.95; for (let i = 0; i < n; i++) { const xa = xTop + dir * (i + 1) * run, x = dir < 0 ? xa : xa - run, yy = y - (i + 1) * (rise / n); S.box(f, x - (dir > 0 ? 0.02 : 0), x + run + (dir < 0 ? 0.02 : 0), yy - 0.05, yy, z0, z1, m, 'flrtb', 1, 0.6); } const a = S.p(f, xTop, y, z1), e = S.p(f, xTop + dir * n * run, y - rise, z1); ironWrap(I, a, e, 0.95, 0, cx.s.iron); }
function wires(_cx: Cx, _p: WallPlan) { /* overhead cables belong to infra */ }
function basement(cx: Cx, p: WallPlan) { if (cx.S.lite) return; const { P } = cx, f = p.w.f; for (let c = 0; c < p.n; c++) { if (p.gnd[c] !== GND.WIN || cx.h(c, p.seed, 51) > 0.3) continue; const xm = bayX(p, c + 0.5), g = gAt(p.w, xm); if (P.yF - g < 0.42 || onWall(cx, p, xm, 0.42, g, P.yF) !== xm) continue; pane(cx.G, f, xm - 0.42, xm + 0.42, Math.max(g + 0.06, P.yF - 0.48), P.yF - 0.08, 0.06, WIN.industrial, c, 0, p.seed + 1); } }
void balconyAt;
