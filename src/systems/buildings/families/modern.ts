// New high-rises ("перлини" of Arcadia and their cousins): smooth ventilated facade, colour strips, glazed balcony stacks, crown.
import type { Builder } from './types';
import { walls } from './common';
import { acUnit, bayX, COL, ends, mat, pane, paneSide, roof, roofBox, sill, WIN } from '../kit/facade';
import { machineRooms } from '../lod';
import { hex, mixc } from '../kit/buf';

export const modernTower: Builder = (cx) => {
  const { b, s, P, S, G } = cx; const acc = { ...cx.m.wall, c: s.wall2, w: 0.1 }; const dark = mat('metal_painted', hex('#33383B'), 0.05, 0.4); const strip = s.variant % 3; const slab = { ...cx.m.wall, c: mixc(s.wall, [1, 1, 1], 0.5) };
  walls(cx, {
    depth: 0.12, doorKind: 'metal', doorW: 2, doorH: 2.4,
    win: (p, o, c, k, bal) => { if (!bal) sill(cx, p, o, dark, 0.05, 0.02, 0.03); if (cx.h(c + p.seed, k, 71) < 0.07) acUnit(cx, p.w.f, o.x1 + 0.6 < p.w.f.len ? o.x1 + 0.5 : o.x0 - 0.5, o.y0 - 0.2); },
    balcony: (p, c, k) => { const f = p.w.f, x0 = bayX(p, c) + 0.12, x1 = bayX(p, c + 1) - 0.12, y = P.fy(k), y1 = P.fy(k + 1), d = 1.15; S.box(f, x0, x1, y - 0.2, y, 0, d, slab, 'flrtb', 1, 0.5); if (s.variant % 2) { S.box(f, x0, x1, y, y + 0.95, d - 0.06, d, acc, 'fk'); S.box(f, x0, x0 + 0.05, y, y + 0.95, 0, d, acc, 'lr'); S.box(f, x1 - 0.05, x1, y, y + 0.95, 0, d, acc, 'lr'); pane(G, f, x0, x1, y + 0.95, y1 - 0.2, d - 0.03, WIN.modern, c, k, p.seed + 1); } else pane(G, f, x0, x1, y, y1 - 0.2, d - 0.03, WIN.curtain, c, k, p.seed + 1); paneSide(G, f, x0, 0, d - 0.03, y + (s.variant % 2 ? 0.95 : 0), y1 - 0.2, false, WIN.curtain, c + 20, k, p.seed); paneSide(G, f, x1, 0, d - 0.03, y + (s.variant % 2 ? 0.95 : 0), y1 - 0.2, true, WIN.curtain, c + 40, k, p.seed); if (k === P.L - 1) S.box(f, x0, x1, y1 - 0.2, y1, 0, d, slab, 'flrtb'); },
    doorway: (p, x0, x1, _y0, y1) => { S.box(p.w.f, x0 - 0.8, x1 + 0.8, y1 + 0.3, y1 + 0.5, 0, 2, dark, 'flrtb'); },
    wall: (p) => { if (p.w.nh >= 0) return; const f = p.w.f, e = ends(cx, p.w); if (strip === 0) for (let c = 0; c < p.n; c++) { if (p.col[c] === COL.WIN && c % 3 === 2) { const x = bayX(p, c + 1); S.box(f, x - 0.35, x + 0.35, P.fy(1), P.yAttic, 0, 0.04, acc, 'flr'); } } else if (strip === 1) for (let k = 1; k < P.L; k++) S.profile(f, 0, f.len, P.fy(k) - 0.18, [0, 0, 0.05, 0, 0.05, 0.3, 0, 0.3], acc, e.ml, e.mr); S.profile(f, 0, f.len, b.top - 0.7, [0, 0, 0.3, 0.05, 0.3, 0.6, 0, 0.65], slab, e.ml, e.mr, e.cl, e.cr); S.profile(f, 0, f.len, P.fy(1) - 0.25, [0, 0, 0.12, 0.03, 0.12, 0.4, 0, 0.43], dark, e.ml, e.mr, e.cl, e.cr); },
  });
  roof(cx, 0, { parapet: 0.9 }); for (const r of machineRooms(b, P)) { roofBox(cx, r.x, r.z, b.top - 0.9, b.top + r.h, r.w, r.d, r.dx, r.dz, acc, cx.m.concrete); }
};
