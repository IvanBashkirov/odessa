// Forged ironwork and garden pieces shared by the historic grounds: gate leaves, railings, piers, benches, wells, paving strips.
import type { GameContext, StaticShape, SurfacePatch } from '@/core/api';
import { Frame, Mason, type V2, type V3 } from '@/systems/landmarks/kit';
const INK = 0x24302c;
type P2 = [number, number];
/** flat C-scroll in the plane z: from the big end round to the small eye */
function scroll(b: Mason, x: number, y: number, z: number, r: number, turn: number, dir: 1 | -1, w = 0.026) {
  const n = 11, at = (i: number): V3 => { const t = i / n, a = turn + dir * t * Math.PI * 2.4, q = r * (1 - 0.78 * t); return [x + Math.cos(a) * q, y + Math.sin(a) * q, z]; };
  for (let i = 0; i < n; i++) b.bar(at(i), at(i + 1), w, w * 0.8);
}
const spear = (b: Mason, x: number, y: number, z: number, s = 1) => { b.at({ x, y, z, s }, () => { b.lathe([[0.012, 0], [0.032, 0.05], [0.0, 0.17]], 4); }); };
/** One gate leaf in the plane z = 0, hinge at x = 0, running to x = W; the top rises towards the meeting side by `rise`. */
export function leaf(b: Mason, W: number, H: number, o: { rise?: number; c?: number; gap?: number; solid?: number; scrolls?: boolean } = {}) {
  const s = Math.sign(W), w = Math.abs(W), rise = o.rise ?? 0.5, gap = o.gap ?? 0.135, top = (x: number) => H + rise * Math.sin(((x / w) * Math.PI) / 2) ** 2; b.mat('paint', o.c ?? INK);
  const y1 = 0.12, y2 = H * 0.36, y3 = H * 0.36 + 0.42, V = (x: number, a: number, c: number, t: number) => b.box(x * s - t / 2, a, -t / 2, x * s + t / 2, c, t / 2, 'bt');
  V(0.03, 0, top(0) + 0.12, 0.07); V(w - 0.03, 0.04, top(w) + 0.04, 0.055); for (const y of [y1, y2, y3]) b.bar([0, y, 0], [W, y, 0], 0.05, 0.03);
  const n = Math.max(3, Math.round(w / gap)); for (let i = 1; i < n; i++) { const x = (w * i) / n; V(x, y3, top(x) + 0.05, 0.02); V(x, y1, y2, 0.02); if (i % 2) V(x - w / n / 2, y1, y1 + (y2 - y1) * 0.55, 0.015); spear(b, x * s, top(x) + 0.05, 0); }
  for (let i = 0; i < 8; i++) { const a = (w * i) / 8, c = (w * (i + 1)) / 8; b.bar([a * s, top(a) - 0.12, 0], [c * s, top(c) - 0.12, 0], 0.045, 0.03); }
  if (o.solid) b.box(Math.min(0, W), y1, -0.012, Math.max(0, W), o.solid, 0.012, '');
  if (o.scrolls !== false) { const m = Math.max(2, Math.round(w / 0.46)), q = w / m; for (let i = 0; i < m; i++) { const x = (q * (i + 0.5)) * s; scroll(b, x - q * 0.24, (y2 + y3) / 2, 0.012, 0.165, Math.PI / 2, 1); scroll(b, x + q * 0.24, (y2 + y3) / 2, 0.012, 0.165, Math.PI / 2, -1); } scroll(b, (w * 0.5 - 0.24) * s, H * 0.72, 0.014, 0.25, 0, 1, 0.03); scroll(b, (w * 0.5 + 0.24) * s, H * 0.72, 0.014, 0.25, Math.PI, -1, 0.03); }
}
/** Iron railing between two points on whatever ground `y` gives; heights above it. */
export function railing(b: Mason, a: P2, c: P2, y: (x: number, z: number) => number, o: { from?: number; h?: number; gap?: number; c?: number; scrolls?: boolean } = {}) {
  const L = Math.hypot(c[0] - a[0], c[1] - a[1]), from = o.from ?? 0.1, h = o.h ?? 1.2, n = Math.max(2, Math.round(L / (o.gap ?? 0.15))), p = (t: number, q: number): V3 => { const x = a[0] + (c[0] - a[0]) * t, z = a[1] + (c[1] - a[1]) * t; return [x, y(x, z) + q, z]; };
  b.mat('paint', o.c ?? INK); for (const q of [from + 0.08, h - 0.2]) b.bar(p(0, q), p(1, q), 0.04, 0.025); if (h > 1.4) b.bar(p(0, h - 0.42), p(1, h - 0.42), 0.03, 0.02);
  const ry = Math.atan2(-(c[1] - a[1]), c[0] - a[0]); for (let i = 0; i <= n; i++) { const e = p(i / n, h); b.at({ x: e[0], y: e[1], z: e[2], ry }, () => { b.box(-0.0095, from - h, -0.0095, 0.0095, 0, 0.0095, 'bt'); b.lathe([[0.03, 0.02], [0, 0.14]], 4); }); }
}
/** masonry pier with cap and ball, standing at the origin of the current transform */
export function pier(b: Mason, w: number, h: number, o: { mat?: string; c?: number; trim?: number; ball?: boolean; urn?: boolean; base?: number } = {}) {
  const t = o.trim ?? 0xefe9da, q = w / 2; b.mat(o.mat ?? 'plaster', o.c ?? 0xf1ede2); b.grounded(-0.2, 1.6, 0.74, () => b.box(-q, o.base ?? -0.8, -q, q, h, q, 'b'));
  b.mat('stone', t); b.box(-q - 0.06, o.base ?? -0.8, -q - 0.06, q + 0.06, 0.38, q + 0.06, 'b'); b.box(-q - 0.05, h - 0.42, -q - 0.05, q + 0.05, h - 0.34, q + 0.05, ''); b.box(-q - 0.12, h, -q - 0.12, q + 0.12, h + 0.12, q + 0.12, ''); b.box(-q - 0.03, h + 0.12, -q - 0.03, q + 0.03, h + 0.22, q + 0.03, 'b');
  if (o.urn) b.lathe([[0.09, h + 0.22], [0.14, h + 0.26], [0.06, h + 0.36], [w * 0.36, h + 0.62], [w * 0.4, h + 0.8], [w * 0.3, h + 0.86], [0, h + 1.0]], 12); else if (o.ball !== false) b.ellipsoid(0, h + 0.22 + w * 0.3, 0, w * 0.32, w * 0.32, w * 0.32, 12, 8);
}
/** park bench facing +z; one material pair */
export function seat(b: Mason, L = 1.9, c = 0x5b7a55) {
  b.mat('paint', INK); for (const s of [-1, 1]) { const x = s * (L / 2 - 0.22); b.bar([x, 0, 0.22], [x, 0.42, 0.2], 0.045); b.bar([x, 0, -0.24], [x, 0.42, -0.2], 0.045); b.bar([x, 0.42, -0.2], [x, 0.88, -0.33], 0.04); b.bar([x, 0.4, -0.22], [x, 0.4, 0.24], 0.04); }
  b.mat('paint', c); for (let i = 0; i < 4; i++) b.box(-L / 2, 0.42, -0.18 + i * 0.11, L / 2, 0.45, -0.09 + i * 0.11, ''); for (let i = 0; i < 3; i++) b.at({ y: 0.52 + i * 0.13, z: -0.235 - i * 0.036, rx: -0.27 }, () => b.box(-L / 2, 0, -0.014, L / 2, 0.1, 0.014, ''));
}
/** Paving ribbon along a polyline, following the ground; one walkable patch per stretch. `edge` = kerb stones */
export function strip(ctx: GameContext, b: Mason, f: Frame, pts: V2[], w: number, o: { c?: number; mat?: string; lift?: number; edge?: number } = {}): SurfacePatch[] {
  const lift = o.lift ?? 0.08, Y = (x: number, z: number) => { const p = f.toWorld(x, z); return ctx.terrain.heightAt(p.x, p.z) - f.y + lift; }, h = w / 2, n = pts.length, out: SurfacePatch[] = [];
  const side = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], c = pts[Math.min(n - 1, i + 1)], d = [c[0] - a[0], c[1] - a[1]], L = Math.hypot(d[0], d[1]) || 1; return [-d[1] / L, d[0] / L] as V2; });
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i], c = pts[i + 1], L = Math.hypot(c[0] - a[0], c[1] - a[1]), m = Math.max(1, Math.round(L / 2.5)), E = (t: number, q: number): V2 => { const sx = side[i][0] + (side[i + 1][0] - side[i][0]) * t, sz = side[i][1] + (side[i + 1][1] - side[i][1]) * t; return [a[0] + (c[0] - a[0]) * t + sx * q, a[1] + (c[1] - a[1]) * t + sz * q]; };
    const V = (p: V2, dy = 0): V3 => [p[0], Y(p[0], p[1]) + dy, p[1]], up = (p: V2, q: V2, r: V2, s: V2, dy: number) => { const flip = (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]) > 0; flip ? b.quad(V(s, dy), V(r, dy), V(q, dy), V(p, dy)) : b.quad(V(p, dy), V(q, dy), V(r, dy), V(s, dy)); };
    for (let k = 0; k < m; k++) { const t = k / m, u = (k + 1) / m; b.mat(o.mat ?? 'tiles', o.c ?? 0xb9ae9c); up(E(t, -h), E(u, -h), E(u, h), E(t, h), 0);
      if (o.edge !== undefined) { b.color(o.edge); for (const s of [-1, 1]) { up(E(t, s * (h - 0.02)), E(u, s * (h - 0.02)), E(u, s * (h + 0.13)), E(t, s * (h + 0.13)), 0.05); const q = E(t, s * (h - 0.02)), r = E(u, s * (h - 0.02)); b.quad(V(q, 0.05), V(q, -0.02), V(r, -0.02), V(r, 0.05), 0.85); b.quad(V(r, 0.05), V(r, -0.02), V(q, -0.02), V(q, 0.05), 0.85); const e = E(t, s * (h + 0.13)), g = E(u, s * (h + 0.13)); b.quad(V(e, 0.05), V(e, -0.2), V(g, -0.2), V(g, 0.05), 0.8); b.quad(V(g, 0.05), V(g, -0.2), V(e, -0.2), V(e, 0.05), 0.8); } } }
    out.push(f.surface([...E(0, -h), ...E(1, -h), ...E(1, h), ...E(0, h)], Y, 0.4, 'tiles'));
  }
  return out;
}
/** garden well: stone ring, two posts, a little tin roof, windlass with a bucket */
export function well(b: Mason) {
  b.mat('stone', 0xd9d1bd); b.lathe([[1.0, -0.4], [1.0, 0.1], [0.86, 0.16], [0.84, 0.74], [0.95, 0.78], [0.95, 0.92], [0.62, 0.92], [0.6, 0.2]], 16); b.mat('paint', 0x15191a); b.lathe([[0.6, 0.3], [0.001, 0.3]], 12);
  b.mat('paint', 0x6b4a30); for (const s of [-1, 1]) b.box(s * 0.98 - 0.07, 0.1, -0.07, s * 0.98 + 0.07, 2.25, 0.07, 'b'); b.bar([-1.05, 1.45, 0], [1.05, 1.45, 0], 0.15); b.bar([-1.2, 2.25, 0], [1.2, 2.25, 0], 0.1);
  b.mat('paint', 0x3b4448); b.bar([1.05, 1.45, 0], [1.22, 1.45, 0], 0.04); b.bar([1.22, 1.45, 0], [1.22, 1.12, 0.08], 0.035); b.bar([1.22, 1.12, 0.08], [1.45, 1.12, 0.08], 0.035); b.bar([0.1, 1.4, 0], [0.1, 1.12, 0], 0.014); b.lathe([[0.1, 0.94], [0.13, 1.16], [0.12, 1.16], [0.09, 0.96]], 9, { cx: 0.1 });
  b.mat('tin', 0x7f9c93); for (const s of [-1, 1]) { b.quad([-1.35, 2.2, s * 0.85], [1.35, 2.2, s * 0.85], [1.35, 2.85, 0], [-1.35, 2.85, 0]); b.quad([-1.35, 2.85, 0], [1.35, 2.85, 0], [1.35, 2.2, s * 0.85], [-1.35, 2.2, s * 0.85], 0.7); }
}
/** rose bush: a few leafy lumps and blooms */
export function rose(b: Mason, rng: () => number, x: number, y: number, z: number, c: number, r = 0.34) {
  b.mat('hist_turf', 0x4f7434); b.ellipsoid(x, y + r, z, r, r * 0.95, r, 6, 4); b.mat('paint', c);
  for (let k = 0; k < 6; k++) { const a = rng() * 6.283, e = 0.2 + rng() * 1.1, q = r * 1.02, s = 0.05 + rng() * 0.03; b.ellipsoid(x + Math.cos(a) * Math.cos(e) * q, y + r + Math.sin(e) * q * 0.95, z + Math.sin(a) * Math.cos(e) * q, s, s * 0.8, s, 4, 3); }
}
export const wallShape = (f: Frame, a: P2, c: P2, t: number, y0: number, y1: number): StaticShape => f.segment(a[0], a[1], c[0], c[1], t, y0, y1, 'fence');
