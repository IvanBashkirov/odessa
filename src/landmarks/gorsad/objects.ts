// The small wonders of the City Garden, each built in its own frame (y = 0 on the paving, front = +z).
import { type Mason, type V3, column, entablature, PROFILES } from '@/systems/landmarks/kit';
export const circle = (r: number, n: number, cx = 0, cz = 0) => { const o: number[] = []; for (let i = 0; i < n; i++) { const a = -(i / n) * Math.PI * 2; o.push(cx + Math.cos(a) * r, cz - Math.sin(a) * r); } return o; };
const WHITE = 0xf4f0e6;
export const ROT = { R: 4.55, H: 4.6, F: 0.95, n: 8 };
export const rotundaColumns = () => Array.from({ length: ROT.n }, (_, i) => { const a = ((i + 0.5) / ROT.n) * Math.PI * 2; return { x: Math.sin(a) * ROT.R, z: Math.cos(a) * ROT.R, a }; });
/** bandstand without its columns */
export function rotunda(b: Mason, low = false) {
  const { R, H, F } = ROT, n = low ? 20 : 48, ring = circle(R, n), top = F + H;
  b.mat('granite', 0xa79f94); b.grounded(0, 0.7, 0.72, () => b.lathe([[5.25, -0.8], [5.25, 0.12], [5.12, 0.16], [5.12, F - 0.14], [5.24, F - 0.1], [5.24, F], [0, F]], n));
  if (!low) { b.mat('tiles', 0xcabfae); b.cap([circle(4.0, 40)], F + 0.008, 1); b.color(0x9c5f50); b.lathe([[4.3, F + 0.01], [4.0, F + 0.01]], 40); b.lathe([[1.3, F + 0.014], [1.0, F + 0.014]], 28); }
  // steps to the south
  b.mat('granite', 0xb4ada2); for (let i = 0; i < 5; i++) b.box(-1.5, -0.6, 4.7, 1.5, F - (i + 1) * (F / 6), 5.35 + i * 0.34); for (const s of [-1, 1]) b.block(s * 1.7, -0.6, 5.95, 0.4, 0.6 + 0.62, 2.0, 0.04);
  b.mat('stone', WHITE);
  if (low) { b.sweep([[0.25, 0], [0.25, 0.9], [-0.35, 0.9], [-0.35, 0], [0.25, 0]], ring, top, { closed: true }); }
  else { entablature(b, ring, top, { h: 0.95, proj: 0.42, closed: true, dentils: true }); b.sweep([[-0.62, 0.02], [-0.62, 0.55], [-0.9, 0.6]], ring, top, { closed: true, flip: true }); b.sweep([[0.3, 0], [-0.62, 0]].reverse() as [number, number][], ring, top, { closed: true }); }
  const y = top + 0.93; b.mat('stone', WHITE); b.lathe([[4.75, y - 0.02], [4.45, y + 0.02], [4.4, y + 0.38], [4.5, y + 0.42], [4.5, y + 0.5], [4.2, y + 0.52]], n);
  // ribbed dome of pale painted tin, lantern ball
  const dome = (k: number): [number, number][] => Array.from({ length: k + 1 }, (_, i) => { const t = (i / k) * Math.PI * 0.485; return [4.3 * Math.cos(t), y + 0.48 + 2.5 * Math.sin(t)]; });
  b.mat('tin', 0x9fb3a8); b.lathe([...dome(low ? 5 : 12), [0.35, y + 3.02]], n);
  if (!low) { b.mat('stone', 0xe9ecdf); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; b.tube(dome(9).map(([r, h]) => [Math.sin(a) * (r + 0.02), h + 0.02, Math.cos(a) * (r + 0.02)] as V3), 0.045, 5, false); }
    b.mat('plaster', 0xdfe8ea); b.lathe([...dome(9)].reverse().map(([r, h]) => [Math.max(0.02, r - 0.28), h - 0.35] as [number, number]), 40); }
  b.mat('gold', 0xd8a94a); b.lathe([[0.35, y + 2.95], [0.42, y + 3.05], [0.2, y + 3.18], [0.12, y + 3.4], [0.27, y + 3.62], [0.27, y + 3.74], [0.08, y + 3.95], [0.03, y + 4.5], [0, y + 4.52]], low ? 8 : 16);
  if (low) { b.mat('stone', WHITE); for (const c of rotundaColumns()) b.lathe([[0.3, F], [0.25, top]], 6, { cx: c.x, cz: c.z }); return; }
  // iron railing between the columns, open at the steps
  b.mat('iron', 0x22302b); const C = rotundaColumns();
  for (let i = 0; i < ROT.n; i++) { const p = C[i], q = C[(i + 1) % ROT.n]; if (i === ROT.n - 1) continue; const L = Math.hypot(q.x - p.x, q.z - p.z), at = (t: number, h: number): V3 => [p.x + (q.x - p.x) * t, F + h, p.z + (q.z - p.z) * t]; b.bar(at(0.08, 0.9), at(0.92, 0.9), 0.05, 0.035); b.bar(at(0.08, 0.12), at(0.92, 0.12), 0.03); const m = Math.round(L / 0.17); for (let k = 1; k < m; k++) { const t = 0.08 + (0.84 * k) / m; b.bar(at(t, 0.12), at(t, 0.9), 0.016); } }
}
export const rotundaColumn = (b: Mason) => { b.mat('stone', WHITE); column(b, 'tuscan', { H: ROT.H, D: 0.56, segs: 20 }); };

