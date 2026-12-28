// Classical architecture: orders, entablature, pediment, balustrade, windows, rustication, stairs, lamps.
// All functions take the Mason first and work in its current transform/material/colour. Metres.
import * as THREE from 'three';
import type { Mason, Opening, V2, V3 } from './mason';
import { openingOutline } from './mason';
import type { Rng } from '@/shared/rng';

// ── mouldings: [out, y] bottom -> top, for Mason.sweep / Mason.lathe
export function curve(a: V2, b: V2, kind: 'ovolo' | 'cavetto' | 'cyma' | 'cymaR' | 'torus', n = 5): V2[] {
  const o: V2[] = [], dx = b[0] - a[0], dy = b[1] - a[1];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    let fx: number, fy = t;
    if (kind === 'ovolo') { fx = Math.sin(t * Math.PI / 2); fy = 1 - Math.cos(t * Math.PI / 2); }
    else if (kind === 'cavetto') { fx = 1 - Math.cos(t * Math.PI / 2); fy = Math.sin(t * Math.PI / 2); }
    else if (kind === 'cyma') fx = t - Math.sin(t * 2 * Math.PI) * 0.14;
    else if (kind === 'cymaR') fx = t + Math.sin(t * 2 * Math.PI) * 0.14;
    else { const r = Math.abs(dy) / 2, w = -Math.PI / 2 + Math.PI * t; o.push([a[0] + dx * t + Math.cos(w) * r, a[1] + dy / 2 + Math.sin(w) * dy / 2]); continue; }
    o.push([a[0] + dx * fx, a[1] + dy * fy]);
  }
  return o;
}
export const PROFILES = {
  /** full crowning cornice: bed mould, corona with drip, cyma */
  cornice: (h: number, p: number): V2[] => [[0, 0], ...curve([p * 0.05, 0.02 * h], [p * 0.34, h * 0.3], 'ovolo', 4), [p * 0.36, h * 0.36], [p * 0.8, h * 0.36], [p * 0.8, h * 0.64], [p * 0.84, h * 0.68], ...curve([p * 0.84, h * 0.68], [p, h * 0.94], 'cyma', 5), [p, h], [0, h * 1.03]],
  /** simple string course */
  string: (h: number, p: number): V2[] => [[0, 0], ...curve([p * 0.2, 0], [p * 0.75, h * 0.45], 'cavetto', 3), [p, h * 0.45], [p, h * 0.92], [0, h]],
  /** three-fascia architrave */
  architrave: (h: number, p: number): V2[] => [[0, 0], [p * 0.3, 0], [p * 0.3, h * 0.28], [p * 0.5, h * 0.29], [p * 0.5, h * 0.6], [p * 0.7, h * 0.61], [p * 0.7, h * 0.86], ...curve([p * 0.7, h * 0.86], [p, h * 0.95], 'cyma', 3), [p, h], [0, h]],
  /** plinth base moulding */
  base: (h: number, p: number): V2[] => [[0, 0], [p, 0], [p, h * 0.6], ...curve([p, h * 0.6], [0, h], 'cymaR', 4)],
  rail: (h: number, p: number): V2[] => [[0, 0], [p * 0.4, 0], ...curve([p * 0.4, h * 0.05], [p * 0.85, h * 0.4], 'ovolo', 3), [p, h * 0.42], [p, h * 0.86], [p * 0.85, h], [0, h]],
};

// ── orders
export type Order = 'tuscan' | 'doric' | 'ionic' | 'corinthian';
/** H / D of the classic column */
export const SLENDER: Record<Order, number> = { tuscan: 7, doric: 8, ionic: 9, corinthian: 10 };
export interface ColumnOpts { H: number; D?: number; flutes?: number; segs?: number; pilaster?: boolean; depth?: number; capColor?: THREE.ColorRepresentation }

