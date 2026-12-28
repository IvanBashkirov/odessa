// Shared facade kit: everything the family modules assemble their walls from.
import type { Cx } from '../families/types';
import { gAt, mitre, type Wall } from '../bldg';
import { balconyAt, signTint, winSize } from '../lod';
import { bayX, clearX, COL, foreignCuts, GND, overArch, type WallPlan } from '../plan';
import { WIN } from '../style';
import { hex, LY, mixc, mul, type Buf, type Frame, type Mat, type RGB, type V3 } from './buf';
import { buildRoof, flatCap, type RoofInfo } from './roof';

export const mat = (l: keyof typeof LY, c: RGB, w = 0.2, g = 0): Mat => ({ l: LY[l], c, w, g });
const W1: RGB = [1, 1, 1];

// ───────────────────────── solid wall beside an arch
export const archTop = (cx: Cx, a: { h: number }) => Math.min(cx.b.base + a.h, cx.P.fy(1) - 0.2);
/** bays with a window, door, shop or balcony between heights y0 and y1, as [x0, x1] */
function busy(cx: Cx, p: WallPlan, y0: number, y1: number): [number, number][] {
  const o: [number, number][] = []; for (let k = 0; k < cx.P.L; k++) { if (cx.P.fy(k + 1) < y0 || cx.P.fy(k) > y1) continue; for (let c = 0; c < p.n; c++) { if (k === 0 ? p.gnd[c] === GND.BLANK || p.gnd[c] === GND.ARCH : p.col[c] === COL.BLANK) continue; if (k === 0 ? p.gnd[c] !== GND.WIN : p.col[c] !== COL.WIN) { o.push([bayX(p, c), bayX(p, c + 1)]); continue; } const q = winOp(cx, p, c, k); if (q.y1 > y0 && q.y0 < y1) o.push([q.x0 - 0.12, q.x1 + 0.12]); } } return o;
}
/** x for an attachment of half width hw between heights y0 and y1. Unchanged unless it would hang in an arch opening; then the nearest
 *  solid wall beside the arch, clear of windows if possible. null = no wall for it */
export function onWall(cx: Cx, p: WallPlan | undefined, x: number, hw: number, y0: number, y1: number, strict = false, out = 0.45): number | null {
  if (!p || !cx.P.arched) return x; const low = (cx.P.mouths.length > 0 && y0 < cx.b.base + 4) || cx.P.walls.some((q) => q.arches.some((a) => y0 < archTop(cx, a) + 0.28)); if (!low) return x; const fc = foreignCuts(cx.P, p, 0.02, out);
  if (!p.arches.some((a) => x + hw > a.x0 - 0.24 && x - hw < a.x1 + 0.24) && !fc.some(([a, b]) => x + hw > a && x - hw < b)) return x;
  return clearX(p, x, hw, 0.24, [...fc, ...busy(cx, p, y0, y1)]) ?? (strict ? null : clearX(p, x, hw, 0.24, fc));
}
const planBy = (cx: Cx, f: Frame) => cx.P.walls.find((p) => p.w.f === f);

// ───────────────────────── panes and iron
export function pane(G: Buf, f: Frame, x0: number, x1: number, y0: number, y1: number, z: number, st: number, cx: number, cy: number, seed: number, ao = 1) {
  const w = x1 - x0, h = y1 - y0; if (w < 0.05 || h < 0.05) return; const c = W1; const a = (x: number, y: number, u: number, v: number) => G.v(f.X(x, z), y, f.Z(x, z), f.nx, 0, f.nz, u, v, c, ao, cx & 63, cy, seed, st, w, h);
  const i = a(x0, y0, 0, 0); a(x1, y0, w, 0); a(x1, y1, w, h); a(x0, y1, 0, h); G.q4(i, i + 1, i + 2, i + 3);
}
/** free pane between two points (balcony sides) */
export function paneSide(G: Buf, f: Frame, x: number, z0: number, z1: number, y0: number, y1: number, right: boolean, st: number, cx: number, cy: number, seed: number) {
  const w = z1 - z0, h = y1 - y0; const s = right ? 1 : -1; const a = (z: number, y: number, u: number, v: number) => G.v(f.X(x, z), y, f.Z(x, z), f.rx * s, 0, f.rz * s, u, v, W1, 0.95, cx & 63, cy, seed, st, w, h);
  const [za, zb] = right ? [z1, z0] : [z0, z1]; const i = a(za, y0, 0, 0); a(zb, y0, w, 0); a(zb, y1, w, h); a(za, y1, 0, h); G.q4(i, i + 1, i + 2, i + 3);
}
export function iron(I: Buf, a: V3, b: V3, h: number, pat: number, c: RGB, uOff = 0, scaleY = 1) {
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]); const nx = -(b[2] - a[2]) / (l || 1), nz = (b[0] - a[0]) / (l || 1);
  const i = I.v(a[0], a[1], a[2], nx, 0, nz, uOff, 0, c, 1, pat, 0, 0, 0); I.v(b[0], b[1], b[2], nx, 0, nz, uOff + l, 0, c, 1, pat, 0, 0, 0); I.v(b[0], b[1] + h, b[2], nx, 0, nz, uOff + l, scaleY, c, 1, pat, 0, 0, 0); I.v(a[0], a[1] + h, a[2], nx, 0, nz, uOff, scaleY, c, 1, pat, 0, 0, 0); I.q4(i, i + 1, i + 2, i + 3);
}
/** cloth / leaf quad in wall space */
export function cloth(I: Buf, f: Frame, x0: number, x1: number, y0: number, y1: number, z: number, c: RGB, pat = 6) { iron(I, [f.X(x0, z), y0, f.Z(x0, z)], [f.X(x1, z), y0, f.Z(x1, z)], y1 - y0, pat, c, x0, y1 - y0); }

// ───────────────────────── walls with openings
export interface Opening { x0: number; x1: number; y0: number; y1: number; /** what fills it */ st: number; c: number; k: number; depth?: number; /** arched head */ arch?: boolean; /** no pane: something else is drawn inside */ empty?: boolean; reveal?: Mat }