/** the Hambs chair, bronze, a little over life size; seat top at 0.56 */
export function chair(b: Mason) {
  b.mat('bronze', 0x6b5636); const W = 0.27, D = 0.26, st = 0.5;
  for (const s of [-1, 1]) { b.tube([[s * W, st, D], [s * (W + 0.035), st - 0.1, D + 0.035], [s * (W + 0.015), st - 0.27, D + 0.01], [s * (W - 0.015), 0.1, D + 0.005], [s * (W + 0.01), 0.03, D + 0.04]], [0.04, 0.042, 0.027, 0.018, 0.026], 8); b.tube([[s * (W - 0.03), st, -D], [s * (W - 0.03), 0.28, -D - 0.02], [s * (W - 0.02), 0.02, -D - 0.1]], [0.034, 0.024, 0.024], 8);
    b.tube([[s * (W - 0.03), st - 0.02, -D], [s * (W - 0.02), 0.78, -D - 0.045], [s * (W - 0.015), 1.0, -D - 0.09], [s * (W - 0.08), 1.16, -D - 0.12], [0, 1.24, -D - 0.13]], [0.032, 0.026, 0.027, 0.03, 0.036], 8); }
  b.block(0, st - 0.07, 0, W * 2 + 0.06, 0.075, D * 2 + 0.06, 0.02, true); b.tube([[-W + 0.04, 0.7, -D - 0.03], [0, 0.67, -D - 0.03], [W - 0.04, 0.7, -D - 0.03]], 0.02, 7);
  b.color(0x7d6438); b.ellipsoid(0, st + 0.005, 0.01, W + 0.015, 0.085, D + 0.015, 20, 8);
  b.at({ y: 0.94, z: -D - 0.075, rx: -0.21 }, () => { b.ellipsoid(0, 0, 0, W - 0.055, 0.2, 0.04, 18, 8); });
  b.color(0x6b5636); b.ellipsoid(0, 1.27, -D - 0.13, 0.05, 0.035, 0.03, 10, 6); for (const s of [-1, 1]) b.ellipsoid(s * 0.07, 1.245, -D - 0.13, 0.045, 0.022, 0.024, 8, 5);
}
/** cast bronze bench, 1.9 m, seat 0.46 */
export function bronzeBench(b: Mason, col: number) {
  b.mat('bronze', col);
  for (const s of [-1, 1]) { const x = s * 0.88; b.tube([[x, 0, 0.3], [x, 0.22, 0.22], [x, 0.44, 0.27]], 0.026, 6); b.tube([[x, 0, -0.32], [x, 0.24, -0.22], [x, 0.46, -0.21], [x, 0.9, -0.33]], 0.026, 6); b.tube([[x, 0.44, 0.27], [x, 0.44, -0.21]], 0.022, 6); b.tube([[x, 0.68, -0.27], [x, 0.7, 0.05], [x, 0.66, 0.22], [x, 0.56, 0.27], [x, 0.44, 0.27]], 0.022, 6); }
  for (let i = 0; i < 6; i++) b.block(0, 0.43, 0.24 - i * 0.088, 1.84, 0.032, 0.066, 0.008, true); for (let i = 0; i < 4; i++) b.at({ y: 0.55 + i * 0.09, z: -0.235 - i * 0.025, rx: -0.27 }, () => { b.block(0, 0, 0, 1.84, 0.066, 0.026, 0.006, true); });
}
/** paper aeroplane, nose toward +z */
export function plane(b: Mason) { b.mat('bronze', 0x9a8a62); const t = 0.006; for (const s of [-1, 1]) { const A: V3 = [0, 0, 0.22], B: V3 = [0, 0, -0.14], C: V3 = [s * 0.13, 0.035, -0.14], K: V3 = [0, -0.06, -0.12]; for (const [p, q, r] of [[A, B, C], [A, K, B]] as V3[][]) { b.quad(p, q, r, r); b.quad([p[0], p[1] - t, p[2]], [r[0], r[1] - t, r[2]], [q[0], q[1] - t, q[2]], [q[0], q[1] - t, q[2]]); } } }
/** yellow kvass barrel on its trailer, tap side = +z. Length along x */
export function kvass(b: Mason) {
  b.mat('paint', 0xe0b02c); b.at({ y: 1.18, rz: Math.PI / 2 }, () => { b.lathe([[0, -1.3], [0.35, -1.28], [0.56, -1.17], [0.6, -1.02], [0.6, 1.02], [0.56, 1.17], [0.35, 1.28], [0, 1.3]], 28); });
  b.color(0xb8322a); for (const x of [-0.8, 0.8]) b.at({ x, y: 1.18, rz: Math.PI / 2 }, () => { b.lathe([[0.6, -0.04], [0.612, -0.03], [0.612, 0.03], [0.6, 0.04]], 28); });
  b.mat('iron', 0x3a3f45); b.box(-1.2, 0.5, -0.4, 1.2, 0.6, 0.4, ''); b.bar([1.2, 0.55, 0], [2.0, 0.42, 0], 0.08); b.bar([1.8, 0.0, 0], [1.8, 0.46, 0], 0.06); b.lathe([[0.3, 1.72], [0.3, 1.86], [0.05, 1.92], [0, 1.92]], 16);
  for (const s of [-1, 1]) b.at({ x: -0.15, y: 0.33, z: s * 0.5, rx: Math.PI / 2 }, () => { b.mat('iron', 0x1d1f21); b.lathe([[0.2, -0.09], [0.32, -0.09], [0.335, 0], [0.32, 0.09], [0.2, 0.09]], 20); b.mat('paint', 0xe9e2d0); b.lathe([[0.2, 0.07], [0.06, 0.1], [0, 0.1]], 14); b.lathe([[0, -0.1], [0.06, -0.1], [0.2, -0.07]], 14); });
  b.mat('steel', 0xc9ccce); b.box(0.35, 0.62, 0.55, 1.15, 0.66, 0.9, ''); b.tube([[0.75, 0.95, 0.58], [0.75, 0.95, 0.72], [0.75, 0.86, 0.74]], 0.022, 6); for (let i = 0; i < 4; i++) b.lathe([[0.035, 0.66], [0.045, 0.78], [0.04, 0.78], [0.03, 0.68], [0, 0.68]], 8, { cx: 0.42 + i * 0.1, cz: 0.8 });
}
/** painted street piano, keys toward −z (the player looks at the street over the lid) */
export function piano(b: Mason) {
  b.mat('wood', 0x2f7f8a); b.block(0, 0.08, 0.1, 1.46, 1.16, 0.34, 0.02); b.block(0, 1.24, 0.08, 1.54, 0.04, 0.44, 0.01, true); b.block(0, 0.6, -0.2, 1.46, 0.1, 0.32, 0.01, true); for (const s of [-1, 1]) { b.box(s * 0.7 - 0.035, 0, -0.35, s * 0.7 + 0.035, 0.6, -0.27, ''); b.box(s * 0.73 - 0.03, 0.6, -0.36, s * 0.73 + 0.03, 0.86, -0.06, ''); }
  b.mat('paint', 0xf3eee2); b.box(-0.62, 0.7, -0.34, 0.62, 0.722, -0.19, ''); b.color(0x1d1f21); for (let i = 0; i < 25; i++) if (![2, 6].includes(i % 7)) b.box(-0.6 + i * 0.049, 0.722, -0.27, -0.576 + i * 0.049, 0.735, -0.19, '');
  const pal = [0xe2b93b, 0xb8322a, 0xf3eee2, 0x7a3fa0, 0xe88a4a]; for (let i = 0; i < 9; i++) { b.color(pal[i % 5]); const x = -0.56 + i * 0.14, y = 0.42 + 0.3 * Math.abs(Math.sin(i * 1.7)); for (let p = 0; p < 5; p++) { const a = p * 1.257; b.at({ x: x + Math.cos(a) * 0.045, y: y + Math.sin(a) * 0.045, z: 0.272 }, () => { b.box(-0.022, -0.022, 0, 0.022, 0.022, 0.004, 'n'); }); } }
  b.mat('wood', 0x7a4a2c); b.block(0, 0.44, -0.75, 0.6, 0.06, 0.32, 0.02, true); for (const x of [-0.25, 0.25]) for (const z of [-0.87, -0.63]) b.box(x - 0.02, 0, z - 0.02, x + 0.02, 0.44, z + 0.02);
}
/** folding easel with a board 0.86 × 0.66 at y 0.72…1.38 leaning back; front +z */
export function easel(b: Mason) {
  b.mat('wood', 0x9b7348); for (const s of [-1, 1]) b.bar([s * 0.34, 0, 0.18], [s * 0.05, 1.72, -0.08], 0.035); b.bar([0, 1.6, -0.08], [0, 0, -0.5], 0.03); b.bar([-0.36, 0.7, 0.12], [0.36, 0.7, 0.12], 0.05, 0.03);
  b.at({ y: 0.73, z: 0.12, rx: -0.15 }, () => { b.color(0xc49a55); b.box(-0.46, 0, -0.02, 0.46, 0.06, 0.03, ''); b.box(-0.46, 0.64, -0.02, 0.46, 0.7, 0.03, ''); b.box(-0.46, 0.06, -0.02, -0.4, 0.64, 0.03, ''); b.box(0.4, 0.06, -0.02, 0.46, 0.64, 0.03, ''); b.color(0xb9a98c); b.box(-0.4, 0.06, -0.02, 0.4, 0.64, -0.01, 's'); });
}
/** post clock, two dials at y = 3.1, r = 0.42 */
export function clockPost(b: Mason) {
  b.mat('granite', 0x8f8a83); b.block(0, -0.3, 0, 1.0, 0.65, 1.0, 0.04); b.mat('iron', 0x22302b); b.lathe([[0.3, 0.35], [0.3, 0.45], [0.22, 0.52], [0.2, 0.9], [0.12, 1.02], [0.14, 1.08], [0.075, 1.2], [0.06, 2.4], [0.11, 2.45], [0.11, 2.52], [0.06, 2.6]], 14); b.at({ y: 3.1, rx: Math.PI / 2 }, () => { b.lathe([[0.48, -0.14], [0.52, -0.1], [0.52, 0.1], [0.48, 0.14]], 32); });
  b.lathe([[0.12, 3.6], [0.2, 3.66], [0.06, 3.76], [0.03, 3.98], [0, 4.0]], 10); for (const s of [-1, 1]) b.tube([[s * 0.06, 2.5, 0], [s * 0.3, 2.42, 0], [s * 0.42, 2.58, 0], [s * 0.32, 2.7, 0]], 0.02, 5);
}
void PROFILES;
