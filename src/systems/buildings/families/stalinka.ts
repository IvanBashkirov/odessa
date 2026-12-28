// Stalin-era blocks: rusticated base, quoins, moulded frames on the parade floors, balustraded balconies, deep cornice.
import type { Builder } from './types';
import { walls } from './common';
import { archTrim, bayX, chimneys, COL, door, drainpipe, ends, ironBalcony, mat, roof, sill, surround, dish } from '../kit/facade';
import { canopyTin, clutter, cornice, gateLeaves } from './historic';
import { sovietBalcony } from '../kit/facade';
import { hex, mixc } from '../kit/buf';

export const stalinka: Builder = (cx) => {
  const { b, s, P, S } = cx; const trim = cx.m.trim, v = s.variant; const big = b.L >= 4;
  walls(cx, {
    depth: 0.17, doorKind: 'wood', doorW: 1.4, doorH: big ? 2.7 : 2.3,
    win: (p, o, c, k, bal) => { const parade = p.w.cls === 'S'; if (!bal) sill(cx, p, o, trim, 0.09, 0.1); if (parade && s.wallTex === 'plaster' && (big ? k > 0 : s.rich > 0.35)) surround(cx, p, o, trim, k === 1 && big ? [1, 2, 4][v % 3] : 0, 0.14, 0.05); clutter(cx, p, o, c, k, 0.06); },
    balcony: (p, c, k) => { if (p.w.cls === 'S' && cx.h(c, k, 7) < 0.7) { const w = p.bw * 0.9, xm = bayX(p, c + 0.5); ironBalcony(cx, p, xm - w / 2, xm + w / 2, P.fy(k) + 0.02, 1.0, v % 2 ? 3 : 2); } else sovietBalcony(cx, p, c, k, 1.0, { side: false, glazeShare: 0.6, top: k === P.L - 1, w: 2.6 }); },
    doorway: (p, x0, x1, y0, y1) => { if (big) { surround(cx, p, { x0, x1, y0, y1, st: 0, c: 0, k: 0 }, trim, 2, 0.28, 0.12); } else canopyTin(cx, p, x0 - 0.35, x1 + 0.35, y1 + 0.2, 1.1); },
    wall: (p, i) => { const w = p.w, f = w.f; if (w.nh >= 0) return; const e = ends(cx, w);
      S.profile(f, 0, f.len, P.fy(1) - 0.14, [0, 0, 0.08, 0.03, 0.08, 0.17, 0, 0.21], trim, e.ml, e.mr, e.cl, e.cr); if (big && b.L >= 5) S.profile(f, 0, f.len, P.fy(b.L - 1) - 0.1, [0, 0, 0.08, 0.04, 0.08, 0.14, 0, 0.18], trim, e.ml, e.mr, e.cl, e.cr);
      cornice(cx, p, big ? s.rich : 0.2, e, big ? 1.15 : 0.85); if (big && f.len > 6) { let y = P.fy(1) + 0.15, k = 0; while (y < b.top - 1.2) { const q = k & 1 ? 0.42 : 0.7; S.box(f, 0, q, y, y + 0.42, 0, 0.05, trim, 'frtb'); S.box(f, f.len - q, f.len, y, y + 0.42, 0, 0.05, trim, 'fltb'); y += 0.5; k++; } }
      if (p.arches.length) { archTrim(cx, p, trim); gateLeaves(cx, p); } if (f.len > 5) drainpipe(cx, w, 0.3, b.top - 0.6, 0.45, hex('#8C9196')); if (cx.h(i, 7) < 0.15) dish(cx, f, f.len * 0.7, b.top - 1.6, 0.35); },
  });
  const info = roof(cx, 0.5, { soffit: false }); chimneys(cx, info, 1 + Math.floor(b.area / 160), mat('brick_silicate', [1, 1, 1], 0.6), 1.3); void COL; void door; void mixc;
};