/** One horizontal band of wall between y0 and y1 (world), full wall width or [xa, xb], pierced by openings. */
export function band(cx: Cx, p: WallPlan, y0: number, y1: number, ops: Opening[], m: Mat, xa = 0, xb = p.w.f.len, z = 0, ao0 = 1, ao1 = 1) {
  const f = p.w.f, S = cx.S, yv = cx.P.yF; let x = xa; const aoAt = (y: number) => ao0 + (ao1 - ao0) * ((y - y0) / Math.max(0.01, y1 - y0));
  ops.sort((a, b) => a.x0 - b.x0);
  for (const o of ops) {
    if (o.x0 > x) S.face(f, x, o.x0, y0, y1, z, m, yv, ao0, ao1); x = Math.max(x, o.x1);
    if (o.y0 > y0) S.face(f, o.x0, o.x1, y0, o.y0, z, m, yv, ao0, aoAt(o.y0)); if (o.y1 < y1) S.face(f, o.x0, o.x1, o.y1, y1, z, m, yv, aoAt(o.y1), ao1);
    reveal(cx, p, o, m, z);
  }
  if (x < xb) S.face(f, x, xb, y0, y1, z, m, yv, ao0, ao1);
}
function reveal(cx: Cx, p: WallPlan, o: Opening, m: Mat, z: number) {
  const f = p.w.f, S = cx.S; const d = o.depth ?? 0.16, zi = z - d; const rm = o.reveal ?? { ...m, c: mixc(m.c, W1, m.d && m.d > 0.6 ? 0.08 : 0.25), w: m.d && m.d > 0.6 ? 0.7 : 0.1, d: 0 }; const P = (x: number, y: number, q: number) => S.p(f, x, y, q);
  const uvS: any = [0, o.y0, d, o.y0, d, o.y1, 0, o.y1];
  if (!o.arch) {
    S.quad(P(o.x0, o.y0, z), P(o.x0, o.y0, zi), P(o.x0, o.y1, zi), P(o.x0, o.y1, z), rm, uvS, [0.9, 0.6, 0.5, 0.8]); S.quad(P(o.x1, o.y0, zi), P(o.x1, o.y0, z), P(o.x1, o.y1, z), P(o.x1, o.y1, zi), rm, uvS, [0.6, 0.9, 0.8, 0.5]);
    S.quad(P(o.x0, o.y1, zi), P(o.x1, o.y1, zi), P(o.x1, o.y1, z), P(o.x0, o.y1, z), rm, undefined, [0.45, 0.45, 0.65, 0.65]);
  } else {
    const r = (o.x1 - o.x0) / 2, xc = (o.x0 + o.x1) / 2, ys = o.y1 - r, n = S.lite ? 5 : 8; S.quad(P(o.x0, o.y0, z), P(o.x0, o.y0, zi), P(o.x0, ys, zi), P(o.x0, ys, z), rm, uvS, [0.9, 0.6, 0.5, 0.8]); S.quad(P(o.x1, o.y0, zi), P(o.x1, o.y0, z), P(o.x1, ys, z), P(o.x1, ys, zi), rm, uvS, [0.6, 0.9, 0.8, 0.5]);
    for (let i = 0; i < n; i++) { const a0 = Math.PI - (i / n) * Math.PI, a1 = Math.PI - ((i + 1) / n) * Math.PI; const ax = xc + Math.cos(a0) * r, ay = ys + Math.sin(a0) * r, bx = xc + Math.cos(a1) * r, by = ys + Math.sin(a1) * r;
      S.quad(P(ax, ay, zi), P(bx, by, zi), P(bx, by, z), P(ax, ay, z), rm, undefined, [0.45, 0.45, 0.7, 0.7]);
      const yv = cx.P.yF; S.quad(P(ax, ay, z), P(bx, by, z), P(bx, o.y1, z), P(ax, o.y1, z), m, [ax, ay - yv, bx, by - yv, bx, o.y1 - yv, ax, o.y1 - yv]); }
  }
  if (!S.lite) S.quad(P(o.x0, o.y0, z), P(o.x1, o.y0, z), P(o.x1, o.y0, zi), P(o.x0, o.y0, zi), rm, undefined, [0.95, 0.95, 0.7, 0.7]);
  if (!o.empty) pane(cx.G, f, o.x0, o.x1, o.y0, o.y1, zi, o.st, o.c, o.k, p.seed);
}

/** window opening of bay c, storey k — same size and place as in the far shader */
export function winOp(cx: Cx, p: WallPlan, c: number, k: number, extra: Partial<Opening> = {}): Opening {
  const hs = k === 0 ? cx.s.h0 : cx.s.hs, w = winSize(p, cx.s, hs), xm = bayX(p, c + 0.5), y = cx.P.fy(k); return { x0: xm - w.w / 2, x1: xm + w.w / 2, y0: y + w.sill, y1: y + w.sill + w.h, st: k > 0 && cx.s.win === WIN.shop ? WIN.modern : cx.s.win, c, k, ...extra };
}

/** projecting sill */
export function sill(cx: Cx, p: WallPlan, o: Opening, m: Mat, d = 0.09, over = 0.08, t = 0.07) { cx.S.box(p.w.f, o.x0 - over, o.x1 + over, o.y0 - t, o.y0, 0, d, m, 'ftblr', 1, 0.55); }

/** plastered architrave + optional head: 0 none, 1 flat cornice, 2 triangular pediment, 3 segmental, 4 keystone only */
/** round-headed openings */
export const S_ARCH = (_p: WallPlan, o: Opening) => { o.arch = true; };
export function surround(cx: Cx, p: WallPlan, o: Opening, m: Mat, head: number, w = 0.15, d = 0.05) {
  const S = cx.S, f = p.w.f; const y0 = o.y0, y1 = o.y1;
  if (o.arch) { const r = (o.x1 - o.x0) / 2, xc = (o.x0 + o.x1) / 2, ys = y1 - r, n = S.lite ? 5 : 8; S.box(f, o.x0 - w, o.x0, y0, ys, 0, d, m, 'flr'); S.box(f, o.x1, o.x1 + w, y0, ys, 0, d, m, 'flr'); for (let i = 0; i < n; i++) { const a0 = Math.PI - (i / n) * Math.PI, a1 = Math.PI - ((i + 1) / n) * Math.PI; const q = (a: number, R: number, z: number): V3 => S.p(f, xc + Math.cos(a) * R, ys + Math.sin(a) * R, z); S.quad(q(a0, r, d), q(a1, r, d), q(a1, r + w, d), q(a0, r + w, d), m); S.quad(q(a0, r + w, d), q(a1, r + w, d), q(a1, r + w, 0), q(a0, r + w, 0), m, undefined, 0.95); } if (head) S.box(f, xc - 0.11, xc + 0.11, y1 - 0.05, y1 + w + 0.1, 0, d + 0.06, m, 'flrtb'); return; }
  S.box(f, o.x0 - w, o.x0, y0, y1 + w, 0, d, m, 'flr'); S.box(f, o.x1, o.x1 + w, y0, y1 + w, 0, d, m, 'flr'); S.box(f, o.x0, o.x1, y1, y1 + w, 0, d, m, 'fb');
  const xc = (o.x0 + o.x1) / 2, hw = (o.x1 - o.x0) / 2 + w + 0.12, yh = y1 + w + 0.16;
  if (head === 1 || head === 2 || head === 3) {
    S.face(f, o.x0 - w, o.x1 + w, y1 + w, yh, 0.012, { ...m, c: mul(m.c, 0.96) }, 0); S.profile(f, xc - hw, xc + hw, yh, [0, 0, 0.1, 0.05, 0.16, 0.06, 0.16, 0.13, 0, 0.17], m, 0, 0, true, true);
    if (head === 2) { const ph = hw * 0.42; const A = S.p(f, xc - hw, yh + 0.13, 0.05), B = S.p(f, xc + hw, yh + 0.13, 0.05), C = S.p(f, xc, yh + 0.13 + ph, 0.05); S.tri(A, B, C, m, [0, 0, hw * 2, 0, hw, ph], 0.8); rake(cx, f, xc - hw, yh + 0.13, xc, yh + 0.13 + ph, m, true); rake(cx, f, xc, yh + 0.13 + ph, xc + hw, yh + 0.13, m, false); }
    if (head === 3) { const n = 6, rh = hw * 0.36; let px = xc - hw, py = yh + 0.13; for (let i = 1; i <= n; i++) { const t = i / n, x = xc - hw + 2 * hw * t, y = yh + 0.13 + Math.sin(t * Math.PI) * rh; S.quad(S.p(f, px, yh + 0.12, 0.05), S.p(f, x, yh + 0.12, 0.05), S.p(f, x, y, 0.05), S.p(f, px, py, 0.05), m, undefined, 0.8); rake(cx, f, px, py, x, y, m, false); px = x; py = y; } }
  }
  if (head === 4 || head === 1 && cx.s.rich > 0.75) S.box(f, xc - 0.1, xc + 0.1, y1 - 0.04, y1 + w + 0.12, 0, d + 0.07, m, 'flrtb');
}
/** small sloped moulding from (x0,y0) to (x1,y1), depth 0.16 */
export function rake(cx: Cx, f: Frame, x0: number, y0: number, x1: number, y1: number, m: Mat, _l: boolean, t = 0.09, d = 0.16) { const S = cx.S; const l = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / l, uy = (y1 - y0) / l, nx = -uy * t, ny = ux * t; const P = (x: number, y: number, z: number) => S.p(f, x, y, z); S.quad(P(x0, y0, d), P(x1, y1, d), P(x1 + nx, y1 + ny, d), P(x0 + nx, y0 + ny, d), m); S.quad(P(x0 + nx, y0 + ny, d), P(x1 + nx, y1 + ny, d), P(x1 + nx, y1 + ny, 0), P(x0 + nx, y0 + ny, 0), m); S.quad(P(x0, y0, 0), P(x1, y1, 0), P(x1, y1, d), P(x0, y0, d), m, undefined, 0.6); }

