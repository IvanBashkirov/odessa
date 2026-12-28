// Classical bits, railway carriages and station furniture (Builder based).
import { Builder, lin, type Col, type V2 } from '../privoz/builder';

/** Column with attic base, fluted entasis shaft and a Corinthian capital (two rows of leaves, volutes, abacus). H = total height. */
export function column(b: Builder, x: number, y: number, z: number, H: number, D: number, col: Col, o: { rich?: boolean; flutes?: number; half?: boolean } = {}) {
  const r = D / 2, seg = b.detail ? (o.flutes ?? 16) * 2 : 8; const capH = o.rich ? D * 1.15 : D * 0.5, baseH = D * 0.5; const S = 'stucco';
  if (!b.detail) { b.lathe(S, col, x, y, z, [[r * 1.2, 0], [r, baseH], [r * 0.86, H - capH], [r * 1.3, H]], 8); return; }
  b.box(S, col, x, y, z, D * 1.42, baseH * 0.35, D * 1.42);
  b.lathe(S, col, x, y + baseH * 0.35, z, [[r * 1.38, 0], [r * 1.42, 0.08 * D], [r * 1.34, 0.13 * D], [r * 1.14, 0.17 * D], [r * 1.14, 0.22 * D], [r * 1.22, 0.27 * D], [r * 1.04, 0.33 * D]], 20);
  const sh: V2[] = [0, 0.33, 0.66, 1].map((t) => [r * (1 - 0.15 * t * t), baseH + (H - baseH - capH) * t]); const B = b.buf(S), base = B.p.length / 3;
  for (let s = 0; s <= seg; s++) { const a = s / seg * Math.PI * 2, k = s % 2 ? 0.9 : 1; for (const [R, Y] of sh) { const c = lin(col, s % 2 ? 0.8 : 1); b.vert(B, x + Math.cos(a) * R * k, y + Y, z + Math.sin(a) * R * k, Math.cos(a), 0, Math.sin(a), c, a * r, Y); } }
  for (let s = 0; s < seg; s++) for (let i = 0; i < 3; i++) { const p = base + s * 4 + i, q = p + 4; B.i.push(p, p + 1, q, p + 1, q + 1, q); }
  const yc = y + H - capH, rt = r * 0.86;
  b.lathe(S, col, x, yc - 0.06, z, [[rt, 0], [rt * 1.12, 0.03], [rt, 0.07]], 16);
  if (!o.rich) { b.lathe(S, col, x, yc, z, [[rt, 0], [rt, capH * 0.35], [rt * 1.35, capH * 0.66]], 18); b.box(S, col, x, yc + capH * 0.66, z, D * 1.3, capH * 0.34, D * 1.3, ''); return; }
  b.lathe(S, lin(col, 0.86), x, yc, z, [[rt * 0.95, 0], [rt * 0.98, capH * 0.5], [rt * 1.3, capH * 0.86]], 14);
  for (const [row, h, out] of [[0, capH * 0.48, 0.34], [1, capH * 0.78, 0.44]] as [number, number, number][]) for (let i = 0; i < 8; i++) { const a = (i + row * 0.5) / 8 * Math.PI * 2, w = rt * 0.34; b.at(x, yc, z, -a + Math.PI / 2, () => { const c1 = lin(col, 0.82), c2 = lin(col, 1.04); const p = [[rt * 0.98, 0], [rt * 1.12, h * 0.6], [rt * (1 + out), h * 0.96], [rt * (1.08 + out), h * 0.82]]; for (let k = 0; k < 3; k++) { const wa = w * [1, 1.1, 0.8, 0.3][k], wb = w * [1, 1.1, 0.8, 0.3][k + 1]; const q = (s: number, W: number, j: number) => [s * W, p[j][1], p[j][0]]; b.quad(S, c1, q(-1, wa, k), q(1, wa, k), q(1, wb, k + 1), q(-1, wb, k + 1), undefined, c2); b.quad(S, c1, q(1, wa, k), q(-1, wa, k), q(-1, wb, k + 1), q(1, wb, k + 1), undefined, c2); } }); }
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * Math.PI * 2; b.at(x + Math.cos(a) * rt * 1.45, yc + capH * 0.74, z + Math.sin(a) * rt * 1.45, -a, () => b.atE(0, 0, 0, Math.PI / 2, 0, 0, () => b.cyl(S, col, 0, -rt * 0.12, 0, rt * 0.24, rt * 0.24, rt * 0.24, 9))); }
  b.box(S, col, x, yc + capH * 0.86, z, D * 1.34, capH * 0.14, D * 1.34, '');
}
/** triangular pediment in the XY plane; front at z = d */
export function pediment(b: Builder, cx: number, y: number, w: number, h: number, d: number, wall: Col, trim: Col, back = 1) {
  b.extrudeXY('plaster', wall, [[cx - w / 2, y], [cx + w / 2, y], [cx, y + h]], -back, d - 0.55); const t = 0.5;
  for (const s of [-1, 1]) { const p: V2[] = [[cx + s * (w / 2 + 0.35), y], [cx, y + h + 0.16], [cx, y + h - t], [cx + s * (w / 2 - 1.0), y]]; if (s < 0) p.reverse(); const q = p.map((e) => e) as V2[]; const ar = q.reduce((a, e, i) => { const n = q[(i + 1) % q.length]; return a + e[0] * n[1] - n[0] * e[1]; }, 0); if (ar < 0) q.reverse(); b.extrudeXY('stucco', trim, q, -back, d); }
  b.box('stucco', trim, cx, y - 0.3, (d - back) / 2, w + 0.7, 0.36, d + back, '');
  if (b.detail) { const n = Math.round(w / 0.55); for (let i = 0; i < n; i++) b.box('stucco', trim, cx - w / 2 + (i + 0.5) * w / n, y - 0.52, d - 0.42, 0.26, 0.24, 0.34, 'k'); for (let i = 1; i < n / 2 - 1; i++) for (const s of [-1, 1]) { const t0 = i / (n / 2); b.box('stucco', trim, cx + s * (w / 2) * (1 - t0), y + h * t0 - 0.62, d - 0.44, 0.24, 0.22, 0.28, 'k'); } }
}
export function balustrade(b: Builder, x0: number, x1: number, y: number, z: number, col: Col, h = 1.05) {
  if (!b.detail) { b.box('stucco', col, (x0 + x1) / 2, y, z, x1 - x0, h, 0.3, 'b'); return; }
  b.box('stucco', col, (x0 + x1) / 2, y, z, x1 - x0, 0.16, 0.36, 'b'); b.box('stucco', col, (x0 + x1) / 2, y + h - 0.16, z, x1 - x0, 0.16, 0.4, '');
  const n = Math.round((x1 - x0) / 0.36); for (let i = 0; i < n; i++) b.lathe('stucco', col, x0 + (i + 0.5) * (x1 - x0) / n, y + 0.16, z, [[0.07, 0], [0.11, 0.2], [0.05, 0.46], [0.08, h - 0.32]], 5);
}
/** dial 2r wide in XY plane, hands at 18:40 look right whatever the light */
export function clock(b: Builder, x: number, y: number, z: number, r: number) {
  b.atE(x, y, z, Math.PI / 2, 0, 0, () => { b.cyl('stucco', 0xf3eee2, 0, -0.12, 0, r * 1.16, r * 1.16, 0.2, 28); b.cyl('lit', [0.42, 0.4, 0.34], 0, 0.08, 0, r, r, 0.02, 28); });
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.atE(x + Math.sin(a) * r * 0.84, y + Math.cos(a) * r * 0.84, z + 0.115, 0, 0, -a, () => b.box('paint', 0x22302b, 0, -r * 0.07, 0, r * (i % 3 ? 0.035 : 0.07), r * 0.15, 0.02, '')); }
}
export function hand(b: Builder, len: number, w: number) { b.box('paint', 0x1d1f21, 0, -len * 0.15, 0, w, len * 1.15, 0.03, ''); }