/** Column standing at the local origin (use mason.at to place it). Total height H includes base and capital. */
export function column(b: Mason, order: Order, o: ColumnOpts) {
  const H = o.H, D = o.D ?? H / SLENDER[order], R = D / 2, segs = o.segs ?? 28;
  const baseH = order === 'tuscan' ? 0.5 * D : 0.52 * D, capH = order === 'corinthian' ? 1.16 * D : order === 'ionic' ? 0.62 * D : 0.5 * D;
  const topR = R * 0.845, y1 = H - capH;
  if (o.pilaster) return pilaster(b, order, o, D, baseH, capH);
  // base: plinth + mouldings
  const pl = R * 1.36;
  b.box(-pl, 0, -pl, pl, baseH * 0.36, pl);
  if (order === 'tuscan' || order === 'doric') b.lathe([...curve([R * 1.12, baseH * 0.36], [R * 1.12, baseH * 0.8], 'torus', 6), [R * 1.1, baseH * 0.8], [R * 1.1, baseH * 0.9], [R, baseH]], segs);
  else b.lathe([...curve([R * 1.2, baseH * 0.36], [R * 1.2, baseH * 0.62], 'torus', 5), [R * 1.16, baseH * 0.62], [R * 1.07, baseH * 0.7], [R * 1.1, baseH * 0.78], ...curve([R * 1.08, baseH * 0.78], [R * 1.08, baseH * 0.93], 'torus', 5), [R * 1.03, baseH * 0.94], [R, baseH]], segs);
  // shaft with entasis: straight lower third, then a gentle curve
  const rad = (t: number) => (t < 0.33 ? R : R - (R - topR) * Math.pow((t - 0.33) / 0.67, 1.7));
  const N = 9, ts = Array.from({ length: N + 1 }, (_, i) => i / N);
  if (o.flutes) {
    const F = o.flutes, per = 4, rows: V3[][] = [];
    const Y = (t: number) => baseH + (y1 - baseH) * t, all = [0, 0.015, 0.03, ...ts.slice(1, -1), 0.97, 0.985, 1];
    for (const t of all) {
      const depth = t < 0.02 || t > 0.98 ? 0 : 1, row: V3[] = [];
      for (let i = 0; i < F * per; i++) { const f = i % per, a = (i / (F * per)) * Math.PI * 2, r = rad(t) * (1 - depth * [0, 0.055, 0.075, 0.055][f]); row.push([Math.sin(a) * r, Y(t), Math.cos(a) * r]); }
      rows.push(row);
    }
    b.grid(rows, { closed: true, mul: (j, i) => (j > 1 && j < all.length - 2 && i % per !== 0 ? 0.84 : 1) });
  } else b.lathe(ts.map((t) => [rad(t), baseH + (y1 - baseH) * t] as V2), segs);
  b.at({ y: y1 }, () => { if (o.capColor !== undefined) b.color(o.capColor); capital(b, order, topR, capH, segs); });
}
/** Capital alone, standing at y=0; topR = shaft radius under it. */
export function capital(b: Mason, order: Order, topR: number, h: number, segs = 28) {
  if (order === 'tuscan' || order === 'doric') {
    b.lathe([[topR, 0], ...curve([topR, h * 0.06], [topR, h * 0.18], 'torus', 4), [topR * 0.98, h * 0.2], [topR * 0.98, h * 0.42], [topR * 1.06, h * 0.44], ...curve([topR * 1.06, h * 0.46], [topR * 1.36, h * 0.7], 'ovolo', 5)], segs);
    const a = topR * 1.44; b.box(-a, h * 0.7, -a, a, h * 0.94, a, ''); b.box(-a * 1.05, h * 0.94, -a * 1.05, a * 1.05, h, a * 1.05, '');
    return;
  }
  if (order === 'ionic') {
    b.lathe([[topR, 0], ...curve([topR, h * 0.04], [topR, h * 0.16], 'torus', 4), ...curve([topR, h * 0.3], [topR * 1.28, h * 0.62], 'ovolo', 5)], segs);
    const vr = h * 0.42, vx = topR * 1.22, vy = h * 0.46, vd = topR * 1.12;
    for (const s of [-1, 1]) {
      // bolster roll front to back, waisted
      const rows: V3[][] = [];
      for (const [z, k] of [[-1, 1], [-0.6, 0.86], [0, 0.72], [0.6, 0.86], [1, 1]]) rows.push(Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return [s * vx + Math.cos(a) * vr * k, vy - 0 + Math.sin(a) * vr * k, z * vd] as V3; }));
      b.grid(rows, { closed: true });
      for (const f of [-1, 1]) {
        const c: V3[] = [[s * vx, vy, f * vd]]; // disc
        for (let i = 0; i <= 14; i++) { const a = (f * i / 14) * Math.PI * 2; c.push([s * vx + Math.cos(a) * vr, vy + Math.sin(a) * vr, f * vd]); }
        for (let i = 1; i < c.length - 1; i++) b.quad(c[0], c[i], c[i + 1], c[i + 1], 0.8);
        const sp: V3[] = []; for (let i = 0; i <= 26; i++) { const t = i / 26, a = Math.PI / 2 - s * t * Math.PI * 4.4, r = vr * 0.94 * Math.pow(1 - t, 0.85) + vr * 0.1; sp.push([s * vx + Math.cos(a) * r, vy + Math.sin(a) * r, f * (vd + 0.004)]); }
        b.tube(sp, vr * 0.1, 5, false);
        b.ellipsoid(s * vx, vy, f * vd, vr * 0.18, vr * 0.18, vr * 0.12, 8, 5);
      }
    }
    b.box(-vx, h * 0.6, -vd, vx, h * 0.86, vd, '');
    b.block(0, h * 0.86, 0, topR * 2.75, h * 0.14, topR * 2.55, h * 0.05, true);
    return;
  }
  // corinthian
  const bell = (t: number) => topR * (0.98 + 0.12 * t + 0.32 * Math.pow(t, 4));
  b.lathe([...curve([topR, 0], [topR, h * 0.06], 'torus', 4), ...Array.from({ length: 7 }, (_, i) => [bell(i / 6), h * (0.06 + 0.8 * i / 6)] as V2)], Math.min(segs, 20));
  const leaf = (ang: number, y0: number, hh: number, w: number, r0: number) => b.at({ ry: ang }, () => {
    const J = 7, rows: V3[][] = [];
    for (let j = 0; j <= J; j++) {
      const t = j / J, curl = Math.max(0, (t - 0.62) / 0.38);
      const y = y0 + hh * (t < 0.62 ? t * 1.18 : 0.73 + 0.27 * Math.sin(curl * 2.2) / Math.sin(1.6));
      const z = r0 + topR * 0.07 + topR * 0.12 * t + topR * 0.42 * curl * curl + (t < 0.62 ? 0 : topR * 0.1 * curl);
      const ww = w * (0.72 + 0.5 * Math.sin(t * Math.PI * 0.75)) * (1 - 0.5 * curl * curl) * (j % 2 ? 1.1 : 0.94);
      rows.push([[-ww / 2, y, z - ww * 0.18], [-ww * 0.2, y, z + topR * 0.02], [0, y, z + topR * 0.075], [ww * 0.2, y, z + topR * 0.02], [ww / 2, y, z - ww * 0.18]]);
    }
    b.grid(rows, { mul: (j, i) => 0.7 + 0.3 * (j / J) + (i === 2 ? 0.08 : i === 0 || i === 4 ? -0.08 : 0) });
    b.grid(rows.map((r) => r.slice().reverse()), { mul: () => 0.55 });
  });
  for (let i = 0; i < 8; i++) leaf((i / 8) * Math.PI * 2 + Math.PI / 8, h * 0.06, h * 0.36, topR * 0.72, bell(0.1));
  for (let i = 0; i < 8; i++) leaf((i / 8) * Math.PI * 2, h * 0.1, h * 0.58, topR * 0.66, bell(0.3) - topR * 0.03);
  for (let i = 0; i < 4; i++) b.at({ ry: Math.PI / 4 + (i * Math.PI) / 2 }, () => {
    const pts: V3[] = []; const cx = topR * 1.62, cy = h * 0.72, r = h * 0.105;
    pts.push([0, h * 0.46, bell(0.55)], [0, h * 0.64, topR * 1.28], [0, h * 0.8, topR * 1.48]);
    for (let k = 0; k <= 9; k++) { const a = Math.PI * 0.6 - k * 0.72, q = r * (1 - k * 0.075); pts.push([0, cy + Math.sin(a) * q, cx + Math.cos(a) * q]); }
    b.tube(pts, pts.map((_, k) => topR * (k < 3 ? 0.07 : 0.085)), 5);
    b.ellipsoid(0, cy, cx, topR * 0.13, r * 0.75, r * 0.75, 7, 5);
  });
  for (let i = 0; i < 4; i++) b.at({ ry: (i * Math.PI) / 2 }, () => { b.ellipsoid(0, h * 0.9, topR * 1.36, topR * 0.17, topR * 0.15, topR * 0.1, 8, 5); });
  // abacus with concave sides and cut corners
  const ring: number[] = [], A = topR * 1.78, cut = topR * 0.16;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), K = A * 0.985;
    for (let k = 0; k <= 6; k++) { const t = -1 + (k / 6) * 2, x = t * (K - cut), z = K - topR * 0.44 * (1 - t * t); ring.push(x * c + z * s, -x * s + z * c); }
  }
  b.prism(ring, h * 0.86, h * 0.95, { bottom: true, top: false }); b.prism(ring.map((v) => v * 1.035), h * 0.95, h, { bottom: true });
}
function pilaster(b: Mason, order: Order, o: ColumnOpts, D: number, baseH: number, capH: number) {
  const w = D, d = o.depth ?? D * 0.22, y1 = o.H - capH;
  b.box(-w * 0.62, 0, 0, w * 0.62, baseH * 0.4, d + w * 0.12); b.box(-w * 0.56, baseH * 0.4, 0, w * 0.56, baseH * 0.8, d + w * 0.06);
  b.box(-w / 2, baseH * 0.8, 0, w / 2, y1, d, 'btn');
  if (order === 'tuscan' || order === 'doric') {
    b.box(-w * 0.54, y1 + capH * 0.1, 0, w * 0.54, y1 + capH * 0.24, d + w * 0.05, ''); b.box(-w / 2, y1, 0, w / 2, y1 + capH * 0.6, d, 'btn');
    b.box(-w * 0.58, y1 + capH * 0.6, 0, w * 0.58, y1 + capH * 0.78, d + w * 0.09, ''); b.box(-w * 0.66, y1 + capH * 0.78, 0, w * 0.66, o.H, d + w * 0.16, '');
    return;
  }
  if (order === 'ionic') {
    b.box(-w / 2, y1, 0, w / 2, y1 + capH * 0.6, d, 'btn');
    const r = capH * 0.38;
    for (const s of [-1, 1]) b.at({ x: s * w * 0.56, y: y1 + capH * 0.48, z: 0, rx: Math.PI / 2 }, () => { b.lathe([[r, 0], [r, d + w * 0.1], [r * 0.78, d + w * 0.1], [r * 0.74, d + w * 0.05], [r * 0.4, d + w * 0.05], [r * 0.36, d + w * 0.13], [0, d + w * 0.15]], 14); });
    b.box(-w * 0.6, y1 + capH * 0.56, 0, w * 0.6, y1 + capH * 0.82, d + w * 0.06, ''); b.box(-w * 0.72, y1 + capH * 0.82, 0, w * 0.72, o.H, d + w * 0.14, '');
    return;
  }
  b.box(-w * 0.48, y1, 0, w * 0.48, o.H - capH * 0.14, d * 0.9, 'btn');
  const lf = (x: number, y: number, hh: number, ww: number, z: number) => {
    const rows: V3[][] = []; for (let j = 0; j <= 5; j++) { const t = j / 5, c = Math.max(0, (t - 0.6) / 0.4); const q = ww * (0.8 + 0.3 * Math.sin(t * 2.4)) * (1 - 0.5 * c); rows.push([[x - q / 2, y + hh * (t - 0.12 * c * c), z + w * 0.03], [x, y + hh * (t - 0.1 * c * c), z + w * (0.07 + 0.05 * t + 0.2 * c * c)], [x + q / 2, y + hh * (t - 0.12 * c * c), z + w * 0.03]]); }
    b.grid(rows, { mul: (j) => 0.72 + 0.06 * j });
  };
  for (const x of [-0.33, 0, 0.33]) lf(x * w, y1 + 0.02, capH * 0.42, w * 0.32, d * 0.9);
  for (const x of [-0.46, -0.16, 0.16, 0.46]) lf(x * w, y1 + capH * 0.2, capH * 0.48, w * 0.28, d * 0.86);
  for (const s of [-1, 1]) b.ellipsoid(s * w * 0.6, y1 + capH * 0.76, d + w * 0.06, w * 0.13, capH * 0.12, w * 0.1, 10, 6);
  b.box(-w * 0.72, o.H - capH * 0.14, 0, w * 0.72, o.H, d + w * 0.18, '');
}