/** corner behaviour of mouldings: mitre factors and whether the end needs a cap */
export function ends(cx: Cx, w: Wall) { const B = cx.b.walls; const one = (t: number, i: number): [number, boolean] => { const q = B[i]; const open = q.nh < 0 || q.nh < cx.b.H - 1; if (!open || q.f.len < 0.3) return [0, true]; if (q.nh >= 0) return [0, true]; return [mitre(t), Math.abs(t) > 2.4]; }; const [ml, cl] = one(w.tl, w.il), [mr, cr] = one(w.tr, w.ir); return { ml, mr, cl, cr }; }

/** plinth down to the lowest ground, following the slope; skips arches */
export function plinth(cx: Cx, p: WallPlan, m: Mat, d = 0.05, cap = true, cuts: { x0: number; x1: number }[] = p.arches, top = cx.P.yF) {
  const w = p.w, f = w.f, S = cx.S; const segs: [number, number][] = []; let x = 0; for (const a of [...cuts].sort((q, r) => q.x0 - r.x0)) { if (a.x0 > x) segs.push([x, a.x0]); x = Math.max(x, a.x1); } if (x < f.len) segs.push([x, f.len]); const e = ends(cx, w);
  for (const [x0, x1] of segs) { const a = gAt(w, x0), b = gAt(w, x1); const X0 = x0 === 0 ? -e.ml * d : x0, X1 = x1 === f.len ? f.len + e.mr * d : x1; const g0 = Math.min(a, top - 0.05), g1 = Math.min(b, top - 0.05);
    S.faceSlope(f, X0, X1, g0 - 0.5, g1 - 0.5, top, d, m, cx.P.yF, 0.62, 0.95);
    if (cap) S.quad(S.p(f, X0, top, d), S.p(f, X1, top, d), S.p(f, x1, top + 0.03, 0), S.p(f, x0, top + 0.03, 0), m);
    if (x0 > 0) S.quad(S.p(f, x0, g0 - 0.5, 0), S.p(f, x0, g0 - 0.5, d), S.p(f, x0, top, d), S.p(f, x0, top, 0), m); if (x1 < f.len) S.quad(S.p(f, x1, g1 - 0.5, d), S.p(f, x1, g1 - 0.5, 0), S.p(f, x1, top, 0), S.p(f, x1, top, d), m); }
}

// ───────────────────────── carriage arches
/** openings for the ground band + the vaulted tunnel (built once, from the entry side) */
export function archOps(p: WallPlan, cx: Cx): Opening[] { return p.arches.map((a) => { const m = cx.m.ground; return { x0: a.x0, x1: a.x1, y0: Math.min(gAt(p.w, a.x0), gAt(p.w, a.x1)) - 0.5, y1: Math.min(cx.b.base + a.h, cx.P.fy(1) - 0.2), st: 0, c: 0, k: 0, depth: 0.45, arch: a.x1 - a.x0 > 2.3, empty: true, reveal: m }; }); }
export function tunnels(cx: Cx) {
  const { P, b, S } = cx; const by = new Map<number, { p: WallPlan; a: WallPlan['arches'][0] }[]>(); for (const p of P.walls) for (const a of p.arches) { const l = by.get(a.pass); if (l) l.push({ p, a }); else by.set(a.pass, [{ p, a }]); }
  const m = mat('whitewash', hex('#D9CDB4'), 1), c = mat('plaster_worn', hex('#CFC2A6'), 1);
  for (const l of by.values()) { if (l.length < 2) continue; const [A, B] = l; const f = A.p.w.f, g = B.p.w.f; const y1a = Math.min(b.base + A.a.h, P.fy(1) - 0.2); const D = 0.44;
    // A.x0 (left seen from outside A) corresponds to B.x1
    const pt = (q: typeof A, x: number, y: number): V3 => S.p(q.p.w.f, x, y, -D); const arch = A.a.x1 - A.a.x0 > 2.3; const n = 8; const prof = (q: typeof A, flip: boolean): V3[] => { const x0 = q.a.x0, x1 = q.a.x1, r = (x1 - x0) / 2, xc = (x0 + x1) / 2; const gy = Math.min(gAt(q.p.w, x0), gAt(q.p.w, x1)) - 0.5; const o: V3[] = [pt(q, x0, gy)]; if (arch) { const ys = y1a - r; for (let i = 0; i <= n; i++) { const t = Math.PI - (i / n) * Math.PI; o.push(pt(q, xc + Math.cos(t) * r, ys + Math.sin(t) * r)); } } else o.push(pt(q, x0, y1a), pt(q, x1, y1a)); o.push(pt(q, x1, gy)); return flip ? o.reverse() : o; };
    const pa = prof(A, false), pb = prof(B, true); const L = Math.hypot(pa[0][0] - pb[0][0], pa[0][2] - pb[0][2]); let v = 0; for (let i = 0; i + 1 < pa.length; i++) { const s = Math.hypot(pa[i + 1][0] - pa[i][0], pa[i + 1][1] - pa[i][1], pa[i + 1][2] - pa[i][2]); const wall = i === 0 || i === pa.length - 2; const mm = wall ? m : c; const seg = Math.max(1, Math.ceil(L / 5)); for (let k = 0; k < seg; k++) { const t0 = k / seg, t1 = (k + 1) / seg; const q = (a: V3, bb: V3, t: number): V3 => [a[0] + (bb[0] - a[0]) * t, a[1] + (bb[1] - a[1]) * t, a[2] + (bb[2] - a[2]) * t]; const ao = (t: number) => 0.38 + 0.45 * Math.pow(Math.abs(t * 2 - 1), 1.5); S.quad(q(pa[i], pb[i], t0), q(pa[i], pb[i], t1), q(pa[i + 1], pb[i + 1], t1), q(pa[i + 1], pb[i + 1], t0), mm, [t0 * L, v, t1 * L, v, t1 * L, v + s, t0 * L, v + s], [ao(t0), ao(t1), ao(t1), ao(t0)]); } v += s; }
    void g; void f; }
}
/** stuccoed frame around a street arch */
export function archTrim(cx: Cx, p: WallPlan, m: Mat) { for (const a of p.arches) { const o = archOps({ ...p, arches: [a] } as WallPlan, cx)[0]; surround(cx, p, { ...o, y0: Math.max(gAt(p.w, a.x0), gAt(p.w, a.x1)) }, m, 1, 0.2, 0.06); } }

