// A rich corner house of the 1880s-90s on any OSM outline: shop floor, piano nobile, two more storeys, bracketed cornice, corner tower. Used by the Russov and Libman houses.
import { alongPath, type V2 } from '@/systems/landmarks/kit';
import { edges, outward, type Edge, type House, type Op } from './lib';

export interface Tenement {
  ring: number[]; holes: number[][]; fl: number[]; base: number; gap: number; wall: number; ground: number; trim: number; yard: number; roof: number;
  street: (e: Edge) => boolean;
  /** true where something else stands in front of the wall (tower, bay, door) */
  skip: (x: number, z: number) => boolean;
  /** openings of storey f, bay i */
  op: (f: number, x: number, y: number, i: number, n: number) => Op[];
  pilasters?: { order: 'ionic' | 'corinthian' | 'tuscan'; D: number; every: number }; balcony?: (f: number, i: number, n: number) => boolean; garland?: (f: number, i: number) => boolean;
  brackets?: number; dentils?: number; parapet?: number;
}
export const heights = (t: Tenement) => { const y = [0]; for (const h of t.fl) y.push(y[y.length - 1] + h); return y; };
export async function tenement(H: House, t: Tenement) {
  const { b, lod } = H, ring = outward([...t.ring]), Y = heights(t), TOP = Y[Y.length - 1]; H.trim = t.trim;
  for (const e of edges(ring)) {
    await H.rest(); const st = t.street(e), h = e.L / 2, n = Math.max(1, Math.round(e.L / (st ? t.gap : 4.2))), w = e.L / n, W = (x: number): V2 => [e.x + x * Math.cos(e.ry), e.z - x * Math.sin(e.ry)], off = (x: number) => { const p = W(x); return t.skip(p[0], p[1]); };
    b.at({ x: e.x, z: e.z, ry: e.ry }, () => {
      for (let f = 0; f < t.fl.length; f++) { const ops: Op[] = []; if (st) { if (w > 1.9) for (let i = 0; i < n; i++) { const x = -h + w * (i + 0.5); if (!off(x)) ops.push(...t.op(f, x, Y[f], i, n)); } } else if (!lod && f >= 2 && e.L > 4) for (let i = 0; i < n; i += 2) ops.push({ x: -h + w * (i + 0.5), y: Y[f] + 1, w: 1.1, h: 1.9, t: 0 }); H.wall(-h, h, f ? Y[f] : t.base, Y[f + 1], 0, ops, { mat: !st ? 'hist_worn' : f ? 'plaster' : 'rustic', c: !st ? t.yard : f ? t.wall : t.ground, depth: 0.32 }); }
      if (!st || lod) return;
      for (let i = 0; i <= n; i++) { const x = Math.max(-h + 0.32, Math.min(h - 0.32, -h + w * i)); if (off(x)) continue; if (t.pilasters && i % t.pilasters.every === 0) { H.col(t.pilasters.order, x, Y[1] + 0.35, 0, Y[3] - Y[1] - 0.5, t.pilasters.D, { pilaster: true, depth: 0.16 }); b.mat('stone', t.trim); b.box(x - 0.28, Y[3] + 0.2, 0, x + 0.28, TOP - 0.6, 0.1, 'bt'); } }
      for (let i = 0; i < n; i++) { const x = -h + w * (i + 0.5); if (off(x) || w < 1.9) continue; for (let f = 1; f < t.fl.length; f++) { if (t.balcony?.(f, i, n)) H.balcony(x, Y[f] + 0.5, 0, Math.min(2.3, w * 0.75)); if (t.garland?.(f, i)) { b.mat('stone', t.trim); const y = Y[f + 1] - 0.62; for (let k = 0; k < 5; k++) { const q = (k - 2) / 2; b.ellipsoid(x + q * 0.55, y - 0.16 * (1 - q * q), 0.03, 0.16, 0.1, 0.07, 5, 3); } for (const s of [-1, 1]) b.ellipsoid(x + s * 0.62, y - 0.22, 0.02, 0.07, 0.2, 0.06, 5, 3); } } }
    });
  }
  for (const hole of t.holes) for (const e of edges(outward([...hole]))) { await H.rest(); b.at({ x: e.x, z: e.z, ry: e.ry + Math.PI }, () => H.wall(-e.L / 2, e.L / 2, t.base, TOP, 0, lod || e.L < 4 ? [] : [Y[2] + 1, Y[3] + 1].map((y): Op => ({ x: 0, y, w: 1.1, h: 1.9, t: 0 })), { mat: 'hist_worn', c: t.yard, depth: 0.2 })); }
  // horizontal mouldings only along the streets
  for (const e of edges(ring)) { if (!t.street(e)) continue; await H.rest(); const p = [e.a[0], e.a[1], e.b[0], e.b[1]]; b.mat('granite', 0x86827b); b.sweep([[0.12, t.base], [0.12, 0.6], [0, 0.78]], p, 0); H.string(p, Y[1] - 0.2, 0.42, 0.28); H.string(p, Y[3] - 0.12, 0.32, 0.18); H.cornice(p, TOP - 0.4, 0.95, 0.8, { brackets: lod ? undefined : t.brackets, dentils: lod ? undefined : t.dentils }); if (t.parapet && !lod) { b.mat('stone', t.trim); b.sweep([[-0.1, 0], [-0.1, t.parapet], [-0.02, t.parapet], [-0.02, t.parapet + 0.14], [-0.4, t.parapet + 0.14], [-0.4, 0]], p, TOP + 0.55); alongPath(p, 3.4, false, false, (x, z, ry) => b.at({ x, y: TOP + 0.55, z, ry }, () => { b.box(-0.26, 0, -0.5, 0.26, t.parapet! + 0.3, 0.02, 'b'); b.lathe([[0.08, t.parapet! + 0.3], [0.06, t.parapet! + 0.4], [0.2, t.parapet! + 0.65], [0.16, t.parapet! + 0.8], [0, t.parapet! + 0.98]], 7, { cz: -0.24 }); })); } }
  await H.rest(); b.mat('tin', t.roof); b.cap([ring, ...t.holes], TOP + 0.52); if (!lod) b.sweep([[-0.7, 0], [-3.8, 1.7], [-7.0, 0.3]], ring, TOP + 0.52, { closed: true });
}

