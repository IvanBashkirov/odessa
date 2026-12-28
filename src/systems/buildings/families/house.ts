// Частный сектор: one-storey houses with slate gables, glazed verandas, blue window frames, a chimney and a dish.
import type { Builder, Cx } from './types';
import { walls } from './common';
import { acUnit, antenna, bayX, chimneys, dish, gAt, GND, mat, onWall, pane, roof, sill, surround, WIN } from '../kit/facade';
import type { WallPlan } from '../plan';
import { canopyTin } from './historic';
import { hex, mixc } from '../kit/buf';

export const house: Builder = (cx) => {
  const { b, s, S, P } = cx; const v = s.variant; const cottage = b.L >= 2; const trimC = v % 3 === 0 ? hex('#5F8FB0') : v % 3 === 1 ? hex('#F0ECE2') : hex('#7A5A40'); const tm = mat('wood_planks', trimC, 0.5);
  // the porch / veranda sits on the entrance wall
  let ver: { p: WallPlan; x0: number; x1: number } | null = null; if (!cottage && s.rich > 0.45) for (const p of P.walls) { const c = p.gnd.indexOf(GND.DOOR); if (c >= 0 && p.w.f.len > 4.5) { const xm = bayX(p, c + 0.5), w = Math.min(4.2, p.w.f.len - 0.6); const x0 = Math.max(0.3, Math.min(p.w.f.len - 0.3 - w, xm - w / 2)); if (onWall(cx, p, x0 + w / 2, w / 2, b.base, b.base + 2, false, 2.2) !== x0 + w / 2) continue; ver = { p, x0, x1: x0 + w }; break; } }
  walls(cx, {
    depth: 0.1, doorKind: v % 2 ? 'metal' : 'wood', doorW: 0.95, doorH: 2.05,
    win: (p, o, c, k) => { sill(cx, p, o, cx.m.tin, 0.08, 0.05, 0.03); if (!cottage && s.win === WIN.cottage) surround(cx, p, o, tm, v % 5 === 0 ? 2 : 1, 0.1, 0.03); else surround(cx, p, o, cx.m.trim, 0, 0.12, 0.03); const h = cx.h(c + p.seed, k, 71); if (h < 0.08) acUnit(cx, p.w.f, o.x1 + 0.6 < p.w.f.len ? o.x1 + 0.55 : o.x0 - 0.55, o.y0 + 0.4); else if (h > 0.94) dish(cx, p.w.f, o.x1 + 0.35, o.y1 - 0.2, 0.3); },
    balcony: undefined,
    doorway: (p, x0, x1, _y0, y1) => { if (ver?.p !== p) canopyTin(cx, p, x0 - 0.35, x1 + 0.35, y1 + 0.12, 1.0); },
  });
  if (ver) veranda(cx, ver.p, ver.x0, ver.x1, tm);
  const info = roof(cx, s.eave, { gutter: cx.h(2) < 0.7, parapet: 0.1 }); chimneys(cx, info, 1 + (cx.h(6) < 0.3 ? 1 : 0), mat(v % 2 ? 'brick_red' : 'brick_silicate', v % 2 ? hex('#D8C0B4') : [1, 1, 1], 0.6), 0.9); if (cx.h(7) < 0.3 && info.ridges.length) { const a = info.ridges[0][1]; antenna(cx, a[0], a[1], a[2], 2); } void mixc;
};
function veranda(cx: Cx, p: WallPlan, x0: number, x1: number, m: ReturnType<typeof mat>) {
  const { S, G, P, s, b } = cx, f = p.w.f; const d = 2.0; const g = Math.min(gAt(p.w, x0), gAt(p.w, x1)); const yF = P.yF - 0.05, top = Math.min(b.top - 0.25, yF + 2.5), sillY = yF + 0.9; const base = { ...cx.m.wall };
  S.box(f, x0, x1, g - 0.4, sillY, 0, d, base, 'flr', 1, 0.6); const n = Math.max(3, Math.round((x1 - x0) / 0.95)); const dc = Math.floor(n / 2); const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) { const a = x0 + i * w; if (i === dc) { S.face(f, a + 0.05, a + w - 0.05, yF, yF + 2.0, d + 0.02, mat('wood_planks', s.door, 0.3), 0); pane(G, f, a + 0.15, a + w - 0.15, yF + 1.05, yF + 1.85, d + 0.03, WIN.cottage, i, 0, p.seed + 3); pane(G, f, a + 0.05, a + w - 0.05, yF + 2.0, top, d + 0.005, WIN.glazing, i, 1, p.seed); } else pane(G, f, a, a + w, sillY, top, d, WIN.cottage, i + 20, 0, p.seed); S.box(f, a - 0.05, a + 0.05, sillY, top, d - 0.05, d + 0.03, m, 'flr'); }
  S.box(f, x1 - 0.05, x1 + 0.05, sillY, top, d - 0.05, d + 0.03, m, 'flr'); for (const [x, r] of [[x0, false], [x1, true]] as const) { const X = f.X(x, 0), Z = f.Z(x, 0); void X; void Z; paneSideX(cx, p, x, d, sillY, top, r); }
  S.quad(S.p(f, x0 - 0.2, top - 0.02, d + 0.25), S.p(f, x1 + 0.2, top - 0.02, d + 0.25), S.p(f, x1 + 0.2, top + 0.45, -0.02), S.p(f, x0 - 0.2, top + 0.45, -0.02), cx.m.roof); S.quad(S.p(f, x0 - 0.2, top + 0.42, 0), S.p(f, x1 + 0.2, top + 0.42, 0), S.p(f, x1 + 0.2, top - 0.06, d + 0.25), S.p(f, x0 - 0.2, top - 0.06, d + 0.25), m, undefined, 0.5); for (const [x, r] of [[x0, 0], [x1, 1]] as const) { const A = S.p(f, x, top - 0.02, d), B = S.p(f, x, top - 0.02, 0), C = S.p(f, x, top + 0.42, 0); if (r) S.tri(A, B, C, base, [0, 0, d, 0, d, 0.4]); else S.tri(B, A, C, base, [0, 0, d, 0, 0, 0.4]); }
  const xd = x0 + (dc + 0.5) * w; const gd = gAt(p.w, xd); const st = Math.max(1, Math.ceil((yF - gd) / 0.18)); for (let i = 0; i < st; i++) S.box(f, xd - 0.7, xd + 0.7, gd - 0.3, yF - (i * (yF - gd)) / st, d + i * 0.3, d + (i + 1) * 0.3, cx.m.concrete, 'flrt', 1, 0.6);
}
import { paneSide } from '../kit/facade';
function paneSideX(cx: Cx, p: WallPlan, x: number, d: number, y0: number, y1: number, r: boolean) { paneSide(cx.G, p.w.f, x, 0, d, y0, y1, r, WIN.cottage, r ? 31 : 32, 0, p.seed); }