// ───────────────────────── doors
export function door(cx: Cx, p: WallPlan, x0: number, x1: number, y0: number, y1: number, z: number, c: RGB, kind: 'wood' | 'metal', glazed = false) {
  const S = cx.S, f = p.w.f, m = mat('metal_painted', c, 0.35, kind === 'metal' ? 0.25 : 0.1); const w = x1 - x0; const two = w > 1.15; const fan = y1 - y0 > 2.5; const yd = fan ? y0 + 2.15 : y1; if (fan) pane(cx.G, f, x0, x1, yd, y1, z + 0.01, WIN.stair, 1, 0, p.seed);
  S.face(f, x0, x1, y0, yd, z, m, 0, 0.7, 1); if (fan) S.box(f, x0, x1, yd - 0.05, yd + 0.05, z, z + 0.05, m, 'fb'); const d2 = { ...m, c: mul(c, 0.8) }, lt = { ...m, c: mul(c, 1.18) };
  for (let i = 0; i < (two ? 2 : 1); i++) { const a = x0 + (two ? (w / 2) * i : 0) + 0.09, b = x0 + (two ? (w / 2) * (i + 1) : w) - 0.09; if (kind === 'wood') { S.box(f, a, b, y0 + 0.18, y0 + 0.85, z, z + 0.03, lt, 'flrtb'); if (glazed) pane(cx.G, f, a, b, y0 + 1.0, yd - 0.15, z + 0.02, WIN.door, i, 0, p.seed); else S.box(f, a, b, y0 + 1.0, yd - 0.16, z, z + 0.03, lt, 'flrtb'); } else S.box(f, a, b, y0 + 0.12, yd - 0.12, z, z + 0.015, lt, 'flrt'); }
  if (two) S.box(f, (x0 + x1) / 2 - 0.03, (x0 + x1) / 2 + 0.03, y0, yd, z, z + 0.045, d2, 'flr'); S.box(f, (two ? (x0 + x1) / 2 + 0.07 : x1 - 0.16), (two ? (x0 + x1) / 2 + 0.11 : x1 - 0.12), y0 + 0.95, y0 + 1.2, z, z + 0.09, mat('metal_painted', hex('#B9A36A'), 0, 0.7), 'flrtb');
}
/** steps from the pavement up to a door threshold */
export function steps(cx: Cx, w: Wall, x0: number, x1: number, y: number, m: Mat, depth = 0.3) { const g = Math.min(gAt(w, x0), gAt(w, x1)); let n = Math.ceil((y - g - 0.04) / 0.17); if (n <= 0) return 0; n = Math.min(n, 9); const h = (y - g) / n; for (let i = 0; i < n; i++) cx.S.box(w.f, x0 - 0.12, x1 + 0.12, g - 0.4, y - i * h, i * depth, (i + 1) * depth, m, 'flrt', 1, 0.6); return n * depth; }