export interface Tower { x: number; z: number; ry: number; R: number; n: number; extra: number; dome: V2[]; domeC: number; segs?: number; out: (i: number) => boolean; op: (f: number, y: number, k: number, i: number) => Op[]; lantern?: number }
/** faceted corner tower; storeys as in the house, then `extra` metres, then the dome */
export function tower(H: House, t: Tenement, o: Tower) {
  const { b, lod } = H, Y = heights(t), TOP = Y[Y.length - 1], k = Math.tan(Math.PI / o.n) * o.R * 2, T2 = TOP + o.extra;
  b.at({ x: o.x, z: o.z, ry: o.ry }, () => {
    for (let i = 0; i < o.n; i++) b.at({ ry: (i * Math.PI * 2) / o.n }, () => { for (let f = 0; f < t.fl.length; f++) H.wall(-k / 2, k / 2, f ? Y[f] : t.base, Y[f + 1], o.R, o.out(i) ? o.op(f, Y[f], k, i) : [], { mat: f ? 'plaster' : 'rustic', c: f ? t.wall : t.ground, depth: 0.3 }); H.wall(-k / 2, k / 2, TOP, T2, o.R, o.out(i) ? o.op(t.fl.length, TOP, k, i) : [], { mat: 'plaster', c: t.wall, depth: 0.25 }); if (!lod && o.out(i)) { b.mat('stone', t.trim); b.box(k / 2 - 0.14, Y[1] + 0.35, o.R - 0.12, k / 2 + 0.14, Y[3] - 0.2, o.R + 0.12, ''); b.box(k / 2 - 0.14, TOP + 0.6, o.R - 0.12, k / 2 + 0.14, T2 - 0.3, o.R + 0.12, ''); } });
    b.mat('stone', t.trim); for (const [y, h, p] of [[Y[1] - 0.2, 0.42, 0.28], [Y[3] - 0.12, 0.32, 0.18], [TOP - 0.4, 0.95, 0.8], [T2 - 0.35, 0.7, 0.55]]) H.facet([[o.R, y], [o.R + p * 0.4, y + h * 0.35], [o.R + p, y + h * 0.7], [o.R + p, y + h], [o.R - 0.1, y + h + 0.08]], o.n); b.mat('granite', 0x86827b); H.facet([[o.R + 0.12, t.base], [o.R + 0.12, 0.6], [o.R, 0.78]], o.n);
    b.mat('tin', o.domeC); H.facet(o.dome.map(([r, y]) => [r, T2 + 0.35 + y] as V2), lod ? o.n : o.segs ?? o.n);
  });
}
