// Pryvokzalna square inside the station's own footprint: paving, the broad steps, kiosks, benches, flags, the taxi rank.
import type { StaticShape } from '@/core/api';
import type { Lamp } from '@/systems/atmosphere/api';
import { rngFor } from '@/shared/rng';
import { Builder, lin, type Col } from '../privoz/builder';
import type { Sign } from '../privoz/mats';
import { kiosk, SPILL } from '../privoz/spill';
import { BENCHES, BOOTH_V, BOOTHS, DECK, FLAGS, FLOWER_SELLERS, FRONT_SIGNS, KERB, LADIES_FRONT, LOT, MAP, PAVED, PLANTERS, POSTCLOCK, RAMP, RANK, RATES, TERRACE, TOTEM, V } from './layout';
import { bench, clock, trolley } from './parts';

type G = (u: number, v: number) => number;
export interface Out { sign(s: Sign): void; lamp(u: number, y: number, v: number, color: number, range: number, intensity: number, o?: Partial<Lamp>): void; statics: StaticShape[] }

const inside = (u: number, v: number) => PAVED.some((r) => u > r[0] && u < r[2] && v > r[1] && v < r[3]);
/** grid lines with the darker bands between the fields */
function lines(a: number, b: number, pitch: number, band: number, extra: number[]): { x0: number; x1: number; dark: boolean }[] {
  const at: number[] = []; for (let x = Math.ceil(a / pitch) * pitch; x < b; x += pitch) at.push(x); const cut = [...new Set([a, b, ...extra.filter((x) => x > a && x < b), ...at.flatMap((x) => [x - band / 2, x + band / 2]).filter((x) => x > a && x < b)])].sort((p, q) => p - q), out: { x0: number; x1: number; dark: boolean }[] = [];
  for (let i = 1; i < cut.length; i++) { const m = (cut[i] + cut[i - 1]) / 2, dark = at.some((x) => Math.abs(x - m) < band / 2), n = Math.max(1, Math.ceil((cut[i] - cut[i - 1]) / 4.8)); for (let k = 0; k < n; k++) out.push({ x0: cut[i - 1] + ((cut[i] - cut[i - 1]) * k) / n, x1: cut[i - 1] + ((cut[i] - cut[i - 1]) * (k + 1)) / n, dark }); }
  return out;
}

