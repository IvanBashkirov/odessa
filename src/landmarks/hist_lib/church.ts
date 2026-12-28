// Parts of the Orthodox churches: crosses, drums with onion or helmet domes, church walls on any outline, column porches.
import type { V2 } from '@/systems/landmarks/kit';
import { edges, type House, type Op } from './lib';
export const WHITE = 0xf4f1e8, TRIM = 0xfdfbf4, SKY = 0x8fb6d6, PALE = 0xdbe7ee, GOLD = 0xe0ac3c, BASE = -2.5;
const W0 = WHITE, P0 = PALE;

/** Orthodox cross on a ball */
export function cross(H: House, y: number, h: number) { const { b, lod } = H; b.mat('gold', GOLD); if (lod) { b.box(-0.09, y, -0.09, 0.09, y + h, 0.09, 'bt'); return; } b.ellipsoid(0, y, 0, h * 0.13, h * 0.13, h * 0.13, 10, 7); const t = h * 0.045; b.box(-t, y, -t, t, y + h, t); b.box(-h * 0.24, y + h * 0.62, -t, h * 0.24, y + h * 0.71, t, ''); if (!lod) { b.box(-h * 0.12, y + h * 0.8, -t, h * 0.12, y + h * 0.87, t, ''); b.bar([-h * 0.14, y + h * 0.42, 0], [h * 0.14, y + h * 0.32, 0], t * 1.8); } }
/** round drum with slim windows under an onion (or a helmet) dome; returns the top */
export function cupola(H: House, x: number, z: number, y: number, r: number, drum: number, o: { n?: number; c?: number; gold?: boolean; onion?: boolean; ry?: number; wall?: number; stars?: boolean } = {}) {
  const { b, lod } = H, WHITE = o.wall ?? W0, n = o.n ?? 8, k = Math.tan(Math.PI / n) * r * 2, segs = lod ? 6 : r > 2.2 ? 28 : 16;
  b.at({ x, y, z, ry: o.ry ?? 0 }, () => {
    const keep = H.lod; if (r < 2.2) H.lod = 1;
    if (lod) { b.mat('plaster', WHITE); b.lathe([[r, -0.6], [r, drum]], 6); } else for (let i = 0; i < n; i++) b.at({ ry: (i * Math.PI * 2) / n }, () => { H.wall(-k / 2, k / 2, -0.6, drum, r, r > 1.2 ? [{ x: 0, y: drum * 0.24, w: k * 0.42, h: drum * 0.56, k: 'round', t: 0.1, tp: 0.06, lit: 0.7, cols: 1, rows: 3 }] : [], { mat: 'plaster', c: WHITE, depth: 0.2 }); if (!lod && r > 1.8) { b.mat('stone', TRIM); b.box(k / 2 - 0.12, 0, r - 0.05, k / 2 + 0.12, drum - 0.2, r + 0.14, ''); } });
    H.lod = keep; if (!lod) { b.mat('stone', TRIM); H.facet([[r, drum - 0.35], [r + 0.12, drum - 0.3], [r + 0.3, drum - 0.05], [r + 0.3, drum + 0.1], [r - 0.05, drum + 0.18]], n); H.facet([[r + 0.14, -0.5], [r + 0.14, 0.12], [r, 0.2]], n); }
    const R = r * 1.02, p: V2[] = o.onion === false ? [[1, 0], [0.985, 0.2], [0.9, 0.46], [0.74, 0.69], [0.5, 0.87], [0.24, 0.97], [0.2, 1.02]] : [[0.88, 0], [1.03, 0.2], [1.12, 0.48], [1.12, 0.74], [1.0, 1.04], [0.78, 1.34], [0.5, 1.62], [0.27, 1.88], [0.13, 2.14], [0.08, 2.4]];
    o.gold ? b.mat('gold', GOLD) : b.mat('tin', o.c ?? SKY); b.lathe((lod ? p.filter((_, i) => i % 3 === 0 || i === p.length - 1) : p).map(([a, c]) => [a * R, drum + 0.12 + c * R] as V2), segs); let top = drum + 0.12 + p[p.length - 1][1] * R;
    if (o.onion === false && lod) top += 0.82 * R; else if (o.onion === false) { b.mat('plaster', WHITE); b.lathe([[0.2 * R, top - 0.1], [0.2 * R, top + 0.32 * R], [0.25 * R, top + 0.35 * R]], lod ? 6 : 12); b.mat('gold', GOLD); b.lathe([[0.22 * R, top + 0.35 * R], [0.27 * R, top + 0.47 * R], [0.2 * R, top + 0.62 * R], [0.05 * R, top + 0.82 * R]], lod ? 6 : 12); top += 0.82 * R; }
    // gold stars on the blue domes
    if (!lod && !o.gold && o.stars !== false && r > 2) { b.mat('gold', GOLD); for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) { const a = ((i + (j % 2) * 0.5) / 9) * Math.PI * 2, f = o.onion === false ? [[0.965, 0.3], [0.84, 0.57], [0.6, 0.81]][j] : [[1.13, 0.5], [1.06, 0.92], [0.82, 1.3]][j], X = Math.sin(a) * f[0] * (R + 0.04), Z = Math.cos(a) * f[0] * (R + 0.04), Y = drum + 0.12 + f[1] * R, s = R * 0.055; b.ellipsoid(X, Y, Z, s, s, s, 4, 3); } }
    cross(H, top + r * 0.06, 0.9 + r * 0.42);
  });
}
/** walls of a church on any outline */
export async function nave(H: House, ring: number[], h: number, o: { gap?: number; door?: (nx: number, nz: number) => boolean; wall?: number; panel?: number; roof?: number; mat?: string; ionic?: boolean }) {
  const { b, lod } = H, WHITE = o.wall ?? W0, PALE = o.panel ?? P0;
  for (const e of edges(ring)) {
    await H.rest(); const n = e.L < (lod ? 5 : 2.2) ? 0 : Math.max(1, Math.round(e.L / ((o.gap ?? 4.3) * (lod ? 2 : 1)))), w = e.L / Math.max(1, n), entry = !!o.door?.(e.nx, e.nz) && e.L > 6, ops: Op[] = [];
    for (let i = 0; i < n; i++) { const x = -e.L / 2 + w * (i + 0.5); if (entry && Math.abs(x) < w * 0.6) continue; ops.push({ x, y: 2.1, w: Math.min(1.5, w * 0.45), h: h * 0.52, k: 'round', t: 0.2, tp: 0.09, key: true, lit: 0.75, cols: 2, rows: 3 }); }
    if (entry) ops.push({ x: 0, y: 0.45, w: 2.0, h: 3.7, k: 'round', f: 'door', frame: 0x5b3a22, t: 0.26, tp: 0.12, key: true });
    b.at({ x: e.x, z: e.z, ry: e.ry }, () => { b.grounded(-0.4, 2, 0.8, () => H.wall(-e.L / 2, e.L / 2, BASE, h, 0, ops, { mat: o.mat ?? 'plaster', c: WHITE, depth: 0.4 })); if (lod || !n) return; b.mat('stone', TRIM); for (let i = 0; i <= n; i++) { const x = Math.max(-e.L / 2 + 0.3, Math.min(e.L / 2 - 0.3, -e.L / 2 + w * i)); if (entry && Math.abs(x) < 1.7) continue; if (o.ionic) { H.col('ionic', x, 0.7, 0, h - 1.4, 0.7, { pilaster: true, depth: 0.16 }); continue; } b.box(x - 0.3, 0.7, 0, x + 0.3, h - 0.7, 0.14, ''); b.box(x - 0.38, h - 1.0, 0, x + 0.38, h - 0.72, 0.22, ''); } if (n > 1) { b.mat('plaster', PALE); for (let i = 0; i < n; i++) { const x = -e.L / 2 + w * (i + 0.5); b.box(x - w * 0.26, h - 1.75, 0, x + w * 0.26, h - 1.2, 0.05, ''); } } });
  }
  await H.rest(); b.mat('granite', 0x9b968c); if (!lod) b.sweep([[0.18, BASE], [0.18, 0.55], [0, 0.75]], ring, 0, { closed: true }); H.cornice(ring, h - 0.65, 0.75, 0.6, { closed: true }); H.tinRoof(ring, h + 0.08, 0.35, 4.4, 1.9, o.roof ?? 0x7f9c93);
}
/** portico of four columns before a wall; local +z outwards */
export function portico(H: House, W: number, h: number, d: number, o: { order?: 'tuscan' | 'ionic'; D?: number; back?: number; panel?: number; roof?: number } = {}) {
  const { b, lod } = H; b.mat('granite', 0xa9a498); for (let i = lod ? 2 : 0; i < 3; i++) b.box(-W / 2 - 0.4 - i * 0.3, BASE, 0, W / 2 + 0.4 + i * 0.3, 0.45 - i * 0.15, d + 0.5 + i * 0.33, 'bn');
  for (let i = 0; i < 4; i++) if (lod) { b.mat('stone', TRIM); b.box(-W / 2 + 0.1 + ((W - 0.8) * i) / 3, 0, d - 0.3, -W / 2 + 0.7 + ((W - 0.8) * i) / 3, h, d + 0.3, 'bt'); } else H.col(o.order ?? 'tuscan', -W / 2 + 0.4 + ((W - 0.8) * i) / 3, 0.45, d, h - 0.45, o.D ?? 0.72, { segs: o.order === 'ionic' ? 16 : 9 }); b.mat('stone', TRIM); b.box(-W / 2 - 0.1, h, -0.1, W / 2 + 0.1, h + 0.7, d + 0.45, ''); H.cornice([W / 2 + 0.1, 0, W / 2 + 0.1, d + 0.45, -W / 2 - 0.1, d + 0.45, -W / 2 - 0.1, 0], h + 0.55, 0.45, 0.4);
  const y = h + 1, rise = W * 0.17, z = d + 0.42; H.wall(0, 0, 0, 0, z, [], { mat: 'plaster', c: o.panel ?? PALE, outer: [[-W / 2, y], [W / 2, y], [0, y + rise]] }); b.mat('stone', TRIM); for (const s of [-1, 1]) b.bar([s * (W / 2 + 0.55), y + 0.05, z + 0.02], [0, y + rise + 0.22, z + 0.02], 0.7, 0.3); const B = -(o.back ?? 5); b.mat('tin', o.roof ?? 0x7f9c93); b.quad([W / 2 + 0.5, y, z], [W / 2 + 0.5, y, B], [0, y + rise + 0.2, B], [0, y + rise + 0.2, z]); b.quad([-W / 2 - 0.5, y, B], [-W / 2 - 0.5, y, z], [0, y + rise + 0.2, z], [0, y + rise + 0.2, B]);
  if (!lod) { b.mat('gold', GOLD); b.at({ y: y + rise * 0.42, z: z + 0.04 }, () => b.lathe([[0.001, 0], [0.42, 0], [0.42, 0.05], [0.001, 0.05]], 16, {})); }
}

