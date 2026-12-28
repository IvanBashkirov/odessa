// Turn-of-the-century street front, bay by bay: shop arches, balconies, pedimented and arched windows, giant pilasters, heavy cornice.
import * as THREE from 'three';
import { Mason, PROFILES, placement, windowFill, type Opening } from '@/systems/landmarks/kit';
import type { Rng } from '@/shared/rng';
import { archivolt, balusterRow, put, type Spots } from '../opera/facade';

export interface FrontStyle { base: number; wall: number; trim: number; frame: number; shop: number; /** storey floors: ground top, 1st top, 2nd top, 3rd top */ lv: [number, number, number, number]; cornice: number; inner?: boolean }
export interface Portal { x: number; w: number; h: number; name?: string }
export interface FrontOpts { L: number; bays: number; portal?: Portal; ground?: (x: number) => number; balconies?: (i: number) => boolean; attic?: boolean }

/** m: placement of the wall centre line, local +z = outwards */
export function front(b: Mason, sp: Spots, m: THREE.Matrix4, st: FrontStyle, o: FrontOpts, rng: Rng) {
  const { L, bays } = o, w = L / bays, h = L / 2, [g1, l1, l2, l3] = st.lv, gy = o.ground ?? (() => 0), P = o.portal;
  const xs = Array.from({ length: bays }, (_, i) => -h + (i + 0.5) * w), inP = (x: number, pad: number) => !!P && Math.abs(x - P.x) < P.w / 2 + pad;
  const gr: Opening[] = [], up: { op: Opening; lv: number; i: number }[] = [];
  xs.forEach((x, i) => {
    if (!inP(x, w * 0.42)) { const y = gy(x) + 0.55; gr.push({ x, y, w: w - 1.15, h: g1 - 0.75 - y, arch: true }); }
    if (!(P && P.h > g1 && inP(x, w * 0.42))) up.push({ op: { x, y: g1 + 0.95, w: 1.45, h: l1 - g1 - 1.75 }, lv: 1, i });
    up.push({ op: { x, y: l1 + 0.85, w: 1.45, h: l2 - l1 - 1.4, arch: true }, lv: 2, i });
    for (const s of [-1, 1]) up.push({ op: { x: x + s * 0.52, y: l2 + 0.75, w: 0.78, h: l3 - l2 - 1.25 }, lv: 3, i });
  });
  const po: Opening[] = P ? [{ x: P.x, y: -1.5, w: P.w, h: P.h + 1.5, arch: true }] : [], groundPortal = P && P.h <= g1 ? po : [];
  b.at(m, () => {
    // ground storey in bossed stone, upper storeys in plaster; a tall portal cuts through both
    const cut = P && P.h > g1;
    if (cut) { b.mat('stone', st.base); b.wall(-h, P!.x - P!.w / 2 - 0.5, -2, g1, 0, gr.filter((q) => q.x < P!.x), 0.42); b.wall(P!.x + P!.w / 2 + 0.5, h, -2, g1, 0, gr.filter((q) => q.x > P!.x), 0.42);
      const top = l1 + 0.2; b.mat('stone', st.trim); b.wall(P!.x - P!.w / 2 - 0.5, P!.x + P!.w / 2 + 0.5, -2, top, 0.0, [{ ...po[0], y: -2, h: P!.h + 2 }], 0.6);
      b.mat('plaster', st.wall); b.wall(-h, P!.x - P!.w / 2 - 0.5, g1, l1 + 0.2, 0, up.filter((u) => u.lv === 1 && u.op.x < P!.x).map((u) => u.op), 0.3); b.wall(P!.x + P!.w / 2 + 0.5, h, g1, l1 + 0.2, 0, up.filter((u) => u.lv === 1 && u.op.x > P!.x).map((u) => u.op), 0.3); b.wall(-h, h, l1 + 0.2, l3, 0, up.filter((u) => u.lv > 1).map((u) => u.op), 0.3);
    } else { b.mat('stone', st.base).grounded(gy(0), 1.4, 0.72, () => b.wall(-h, h, -2, g1, 0, [...gr, ...groundPortal], 0.42)); b.mat('plaster', st.wall); b.wall(-h, h, g1, l3, 0, up.map((u) => u.op), 0.3); }
    b.mat('plaster', st.wall); b.wall(-h, h, l3, st.cornice, 0, [], 0);
    // shops
    gr.forEach((q, i) => { const door = i % 3 === 1; windowFill(b, q, 0, { depth: 0.42, surround: 0, sill: false, frame: st.shop, cols: door ? 2 : 3, rows: 1, rng, lit: st.inner ? 1 : 0.85 }); b.mat('stone', st.trim); archivolt(b, q, 0, 0.24, 0.1, 12, 0.001); put(sp, 'keymask', m.clone().multiply(placement({ x: q.x, y: q.y + q.h + 0.1, z: 0.05, s: 0.95 })));
      b.mat('wood', st.shop); b.box(q.x - q.w / 2, gy(q.x) - 0.6, -0.42, q.x + q.w / 2, q.y + 0.04, -0.28, 'bn'); });
    // upper windows
    for (const u of up) { const q = u.op;
      if (u.lv === 1) { windowFill(b, q, 0, { surround: 0.17, head: u.i % 2 ? 'cornice' : 'pediment', frame: st.frame, trimMat: 'stone', trim: st.trim, rows: 2, cols: 2, rng, lit: 0.6 });
        if (o.balconies?.(u.i)) { b.mat('stone', st.trim); b.box(q.x - 1.35, g1 + 0.12, 0, q.x + 1.35, g1 + 0.32, 1.0, ''); for (const s of [-1, 1]) { const X = q.x + s * 1.05; b.box(X - 0.13, g1 - 0.62, 0, X + 0.13, g1 - 0.2, 0.36, ''); b.box(X - 0.13, g1 - 0.2, 0, X + 0.13, g1 + 0.12, 0.78, ''); } balusterRow(b, sp, m, q.x - 1.28, q.x + 1.28, g1 + 0.32, 0.88, 0.9); for (const s of [-1, 1]) { b.mat('stone', st.trim); b.box(q.x + s * 1.28 - 0.1, g1 + 0.32, 0, q.x + s * 1.28 + 0.1, g1 + 1.24, 1.0); } } }
      else if (u.lv === 2) { windowFill(b, q, 0, { surround: 0.17, keystone: true, frame: st.frame, trimMat: 'stone', trim: st.trim, rows: 2, cols: 2, rng, lit: 0.55 }); if (!st.inner || u.i % 2 === 0) put(sp, 'festoon', m.clone().multiply(placement({ x: q.x, y: l1 + 0.62, z: 0.02, s: 0.85 }))); }
      else windowFill(b, q, 0, { surround: 0.11, frame: st.frame, trimMat: 'stone', trim: st.trim, rows: 2, cols: 2, rng, lit: 0.5 }); }
    // pilasters over two storeys, strings, cornice
    b.mat('stone', st.trim);
    for (let i = 0; i <= bays; i++) { const x = Math.max(-h + 0.26, Math.min(h - 0.26, -h + i * w)); const tall = inP(x, 0.6) && cut; if (!tall) b.box(x - 0.34, gy(x) - 1, 0, x + 0.34, g1 - 0.45, 0.13); const y0 = tall ? l1 + 0.3 : g1 + 0.1;
      b.box(x - 0.3, y0, 0, x + 0.3, y0 + 0.5, 0.2); b.box(x - 0.23, y0 + 0.5, 0, x + 0.23, l2 - 0.5, 0.13); b.sweep([[0, 0], [0.06, 0.05], [0.05, 0.14], [0.12, 0.3], [0.16, 0.34], [0.16, 0.42], [0, 0.42]], [x + 0.23, 0, x + 0.23, 0.13, x - 0.23, 0.13, x - 0.23, 0], l2 - 0.5); b.box(x - 0.2, l2 + 0.35, 0, x + 0.2, l3 - 0.1, 0.09); }
    const seg = (y: number, prof: [number, number][]) => { if (cut && y < l1) { b.sweep(prof, [P!.x - P!.w / 2 - 0.5, 0, -h, 0], y); b.sweep(prof, [h, 0, P!.x + P!.w / 2 + 0.5, 0], y); } else b.sweep(prof, [h, 0, -h, 0], y); };
    seg(g1 - 0.45, PROFILES.string(0.45, 0.26)); seg(l1 + 0.05, PROFILES.string(0.26, 0.16)); seg(l2 - 0.05, PROFILES.string(0.4, 0.3)); seg(l3, PROFILES.cornice(st.cornice - l3, st.inner ? 0.6 : 0.95));
    for (let x = -h + 0.4; x < h - 0.2; x += 0.62) b.box(x - 0.1, l3 + 0.18, 0, x + 0.1, l3 + 0.48, st.inner ? 0.34 : 0.55, 'n');
    if (P) { const q = { ...po[0] }; archivolt(b, { ...q, y: 0, h: P.h }, 0, 0.55, 0.24, 20, 0.001); for (const s of [-1, 1]) { const x = P.x + s * (P.w / 2 + 0.3); b.box(x - 0.28, -1, 0, x + 0.28, P.h - P.w / 2, 0.24); b.box(x - 0.36, P.h - P.w / 2 - 0.05, 0, x + 0.36, P.h - P.w / 2 + 0.24, 0.34, ''); } put(sp, 'cartouche', m.clone().multiply(placement({ x: P.x, y: P.h + 0.35, z: 0.16, s: 0.95 }))); }
  });
}