const BLUE: Col = 0x24508f, YEL: Col = 0xe3b52c;
/** Extrudes a cross-section (x,y pairs, counter-clockwise seen from +z) along z */
function hull(b: Builder, mat: string, prof: V2[], cols: Col[], z0: number, z1: number) {
  for (let i = 0; i < prof.length - 1; i++) { const p = prof[i], q = prof[i + 1]; b.quad(mat, cols[i], [p[0], p[1], z1], [p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1]); }
  const c = prof; b.polyXY(mat, cols[1], c, z1); b.at(0, 0, 0, Math.PI, () => b.polyXY(mat, cols[1], c.map(([x, y]) => [-x, y] as V2).reverse(), -z0));
}
function bogie(b: Builder, z: number) {
  b.box('paint', 0x2a2c2e, 0, 0.42, z, 2.1, 0.4, 2.9, ''); for (const s of [-1, 1]) { for (const d of [-1.2, 1.2]) b.atE(s * 0.8, 0.475, z + d, 0, 0, Math.PI / 2, () => b.cyl('metal', 0x55524e, 0, s > 0 ? -0.06 : -0.08, 0, 0.475, 0.475, 0.14, b.detail ? 16 : 7)); b.box('paint', 0x3a3632, s * 1.0, 0.4, z, 0.16, 0.42, 3.3, ''); }
}
/** 23.9 m passenger carriage (rail level y = 0), axis along z. kind: купе / электричка */
export function coach(b: Builder, kind: 'coach' | 'emu' | 'emuHead', lit: () => Col) {
  const L = 23.9, w = 1.53, y0 = 1.08; const emu = kind !== 'coach'; const zA = -L / 2 + 0.15, zB = L / 2 - (kind === 'emuHead' ? 1.5 : 0.15);
  const prof: V2[] = [[w * 0.97, y0], [w, y0 + 0.2], [w, y0 + 0.75], [w, y0 + 1.0], [w, y0 + 2.35], [w * 0.95, y0 + 2.62], [w * 0.7, y0 + 2.98], [0, y0 + 3.12], [-w * 0.7, y0 + 2.98], [-w * 0.95, y0 + 2.62], [-w, y0 + 2.35], [-w, y0 + 1.0], [-w, y0 + 0.75], [-w, y0 + 0.2], [-w * 0.97, y0]];
  const roof: Col = 0x8c9196; const mid = emu ? BLUE : BLUE, low = emu ? YEL : BLUE, str = YEL; const cols: Col[] = [0x2a2c2e, low, str, mid, mid, roof, roof, roof, roof, mid, mid, str, low, 0x2a2c2e];
  hull(b, 'train', prof, cols, zA, zB); b.box('paint', 0x2a2c2e, 0, y0 - 0.02, (zA + zB) / 2, 2.8, 0.1, zB - zA, '');
  if (kind === 'emuHead') { // sloped driver's front
    const z1 = zB, z2 = L / 2 - 0.1; const S: [number, number, number][] = [[y0, z2, w * 0.9], [y0 + 1.35, z2, w * 0.93], [y0 + 2.45, z2 - 0.75, w * 0.86], [y0 + 3.05, z1, w * 0.66]]; const cc: Col[] = [YEL, BLUE, BLUE];
    for (let i = 0; i < 3; i++) { const [ya, za, wa] = S[i], [yb, zb, wb] = S[i + 1]; b.quad('train', cc[i], [-wa, ya, za], [wa, ya, za], [wb, yb, zb], [-wb, yb, zb]); for (const s of [-1, 1]) { const q = [[s * wa, ya, za], [s * w, ya, z1], [s * w * (i === 2 ? 0.75 : 1), yb, z1], [s * wb, yb, zb]]; if (s < 0) q.reverse(); b.quad('train', cc[i], q[0], q[1], q[2], q[3]); } }
    for (const s of [-1, 1]) b.quad('glass', 0x3a3226, [s * 0.66 - 0.55, y0 + 1.47, z2 - 0.06], [s * 0.66 + 0.55, y0 + 1.47, z2 - 0.06], [s * 0.62 + 0.5, y0 + 2.32, z2 - 0.64], [s * 0.62 - 0.5, y0 + 2.32, z2 - 0.64]);
    for (const s of [-1, 1]) b.atE(s * 0.95, y0 + 0.62, z2, Math.PI / 2, 0, 0, () => b.cyl('lit', 0xfff1d0, 0, 0, 0, 0.13, 0.13, 0.05, 10)); b.box('paint', 0x2a2c2e, 0, 0.5, z2 - 0.1, 2.5, 0.5, 0.3, '');
  }
  if (b.detail) {
    const n = emu ? 10 : 11; const span = emu ? 16.4 : 18.4; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const z = -span / 2 + (i + 0.5) * span / n, ww = emu ? 1.12 : 0.98; const x = s * (w + 0.012); if (emu && (i === 4 || i === 5)) { /* wider pier */ } const q = [[x, y0 + 1.22, z - s * -ww / 2], [x, y0 + 1.22, z + s * -ww / 2], [x, y0 + 2.16, z + s * -ww / 2], [x, y0 + 2.16, z - s * -ww / 2]]; b.quad('glass', lit(), q[0], q[1], q[2], q[3]); b.box('metal', 0xb9bdc0, s * w, y0 + 1.16, z, 0.05, 0.05, ww + 0.1, ''); b.box('metal', 0xb9bdc0, s * w, y0 + 2.17, z, 0.05, 0.05, ww + 0.1, ''); if (!emu) b.box('paint', 0xe6e0d2, s * (w - 0.02), y0 + 1.86, z, 0.075, 0.02, ww, ''); }
    for (const s of [-1, 1]) for (const e of [-1, 1]) { const z = e * (emu ? 9.4 : 10.7); if (kind === 'emuHead' && e > 0) { /* cab side */ } b.box('train', emu ? 0xd9dcd8 : lin(BLUE, 0.8), s * w, y0 + 0.02, z, 0.05, 2.32, emu ? 1.25 : 0.78, ''); b.box('glass', lit(), s * (w + 0.01), y0 + 1.25, z, 0.06, 0.8, emu ? 0.8 : 0.42, ''); if (!emu) { b.box('metal', 0x8a8f92, s * (w - 0.18), 0.55, z, 0.34, 0.05, 0.7, ''); b.box('metal', 0x8a8f92, s * (w - 0.06), 0.8, z, 0.24, 0.05, 0.7, ''); for (const d of [-0.5, 0.5]) b.bar('metal', 0xd9d6ca, [s * (w + 0.05), y0 + 0.3, z + d], [s * (w + 0.05), y0 + 1.7, z + d], 0.035); } }
    for (let i = 0; i < 5; i++) b.box('train', 0x7a8084, 0, y0 + 3.08, -9 + i * 4.5, 0.7, 0.16, 0.9); for (const z of [-3.4, 0, 3.1]) b.box('paint', 0x33363a, 0, 0.45, z, 2.3, 0.6, 1.9, '');
    if (!emu) { b.box('train', 0x33363a, 0, y0 + 0.1, zA - 0.12, 1.2, 2.2, 0.3, ''); b.box('train', 0x33363a, 0, y0 + 0.1, zB + 0.12, 1.2, 2.2, 0.3, ''); }
  } else for (const s of [-1, 1]) { const x = s * (w + 0.02), a = 9.2 * -s; b.quad('glass', 0x6a5434, [x, y0 + 1.22, -a], [x, y0 + 1.22, a], [x, y0 + 2.16, a], [x, y0 + 2.16, -a]); }
  bogie(b, -8.5); bogie(b, 8.5);
}
export function trolley(b: Builder) { // station luggage trolley with suitcases and a checked bag
  for (const s of [-1, 1]) { b.bar('paint', 0xb5493a, [-0.9, 0.35, s * 0.4], [0.9, 0.35, s * 0.4], 0.06); for (const x of [-0.6, 0.6]) b.atE(x, 0.17, s * 0.4, Math.PI / 2, 0, 0, () => b.cyl('paint', 0x222326, 0, -0.04, 0, 0.17, 0.17, 0.08, 12)); b.bar('paint', 0xb5493a, [-0.9, 0.35, s * 0.4], [-1.1, 1.1, s * 0.4], 0.05); }
  b.bar('paint', 0xb5493a, [-1.1, 1.1, -0.4], [-1.1, 1.1, 0.4], 0.05); b.box('wood', 0x93734b, 0, 0.36, 0, 1.85, 0.05, 0.86, '');
  b.at(0.35, 0.41, 0.05, 0.1, () => b.box('paint', 0x7a3a2a, 0, 0, 0, 0.75, 0.5, 0.24)); b.at(-0.35, 0.41, 0, -0.1, () => { b.box('paint', 0xd9d6ca, 0, 0, 0, 0.6, 0.42, 0.5); for (let i = 0; i < 3; i++) { b.box('paint', i % 2 ? 0x3f6f9a : 0xb5493a, 0, 0.06 + i * 0.13, 0, 0.61, 0.035, 0.51); b.box('paint', 0x3f6f9a, -0.2 + i * 0.2, 0, 0, 0.03, 0.425, 0.51); } });
}
export function bench(b: Builder) { for (let i = 0; i < 4; i++) b.box('wood', 0x5f7f6a, 0, 0.44, -0.2 + i * 0.12, 1.9, 0.035, 0.09, ''); for (let i = 0; i < 3; i++) b.box('wood', 0x5f7f6a, 0, 0.56 + i * 0.13, -0.3 - i * 0.03, 1.9, 0.09, 0.03, ''); for (const s of [-0.75, 0.75]) { b.box('paint', 0x22302b, s, 0, 0, 0.06, 0.44, 0.45, ''); b.bar('paint', 0x22302b, [s, 0.4, -0.26], [s, 0.95, -0.4], 0.05); } }