/** free-standing gable of any outline (counter-clockwise, seen from +z): front, back and the weathered edge */
export function gable(H: House, ol: V2[], z: number, d: number, o: { mat?: string; c: number; edge: number }) {
  const { b } = H; H.wall(0, 0, 0, 0, z, [], { mat: o.mat ?? 'plaster', c: o.c, outer: ol }); if (H.lod) return;
  b.at({ z: z - d, ry: Math.PI }, () => H.wall(0, 0, 0, 0, 0, [], { mat: o.mat ?? 'plaster', c: o.c, outer: ol.map(([x, y]) => [-x, y] as V2).reverse() })); b.mat('stone', o.edge);
  for (let i = 0; i < ol.length; i++) { const p = ol[i], q = ol[(i + 1) % ol.length]; if (p[1] === q[1] && i === 0) continue; const nx = q[1] - p[1], ny = p[0] - q[0], l = Math.hypot(nx, ny) || 1, e = 0.14, P: V2 = [p[0] + (nx / l) * e, p[1] + (ny / l) * e], Q: V2 = [q[0] + (nx / l) * e, q[1] + (ny / l) * e]; b.quad([P[0], P[1], z + 0.12], [P[0], P[1], z - d], [Q[0], Q[1], z - d], [Q[0], Q[1], z + 0.12]); b.quad([p[0] - (nx / l) * 0.16, p[1] - (ny / l) * 0.16, z + 0.12], [P[0], P[1], z + 0.12], [Q[0], Q[1], z + 0.12], [q[0] - (nx / l) * 0.16, q[1] - (ny / l) * 0.16, z + 0.12]); }
}