// ── entablature & pediment
export interface EntablatureOpts { h: number; proj?: number; closed?: boolean; flip?: boolean; dentils?: boolean; modillions?: boolean; friezeColor?: THREE.ColorRepresentation; caps?: boolean }
/** Architrave + frieze + cornice along a path (outward as in Mason.sweep). Returns the top height above y. */
export function entablature(b: Mason, path: ArrayLike<number>, y: number, o: EntablatureOpts): number {
  const h = o.h, p = o.proj ?? h * 0.55, a = h * 0.3, f = h * 0.3, c = h * 0.4, s = { closed: o.closed, flip: o.flip, caps: o.caps };
  b.sweep(PROFILES.architrave(a, h * 0.07), path, y, s);
  b.sweep([[h * 0.012, a], [h * 0.012, a + f]], path, y, { ...s, caps: false });
  const bed = o.dentils || o.modillions ? c * 0.3 : 0;
  if (bed) {
    b.sweep([[h * 0.03, a + f], [h * 0.05, a + f + bed]], path, y, { ...s, caps: false });
    const w = o.modillions ? h * 0.13 : h * 0.07, gap = o.modillions ? h * 0.42 : w * 1.9, out = o.modillions ? p * 0.72 : h * 0.13;
    alongPath(path, gap, !!o.closed, !!o.flip, (x, z, ry) => b.at({ x, y: y + a + f + bed * 0.1, z, ry }, () => { b.box(-w / 2, 0, 0, w / 2, bed * 0.9, out, 't'); }));
  }
  b.sweep(PROFILES.cornice(c - bed, p), path, y + a + f + bed, s);
  return h;
}
/** Visit evenly spaced points along a path; ry turns local +z to the outward side. */
export function alongPath(path: ArrayLike<number>, gap: number, closed: boolean, flip: boolean, fn: (x: number, z: number, ry: number, i: number) => void) {
  const n = path.length / 2; let k = 0;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const j = (i + 1) % n, ax = path[i * 2], az = path[i * 2 + 1], dx = path[j * 2] - ax, dz = path[j * 2 + 1] - az, l = Math.hypot(dx, dz);
    if (l < 1e-4) continue;
    const c = Math.max(1, Math.round(l / gap)), s = flip ? -1 : 1, ry = Math.atan2((s * dz) / l, (-s * dx) / l);
    for (let q = 0; q < c; q++) { const t = (q + 0.5) / c; fn(ax + dx * t, az + dz * t, ry, k++); }
  }
}
/** Triangular pediment: front face at z, width w centred on x=0, rise h, body going back by depth. */
export function pediment(b: Mason, y: number, z: number, w: number, h: number, depth: number, o: { t?: number; proj?: number; roof?: string; roofColor?: THREE.ColorRepresentation; dentils?: boolean } = {}) {
  const t = o.t ?? h * 0.22, p = o.proj ?? t * 1.2, a = w / 2, tz = z - p * 0.55;
  b.quad([-a, y, tz], [a, y, tz], [0, y + h, tz], [0, y + h, tz], [0.72, 0.72, 0.9, 0.9]); // tympanum
  const L = Math.hypot(a, h), ang = Math.atan2(h, a);
  for (const s of [-1, 1]) b.at({ x: s * a, y, z: 0, rz: s < 0 ? ang : -ang }, () => {
    const x0 = s < 0 ? -p * 0.35 : -L, x1 = s < 0 ? L : p * 0.35;
    const prof = PROFILES.cornice(t, p);
    for (let k = 0; k < prof.length - 1; k++) { const [q0, h0] = prof[k], [q1, h1] = prof[k + 1]; b.quad([x0, h0, tz + q0], [x1, h0, tz + q0], [x1, h1, tz + q1], [x0, h1, tz + q1]); }
    if (o.dentils) { const n = Math.floor(L / (t * 0.5)); for (let i = 0; i < n; i++) { const x = x0 + ((i + 0.5) / n) * (x1 - x0); b.box(x - t * 0.12, -t * 0.22, tz, x + t * 0.12, 0, tz + p * 0.3, 't'); } }
    const end = s < 0 ? x0 : x1, e = prof.map((q) => [end, q[1], tz + q[0]] as V3);
    for (let k = 0; k < e.length - 1; k++) b.quad([end, e[k][1], tz - 0.3], e[k], e[k + 1], [end, e[k + 1][1], tz - 0.3]);
  });
  if (o.roof) b.mat(o.roof, o.roofColor ?? 0x8c9196);
  const hy = h + t / Math.cos(ang), e = a + p * 0.35, ey = y + t * 0.95 - (p * 0.35 * h) / a, zb = z - depth, zf = z + p * 0.42;
  b.quad([-e, ey, zb], [-e, ey, zf], [0, y + hy, zf], [0, y + hy, zb]);
  b.quad([e, ey, zf], [e, ey, zb], [0, y + hy, zb], [0, y + hy, zf]);
  b.quad([a, y, zb], [-a, y, zb], [0, y + h, zb], [0, y + h, zb]);
}