// ───────────────────────── shopfronts
const SIGN: Record<string, string> = { bookstore: 'shop_soviet', books: 'shop_soviet', bakery: 'shop_script', cafe: 'shop_script', restaurant: 'shop_script', florist: 'shop_script', beauty: 'shop_script', hairdresser: 'shop_soviet', shoe_repair: 'shop_soviet', library: 'plaque', museum: 'plaque', bar: 'neon', pub: 'shop_painted', nightclub: 'neon', theatre: 'shop_soviet', cinema: 'neon', post_office: 'shop_soviet', wine: 'shop_painted', confectionery: 'shop_script', craft: 'shop_painted', antiques: 'shop_painted', convenience: 'shop_modern' };
const GENERIC: Record<string, string> = { hairdresser: 'Перукарня', beauty: 'Салон краси', convenience: 'Продукти', pharmacy: 'Аптека', cafe: 'Кава', restaurant: 'Ресторан', bakery: 'Хліб', clothes: 'Одяг', shoes: 'Взуття', dentist: 'Стоматологія', bank: 'Банк', florist: 'Квіти', atm: 'Банкомат', bar: 'Бар', fast_food: 'Шаурма', supermarket: 'Супермаркет', butcher: "М'ясо", greengrocer: 'Овочі-фрукти', kiosk: 'Цигарки', optician: 'Оптика', 'office:notary': 'Нотаріус', bureau_de_change: 'Обмін валют', car_repair: 'СТО · Шиномонтаж', car_wash: 'Автомийка', post_office: 'Укрпошта', alcohol: 'Вина · Коньяки', shoe_repair: 'Ремонт взуття', veterinary: 'Ветклініка', pet: 'Зоотовари', hardware: 'Господарчі товари', electronics: 'Електроніка', furniture: 'Меблі', books: 'Книги', stationery: 'Канцтовари', dry_cleaning: 'Хімчистка', copyshop: 'Ксерокопія', chemist: 'Побутова хімія', cosmetics: 'Косметика', jewelry: 'Ювелірний', toys: 'Іграшки', mobile_phone: 'Ремонт телефонів', pawnbroker: 'Ломбард', dairy: 'Молоко', seafood: 'Риба', tailor: 'Ательє', variety_store: '1000 дрібниць', hotel: 'Готель', doctors: 'Медичний центр', clinic: 'Клініка', library: 'Бібліотека', tyres: 'Шиномонтаж', car_parts: 'Автозапчастини' };
/** openings for the shop bays of the ground storey; furniture (signs, awnings, doors) is drawn by shopFront */
export function shopOps(cx: Cx, p: WallPlan): Opening[] {
  const o: Opening[] = []; const hs = cx.s.h0; for (const q of p.shops) for (let c = q.c0; c <= q.c1; c++) { const w = Math.min(p.bw * 0.86, 3.4), xm = bayX(p, c + 0.5); const h = Math.min(2.9, hs * 0.72); const y = cx.P.yF + 0.25; if (c === q.door) { const g = gAt(p.w, xm); const fl = Math.max(cx.P.yF - 0.45, Math.min(cx.P.yF, g + 0.04)); void fl; o.push({ x0: xm - w / 2, x1: xm + w / 2, y0: cx.P.yF, y1: y + h, st: WIN.shop, c, k: 0, depth: 0.22, empty: true }); } else o.push({ x0: xm - w / 2, x1: xm + w / 2, y0: y, y1: y + h, st: WIN.shop, c, k: 0, depth: 0.14 }); } return o;
}
export function shopFront(cx: Cx, p: WallPlan, signs = true) {
  const { S, P, s, G } = cx, f = p.w.f; const frame = mat('metal_painted', cx.h(p.seed, 1) < 0.5 ? hex('#2B2A29') : hex('#E8E4DA'), 0.1, 0.4);
  for (const q of p.shops) {
    const h = Math.min(2.9, s.h0 * 0.72), yT = P.yF + 0.25 + h; const name = q.name || GENERIC[q.kind] || ''; const seed = strh(name + q.c0); const xm = bayX(p, q.door + 0.5), w = Math.min(p.bw * 0.86, 3.4), z = -0.22;
    // recessed door between two panes
    const dw = 0.95, dx0 = xm - dw / 2, dx1 = xm + dw / 2, x0 = xm - w / 2, x1 = xm + w / 2; const dy = P.yF + 2.25;
    if (dx0 - x0 > 0.25) { S.box(f, x0, dx0, P.yF, P.yF + 0.45, z, z + 0.03, frame, 'ft'); pane(G, f, x0, dx0, P.yF + 0.45, yT, z + 0.01, WIN.shop, q.door, 0, p.seed); S.box(f, dx1, x1, P.yF, P.yF + 0.45, z, z + 0.03, frame, 'ft'); pane(G, f, dx1, x1, P.yF + 0.45, yT, z + 0.01, WIN.shop, q.door, 0, p.seed); }
    pane(G, f, dx0, dx1, P.yF + 0.03, dy, z + 0.005, WIN.shop, q.door + 7, 0, p.seed); pane(G, f, dx0, dx1, dy, yT, z + 0.005, WIN.shop, q.door + 9, 0, p.seed); for (const x of [dx0, dx1]) S.box(f, x - 0.035, x + 0.035, P.yF, yT, z, z + 0.05, frame, 'flr'); S.box(f, dx0, dx1, dy - 0.04, dy + 0.04, z, z + 0.05, frame, 'fb'); S.box(f, dx1 - 0.14, dx1 - 0.1, P.yF + 0.8, P.yF + 1.4, z + 0.02, z + 0.08, mat('metal_painted', hex('#C9CCCB'), 0, 0.8), 'flr'); steps(cx, p.w, dx0 - 0.1, dx1 + 0.1, P.yF, cx.m.concrete);
    if (!signs) continue;
    const tint = signTint(name || 'x'); const old = cx.b.fam === 'historic' || cx.b.fam === 'moldavanka'; const X0 = q.x0 + 0.12, X1 = q.x1 - 0.12, W = X1 - X0; const room = P.fy(1) - yT; const sh = Math.min(0.62, room - 0.14); const ys = yT + 0.08 + sh / 2;
    const style = SIGN[q.kind] ?? (seed % 5 === 0 ? 'shop_painted' : 'shop_modern');
    // awning on some street fronts
    if (seed % 4 === 0 && (q.kind === 'cafe' || q.kind === 'bakery' || q.kind === 'restaurant' || q.kind === 'florist' || q.kind === 'fast_food' || seed % 3 === 0)) awning(cx, f, X0, X1, yT + 0.02, 1.15, tint);
    if (name && sh > 0.25) {
      const fascia = !old || seed % 3 === 0; if (fascia) S.box(f, X0, X1, ys - sh / 2 - 0.03, ys + sh / 2 + 0.03, 0, 0.1, mat('metal_painted', mul(tint, 0.9), 0.1, 0.3), 'flrtb');
      sign(cx, f, (X0 + X1) / 2, ys, fascia ? 0.125 : 0.05, fascia ? sh * 0.86 : Math.min(sh, 0.5), W * 0.94, name, style, 1);
    }
    // blade sign / green cross
    if (q.kind === 'pharmacy') { const x = X1 - 0.05, y = P.fy(1) + 0.2, gm = mat('metal_painted', hex('#2E9E57'), 0, 0.5); S.box(f, x - 0.05, x + 0.05, y - 0.11, y + 0.11, 0.25, 0.9, gm, 'flrtbk'); S.box(f, x - 0.05, x + 0.05, y - 0.33, y + 0.33, 0.47, 0.69, gm, 'flrtbk'); }
    else if (name && seed % 3 === 1 && W > 2) { const x = X0 + 0.1, y = P.fy(1) - 0.35, bw = 0.62; const bm = mat('metal_painted', hex('#22302B'), 0.1, 0.4); S.box(f, x - 0.02, x + 0.02, y + bw * 0.42, y + bw * 0.46, 0, 0.85, bm, 'flrtb'); S.box(f, x - 0.035, x + 0.035, y - bw * 0.35, y + bw * 0.38, 0.18, 0.18 + bw, mat('metal_painted', mul(tint, 0.8), 0.1, 0.3), 'flrtbk'); }
  }
}
export function strh(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
export function sign(cx: Cx, f: Frame, x: number, y: number, z: number, h: number, maxW: number, text: string, style: string, glow = 1) { cx.signs.push({ x: f.X(x, z), y, z: f.Z(x, z), rx: f.rx, rz: f.rz, nx: f.nx, nz: f.nz, h, maxW, text, style, glow }); }
export function awning(cx: Cx, f: Frame, x0: number, x1: number, y: number, d: number, c: RGB) {
  const S = cx.S; const n = Math.max(2, Math.round((x1 - x0) / 0.3)); const A = mat('metal_painted', mixc(c, W1, 0.05), 0.2), B = mat('metal_painted', hex('#F0E9D8'), 0.2); const y1 = y + 0.42, y0 = y - 0.18;
  for (let i = 0; i < n; i++) { const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n; const m = i & 1 ? B : A; S.quad(S.p(f, a, y0, d), S.p(f, b, y0, d), S.p(f, b, y1, 0.02), S.p(f, a, y1, 0.02), m); S.quad(S.p(f, a, y1 - 0.02, 0.02), S.p(f, b, y1 - 0.02, 0.02), S.p(f, b, y0 - 0.02, d), S.p(f, a, y0 - 0.02, d), m, undefined, 0.55); S.quad(S.p(f, a, y0 - 0.17, d), S.p(f, b, y0 - 0.17, d), S.p(f, b, y0, d), S.p(f, a, y0, d), m, undefined, 0.92); }
}

// ───────────────────────── plates
/** wall stretches at plate height that carry no opening, surround, canopy or shopfront: [x0, x1] */
function freeWall(cx: Cx, p: WallPlan, y0: number, y1: number): [number, number][] {
  const { P, s, b } = cx, len = p.w.f.len, L0 = b.fam === 'historic' || b.fam === 'stalinka' || b.fam === 'moldavanka' ? 0.34 : 0.2; const cut: [number, number][] = p.arches.map((a) => [a.x0 - 0.35, a.x1 + 0.35]);
  const w = winSize(p, s, s.h0), wy0 = P.yF + w.sill - 0.15, wy1 = P.yF + w.sill + w.h + 0.45;
  p.gnd.forEach((g, c) => { const xm = bayX(p, c + 0.5); if (g === GND.WIN) { if (y1 > wy0 && y0 < wy1) cut.push([xm - w.w / 2 - L0, xm + w.w / 2 + L0]); } else if (g === GND.DOOR) cut.push([xm - Math.min(1.3, p.bw - 0.3) / 2 - 0.5, xm + Math.min(1.3, p.bw - 0.3) / 2 + 0.5]); else if (g === GND.GARAGE) cut.push([xm - 1.5, xm + 1.5]); });
  for (const q of p.shops) cut.push([q.x0 - 0.12, q.x1 + 0.12]); cut.push([-1, 0.32], [len - 0.32, len + 1]); /* the drainpipe and the quoins at the ends */ cut.sort((a, c) => a[0] - c[0]);
  const out: [number, number][] = []; let x = 0; for (const [a, c] of cut) { if (a > x) out.push([x, Math.min(a, len)]); x = Math.max(x, c); } return out;
}
export function plates(cx: Cx, streetName: string | undefined) {
  const { b, P } = cx; if (!b.rec.a || b.fam === 'stadium' || b.fam === 'grandstand') return; let done = 0; const cand = P.walls.map((p, i) => ({ p, i })).filter(({ p }) => p.w.ring === 0 && p.w.nh < 0 && p.w.f.len > 2.4).sort((x, y) => sc(y.p) - sc(x.p)); function sc(p: WallPlan) { return p.w.f.len * (p.w.cls === 'S' ? 3 : p.w.cls === 'Y' ? 1 : 0.4); }
  const y = Math.min(b.base + 2.9, P.fy(1) - 0.45), z = 0.045;
  for (const { p } of cand) {
    if (done >= (b.fam === 'private_house' ? 1 : 2)) break; if (done && p.w.cls !== 'S') break; const f = p.w.f, dc = p.gnd.indexOf(GND.DOOR), want = dc >= 0 ? bayX(p, dc + 1) : 1.15; const st = !!streetName && b.fam !== 'private_house' && f.len > 6;
    // the nearest pier wide enough: number with the street plate over it, a shorter plate on a narrow pier, or the number alone
    const spot = (hw: number, y0: number, y1: number) => { let r: number | null = null, d = Infinity; for (const [a, c] of freeWall(cx, p, y0, y1)) { if (c - a < hw * 2) continue; const x = Math.max(a + hw, Math.min(c - hw, want)); if (Math.abs(x - want) >= d || onWall(cx, p, x, hw, y0, y1, true) !== x) continue; d = Math.abs(x - want); r = x; } return r; };
    let w = 1.5, x = st ? spot(0.76, y - 0.16, y + 0.46) : null; if (st && x === null) { w = 0.95; x = spot(0.49, y - 0.16, y + 0.46); } const street = x !== null; if (x === null) x = spot(0.19, y - 0.16, y + 0.16); if (x === null) continue;
    sign(cx, f, x, y, z, 0.3, 0.42, b.rec.a, 'house_number', 1); if (street) sign(cx, f, x, y + 0.33, z, 0.24, w, streetName!, 'street_plate', 1); done++;
  }
}

// ───────────────────────── balconies
export function railBox(cx: Cx, f: Frame, x0: number, x1: number, y: number, z0: number, z1: number, h: number, pat: number, c: RGB) { const S = cx.S, I = cx.I; iron(I, S.p(f, x0, y, z1), S.p(f, x1, y, z1), h, pat, c); iron(I, S.p(f, x0, y, z0), S.p(f, x0, y, z1), h, pat, c); iron(I, S.p(f, x1, y, z1), S.p(f, x1, y, z0), h, pat, c); const m = mat('metal_painted', c, 0.2, 0.35); S.box(f, x0 - 0.02, x1 + 0.02, y + h - 0.03, y + h + 0.015, z1 - 0.025, z1 + 0.025, m, 'ftb'); }
/** stone slab on consoles with a wrought-iron rail (historic) */
export function ironBalcony(cx: Cx, p: WallPlan, x0: number, x1: number, y: number, d: number, pat: number, bracket = true) {
  const { S, s } = cx, f = p.w.f; const m = cx.m.trim; if (onWall(cx, p, (x0 + x1) / 2, (x1 - x0) / 2, y - 0.17 + 0.28, y, false, d) !== (x0 + x1) / 2) return; S.profile(f, x0, x1, y - 0.17, [0, 0, d - 0.12, 0, d - 0.04, 0.05, d, 0.07, d, 0.17, 0, 0.17], m, 0, 0, true, true);
  if (bracket && !S.lite) { const n = Math.max(2, Math.round((x1 - x0) / 1.3) + 1); for (let i = 0; i < n; i++) { const x = x0 + 0.18 + ((x1 - x0 - 0.36) * i) / (n - 1); if (onWall(cx, p, x, 0.08, y - 0.72, y, false, d) !== x) continue; const P = (q: number, yy: number, z: number) => S.p(f, q, yy, z); const w = 0.08, yb = y - 0.17; const pr: [number, number][] = [[0, -0.55], [0.12, -0.52], [0.2, -0.3], [d * 0.72, -0.12], [d * 0.78, 0]]; for (let k = 0; k + 1 < pr.length; k++) S.quad(P(x - w, yb + pr[k][1], pr[k][0]), P(x + w, yb + pr[k][1], pr[k][0]), P(x + w, yb + pr[k + 1][1], pr[k + 1][0]), P(x - w, yb + pr[k + 1][1], pr[k + 1][0]), m, undefined, 0.72); for (const sd of [-1, 1]) for (let k = 0; k + 1 < pr.length; k++) { const a = P(x + w * sd, yb, 0), b = P(x + w * sd, yb + pr[k][1], pr[k][0]), c = P(x + w * sd, yb + pr[k + 1][1], pr[k + 1][0]); if (sd > 0) S.tri(a, b, c, m, [0, 0, 0.3, 0, 0.3, 0.3], 0.75); else S.tri(a, c, b, m, [0, 0, 0.3, 0, 0.3, 0.3], 0.75); } } }
  railBox(cx, f, x0 + 0.04, x1 - 0.04, y, 0, d - 0.05, 1.0, pat, s.iron);
}
export type Owner = { par: RGB; tex: keyof typeof LY; glazed: boolean };
const PAR: [RGB, keyof typeof LY][] = [[hex('#CFCBBF'), 'panel_gravel'], [hex('#7FA6C2'), 'metal_painted'], [hex('#C9A46A'), 'metal_painted'], [hex('#E3DDCE'), 'metal_painted'], [hex('#8FA68C'), 'corrugated_metal'], [hex('#B9B4A6'), 'corrugated_metal'], [hex('#8A5F45'), 'wood_planks'], [hex('#D9D4C8'), 'tile_mosaic'], [hex('#6F8FA8'), 'corrugated_metal'], [hex('#C98F70'), 'metal_painted']];
/** Soviet balcony of bay c, storey k: slab, parapet and whatever the owner did with it */
export function sovietBalcony(cx: Cx, p: WallPlan, c: number, k: number, d: number, o: { side: boolean; glazeShare: number; uniform?: boolean; top: boolean; w?: number }) {
  const { S, P, s, G } = cx, f = p.w.f; const w = Math.min(p.bw - 0.2, o.w ?? 9), xm = bayX(p, c + 0.5), x0 = xm - w / 2, x1 = xm + w / 2; const y = P.fy(k), y1 = P.fy(k + 1); const h1 = cx.h(c * 31 + p.seed, k, 1), h2 = cx.h(c * 31 + p.seed, k, 2), h3 = cx.h(c * 31 + p.seed, k, 3); const slab = mat('concrete', hex('#C4BFB2'), 0.8);
  S.box(f, x0, x1, y - 0.14, y, 0, d, slab, 'flrtb', 1, 0.55);
  const own = !o.uniform || h2 < 0.35 ? PAR[Math.floor(h1 * PAR.length)] : ([mixc(s.wall, s.wall2, 0.6), s.wallTex] as [RGB, keyof typeof LY]); const base: [RGB, keyof typeof LY] = [mixc(s.wall, s.wall2, 0.35), s.wallTex === 'tile_mosaic' ? 'tile_mosaic' : 'panel_gravel']; const q = h2 < 0.55 ? own : base; const pm = mat(q[1], q[0], 0.5); const ph = 1.02; const glazed = h3 < o.glazeShare; const bars = !glazed && h1 < 0.38 && !o.uniform;
  if (bars) railBox(cx, f, x0 + 0.03, x1 - 0.03, y, 0, d - 0.04, ph, 0, q[0]); else S.box(f, x0, x1, y, y + ph, d - 0.05, d, pm, 'fktlr', 1, 0.9);
  if (!bars) { S.quad(S.p(f, x0, y, 0), S.p(f, x0, y, d), S.p(f, x0, y + ph, d), S.p(f, x0, y + ph, 0), pm); S.quad(S.p(f, x1, y, d), S.p(f, x1, y, 0), S.p(f, x1, y + ph, 0), S.p(f, x1, y + ph, d), pm); }
  if (glazed) { const yt = y1 - 0.14; pane(G, f, x0, x1, y + ph, yt, d - 0.02, WIN.glazing, c, k, p.seed); paneSide(G, f, x0, 0, d - 0.02, y + ph, yt, false, WIN.glazing, c + 20, k, p.seed); paneSide(G, f, x1, 0, d - 0.02, y + ph, yt, true, WIN.glazing, c + 40, k, p.seed); if (o.top) S.box(f, x0 - 0.05, x1 + 0.05, yt, yt + 0.07, 0, d + 0.12, mat('roof_tin', hex('#8C9196'), 0.5), 'flrtb'); }
  else { // open: laundry, boxes, a bicycle's worth of life
    if (h2 > 0.45) laundry(cx, f, x0 + 0.1, x1 - 0.1, y + ph + 0.62, d + 0.12, c * 7 + k); if (o.side) S.box(f, x0, x0 + 0.1, y + ph, y1 - 0.14, 0, d, mat('panel_gravel', s.wall, 0.4), 'flrk'); if (h1 > 0.6) S.box(f, x1 - 0.75, x1 - 0.12, y, y + 0.8, 0.05, 0.4, mat('wood_planks', hex('#A8926E'), 0.4), 'flt');
    if (o.top && h2 < 0.6) S.box(f, x0 - 0.05, x1 + 0.05, y1 - 0.2, y1 - 0.13, 0, d + 0.15, mat('corrugated_metal', hex('#9AA0A0'), 0.6), 'flrtb'); }
  if (h3 > 0.86) dish(cx, f, x1 - 0.1, y + ph - 0.1, d + 0.12);
}
const CLOTH = ['#E9E4D8', '#C9D2DA', '#9C5A50', '#6F87A0', '#D8C798', '#A3B39C', '#D3B5AC', '#565F6C', '#F0ECE0', '#99798A', '#DAD3C2', '#EDE6D6'].map(hex);
export function laundry(cx: Cx, f: Frame, x0: number, x1: number, y: number, z: number, k: number) { if (cx.S.lite) return; let x = x0 + 0.05; let i = 0; while (x < x1 - 0.2 && i < 9) { const h = cx.h(k, i, 41), w = 0.25 + h * 0.5; const c = CLOTH[Math.floor(cx.h(k, i, 42) * CLOTH.length)]; const l = 0.35 + cx.h(k, i, 43) * 0.65; if (h > 0.18 && x + w < x1) cloth(cx.I, f, x, x + w, y - l, y, z + (i & 1 ? 0.02 : -0.02), c); x += w + 0.04; i++; } cloth(cx.I, f, x0, x1, y - 0.006, y + 0.004, z, hex('#4A4A48')); }
export function dish(cx: Cx, f: Frame, x: number, y: number, z: number) { if (cx.S.lite) return; const xw = onWall(cx, planBy(cx, f), x, 0.32, y - 0.35, y + 0.35); if (xw === null) return; x = xw; const S = cx.S; const m = mat('metal_painted', hex('#D8D6CE'), 0.3); const n = 8, r = 0.3; const c = S.p(f, x, y, z + 0.02); const tilt = 0.35; const rim: V3[] = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; rim.push(S.p(f, x + Math.cos(a) * r, y + Math.sin(a) * r, z + 0.14 - Math.sin(a) * tilt * 0.3)); } for (let i = 0; i < n; i++) { S.tri(c, rim[i], rim[i + 1], m, [0, 0, 0.3, 0, 0.3, 0.3], 0.8); S.tri(c, rim[i + 1], rim[i], m, [0, 0, 0.3, 0, 0.3, 0.3], 0.7); } S.box(f, x - 0.02, x + 0.02, y - 0.1, y + 0.02, 0, z, m, 'flrb'); }
export function acUnit(cx: Cx, f: Frame, x: number, y: number) { const xw = onWall(cx, planBy(cx, f), x, 0.42, y - 0.05, y + 0.55); if (xw === null) return; x = xw; const S = cx.S; const m = mat('metal_painted', hex('#E4E1D8'), 0.5); S.box(f, x - 0.4, x + 0.4, y, y + 0.55, 0.12, 0.42, m, 'flrtb'); const c = S.p(f, x - 0.08, y + 0.28, 0.425); void c; S.face(f, x - 0.3, x + 0.14, y + 0.07, y + 0.49, 0.425, mat('metal_painted', hex('#4E5252'), 0), 0); S.box(f, x - 0.3, x - 0.26, y - 0.05, y, 0, 0.42, cx.m.dark, 'flb'); S.box(f, x + 0.26, x + 0.3, y - 0.05, y, 0, 0.42, cx.m.dark, 'flb'); }