export function* forecourt(b: Builder, g: G, y0: number, o: Out): Generator<void, void> {
  const f: G = (u, v) => g(u, v) + DECK, full = b.detail > 0;
  // ── paving: pale slabs, darker bands every nine metres, a warm strip from the kerb to the steps
  const flat = (mat: string, c: Col, u0: number, v0: number, u1: number, v1: number, up = 0) => { const p = (u: number, v: number) => [u, f(u, v) + up, v]; b.quad(mat, c, p(u0, v1), p(u1, v1), p(u1, v0), p(u0, v0)); };
  const r = rngFor('vz-pave'), U = lines(-64, 66, 9.2, 0.55, [-46, -33.6, -52, 44.8, 52, -4.2, 4.2]), W = lines(-55.3, -9.2, 9.2, 0.55, [KERB, -46.4, -37, -34, -13.9, -13.2, -11]);
  for (const v of W) { for (const u of U) { const cu = (u.x0 + u.x1) / 2, cv = (v.x0 + v.x1) / 2; if (!inside(cu, cv) || (cv < -44 && cu > 44.8)) continue; const k = 0.95 + r() * 0.09, axis = Math.abs(cu) < 4.2; flat('pave', (u.dark && !axis) || v.dark ? lin([0.55, 0.52, 0.49], k) : axis ? lin([0.96, 0.81, 0.68], k) : lin([1.0, 0.95, 0.85], k), u.x0, v.x0, u.x1, v.x1); } yield; }
  for (const v of W) if (v.x0 > KERB - 0.01 && v.x1 < TERRACE.foot + 4) for (const s of [-1, 1]) flat('granite', 0x8f8178, s < 0 ? -4.35 : 4.05, v.x0, s < 0 ? -4.05 : 4.35, Math.min(v.x1, TERRACE.foot), 0.014);
  // granite kerb along the parking area and around the open ends
  const curb = (u0: number, v0: number, u1: number, v1: number) => { const L = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(L / 4)); for (let i = 0; i < n; i++) { const a = i / n, c = (i + 1) / n, A = [u0 + (u1 - u0) * a, v0 + (v1 - v0) * a], B = [u0 + (u1 - u0) * c, v0 + (v1 - v0) * c], y = (f(A[0], A[1]) + f(B[0], B[1])) / 2; b.box('granite', lin(0xc4bbb0, 0.94 + r() * 0.1), (A[0] + B[0]) / 2, y - 0.3, (A[1] + B[1]) / 2, Math.max(0.24, Math.abs(B[0] - A[0]) - 0.012), 0.325, Math.max(0.24, Math.abs(B[1] - A[1]) - 0.012), 'b'); } };
  curb(-33.6, KERB, 44.8, KERB); curb(-46, -55.3, -33.6, -55.3); curb(-33.6, -55.3, -33.6, KERB); curb(44.8, KERB, 44.8, -46.4); curb(-64, -37, -52, -37); curb(-64, -37, -64, -11); curb(52, -46.4, 52, -34); curb(52, -34, 66, -34); curb(66, -34, 66, -9.2); yield;
  // drainage channels across the foot of the steps and along the kerb
  for (const [u0, u1, v] of [[-44, 38, -32.1], [-46, 38, -49.75]]) for (let u = u0; u < u1; u += 4) { const e = Math.min(u1, u + 4); flat('metal', 0x35393c, u, v - 0.09, e, v + 0.09, 0.014); if (full) for (let q = u + 0.1; q < e; q += 0.1) flat('metal', 0x7f8488, q, v - 0.07, q + 0.06, v + 0.07, 0.02); } yield;

  // ── terrace, three broad steps, side blocks with lamps
  const { hu, v0, foot } = TERRACE, yf = f(0, foot), rise = Math.max(0.04, (y0 + 0.02 - yf) / 3), tread = (v0 - foot) / 3;
  for (let i = 0; i < 13; i++) for (let j = 0; j < 5; j++) { const u = -hu + i * 2, w = -16.2 - ((-16.2 - v0) * j) / 5, w2 = -16.2 - ((-16.2 - v0) * (j + 1)) / 5; b.quad('pave', lin(j === 4 || i === 0 || i === 12 ? [0.7, 0.62, 0.56] : [1.12, 1.02, 0.9], 0.96 + r() * 0.08), [u, y0 + 0.02, w], [u + 2, y0 + 0.02, w], [u + 2, y0 + 0.02, w2], [u, y0 + 0.02, w2]); }
  for (let i = 0; i < 3; i++) { const top = yf + rise * (i + 1), a = foot + tread * i; b.box('granite', lin(0xcfc2b2, 1 - i * 0.02), 0, top - rise - 0.3, (a + v0 + 0.2) / 2, hu * 2 + 0.02, rise + 0.3, v0 + 0.2 - a, 'b'); b.box('granite', 0x7f736a, 0, top - 0.004, a + 0.09, hu * 2, 0.008, 0.1, 'b'); }
  for (const s of [-1, 1]) { b.box('granite', 0xc4b6a6, s * (hu + 0.1), y0 - 0.5, (v0 - 16.2) / 2, 0.24, 0.53, -16.2 - v0, 'b'); const u = s * (hu + 0.75), y = f(u, -27.4); b.box('granite', 0xb9a898, u, y - 0.1, -27.3, 1.5, 0.95, 2.86, 'b'); b.box('granite', 0xd3c7b8, u, y + 0.85, -27.3, 1.64, 0.12, 3.0, ''); o.statics.push(poly(u, -27.3, 0.82, 1.5, y - 0.5, y + 0.97, 'granite')); candelabrum(b, u, y + 0.97, -28); for (const [a, e, h] of [[0, 0, 3.35], [0.5, 0, 2.75], [-0.5, 0, 2.75]]) o.lamp(u + a, y + 0.97 + h, -28 + e, 0xffd2a0, a ? 9 : 15, a ? 0.35 : 0.8, { size: 0.45 }); planted(b, u, y + 0.97, -26.6, 0.62, 0.45, 'side' + s); } yield;

  // ramp for suitcases and prams, with handrails
  { const { u0, u1, v0: a, v1: c } = RAMP, m = (a + c) / 2, yb = f(u1, m), yt = y0 + 0.03, top = (u: number) => yt + ((yb + 0.012 - yt) * (u - u0)) / (u1 - u0);
    b.quad('pave', lin([0.8, 0.72, 0.64], 1), [u0, top(u0), c], [u1, top(u1), c], [u1, top(u1), a], [u0, top(u0), a]);
    b.quad('granite', 0xc4b6a6, [u0, yb - 0.3, c], [u1, yb - 0.3, c], [u1, top(u1), c], [u0, yt, c]); b.quad('granite', 0xc4b6a6, [u1, yb - 0.3, a], [u0, yb - 0.3, a], [u0, yt, a], [u1, top(u1), a]);
    for (const v of [a + 0.06, c - 0.06]) { for (let i = 0; i < 4; i++) { const u = u0 + 0.15 + (i * (u1 - u0 - 0.4)) / 3; b.bar('metal', 0xb9bec1, [u, top(u) - 0.02, v], [u, top(u) + 0.92, v], 0.045); } for (const h of [0.5, 0.92]) b.bar('metal', 0xb9bec1, [u0 + 0.05, top(u0) + h, v], [u1 - 0.1, top(u1) + h, v], 0.045); o.statics.push(poly((u0 + u1) / 2, v, (u1 - u0) / 2 - 0.1, 0.04, yb - 0.2, yt + 0.95, 'rail')); } }

  // stoops of the closed doors in the wings
  for (const [u, v] of [[-16.1, -16.2], [16.1, -16.2], [-40.45, -13.8], [42.25, -13.1]]) for (let i = 0; i < 3; i++) { const y = f(u, v), h = (y0 - y) / 3; b.box('granite', lin(0xcfc2b2, 1 - i * 0.03), u, y - 0.2, v - 0.95 + i * 0.32 + 0.4, 3.4 - i * 0.3, 0.2 + h * (i + 1), 1.7 - i * 0.55, 'b'); }

  // ── kiosks along the square's edge, windows towards the station
  for (const k of BOOTHS) {
    const y = f(k.u, BOOTH_V), sg = (q: Sign) => o.sign({ ...q, x: k.u + q.x, y: y + q.y, z: BOOTH_V + q.z }); const R = rngFor(k.id);
    b.at(k.u, y, BOOTH_V, 0, () => {
      kiosk(b, k.col, sg, k.title, k.menu, false, (d) => {
        if (!full) return; const z = d / 2 - 0.2;
        if (k.id === 'vz-press') { for (let i = 0; i < 3; i++) for (let j = 0; j < 12; j++) b.box('paint', [0xe9e4d6, 0xb5493a, 0x3f6f9a, 0xe0ac2c, 0xd98aa6, 0x4f7f62][Math.floor(R() * 6)], -1.27 + j * 0.23, 1.14 + i * 0.33, z - 0.06 + (2 - i) * 0.02, 0.19, 0.28, 0.02, ''); }
        else if (k.id === 'vz-coffee') { b.box('metal', 0xb9bdc0, -0.7, 1.12, z - 0.15, 0.85, 0.5, 0.42, 'b'); b.box('paint', 0x22262a, -0.7, 1.36, z + 0.065, 0.7, 0.14, 0.02, ''); for (let i = 0; i < 9; i++) b.cyl('paint', 0xf3eee2, 0.15 + (i % 5) * 0.1, 1.12 + Math.floor(i / 5) * 0.09, z, 0.03, 0.04, 0.09, 8); for (let i = 0; i < 3; i++) b.cyl('paint', [0x6f4632, 0x9a5a30, 0x3a2a1f][i], 0.85 + i * 0.16, 1.12, z, 0.06, 0.06, 0.2, 10); }
        else if (k.id === 'vz-sim') { for (let i = 0; i < 2; i++) for (let j = 0; j < 9; j++) b.box('paint', [0x3f8fd0, 0xd8352a, 0xe0c02c, 0xf3eee2, 0x2f2f33][Math.floor(R() * 5)], -1.2 + j * 0.3, 1.25 + i * 0.4, z - 0.1, 0.16, 0.26, 0.02, ''); }
        else if (k.id === 'vz-exchange') { b.box('paint', 0x2f4f42, -0.95, 1.1, d / 2 - 0.03, 1.1, 1.06, 0.06, ''); b.box('paint', 0x2f4f42, 0.95, 1.1, d / 2 - 0.03, 1.1, 1.06, 0.06, ''); b.box('glass', 0xffe0b0, 0, 1.3, d / 2 - 0.03, 0.8, 0.8, 0.03, ''); }
        else if (k.id === 'vz-pies') for (let i = 0; i < 3; i++) for (let j = 0; j < 12; j++) b.box('paint', [0xc08a48, 0xa8652c, 0xb87a3a][(i + j) % 3], -1.2 + j * 0.21, 1.12, z - 0.02 - i * 0.13, 0.17, 0.07, 0.1, 'b');
        else for (let i = 0; i < 4; i++) b.at(-1.1 + i * 0.72, 1.12, z - 0.12, i, () => SPILL.flowers(b, 1, R));
      });
      b.box('lit', [0.95, 0.72, 0.45], 0, 1.2, -0.86, 2.6, 0.9, 0.03, ''); // the lit back wall behind the window
      if (k.id === 'vz-flowers' && full) for (const [x, z] of [[-1.2, 1.55], [-0.35, 1.7], [1.2, 1.6]]) b.at(x, 0, z, x, () => SPILL.flowers(b, 0, R));
      if (k.id === 'vz-press' && full) { b.box('paint', 0x55504a, 1.15, 0, 1.55, 0.06, 1.5, 0.06, 'b'); for (let i = 0; i < 9; i++) b.atE(1.15, 0.5 + Math.floor(i / 3) * 0.34, 1.6, -0.2, 0, 0, () => b.box('paint', [0xe9e4d6, 0x7fb0d0, 0xe0ac2c, 0xc98a9a][i % 4], -0.2 + (i % 3) * 0.2, 0, 0, 0.17, 0.28, 0.015, '')); }
    });
    if (k.id === 'vz-exchange') RATES.forEach((t, i) => sg({ x: -0.95, y: 1.95 - i * 0.28, z: 1.06, ry: 0, h: 0.24, w: 1.05, text: t, style: 'neon' })), sg({ x: 0.95, y: 1.72, z: 1.06, ry: 0, h: 0.42, w: 0.95, text: 'Без комісії\nбез обіду', style: 'cardboard_sign' });
    o.statics.push(poly(k.u, BOOTH_V, 1.55, 1.15, y - 0.5, y + 2.7, 'building')); o.lamp(k.u, y + 2.05, BOOTH_V + 1.35, 0xffd9a0, 9, 0.9, { kind: 'shop' }); yield;
  }

  // ── flower sellers with their buckets, women with rooms by the sea
  const stool = (u: number, v: number) => { const y = f(u, v); b.box('wood', 0x7a5a34, u, y + 0.4, v, 0.42, 0.05, 0.36, ''); for (const s of [-1, 1]) for (const t of [-1, 1]) b.bar('wood', 0x7a5a34, [u + s * 0.17, y, v + t * 0.14], [u + s * 0.15, y + 0.4, v + t * 0.12], 0.035); };
  FLOWER_SELLERS.forEach(([u, v], i) => { stool(u, v); const R = rngFor('vz-fl', i); for (const [a, c] of [[-0.75, 0.75], [0.05, 0.95], [0.8, 0.7]]) { b.at(u + a, f(u + a, v + c), v + c, R() * 6, () => SPILL.flowers(b, full ? 0 : 1, R)); o.statics.push(circ(u + a, v + c, 0.32, f(u, v), 0.6, 'bucket')); } o.sign({ x: u - 0.35, y: f(u, v) + 0.2, z: v + 1.32, ry: 0, tilt: -0.2, h: 0.26, w: 0.5, text: ['Троянди 45', 'Букет 60', 'Чорнобривці 25'][i], style: 'cardboard_sign' }); }); yield;
  LADIES_FRONT.forEach(([u, v], i) => { stool(u, v); const y = f(u, v); b.box('paint', 0xa67f50, u + 0.68, y + 0.02, v + 0.25, 0.8, 0.56, 0.03, ''); o.sign({ x: u + 0.68, y: y + 0.31, z: v + 0.28, ry: 0, h: 0.52, w: 0.78, text: FRONT_SIGNS[i], style: 'cardboard_sign' }); });

  // ── planters, benches, bins
  PLANTERS.forEach(([u, v], i) => { const y = f(u, v); b.box('granite', 0xbfb2a4, u, y - 0.1, v, 6.4, 0.5, 1.9, 'bt'); for (const [x, z, sx, sz] of [[0, 0.86, 6.56, 0.24], [0, -0.86, 6.56, 0.24], [3.16, 0, 0.24, 1.5], [-3.16, 0, 0.24, 1.5]]) b.box('granite', 0xd3c7b8, u + x, y + 0.4, v + z, sx, 0.09, sz, ''); planted(b, u, y + 0.38, v, 2.95, 0.7, 'bed' + i); o.statics.push(poly(u, v, 3.25, 0.98, y - 0.4, y + 0.5, 'planter')); }); yield;
  for (const [u, v, a] of BENCHES) { const y = f(u, v); b.at(u, y, v, a, () => bench(b)); o.statics.push(poly(u, v, 0.98, 0.3, y, y + 0.48, 'bench')); const w = u + (u < 0 ? -1.4 : 1.4); bin(b, w, f(w, v), v); o.statics.push(circ(w, v, 0.24, f(w, v), 0.85, 'bin')); } yield;

  // ── row of flags
  FLAGS.forEach(([u, v], i) => { const y = f(u, v); b.cyl('granite', 0xb9a898, u, y - 0.05, v, 0.3, 0.26, 0.4, full ? 12 : 6); b.cyl('metal', 0xd9dcdd, u, y + 0.3, v, 0.055, 0.03, 7.6, 8); if (full) b.lathe('gold', 0xe0b84a, u, y + 7.9, v, [[0, 0], [0.08, 0.08], [0, 0.16]], 8); flag(b, u, y + 6.45, v, i % 2 === 0, i); o.statics.push(circ(u, v, 0.28, y, 7, 'pole')); }); yield;

  // ── the board on its stand, the city map, the post clock
  for (const [u, v] of [TOTEM, MAP]) { const y = f(u, v); for (const s of [-1, 1]) b.box('paint', 0x23372f, u + s * 1.62, y, v, 0.12, u < 0 ? 2.55 : 2.4, 0.16, 'b'); b.box('paint', 0x23372f, u, y + 0.95, v, 3.2, u < 0 ? 1.55 : 1.4, 0.1, ''); b.box('paint', 0x1b2b25, u, y + (u < 0 ? 2.5 : 2.36), v, 3.44, 0.1, 0.3, ''); o.statics.push(poly(u, v, 1.7, 0.12, y, y + 2.5, 'sign')); o.sign({ x: u, y: y + 0.82, z: v + 0.06, ry: 0, h: 0.2, w: 2, text: u < 0 ? 'ДО ПОТЯГІВ' : 'КАРТА МІСТА', style: 'shop_modern' }); o.lamp(u, y + 2.35, v + 0.5, 0xffe0b8, 6, 0.5, { kind: 'shop', size: 0.2 }); }
  { const [u, v] = POSTCLOCK, y = f(u, v); b.lathe('paint', 0x22302b, u, y, v, [[0.26, 0], [0.26, 0.25], [0.15, 0.45], [0.1, 0.9], [0.075, 3.3], [0.13, 3.45], [0.05, 3.6]], full ? 14 : 6); b.box('paint', 0x22302b, u, y + 3.56, v, 0.18, 0.12, 0.3, ''); for (const ry of [0, Math.PI]) b.at(u, y + 4.05, v, ry, () => clock(b, 0, 0, 0.14, 0.42)); b.atE(u, y + 4.05, v, Math.PI / 2, 0, 0, () => b.cyl('paint', 0x22302b, 0, -0.16, 0, 0.52, 0.52, 0.32, full ? 24 : 10)); o.statics.push(circ(u, v, 0.27, y, 4.4, 'pole')); o.lamp(u, y + 4.05, v, 0xffedcc, 6, 0.4, { size: 0.3 }); } yield;

  // ── bollards along the kerb, open in the middle and where the drivers stand
  for (let i = 0; i < 41; i++) { const u = -30.4 + i * 1.86; if (Math.abs(u) < 4.6 || (u > 4.6 && u < 7.6)) continue; const v = KERB + 0.42, y = f(u, v); b.lathe('paint', 0x23372f, u, y, v, [[0.11, 0], [0.11, 0.08], [0.075, 0.13], [0.07, 0.72], [0.1, 0.76], [0.09, 0.84], [0, 0.9]], full ? 10 : 5); if (full) b.lathe('paint', 0xf0ece0, u, y + 0.58, v, [[0.078, 0], [0.078, 0.09]], 10); o.statics.push(circ(u, v, 0.1, y, 0.9, 'bollard')); } yield;

  // ── bicycle docks of the hire scheme (OSM node 6564819180)
  { const v = KERB - 1; for (let i = 0; i < 9; i++) { const u = -44.6 + i * 1.02, y = f(u, v); b.box('paint', 0x5f666b, u, y, v - 0.55, 0.1, 0.72, 0.22, 'b'); if (full && i % 4 !== 3) b.at(u + 0.12, y, v + 0.35, 0, () => bike(b)); } const y = f(-46, v); b.box('paint', 0x2a5f9a, -45.7, y, v - 0.5, 0.5, 1.9, 0.14, 'b'); o.sign({ x: -45.7, y: y + 1.55, z: v - 0.42, ry: 0, h: 0.3, w: 0.46, text: 'ВЕЛО', style: 'shop_modern' }); o.statics.push(poly(-40.5, v - 0.05, 4.9, 0.8, y, y + 1, 'bikes')); } yield;

  // ── taxi rank: yellow bays under the six cars, the word on the asphalt, a sign at each end
  { const Y = 0xd9b04a, line = (u0: number, v0: number, u1: number, v1: number) => { const p = (u: number, v: number) => [u, g(u, v) + LOT + 0.015, v]; b.quad('mark', Y, p(u0, v1), p(u1, v1), p(u1, v0), p(u0, v0)); }, a = RANK.u - RANK.step / 2, e = a + RANK.step * RANK.n; for (const v of [RANK.v - 1.45, RANK.v + 1.45]) for (let u = a; u < e; u += 3.5) line(u, v - 0.06, u + 3.5, v + 0.06); for (let i = 0; i <= RANK.n; i++) line(a + i * RANK.step - 0.06, RANK.v - 1.45, a + i * RANK.step + 0.06, RANK.v + 1.45);
    for (let i = 0; i < RANK.n; i += 2) taxiWord(b, RANK.u + i * RANK.step, RANK.v + 3, (u, v) => g(u, v) + LOT + 0.015, Y);
    for (const u of [a - 0.6, e + 0.6]) { const v = RANK.v + 1.9, y = g(u, v) + LOT; b.cyl('metal', 0x9aa0a4, u, y, v, 0.035, 0.035, 2.7, 6); b.box('paint', 0x2a5f9a, u, y + 2.05, v, 0.62, 0.62, 0.05, ''); for (const ry of [0, Math.PI]) o.sign({ x: u, y: y + 2.36, z: v + (ry ? -0.04 : 0.04), ry, h: 0.24, w: 0.56, text: 'ТАКСІ', style: 'shop_modern' }); o.statics.push(circ(u, v, 0.06, y, 2.7, 'pole')); } } yield;

  // ── luggage trolleys waiting for a porter
  for (const [u, v, a] of [[16.8, -24.6, 0.3], [18.4, -23, 1.2], [-17, -23.4, -0.5]]) { const y = f(u, v); b.at(u, y, v, a, () => trolley(b)); o.statics.push(circ(u, v, 0.7, y, 1.1, 'cart')); }
}