// ── balustrade
export const BALUSTER: V2[] = [[0.075, 0], [0.075, 0.06], [0.055, 0.08], [0.045, 0.11], ...curve([0.045, 0.12], [0.045, 0.15], 'torus', 3), [0.05, 0.17], [0.078, 0.27], [0.074, 0.33], [0.052, 0.42], [0.036, 0.52], [0.034, 0.56], ...curve([0.036, 0.57], [0.036, 0.6], 'torus', 3), [0.05, 0.63], [0.075, 0.65], [0.075, 0.7]];
/** One turned baluster at the origin, height h (default 0.7). */
export function baluster(b: Mason, h = 0.7, segs = 10, fat = 1) {
  if (segs <= 7) { b.lathe(([[0.075, 0], [0.075, 0.07], [0.045, 0.12], [0.078, 0.28], [0.036, 0.55], [0.052, 0.62], [0.075, 0.65], [0.075, 0.7]] as V2[]).map(([r, y]) => [r * fat, (y * h) / 0.7] as V2), segs); return; } b.lathe(BALUSTER.map(([r, y]) => [r * fat, (y * h) / 0.7]), segs); }
export interface BalustradeOpts { h?: number; pierEvery?: number; pierW?: number; gap?: number; depth?: number; ends?: boolean; yAt?: (x: number, z: number) => number }
/** Plinth, rail and piers between two points; returns baluster matrices (instance them) in the mason's CURRENT local space. */
export function balustrade(b: Mason, a: V2, c: V2, y: number, o: BalustradeOpts = {}): THREE.Matrix4[] {
  const h = o.h ?? 1.0, pw = o.pierW ?? 0.42, d = o.depth ?? 0.26, gap = o.gap ?? 0.24, L = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const n = Math.max(1, Math.round(L / (o.pierEvery ?? 3.2))), out: THREE.Matrix4[] = [];
  const Y = (t: number) => (o.yAt ? o.yAt(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t) : y);
  const ry = Math.atan2(-(c[1] - a[1]), c[0] - a[0]);
  const pt = (t: number): V2 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
  for (let i = 0; i <= n; i++) {
    if (o.ends === false && (i === 0 || i === n)) continue;
    const [x, z] = pt(i / n);
    b.at({ x, y: Y(i / n), z, ry }, () => { b.box(-pw / 2 - 0.03, -0.3, -pw / 2 - 0.03, pw / 2 + 0.03, 0.18, pw / 2 + 0.03); b.box(-pw / 2, 0.18, -pw / 2, pw / 2, h, pw / 2); b.block(0, h, 0, pw + 0.12, 0.13, pw + 0.12, 0.04, true); });
  }
  for (let i = 0; i < n; i++) {
    const [x0, z0] = pt(i / n), [x1, z1] = pt((i + 1) / n), ya = Y(i / n), yb = Y((i + 1) / n), l = L / n;
    b.at(new THREE.Matrix4().makeTranslation(x0, ya, z0).multiply(new THREE.Matrix4().makeRotationY(ry)).multiply(new THREE.Matrix4().set(1, 0, 0, 0, (yb - ya) / l, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)), () => {
      b.box(pw / 2, -0.3, -d / 2, l - pw / 2, 0.16, d / 2);
      b.box(pw / 2, h - 0.14, -d / 2, l - pw / 2, h, d / 2, ''); b.box(pw / 2, h, -d / 2 - 0.03, l - pw / 2, h + 0.05, d / 2 + 0.03, '');
    });
    const m = Math.floor((l - pw) / gap), bh = h - 0.3;
    for (let k = 0; k < m; k++) { const s = (pw / 2 + (l - pw) * ((k + 0.5) / m)) / l; out.push(new THREE.Matrix4().compose(new THREE.Vector3(x0 + (x1 - x0) * s, ya + (yb - ya) * s + 0.16, z0 + (z1 - z0) * s), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, bh / 0.7, 1))); }
  }
  return out;
}

