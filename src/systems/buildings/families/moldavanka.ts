// Moldavanka: low limestone houses round a courtyard. Simple plaster frames, shutters, wooden galleries, outside stairs,
// yellow gas pipe along the street, slate or patched tin roof.
import type { Builder } from './types';
import { walls } from './common';
import { antenna, archTrim, bayX, chimneys, dish, drainpipe, ends, gasPipe, ironBalcony, mat, roof, sill, surround, vines } from '../kit/facade';
import { canopyTin, clutter, court, gallery, gateLeaves } from './historic';
import { hex, mixc } from '../kit/buf';

export const moldavanka: Builder = (cx) => {
  const { b, s, P, S } = cx; const v = s.variant; const trim = cx.m.trim; const shutter = v % 3 === 0; const sc = ['#5F7F9A', '#6E8A7A', '#7A4A33', '#8A8F70'].map(hex)[v % 4];
  walls(cx, {
    depth: 0.2, doorKind: v % 2 ? 'wood' : 'metal', doorW: 0.95, doorH: 2.15,
    win: (p, o, c, k) => { const street = p.w.cls === 'S'; sill(cx, p, o, street ? trim : { ...trim, c: mixc(s.wall, trim.c, 0.4) }, 0.08, 0.1); if (street) { surround(cx, p, o, trim, v % 4 === 0 ? 1 : v % 4 === 1 ? 4 : 0, 0.13, 0.045); if (shutter) for (const sd of [0, 1]) { const w = (o.x1 - o.x0) / 2; const x0 = sd ? o.x1 + 0.03 : o.x0 - 0.03 - w; if (x0 > 0.05 && x0 + w < p.w.f.len - 0.05) S.box(p.w.f, x0, x0 + w, o.y0, o.y1, 0.05, 0.085, mat('wood_planks', sc, 0.6), 'flrtb'); } } else if (cx.h(c, k, 8) < 0.4) surround(cx, p, o, { ...trim, c: hex('#E9E2D0') }, 0, 0.09, 0.02); clutter(cx, p, o, c, k, 0.03); },
    balcony: (p, c, k) => { const w = Math.min(p.bw * 0.95, 2.2), xm = bayX(p, c + 0.5); ironBalcony(cx, p, xm - w / 2, xm + w / 2, P.fy(k) + 0.02, 0.9, v % 4, true); },
    doorway: (p, x0, x1, _y0, y1) => { if (p.w.cls !== 'S') canopyTin(cx, p, x0 - 0.25, x1 + 0.25, y1 + 0.12, 0.8); else surround(cx, p, { x0, x1, y0: _y0, y1, st: 0, c: 0, k: 0 }, trim, 1, 0.14, 0.05); },
    wall: (p, i) => { const w = p.w, f = w.f; if (w.nh >= 0) return; const e = ends(cx, w); const street = w.cls === 'S'; const y = b.top;
      S.profile(f, 0, f.len, y - 0.32, [0, 0, 0.06, 0.04, 0.08, 0.13, 0.2, 0.2, 0.2, 0.27, 0, 0.3], street ? trim : { ...trim, c: mixc(s.wall, trim.c, 0.3) }, e.ml, e.mr, e.cl, e.cr);
      if (P.L > 1 && street) S.profile(f, 0, f.len, P.fy(1) - 0.1, [0, 0, 0.06, 0.03, 0.06, 0.13, 0, 0.16], trim, e.ml, e.mr, e.cl, e.cr);
      if (street && f.len > 4 && cx.h(i, 90) < 0.62) gasPipe(cx, p, Math.min(P.fy(1) - 0.35, P.yF + 2.85)); if (f.len > 5) drainpipe(cx, w, 0.25, y - 0.2, 0.3, hex('#8C9196')); if (p.arches.length && street) { archTrim(cx, p, trim); gateLeaves(cx, p); }
      if (!street) { if (P.L >= 2 && f.len > 5 && cx.h(i, 95) < 0.6) gallery(cx, p, 1, cx.h(i, 96) < 0.6); else court(cx, p, i); if (cx.h(i, 97) < 0.2) vines(cx, p, 0.3, Math.min(f.len, 4), b.base + 3); }
      if (cx.h(i, 98) < 0.14 && f.len > 4) dish(cx, f, 0.8, y - 0.8, 0.3); },
  });
  const info = roof(cx, 0.3, { soffit: false, parapet: 0.15 }); chimneys(cx, info, 1 + Math.floor(b.area / 110), mat(v % 2 ? 'brick_red' : 'limestone_blocks', v % 2 ? hex('#D8C0B4') : [1, 1, 1], 0.7), 0.9); if (info.ridges.length && cx.h(4) < 0.5) { const a = info.ridges[0][0]; antenna(cx, a[0], a[1], a[2], 2.4); }
};