// ───────────────────────── pipes
export function drainpipe(cx: Cx, w: Wall, x: number, yTop: number, out: number, c: RGB) { const xw = onWall(cx, planBy(cx, w.f), x, 0.14, gAt(w, x), yTop); if (xw === null) return; x = xw; const S = cx.S, f = w.f, m = mat('metal_painted', c, 0.6, 0.2), r = 0.055, z = 0.1; const g = gAt(w, x); const P = (q: number, y: number, zz: number) => S.p(f, q, y, zz); S.box(f, x - 0.13, x + 0.13, yTop - 0.3, yTop - 0.05, Math.max(0.02, out - 0.24), out, m, 'flrb'); S.tube(P(x, yTop - 0.3, out - 0.12), P(x, yTop - 0.85, z), r, m); S.tube(P(x, yTop - 0.85, z), P(x, g + 0.35, z), r, m); S.tube(P(x, g + 0.35, z), P(x, g + 0.12, z + 0.22), r, m); }
/** the yellow gas main that runs along old facades, with risers */
export function gasPipe(cx: Cx, p: WallPlan, y: number, c: RGB = hex('#D9A92E')) { if (cx.S.lite) return; const S = cx.S, f = p.w.f, m = mat('metal_painted', c, 0.5, 0.2); const z = 0.13; const gaps = p.arches.map((a) => [a.x0 - 0.25, a.x1 + 0.25] as [number, number]).sort((a, b) => a[0] - b[0]); let x = 0.05; const run = (a: number, b: number) => { if (b - a < 0.4) return; S.tube(S.p(f, a, y, z), S.p(f, b, y, z), 0.035, m); for (let q = a + 0.4; q < b; q += 3.2) S.box(f, q - 0.015, q + 0.015, y - 0.05, y + 0.05, 0, z, m, 'flr'); }; for (const [a, b] of gaps) { run(x, a); const yt = Math.max(y, cx.b.base + 4.05); S.tube(S.p(f, a, y, z), S.p(f, a, yt, z), 0.035, m); S.tube(S.p(f, a, yt, z), S.p(f, b, yt, z), 0.035, m); S.tube(S.p(f, b, yt, z), S.p(f, b, y, z), 0.035, m); x = b; } run(x, f.len - 0.05); const n = Math.floor(f.len / 9); for (let i = 0; i <= n; i++) { const q = 0.6 + i * 9; if (q > f.len - 0.3) break; if (gaps.some(([a, b]) => q > a && q < b)) continue; S.tube(S.p(f, q, y, z), S.p(f, q, cx.P.fy(Math.min(cx.P.L, 2)) - 0.6, z), 0.025, m); } if (cx.h(p.seed, 77) < 0.6) { const q = onWall(cx, p, f.len - 0.35, 0.05, y - 2.5, y); if (q !== null) S.tube(S.p(f, q, y, z), S.p(f, q, gAt(p.w, q) - 0.1, z), 0.035, m); } }
export function vines(cx: Cx, p: WallPlan, x0: number, x1: number, y1: number) { const fc = cx.P.arched ? foreignCuts(cx.P, p, 0.05, 0.25) : []; if (overArch(p, x0, x1, 0.25) || fc.length) { const w = x1 - x0; let hw = w / 2, c: number | null = null; while (hw > 0.6 && (c = clearX(p, (x0 + x1) / 2, hw, 0.25, fc)) === null) hw *= 0.8; if (c === null) return; x0 = c - hw; x1 = c + hw; } const f = p.w.f; const g = gAt(p.w, (x0 + x1) / 2); for (let i = 0; i < 2; i++) iron(cx.I, cx.S.p(f, x0 + i * 0.3, g - 0.1, 0.1 + i * 0.07), cx.S.p(f, x1 - i * 0.5, g - 0.1, 0.1 + i * 0.07), y1 - g - i * 0.6, 10, i ? hex('#8FA860') : hex('#6E8B4E'), x0 + i, y1 - g - i * 0.6); }

