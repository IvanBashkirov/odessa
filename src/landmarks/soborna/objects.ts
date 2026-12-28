// Furniture of Soborna Square, each in its own frame (front = +z).
import { type Mason, type V3, type V2, PROFILES, sculpt, S } from '@/systems/landmarks/kit';
import { vorontsov } from '../centre_lib/figures';
import type { Rng } from '@/shared/rng';
const sq = (h: number) => [h, h, -h, h, -h, -h, h, -h];
export const V = { top: 5.05, s: 1.72 };
/** diorite pedestal on three steps, reliefs of the Danube crossing, Varna and Craonne on three faces, bronze above */
export function monument(b: Mason, low = false) {
  b.mat('granite', 0x9a948c); for (let i = 0; i < 3; i++) b.block(0, -0.5, 0, 6.4 - i * 0.9, 0.7 + i * 0.2, 6.4 - i * 0.9, 0.03);
  b.mat('polished', 0x4b4f50); b.block(0, 0.6, 0, 3.3, 0.55, 3.3, 0.05); b.prism(sq(1.25), 1.1, 4.3);
  if (low) { b.prism(sq(1.5), 4.3, V.top); b.mat('bronze', 0x4e4a35); b.lathe([[0.7, V.top], [0.55, V.top + 1.4], [0.42, V.top + 2.6], [0.2, V.top + 2.8], [0.2, V.top + 3.2], [0, V.top + 3.3]], 7); return; }
  b.sweep(PROFILES.base(0.4, 0.28), sq(1.25), 1.14, { closed: true }); b.sweep(PROFILES.cornice(0.5, 0.34), sq(1.25), 4.05, { closed: true }); b.block(0, 4.5, 0, 2.3, V.top - 4.5, 2.3, 0.04);
  for (let k = 1; k < 4; k++) b.at({ ry: (k * Math.PI) / 2 }, () => { b.mat('bronze', 0x57503a); b.box(-0.98, 1.75, 1.25, 0.98, 3.65, 1.29, ''); const f = S.union(0.03, S.box([0, 0, 0], [0.92, 0.88, 0.02], 0.01), ...Array.from({ length: 9 }, (_, i) => { const x = -0.76 + i * 0.19, h = 0.12 * Math.sin(i * 2.1 + k), a = Math.sin(i * 1.7 + k * 2) * 0.12; return S.union(0.02, S.ellipsoid([x, 0.28 + h, 0.045], [0.052, 0.068, 0.045]), S.limb([x, 0.17 + h, 0.03], [x + a * 0.3, -0.22 + h, 0.03], 0.085, 0.07), S.limb([x + a * 0.3, -0.2 + h, 0.03], [x + a, -0.66, 0.03], 0.05, 0.035), S.limb([x, 0.12 + h, 0.05], [x + 0.13, 0.05 + a + h, 0.07], 0.032, 0.024)); }), S.limb([-0.7, 0.25, 0.04], [-0.4, 0.8, 0.03], 0.014), S.limb([0.35, 0.2, 0.04], [0.75, 0.76, 0.03], 0.014)); b.at({ y: 2.7, z: 1.29 }, () => { sculpt(b, f, { min: [-0.96, -0.92, -0.005], max: [0.96, 0.92, 0.14] }, 0.03); }); });
  b.mat('bronze', 0x77704f); const g = vorontsov(); b.at({ y: V.top, s: V.s }, () => { sculpt(b, g.f, g.bounds, 0.022); }); b.block(0, V.top - 0.02, 0, 1.6, 0.08, 1.6, 0.01);
}
/** chain fence post */
export const post = (b: Mason) => { b.mat('iron', 0x24302c); b.lathe([[0.16, -0.2], [0.16, 0.08], [0.08, 0.14], [0.06, 0.6], [0.09, 0.66], [0.1, 0.72], [0, 0.84]], 12); };
/** octagonal granite basin, r 3.8, with a two-tier cast-iron bowl */
export function fountain(b: Mason, R: number) {
  const oct = (r: number) => { const o: number[] = []; for (let i = 0; i < 8; i++) { const a = -((i + 0.5) / 8) * Math.PI * 2; o.push(Math.cos(a) * r, -Math.sin(a) * r); } return o; };
  b.mat('granite', 0x9c948a); b.sweep([[0.35, -0.6], [0.35, 0.16], [0.16, 0.24], [0.16, 0.46], [0.26, 0.5], [0.26, 0.62], [-0.16, 0.62], [-0.16, 0.02]], oct(R), 0, { closed: true }); b.cap([oct(R)], 0.03);
  b.lathe([[0.95, 0], [0.95, 0.3], [0.7, 0.42], [0.42, 0.55], [0.34, 1.0], [0.44, 1.12], [0.3, 1.24]], 20);
  b.mat('iron', 0x4a5650); b.lathe([[0.28, 1.2], [0.6, 1.34], [1.25, 1.58], [1.42, 1.72], [1.42, 1.78], [1.3, 1.76], [0.5, 1.56], [0.2, 1.55], [0.16, 2.0], [0.24, 2.2], [0.14, 2.34], [0.36, 2.46], [0.66, 2.62], [0.7, 2.7], [0.6, 2.69], [0.12, 2.58], [0.07, 2.9], [0.12, 3.0], [0, 3.05]], 28);
}
/** flower stall: green steel frame, striped awning, three stepped shelves; counter toward +z. 2.6 m wide */
export function stall(b: Mason) {
  b.mat('iron', 0x2f5a49); for (const s of [-1, 1]) { b.bar([s * 1.3, 0, -0.55], [s * 1.3, 2.55, -0.55], 0.05); b.bar([s * 1.3, 0, 0.5], [s * 1.3, 2.2, 0.5], 0.05); b.bar([s * 1.3, 2.55, -0.55], [s * 1.3, 2.05, 1.15], 0.04); }
  b.bar([-1.3, 2.55, -0.55], [1.3, 2.55, -0.55], 0.05); b.bar([-1.3, 2.05, 1.15], [1.3, 2.05, 1.15], 0.04);
  b.mat('wood', 0x8c6f4c); for (let k = 0; k < 3; k++) { const y = 0.24 + (2 - k) * 0.26, z = -0.32 + k * 0.36; b.box(-1.28, y - 0.035, z - 0.17, 0.55, y, z + 0.17, ''); b.box(-1.28, 0, z + 0.13, 0.55, y - 0.035, z + 0.15, 'tb'); } for (const x of [-1.26, 0.53]) for (let k = 0; k < 3; k++) b.box(x - 0.02, 0, -0.45 + k * 0.36, x + 0.02, 0.2 + (2 - k) * 0.26, -0.15 + k * 0.36, '');
}
/** awning alone, tinted per stall by the caller's colours */
export function awning(b: Mason, c0: number, c1: number) { b.mat('paint'); const n = 12, P = (u: number, t: number): V3 => [-1.42 + 2.84 * u, 2.62 - 0.6 * t - 0.05 * Math.sin(t * Math.PI), -0.62 + 1.87 * t]; for (let i = 0; i < n; i++) { b.color(i % 2 ? c0 : c1); for (let k = 0; k < 3; k++) { const a = P(i / n, k / 3), d = P((i + 1) / n, k / 3), e = P((i + 1) / n, (k + 1) / 3), f = P(i / n, (k + 1) / 3); b.quad(f, e, d, a); b.quad(a, d, e, f, 0.7); } const f = P(i / n, 1), e = P((i + 1) / n, 1), dn = (p: V3, h: number): V3 => [p[0], p[1] - h, p[2] + 0.015], m: V3 = [(f[0] + e[0]) / 2, f[1] - 0.24, f[2] + 0.015]; b.quad(dn(f, 0.17), dn(e, 0.17), e, f); b.quad(m, m, dn(e, 0.17), dn(f, 0.17)); b.quad(f, e, dn(e, 0.17), dn(f, 0.17), 0.7); } }
/** zinc bucket with a bunch; heads are white so that the instance colour can dye them */
export const bucket = (b: Mason) => { b.mat('steel', 0xb9bfc0); b.lathe([[0.1, 0], [0.135, 0.27], [0.145, 0.28], [0.125, 0.27], [0.12, 0.2], [0, 0.2]], 8); b.mat('paint', 0x3f6f38); for (let i = 0; i < 5; i++) { const a = i * 2.4, r = 0.035 + (i % 3) * 0.03; b.bar([Math.cos(a) * r * 0.6, 0.18, Math.sin(a) * r * 0.6], [Math.cos(a) * r * 2.6, 0.46, Math.sin(a) * r * 2.6], 0.012); } for (let i = 0; i < 7; i++) { const a = i * 0.9; b.quad([Math.cos(a) * 0.09, 0.27, Math.sin(a) * 0.09], [Math.cos(a) * 0.24, 0.38, Math.sin(a) * 0.24], [Math.cos(a + 0.4) * 0.22, 0.46, Math.sin(a + 0.4) * 0.22], [Math.cos(a + 0.2) * 0.1, 0.4, Math.sin(a + 0.2) * 0.1]); b.quad([Math.cos(a + 0.2) * 0.1, 0.4, Math.sin(a + 0.2) * 0.1], [Math.cos(a + 0.4) * 0.22, 0.46, Math.sin(a + 0.4) * 0.22], [Math.cos(a) * 0.24, 0.38, Math.sin(a) * 0.24], [Math.cos(a) * 0.09, 0.27, Math.sin(a) * 0.09]); } };
export const blooms = (b: Mason) => { b.mat('paint', 0xffffff); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.058 * Math.sqrt(i) + 0.01; const x = Math.cos(a) * r, z = Math.sin(a) * r, y = 0.52 - r * 0.45 + (i % 2) * 0.015; b.color(0xffffff, 0.85 + (i % 3) * 0.075); b.ellipsoid(x, y, z, 0.05, 0.04, 0.05, 6, 3); } };
export const BLOOM = [0xb51f3a, 0xe05a86, 0xf3c23c, 0xf6f1e4, 0xd84a2e, 0x8c5bb0, 0xf09a5a, 0xf6b9c9, 0x5d7fc4, 0xffffff];
/** stone chess table with an inlaid board and two drum seats (at z = ±0.78) */
export function chess(b: Mason) {
  b.mat('concrete', 0xb5aea2); b.lathe([[0.3, -0.2], [0.3, 0.06], [0.16, 0.14], [0.15, 0.62], [0.26, 0.7]], 14); b.mat('polished', 0x8d867c); b.block(0, 0.69, 0, 0.86, 0.07, 0.86, 0.015, true);
  b.mat('marble'); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { b.color((i + j) % 2 ? 0x3a3430 : 0xefe6d2); const x = -0.24 + i * 0.06, z = -0.24 + j * 0.06; b.quad([x, 0.763, z + 0.06], [x + 0.06, 0.763, z + 0.06], [x + 0.06, 0.763, z], [x, 0.763, z]); }
  b.mat('concrete', 0xaba397); for (const s of [-1, 1]) b.lathe([[0.2, -0.2], [0.17, 0.2], [0.21, 0.4], [0.22, 0.45], [0, 0.455]], 14, { cz: s * 0.78 });
}
const MAN: V2[] = [[0.018, 0], [0.018, 0.006], [0.009, 0.015], [0.007, 0.032], [0.012, 0.038], [0.0, 0.05]];
export function chessmen(b: Mason, rng: Rng) { b.mat('wood'); for (const [c, side] of [[0xe8d3a2, 1], [0x2c2019, -1]] as [number, number][]) { b.color(c); for (let i = 0; i < 16; i++) { if (rng() < 0.3) { b.lathe(MAN, 7, { cx: 0.31 + (i % 3) * 0.045, cz: side * (0.12 + Math.floor(i / 3) * 0.05), y: 0.763 }); continue; } const back = i > 7, f = Math.min(6, Math.floor(rng() * (back ? 2.2 : 4))), s = back ? 1.55 : 1, x = -0.21 + (i % 8) * 0.06, z = side * (0.21 - (back ? 0 : 0.06) - f * 0.06 * (back ? 0.5 : 1)); b.lathe(MAN.map(([r, y]) => [r * (back ? 1.15 : 1), y * s] as V2), 7, { cx: x, cz: Math.round((z - 0.03) / 0.06) * 0.06 + 0.03, y: 0.763 }); } } }
export function dominoes(b: Mason) { b.mat('paint'); let x = -0.2, z = 0.05, d = 0; for (let i = 0; i < 14; i++) { b.at({ x, y: 0.763, z, ry: d ? Math.PI / 2 : 0 }, () => { b.color(0xf4efe0); b.box(-0.022, 0, -0.011, 0.022, 0.008, 0.011); b.color(0x222222); b.box(-0.001, 0.008, -0.011, 0.001, 0.0086, 0.011); for (const q of [-0.012, 0.01]) b.box(q, 0.008, -0.003, q + 0.004, 0.0088, 0.001); }); if (i === 7) { d = 1; z -= 0.036; } else if (d) z -= 0.047; else x += 0.047; } }