// ── windows & doors (front plane z, facing +z)
export const CURTAINS = [0xffc46b, 0xffb45a, 0xffd08a, 0xffa850, 0xffe0b0, 0xd9e6b0, 0xffb0a0, 0xb8d4ff];
export interface WindowOpts {
  depth?: number; frame?: THREE.ColorRepresentation; trim?: THREE.ColorRepresentation; trimMat?: string; surround?: number;
  sill?: boolean; head?: 'none' | 'cornice' | 'pediment' | 'arch'; keystone?: boolean; rows?: number; cols?: number;
  /** probability that the room is lit at night */
  lit?: number; rng?: Rng; bars?: boolean; door?: boolean;
}
/** Joinery + glass + surround for an opening cut with Mason.wall. Leaves the mason on the trim material. */
export function windowFill(b: Mason, op: Opening, z: number, o: WindowOpts = {}) {
  const d = o.depth ?? 0.25, zg = z - d + 0.03, x0 = op.x - op.w / 2, x1 = op.x + op.w / 2, y1 = op.y + op.h, tm = o.trimMat ?? 'plaster', trim = o.trim ?? 0xf3eee2;
  const rng = o.rng, lit = rng && rng() < (o.lit ?? 0.5) ? CURTAINS[Math.floor(rng() * CURTAINS.length)] : 0;
  const ol = openingOutline(op);
  if (!o.door) {
    b.mat('glass').color(lit, lit ? 0.55 + 0.4 * (rng ? rng() : 0) : 0);
    fan(b, ol, zg, 1);
  }
  const fw = 0.07, s = op.arch ? y1 - op.w / 2 : op.rise ? y1 - op.rise : y1;
  if (o.door) {
    b.mat('wood', o.frame ?? 0x5a3a26); fan(b, ol, zg, 1);
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { const ph = (s - op.y - 0.5) / 3; b.block(op.x + sx * op.w * 0.25, op.y + 0.2 + k * (ph + 0.06), zg + 0.02, op.w * 0.36, ph, 0.07, 0.02); }
    b.box(op.x - 0.04, op.y, zg, op.x + 0.04, s, zg + 0.1);
  } else {
    b.mat('paint', o.frame ?? 0xe9e2d0);
    b.box(x0, op.y, zg, x0 + fw, s, zg + 0.06); b.box(x1 - fw, op.y, zg, x1, s, zg + 0.06); b.box(x0, op.y, zg, x1, op.y + fw, zg + 0.06);
    const cols = o.cols ?? 2, rows = o.rows ?? 2;
    for (let i = 1; i < cols; i++) { const x = x0 + (op.w * i) / cols; b.box(x - 0.035, op.y, zg, x + 0.035, op.arch ? y1 - 0.05 : s, zg + 0.055); }
    for (let j = 1; j < rows; j++) { const y = op.y + (op.h * j) / rows + (rows === 2 ? op.h * 0.18 : 0); b.box(x0, y - 0.035, zg, x1, y + 0.035, zg + 0.055); }
    if (op.arch || op.rise) b.box(x0, s - 0.035, zg, x1, s + 0.035, zg + 0.055); else b.box(x0, s - fw, zg, x1, s, zg + 0.06, '');
  }
  b.mat(tm, trim);
  const sw = o.surround ?? 0.16;
  if (sw > 0) {
    const a = openingOutline(op), g = openingOutline(op, sw), n = a.length, pr = 0.05;
    for (let i = o.door || o.sill !== false ? 1 : 0; i < n; i++) { const j = (i + 1) % n; const A = a[i], B = a[j], C = g[j], D = g[i]; if (i === 0) continue;
      const Cy = Math.max(C[1], op.y), Dy = Math.max(D[1], op.y);
      b.quad([A[0], A[1], z + pr], [D[0], Dy, z + pr], [C[0], Cy, z + pr], [B[0], B[1], z + pr]); b.quad([D[0], Dy, z + pr], [D[0], Dy, z], [C[0], Cy, z], [C[0], Cy, z + pr]); b.quad([B[0], B[1], z + pr], [B[0], B[1], z - 0.02], [A[0], A[1], z - 0.02], [A[0], A[1], z + pr]); }
  }
  if (o.sill !== false && !o.door) { b.box(x0 - sw - 0.05, op.y - 0.1, z - 0.05, x1 + sw + 0.05, op.y, z + 0.14, ''); }
  const hy = y1 + sw;
  if (o.keystone) b.at({ x: op.x, y: y1 - 0.02, z }, () => { b.quad([-0.1, 0, 0.12], [0.1, 0, 0.12], [0.16, sw + 0.12, 0.14], [-0.16, sw + 0.12, 0.14]); b.quad([0.1, 0, 0.12], [0.1, 0, 0], [0.16, sw + 0.12, 0], [0.16, sw + 0.12, 0.14]); b.quad([-0.1, 0, 0], [-0.1, 0, 0.12], [-0.16, sw + 0.12, 0.14], [-0.16, sw + 0.12, 0]); });
  if (o.head === 'cornice' || o.head === 'pediment') {
    const w = op.w / 2 + sw + 0.1;
    b.sweep(PROFILES.cornice(0.22, 0.2), [op.x + w, z, op.x - w, z], hy + 0.1);
    if (o.head === 'pediment') b.at({ x: op.x }, () => { pediment(b, hy + 0.31, z + 0.12, w * 2, w * 0.42, 0.14, { t: 0.13, proj: 0.16 }); });
  }
}
function fan(b: Mason, ol: V2[], z: number, mul: number) {
  let cx = 0, cy = 0; for (const p of ol) { cx += p[0]; cy += p[1]; } cx /= ol.length; cy /= ol.length;
  const c = b.vert(cx, cy, z, 0, 0, 1, cx, cy, mul), k = c + 1;
  for (const p of ol) b.vert(p[0], p[1], z, 0, 0, 1, p[0], p[1], mul);
  for (let i = 0; i < ol.length; i++) b.tri(c, k + i, k + ((i + 1) % ol.length));
}
/** Raised rusticated courses in front of a wall plane, broken around openings. */
export function rustication(b: Mason, x0: number, x1: number, y0: number, y1: number, z: number, openings: Opening[] = [], o: { course?: number; out?: number; joint?: number; block?: number } = {}) {
  const c0 = o.course ?? 0.42, n = Math.max(1, Math.round((y1 - y0) / c0)), c = (y1 - y0) / n, out = o.out ?? 0.05, j = o.joint ?? 0.045;
  for (let i = 0; i < n; i++) {
    const ya = y0 + i * c, yb = ya + c - j, ym = (ya + yb) / 2;
    let iv: V2[] = [[x0, x1]];
    for (const q of openings) {
      let hw = 0;
      const s = q.arch ? q.y + q.h - q.w / 2 : q.y + q.h;
      if (yb > q.y && ya < s) hw = q.w / 2; else if (q.arch && ya < q.y + q.h && ym >= s) hw = Math.sqrt(Math.max(0, (q.w / 2) ** 2 - Math.max(0, ya - s) ** 2)); else if (yb > q.y && ya < q.y + q.h) hw = q.w / 2;
      if (!hw) continue;
      iv = iv.flatMap(([a, d]): V2[] => { const l = q.x - hw, r = q.x + hw; if (r <= a || l >= d) return [[a, d]]; const k: V2[] = []; if (l > a + 0.02) k.push([a, l]); if (r < d - 0.02) k.push([r, d]); return k; });
    }
    for (const [a, d] of iv) {
      const bl = o.block ? Math.max(1, Math.round((d - a) / o.block)) : 1, w = (d - a) / bl;
      for (let k = 0; k < bl; k++) { const xa = a + k * w + (k ? j / 2 : 0), xb = a + (k + 1) * w - (k < bl - 1 ? j / 2 : 0), e = Math.min(out, 0.03);
        b.quad([xa + e, ya + e, z + out], [xb - e, ya + e, z + out], [xb - e, yb - e, z + out], [xa + e, yb - e, z + out]);
        b.quad([xa, ya, z], [xb, ya, z], [xb - e, ya + e, z + out], [xa + e, ya + e, z + out], 0.7); b.quad([xa + e, yb - e, z + out], [xb - e, yb - e, z + out], [xb, yb, z], [xa, yb, z]);
        b.quad([xb - e, ya + e, z + out], [xb, ya, z], [xb, yb, z], [xb - e, yb - e, z + out], 0.85); b.quad([xa, ya, z], [xa + e, ya + e, z + out], [xa + e, yb - e, z + out], [xa, yb, z], 0.85); }
    }
  }
}