function poly(u: number, v: number, hu: number, hv: number, y0: number, y1: number, tag: string): StaticShape { return { kind: 'poly', ring: V.ringW([u - hu, v - hv, u + hu, v - hv, u + hu, v + hv, u - hu, v + hv]), y0, y1, tag }; }
function circ(u: number, v: number, r: number, y: number, h: number, tag: string): StaticShape { const p = V.toWorld(u, v); return { kind: 'circle', x: p[0], z: p[1], r, y0: y - 0.2, y1: y + h, tag }; }
function bin(b: Builder, u: number, y: number, v: number) { b.lathe('paint', 0x23372f, u, y, v, [[0.16, 0], [0.2, 0.1], [0.23, 0.72], [0.25, 0.74], [0.25, 0.8], [0.2, 0.8]], 12); }
/** cast-iron post with three globes */
function candelabrum(b: Builder, u: number, y: number, v: number) {
  const s = b.detail ? 14 : 6; b.lathe('paint', 0x22302b, u, y, v, [[0.24, 0], [0.24, 0.12], [0.13, 0.3], [0.09, 0.7], [0.06, 2.3], [0.1, 2.4], [0.05, 2.55], [0.045, 3.1], [0.12, 3.15]], s);
  for (const q of [-1, 1]) { b.bar('paint', 0x22302b, [u, y + 2.25, v], [u + q * 0.5, y + 2.45, v], 0.05); b.bar('paint', 0x22302b, [u + q * 0.5, y + 2.43, v], [u + q * 0.5, y + 2.6, v], 0.06); }
  for (const [a, h, R] of [[0, 3.35, 0.21], [0.5, 2.76, 0.17], [-0.5, 2.76, 0.17]]) { const p: [number, number][] = []; for (let i = 0; i <= 6; i++) { const t = -Math.PI / 2 + (i / 6) * Math.PI; p.push([Math.cos(t) * R, Math.sin(t) * R]); } b.lathe('lit', [0.62, 0.55, 0.44], u + a, y + h, v, p, s); }
}
/** petunias and cannas over a strip of leaves */
function planted(b: Builder, u: number, y: number, v: number, hu: number, hv: number, seed: string) {
  const r = rngFor('vz-bed', seed); b.quad('m', 0x4a3a2a, [u - hu, y - 0.02, v + hv], [u + hu, y - 0.02, v + hv], [u + hu, y - 0.02, v - hv], [u - hu, y - 0.02, v - hv]); if (!b.detail) return;
  const n = Math.round(hu * hv * 46), C: Col[] = [0xc8303c, 0xe6b83a, 0xd9689a, 0xf3eee2, 0xd9622a, 0x8a4a9a];
  for (let i = 0; i < n; i++) { const x = u + (r() * 2 - 1) * hu * 0.95, z = v + (r() * 2 - 1) * hv * 0.92, mid = 1 - Math.abs(z - v) / hv, h = 0.12 + mid * 0.26 + r() * 0.1, a = r() * 6.28, c = C[(Math.floor((x - u + hu) / 0.75) + (mid > 0.5 ? 3 : 0)) % 6];
    for (let k = 0; k < 3; k++) { const q = a + k * 2.1, w = 0.1 + r() * 0.05, G2 = [0x4f7d32, 0x3c6b2a, 0x66903c][k]; const dx = Math.cos(q), dz = Math.sin(q); b.tri('m', G2, [x - dz * w * 0.5, y, z + dx * w * 0.5], [x + dz * w * 0.5, y, z - dx * w * 0.5], [x + dx * w, y + h, z + dz * w]); b.tri('m', lin(G2, 0.8), [x + dz * w * 0.5, y, z - dx * w * 0.5], [x - dz * w * 0.5, y, z + dx * w * 0.5], [x + dx * w, y + h, z + dz * w]); }
    b.lathe('m', c, x, y + h - 0.03, z, [[0.075, 0], [0.055, 0.045], [0, 0.06]], 5); }
}
/** the flag of Ukraine, or the red, white and yellow of Odesa with its anchor */
function flag(b: Builder, u: number, y: number, v: number, ua: boolean, i: number) {
  const W = 1.95, H = 1.3, n = b.detail ? 9 : 2, wave = (x: number) => Math.sin(x * 3.1 + i * 1.7) * 0.13 * Math.min(1, x), dip = (x: number) => -0.12 * x;
  const strip = (x0: number, x1: number, h0: number, h1: number, c: Col) => b.quad('tarp', c, [u + 0.05 + x0, y + h0 + dip(x0), v + wave(x0)], [u + 0.05 + x1, y + h0 + dip(x1), v + wave(x1)], [u + 0.05 + x1, y + h1 + dip(x1), v + wave(x1)], [u + 0.05 + x0, y + h1 + dip(x0), v + wave(x0)]);
  for (let k = 0; k < n; k++) { const a = (W * k) / n, e = (W * (k + 1)) / n; if (ua) { strip(a, e, 0, H / 2, 0xf2cf1c); strip(a, e, H / 2, H, 0x1f5fb0); } else strip(a, e, 0, H, a < W / 3 - 0.01 ? 0xc62f33 : a < (2 * W) / 3 - 0.01 ? 0xf6f3ea : 0xf0c52a); }
  if (!ua && b.detail) for (const s of [-1, 1]) { const x = W / 2, z = v + wave(x) + s * 0.03, X = u + 0.05 + x, Y = y + H / 2 + dip(x); for (const [p, q] of [[[0, -0.3], [0, 0.26]], [[-0.13, 0.14], [0.13, 0.14]], [[-0.24, -0.08], [0, -0.3]], [[0.24, -0.08], [0, -0.3]]]) b.bar('paint', 0x1d2f55, [X + p[0], Y + p[1], z], [X + q[0], Y + q[1], z], 0.045, 0.01); }
}
function bike(b: Builder) {
  for (const z of [-0.52, 0.52]) b.atE(0, 0.33, z, 0, 0, Math.PI / 2, () => b.lathe('paint', 0x1f2224, 0, -0.02, 0, [[0.3, 0], [0.335, 0.02], [0.3, 0.04], [0.29, 0.02], [0.3, 0]], 16));
  const F: Col = 0x2a6fb5, B = (a: number[], c: number[], t = 0.035) => b.bar('paint', F, a, c, t); B([0, 0.33, -0.52], [0, 0.88, -0.36]); B([0, 0.8, -0.38], [0, 0.34, 0.1], 0.05); B([0, 0.34, 0.1], [0, 0.86, 0.24]); B([0, 0.34, 0.1], [0, 0.33, 0.52]); B([0, 0.62, 0.18], [0, 0.33, 0.52], 0.025);
  b.bar('paint', 0x2a2c2e, [0, 0.88, -0.36], [0, 1.02, -0.34], 0.03); b.bar('paint', 0x2a2c2e, [-0.28, 1.03, -0.32], [0.28, 1.03, -0.32], 0.03); b.box('paint', 0x2a2c2e, 0, 0.88, 0.27, 0.15, 0.06, 0.24, ''); b.box('metal', 0x9aa0a4, 0, 0.72, -0.62, 0.3, 0.16, 0.24, '');
}
/** ТАКСІ on the asphalt, read by somebody who comes from the station */
function taxiWord(b: Builder, u: number, v: number, y: G, c: Col) {
  const L: Record<string, number[][]> = { Т: [[0, 0, 1, 0], [0.5, 0, 0.5, 1]], А: [[0, 1, 0.5, 0], [0.5, 0, 1, 1], [0.22, 0.62, 0.78, 0.62]], К: [[0, 0, 0, 1], [0, 0.5, 0.9, 0], [0.25, 0.42, 1, 1]], С: [[1, 0.06, 0.1, 0.06], [0.06, 0, 0.06, 1], [0.1, 0.94, 1, 0.94]], І: [[0.5, 0, 0.5, 1]] };
  const w = 0.52, h = 1.05, t = 0.085; [...'ТАКСІ'].forEach((q, i) => { const x0 = u + (i - 2.5) * 0.74, z0 = v - h / 2; for (const [a, d, e, g2] of L[q]) { const A = [x0 + a * w, z0 + d * h], B = [x0 + e * w, z0 + g2 * h], l = Math.hypot(B[0] - A[0], B[1] - A[1]), nx = (-(B[1] - A[1]) / l) * t, nz = ((B[0] - A[0]) / l) * t; const p = (m: number[], s: number) => [m[0] + nx * s, y(m[0], m[1]), m[1] + nz * s]; const P = [p(A, 1), p(B, 1), p(B, -1), p(A, -1)]; b.quad('mark', c, P[0], P[1], P[2], P[3]); } });
}