// ───────────────────────── roofs
/** roof with eaves, soffit, gutter, ridge caps. Returns the info needed to put chimneys on it. */
export function roof(cx: Cx, eave: number, opts: { soffit?: boolean; gutter?: boolean; parapet?: number; top?: number; roofMat?: Mat } = {}): RoofInfo {
  const { b, s, S } = cx; const top = opts.top ?? b.top;
  if (b.roof === 'flat' || b.roofH < 0.15) return flatRoof(cx, eave, opts.parapet ?? 0.4, top);
  const info = buildRoof(b, s, { tri: (a, c, d, m, uv) => S.tri(a, c, d, m, uv) }, eave, top);
  if (info.kind === 'flat') return flatRoof(cx, eave, opts.parapet ?? 0.4, top);
  const sm = opts.soffit === false ? null : { ...cx.m.trim, c: mul(cx.m.trim.c, 0.9) };
  for (const e of info.eaves) { // soffit + fascia edge
    if (sm) S.quad(e.wb, e.wa, [e.a[0], e.a[1] - 0.03, e.a[2]], [e.b[0], e.b[1] - 0.03, e.b[2]], sm, undefined, [0.5, 0.5, 0.75, 0.75]);
    S.quad([e.b[0], e.b[1] - 0.09, e.b[2]], [e.a[0], e.a[1] - 0.09, e.a[2]], [e.a[0], e.a[1] + 0.01, e.a[2]], [e.b[0], e.b[1] + 0.01, e.b[2]], cx.m.roof, undefined, 0.8);
    if (opts.gutter) S.tube([e.a[0], e.a[1] - 0.04, e.a[2]], [e.b[0], e.b[1] - 0.04, e.b[2]], 0.06, cx.m.tin, 4);
  }
  if (info.kind === 'pitched') { const rm: Mat = { ...cx.m.roof, l: s.roofTex === 'roof_tile' ? LY.roof_tin : cx.m.roof.l === LY.roof_slate_wavy ? LY.concrete : LY.metal_painted, c: s.roofTex === 'roof_tile' ? hex('#A85C42') : mul(cx.m.roof.c, 0.85) }; const seen = new Set<string>(); for (const [a, c] of info.ridges) { const key = [a, c].map((q) => q.map((v) => v.toFixed(1)).join()).sort().join('|'); if (seen.has(key) || Math.hypot(a[0] - c[0], a[2] - c[2]) < 0.6) continue; seen.add(key); S.tube([a[0], a[1] + 0.01, a[2]], [c[0], c[1] + 0.01, c[2]], 0.07, rm, 4); } }
  return info;
}
export function flatRoof(cx: Cx, eave: number, par: number, top = cx.b.top): RoofInfo {
  const { b, S } = cx; const y = top - (eave > 0 ? 0 : par); flatCap(b, y, cx.m.roof, { tri: (a, c, d, m, uv) => S.tri(a, c, d, m, uv) }); const cm = cx.m.concrete;
  const inner = { ...cx.m.wall, c: mul(cx.m.wall.c, 0.92) };
  for (const w of b.walls) { const f = w.f; if (f.len < 0.05) continue; const e = ends(cx, w); const o = Math.min(eave, 0.6);
    if (eave > 0) { if (w.nh >= b.H - 0.3) continue; S.profile(f, 0, f.len, top - 0.16, [0, 0, o, 0.02, o, 0.18, 0, 0.18], cm, e.ml, e.mr, e.cl, e.cr); }
    else { const t = 0.22; const X0 = -mitre(w.tl) * -t, X1 = f.len + mitre(w.tr) * -t; S.quad(S.p(f, X1, y, -t), S.p(f, X0, y, -t), S.p(f, X0, top, -t), S.p(f, X1, top, -t), inner, undefined, [0.6, 0.6, 1, 1]); const z = 0.05; S.quad(S.p(f, -e.ml * z, top + 0.04, z), S.p(f, f.len + e.mr * z, top + 0.04, z), S.p(f, X1, top + 0.04, -t), S.p(f, X0, top + 0.04, -t), cx.m.tin); S.quad(S.p(f, -e.ml * z, top - 0.05, z), S.p(f, f.len + e.mr * z, top - 0.05, z), S.p(f, f.len + e.mr * z, top + 0.04, z), S.p(f, -e.ml * z, top + 0.04, z), cx.m.tin); } }
  return { kind: 'flat', ridges: [], eaves: [], peak: top, slope: 0, tMax: 0 };
}
/** vertical box standing on the roof, axis-aligned to a wall frame */
export function roofBox(cx: Cx, x: number, z: number, y0: number, y1: number, w: number, d: number, dx: number, dz: number, m: Mat, cap?: Mat) { const S = cx.S; const px = -dz, pz = dx; const c = (a: number, e: number, y: number): V3 => [x + dx * a * w * 0.5 + px * e * d * 0.5, y, z + dz * a * w * 0.5 + pz * e * d * 0.5]; const q: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; S.quad(c(b[0], b[1], y0), c(a[0], a[1], y0), c(a[0], a[1], y1), c(b[0], b[1], y1), m, undefined, [0.75, 0.75, 1, 1]); } S.quad(c(-1, 1, y1), c(1, 1, y1), c(1, -1, y1), c(-1, -1, y1), cap ?? m); if (cap) { const k = 1.16; const e = (a: number, b: number, y: number): V3 => c(a * k, b * k, y); for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; S.quad(e(b[0], b[1], y1), e(a[0], a[1], y1), e(a[0], a[1], y1 + 0.1), e(b[0], b[1], y1 + 0.1), cap); } S.quad(e(-1, 1, y1 + 0.1), e(1, 1, y1 + 0.1), e(1, -1, y1 + 0.1), e(-1, -1, y1 + 0.1), cap); } }
export function antenna(cx: Cx, x: number, y: number, z: number, h: number) { if (cx.S.lite) return; const S = cx.S, m = mat('metal_painted', hex('#7E8080'), 0.3); S.tube([x, y, z], [x, y + h, z], 0.02, m, 3); const a = cx.h(x * 10, z * 10) * 6.28, c = Math.cos(a), s = Math.sin(a); S.tube([x - c * 0.7, y + h * 0.92, z - s * 0.7], [x + c * 0.7, y + h * 0.92, z + s * 0.7], 0.012, m, 3); for (let i = 0; i < 5; i++) { const t = -0.6 + i * 0.3, l = 0.32 - i * 0.03; S.tube([x + c * t + s * l, y + h * 0.92, z + s * t - c * l], [x + c * t - s * l, y + h * 0.92, z + s * t + c * l], 0.01, m, 3); } }
/** height of the pitched roof surface over a point, by the skeleton planes */
export function roofY(cx: Cx, info: RoofInfo, x: number, z: number): number { if (!info.skel) return info.peak - (info.kind === 'flat' ? 0.4 : 0); let d = Infinity; const walls = cx.b.walls; for (const w of walls) { if (w.nh >= 0 && w.nh > cx.b.H * 0.4) continue; const f = w.f; const rx = x - f.ox, rz = z - f.oz; const t = Math.max(0, Math.min(f.len, rx * f.rx + rz * f.rz)); d = Math.min(d, Math.hypot(rx - f.rx * t, rz - f.rz * t)); } return cx.b.top + Math.min(info.tMax, d) * info.slope; }
export function chimneys(cx: Cx, info: RoofInfo, n: number, m: Mat, h = 1.1) { if (info.kind !== 'pitched' || !info.ridges.length) return; const flat = info.ridges.filter(([a, c]) => Math.abs(a[1] - c[1]) < 0.05 && Math.hypot(a[0] - c[0], a[2] - c[2]) > 1); const R = flat.length ? flat : info.ridges; const f = cx.b.walls[cx.P.main].f; for (let i = 0; i < n; i++) { const [a, c] = R[Math.floor(cx.h(i, 61) * R.length)]; const t = 0.12 + 0.76 * cx.h(i, 62), o = (cx.h(i, 63) - 0.5) * 2.4; const x = a[0] + (c[0] - a[0]) * t + f.nx * o, z = a[2] + (c[2] - a[2]) * t + f.nz * o; const y = Math.min(info.peak, roofY(cx, info, x, z)); if (y < cx.b.top + 0.3) continue; const w = 0.55 + 0.5 * cx.h(i, 64); roofBox(cx, x, z, y - 0.7, y + h * (0.8 + 0.5 * cx.h(i, 65)), w, 0.5, f.rx, f.rz, m, cx.m.concrete); } }
export function dormer(cx: Cx, info: RoofInfo, p: WallPlan, x: number, back: number) { if (info.kind !== 'pitched') return; const f = p.w.f, S = cx.S; const px = f.X(x, -back), pz = f.Z(x, -back); const y = roofY(cx, info, px, pz); if (y < cx.b.top + 0.25) return; const w = 0.55, h = 0.85; const m = cx.m.white; const yb = y - 0.1; S.box(f, x - w, x + w, yb, yb + h, -back - 1.6, -back, { ...m, c: mixc(m.c, cx.s.roof, 0.25) }, 'flr'); pane(cx.G, f, x - w + 0.14, x + w - 0.14, yb + 0.22, yb + h - 0.08, -back + 0.015, WIN.cottage, 3, 9, p.seed); const A = S.p(f, x - w - 0.12, yb + h, -back + 0.15), B = S.p(f, x + w + 0.12, yb + h, -back + 0.15), C = S.p(f, x, yb + h + 0.42, -back + 0.15), D = S.p(f, x, yb + h + 0.42, -back - 2.1), E = S.p(f, x - w - 0.12, yb + h, -back - 1.6), F = S.p(f, x + w + 0.12, yb + h, -back - 1.6); S.tri(A, B, C, m, [0, 0, 1, 0, 0.5, 0.4], 0.9); S.quad(E, A, C, D, cx.m.roof); S.quad(B, F, D, C, cx.m.roof); }

/** standard party / blank wall */
export function blank(cx: Cx, p: WallPlan, y0: number, y1: number, m: Mat) { if (y1 > y0) cx.S.face(p.w.f, 0, p.w.f.len, y0, y1, 0, m, cx.P.yF, 0.85, 1); }
export { bayX, COL, GND, WIN, gAt, balconyAt, winSize };