// ── stairs
/** Straight flight descending toward +z: top edge at (z0,y0); width may flare from w0 to w1. Returns bottom {z,y}. */
export function stairFlight(b: Mason, o: { x?: number; z0: number; y0: number; w0: number; w1?: number; n: number; tread: number; riser: number; nosing?: number }): { z: number; y: number } {
  const x = o.x ?? 0, w1 = o.w1 ?? o.w0; let z = o.z0, y = o.y0;
  for (let i = 0; i < o.n; i++) {
    const a = (o.w0 + (w1 - o.w0) * (i / o.n)) / 2, c = (o.w0 + (w1 - o.w0) * ((i + 1) / o.n)) / 2, y2 = y - o.riser, z2 = z + o.tread, ns = o.nosing ?? 0.02;
    b.quad([x - a, y2, z], [x + a, y2, z], [x + a, y - 0.03, z], [x - a, y - 0.03, z], [0.62, 0.62, 0.8, 0.8]);
    if (ns) { b.quad([x - a, y - 0.03, z + ns], [x + a, y - 0.03, z + ns], [x + a, y, z + ns], [x - a, y, z + ns], 1.06); b.quad([x - a, y, z + ns], [x + a, y, z + ns], [x + a, y, z], [x - a, y, z], 1.08); }
    if (i < o.n - 1) b.quad([x - c, y2, z2], [x + c, y2, z2], [x + a, y2, z], [x - a, y2, z], [1, 1, 0.74, 0.74]);
    z = z2; y = y2;
  }
  return { z: z - o.tread, y };
}

