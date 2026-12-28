// Buildings that are not houses: stadium, stands, sports halls, prayer houses, synagogues, mosques, railway stations.
import type { Builder, Cx } from './types';
import { walls } from './common';
import { bayX, ends, gAt, GND, mat, roof, roofBox, S_ARCH, sill, surround } from '../kit/facade';
import { cornice } from './historic';
import { hex, mul } from '../kit/buf';
import { massOf } from '../mass';

const mass = (cx: Cx) => massOf(cx.b, cx.s, { tri: (a, b, c, m, uv) => cx.S.tri(a, b, c, m, uv) }, cx.S.lite && cx.b.fam !== 'stadium' ? 1 : 0);
export const stadium: Builder = (cx) => massOf(cx.b, cx.s, { tri: (a, b, c, m, uv) => cx.S.tri(a, b, c, m, uv) }, cx.S.lite ? 1 : 0);
export const grandstand: Builder = mass;
/** a tall plain hall: brick or panel below, a strip of high windows, a coloured fascia */
export const sportsHall: Builder = (cx) => {
  const { b, s, S, P } = cx; const acc = mat('metal_painted', s.wall2, 0.2, 0.2);
  walls(cx, { depth: 0.14, doorKind: 'metal', doorW: 2, doorH: 2.3, win: (p, o) => sill(cx, p, o, cx.m.tin, 0.07, 0.02, 0.03),
    wall: (p) => { if (p.w.nh >= 0) return; const f = p.w.f, e = ends(cx, p.w); for (let c = 0; c <= p.n; c++) { const x = Math.max(0.2, Math.min(f.len - 0.2, bayX(p, c))); if (p.gnd[Math.min(c, p.n - 1)] === GND.ARCH) continue; S.box(f, x - 0.18, x + 0.18, P.yF, b.top - 0.8, 0, 0.14, { ...cx.m.wall, c: mul(s.wall, 0.95) }, 'flr'); } S.profile(f, 0, f.len, b.top - 0.8, [0, 0, 0.2, 0, 0.2, 0.8, 0, 0.82], acc, e.ml, e.mr, e.cl, e.cr); } });
  const info = roof(cx, b.roof === 'flat' ? 0 : 0.15, { parapet: 0.4, soffit: false }); if (info.kind === 'flat') { const f = P.walls[P.main].w.f; for (let i = 0; i < Math.min(6, b.area / 300); i++) { const x = f.len * (0.12 + 0.76 * cx.h(i, 1)), z = -3 - cx.h(i, 2) * 5; roofBox(cx, f.X(x, z), f.Z(x, z), b.top - 0.6, b.top + 0.8, 1.4, 1.1, f.rx, f.rz, mat('metal_painted', hex('#C9CCCB'), 0.4)); } }
};
/** Baptist, Lutheran, Catholic …: plain plaster, tall round-headed windows, steep roof; a steeple or a cross comes from mass.ts */
export const prayerHouse: Builder = (cx) => {
  walls(cx, { depth: 0.24, doorKind: 'wood', doorW: 1.6, doorH: 2.6, shape: S_ARCH, win: (p, o) => surround(cx, p, o, cx.m.trim, 0, 0.12, 0.05), doorway: (p, x0, x1, y0, y1) => surround(cx, p, { x0, x1, y0, y1, st: 0, c: 0, k: 0 }, cx.m.trim, 2, 0.22, 0.1), wall: (p) => { if (p.w.nh < 0) cornice(cx, p, 0.2, ends(cx, p.w), 0.8); } });
  roof(cx, cx.b.roof === 'flat' ? 0 : 0.35, { parapet: 0.4 }); mass(cx);
};
export const synagogue: Builder = (cx) => {
  const { b, s, S, P } = cx, trim = cx.m.trim;
  walls(cx, { depth: 0.3, doorKind: 'wood', doorW: 1.9, doorH: 3, shape: S_ARCH, win: (p, o, _c, k) => { surround(cx, p, o, trim, k ? 4 : 0, 0.17, 0.07); }, doorway: (p, x0, x1, y0, y1) => surround(cx, p, { x0, x1, y0, y1, st: 0, c: 0, k: 0 }, trim, 3, 0.28, 0.13),
    wall: (p) => { if (p.w.nh >= 0) return; const f = p.w.f, e = ends(cx, p.w); if (p.w.cls !== 'S' && f.len < 3) return; for (let c = 0; c <= p.n; c++) { const x = Math.max(0.28, Math.min(f.len - 0.28, bayX(p, c))); if (p.arches.some((a) => x > a.x0 - 0.4 && x < a.x1 + 0.4)) continue; S.box(f, x - 0.24, x + 0.24, gAt(p.w, x), b.top - 0.7, 0, 0.13, { ...cx.m.wall, c: mul(s.wall, 1.03) }, 'flr'); } if (P.L > 1) S.profile(f, 0, f.len, P.fy(1) - 0.2, [0, 0, 0.16, 0.05, 0.16, 0.2, 0, 0.26], trim, e.ml, e.mr, e.cl, e.cr); cornice(cx, p, 0.7, e, 1); const n = Math.floor(f.len / 0.62); if (!S.lite) for (let i = 0; i < n; i++) { const x = ((i + 0.5) * f.len) / n; S.box(f, x - 0.13, x + 0.13, b.top - 1.05, b.top - 0.68, 0, 0.17, trim, 'flrb'); } } });
  roof(cx, 0.42, { soffit: false }); mass(cx);
};
export const mosque: Builder = (cx) => {
  walls(cx, { depth: 0.3, doorKind: 'wood', doorW: 2, doorH: 3, shape: S_ARCH, win: (p, o) => surround(cx, p, o, cx.m.trim, 0, 0.16, 0.08), doorway: (p, x0, x1, y0, y1) => surround(cx, p, { x0, x1, y0, y1, st: 0, c: 0, k: 0, arch: true }, cx.m.trim, 0, 0.35, 0.18), wall: (p) => { if (p.w.nh < 0) cornice(cx, p, 0.3, ends(cx, p.w), 0.8); } });
  roof(cx, 0, { parapet: 0.8 }); mass(cx);
};
export const trainStation: Builder = (cx) => {
  const { b, s, S, P } = cx;
  walls(cx, { depth: 0.2, doorKind: 'wood', doorW: 2, doorH: 2.8, shape: (_p, o, _c, k) => { if (k === 0) o.arch = true; }, win: (p, o, _c, k) => surround(cx, p, o, cx.m.trim, k ? 0 : 4, 0.15, 0.06), doorway: (p, x0, x1, _y0, y1) => S.box(p.w.f, x0 - 1.2, x1 + 1.2, y1 + 0.3, y1 + 0.5, 0, 1.8, cx.m.trim, 'flrtb', 1, 0.5),
    wall: (p) => { if (p.w.nh >= 0) return; const f = p.w.f, e = ends(cx, p.w); for (const x of [0.35, f.len - 0.35]) if (f.len > 3) S.box(f, x - 0.3, x + 0.3, P.yF, b.top - 0.5, 0, 0.12, cx.m.trim, 'flr'); if (P.L > 1) S.profile(f, 0, f.len, P.fy(1) - 0.1, [0, 0, 0.1, 0.03, 0.1, 0.18, 0, 0.22], cx.m.trim, e.ml, e.mr, e.cl, e.cr); cornice(cx, p, 0.6, e, 0.9); } });
  roof(cx, s.eave || 0.4, { soffit: false }); mass(cx);
};