// ── cast-iron lamp
export interface LampOpts { h?: number; globes?: 1 | 2 | 3 | 4 | 5; arm?: number; r?: number; iron?: THREE.ColorRepresentation; globeColor?: THREE.ColorRepresentation; lantern?: boolean }
/** Historic multi-globe lamp post at the origin. Returns the globe centres (register them with the `lights` service). */
export function castIronLamp(b: Mason, o: LampOpts = {}): V3[] {
  const h = o.h ?? 4.4, n = o.globes ?? 3, arm = o.arm ?? 0.55, r = o.r ?? 0.19, out: V3[] = [];
  b.mat('iron', o.iron ?? 0x22302b);
  b.lathe([[0.3, 0], [0.3, 0.1], [0.26, 0.13], [0.24, 0.42], ...curve([0.24, 0.42], [0.13, 0.7], 'cymaR', 5), [0.16, 0.74], [0.16, 0.8], [0.105, 0.85]], 8);
  b.lathe([[0.1, 0.85], [0.1, 1.25], [0.13, 1.28], [0.13, 1.34], [0.075, 1.4], [0.052, h - 0.75], [0.09, h - 0.72], [0.09, h - 0.66], [0.055, h - 0.62], [0.045, h - 0.1], [0.08, h - 0.06], [0.05, h]], 12);
  const side = n === 1 ? 0 : n % 2 ? n - 1 : n;
  if (n % 2) { b.lathe([[0.05, h], [0.11, h + 0.05], [0.12, h + 0.08]], 10); out.push([0, h + 0.08 + r * 0.9, 0]); }
  else b.lathe([[0.05, h], [0.02, h + 0.2], [0.05, h + 0.25], [0, h + 0.4]], 8);
  for (let k = 0; k < side; k++) b.at({ ry: (k / side) * Math.PI * 2 + Math.PI / 2 }, () => {
    const y0 = h - 0.62, pts: V3[] = [[0, y0, 0.04], [0, y0 - 0.1, arm * 0.35], [0, y0 - 0.06, arm * 0.7], [0, y0 + 0.08, arm * 0.95], [0, y0 + 0.24, arm]];
    b.tube(pts, [0.032, 0.03, 0.028, 0.026, 0.03], 6);
    const c: V3[] = []; for (let i = 0; i <= 12; i++) { const a = i * 0.55, q = 0.13 * (1 - i / 15); c.push([0, y0 + 0.1 + Math.sin(a) * q, arm * 0.42 - Math.cos(a) * q]); }
    b.tube(c, 0.014, 4, false);
    b.lathe([[0.03, y0 + 0.22], [0.1, y0 + 0.28], [0.11, y0 + 0.31]], 10, { cz: arm });
  });
  for (let k = 0; k < side; k++) { const a = (k / side) * Math.PI * 2 + Math.PI / 2; out.push([Math.sin(a) * arm, h - 0.62 + 0.31 + r * 0.9, Math.cos(a) * arm]); }
  b.mat('lampglass', o.globeColor ?? 0xfff0d6);
  for (const p of out) b.ellipsoid(p[0], p[1], p[2], r, r, r, 12, 7);
  b.mat('iron', o.iron ?? 0x22302b);
  for (const p of out) b.lathe([[0.05, 0], [0.03, 0.04], [0, 0.09]], 8, { cx: p[0], cz: p[2], y: p[1] + r * 0.97 });
  return out;
}
