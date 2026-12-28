// The architecture of Privoz: Fruit Passage, halls, big roofs, shops, Novyi Pryvoz. Local frame F (u = x, v = z), heights above a local datum.
import { rngFor, type Rng } from '../../shared/rng';
import { Builder, lin, pts, rectRing, type Col, type V2, type Open } from './builder';
import { FP, FISH_U1, GATES, offPaths, VALLEYS_E, VALLEYS_W, type Box4, type Layout } from './layout';
import type { Sign } from './mats';

export type Ground = (u: number, v: number) => number;
const TRIM: Col = 0xf3eee2;
const LITS: Col[] = [0xffc98a, 0xffd9a0, 0xffb870, 0xe8f0ff, 0x000000, 0x000000];
export const litCol = (r: Rng, p = 0.55): Col => (r() < p ? LITS[Math.floor(r() * 4)] : 0x05070a);
const box = (b: Box4) => rectRing(b.u0, b.v0, b.u1, b.v1);
export const mid = (b: Box4): V2 => [(b.u0 + b.u1) / 2, (b.v0 + b.v1) / 2];
/** wall orientation (rotation.y so that +z looks out) for the side a→b of a positive ring */
export const wallRy = (a: V2, b: V2) => Math.atan2(b[1] - a[1], -(b[0] - a[0]));

/** Generic honest facade: bays of openings per floor, cornice, parapet, flat or hipped roof. */
export interface Floor { h: number; w: number; oh: number; sill: number; arch?: boolean; kind?: 'win' | 'shop' | 'shut' | 'strip' }
/** one wall per slice */
export function* building(b: Builder, ring: number[], y: number, o: { mat: string; col: Col; bay: number; floors: Floor[]; seed: string; trim?: Col; parapet?: number; roof?: 'flat' | 'hip'; roofCol?: Col; frame?: Col; skipSides?: number[]; pil?: boolean; plinth?: Col }): Generator<void, number> {
  const P = pts(ring); const H = o.floors.reduce((s, f) => s + f.h, 0); const r = rngFor('pzb', o.seed); const trim = o.trim ?? TRIM;
  for (let i = 0; i < P.length; i++) {
    yield; const A = P[i], B = P[(i + 1) % P.length]; if (o.skipSides?.includes(i)) { b.onWall(A, B, y, (L) => b.quad(o.mat, o.col, [0, -0.8, 0], [L, -0.8, 0], [L, H, 0], [0, H, 0])); continue; }
    b.onWall(A, B, y, (L) => {
      b.quad(o.mat, lin(o.col, 0.6), [0, -0.8, 0], [L, -0.8, 0], [L, 0, 0], [0, 0, 0]);
      if (b.detail) b.box('concrete', o.plinth ?? 0x8f8a80, L / 2, -0.8, 0.04, L + 0.08, 1.15, 0.08, 'bk');
      const n = Math.max(1, Math.round(L / o.bay)); const bw = L / n; let y0 = 0;
      for (const f of o.floors) {
        for (let k = 0; k < n; k++) {
          const x0 = k * bw, cx = x0 + bw / 2; const w = Math.min(f.w, bw - 0.5); if (w < 0.6) { b.quad(o.mat, o.col, [x0, y0, 0], [x0 + bw, y0, 0], [x0 + bw, y0 + f.h, 0], [x0, y0 + f.h, 0]); continue; }
          const op: Open = { x: cx, y: y0 + f.sill, w, h: f.oh, arch: f.arch, seg: 8 }; const dep = f.kind === 'shut' ? 0.2 : 0.25;
          b.panel(o.mat, o.col, x0, x0 + bw, y0, y0 + f.h, [op], dep, lin(o.col, 0.72));
          if (f.kind === 'shut') { const c: Col = [0x8c9196, 0x7a8f9a, 0xa39a84, 0x5f7f6a][Math.floor(r() * 4)]; b.polyXY('corr', c, Builder.outline(op), b.detail ? -dep : 0.03); }
          else if (f.kind === 'shop') { b.window(op, dep, o.frame ?? 0x4a4e52, 'glass', litCol(r, 0.7), 2, 1, 0.08); if (b.detail) { b.box('paint', [0x3f6f9a, 0x4f7f62, 0xb5493a, 0xd9b26a][Math.floor(r() * 4)], cx, y0 + f.sill + f.oh + 0.05, 0.08, w + 0.2, 0.5, 0.12, 'k'); } }
          else b.window(op, dep, o.frame ?? 0xe6e0d2, 'glass', litCol(r), f.kind === 'strip' ? 5 : 2, f.kind === 'strip' ? 1 : 3);
          if (f.kind !== 'shut' && f.kind !== 'shop') b.surround('stucco', trim, op, 0.14, 0.05, true);
          if (o.pil && b.detail) b.box(o.mat, lin(o.col, 1.06), x0, y0, 0.06, 0.45, f.h, 0.12, 'btk');
        }
        y0 += f.h;
      }
    });
  }
  yield; const ph = o.parapet ?? 0.7;
  b.sweep('stucco', trim, P, b.detail ? [[0, -0.35], [0.12, -0.3], [0.12, -0.12], [0.32, 0], [0.32, 0.12], [0, 0.18]] : [[0.02, -0.3], [0.3, 0.1], [0, 0.18]], y + H, true);
  if (o.roof === 'hip') hip(b, ring, y + H + 0.15, 0.32, o.roofCol ?? 0x8e4b3a);
  else { b.sweep(o.mat, o.col, P, [[0, 0], [0, ph], [-0.3, ph], [-0.3, 0.1]], y + H, true); b.poly('bitumen', [1.7, 1.66, 1.56], ring, y + H + 0.1); if (b.detail && P.length < 13) { const q = pts(ring), cx = q.reduce((a, c) => a + c[0], 0) / q.length, cz = q.reduce((a, c) => a + c[1], 0) / q.length; for (let i = 0; i < 5; i++) { const e = q[Math.floor(r() * q.length)], t = 0.35 + 0.4 * r(); const u = cx + (e[0] - cx) * t, v = cz + (e[1] - cz) * t; if (i % 2) b.box('paint', 0xb9bdb8, u, y + H + 0.1, v, 1.5, 1.1, 0.9, 'b', 0.7); else { b.cyl('paint', 0x9aa2a4, u, y + H + 0.1, v, 0.24, 0.24, 1.2, 8); b.lathe('paint', 0x8a9294, u, y + H + 1.35, v, [[0.42, 0], [0, 0.25]], 8); } } } }
  return H;
}
/** hipped roof over a rectangle ring */
function hip(b: Builder, ring: number[], y: number, over: number, col: Col, slope = 0.42) {
  const P = pts(ring); const L1 = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), L2 = Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]); const u0 = P[0][0] - over, u1 = P[1][0] + over, v0 = P[0][1] - over, v1 = P[2][1] + over; const long = L1 >= L2; const s = Math.min(L1, L2) / 2 + over, h = s * slope; const c = [(u0 + u1) / 2, (v0 + v1) / 2];
  const a = long ? [u0 + s, y + h, c[1]] : [c[0], y + h, v0 + s], d = long ? [u1 - s, y + h, c[1]] : [c[0], y + h, v1 - s]; const p0 = [u0, y, v0], p1 = [u1, y, v0], p2 = [u1, y, v1], p3 = [u0, y, v1];
  if (long) { b.quad('roof', col, p1, p0, a, d); b.quad('roof', col, p3, p2, d, a); b.tri('roof', col, p0, p3, a); b.tri('roof', col, p2, p1, d); } else { b.quad('roof', col, p0, p3, d, a); b.quad('roof', col, p2, p1, a, d); b.tri('roof', col, p1, p0, a); b.tri('roof', col, p3, p2, d); }
}

// ───────────────────────────────────────── Fruit Passage (1913)
const BRICK: Col = 0xf0c694, WASH: Col = 0xf0d49c, RED: Col = 0xb4664c;
function turret(b: Builder, u: number, v: number, y: number, s: number, H: number, big: boolean) {
  const ring = rectRing(u - s / 2, v - s / 2, u + s / 2, v + s / 2); const P = pts(ring);
  for (let i = 0; i < 4; i++) b.onWall(P[i], P[(i + 1) % 4], y, (L) => {
    b.quad('brick', lin(BRICK, 0.6), [0, -0.8, 0], [L, -0.8, 0], [L, 0, 0], [0, 0, 0]);
    const o1: Open = { x: L / 2, y: 0.9, w: L * 0.36, h: 2.6, arch: true, seg: 8 }, o2: Open = { x: L / 2, y: 5.7, w: L * 0.34, h: 2.3, arch: true, seg: 8 };
    b.panel('brick', BRICK, 0, L, 0, 4.9, [o1], 0.25); b.window(o1, 0.25, 0x5a4634, 'glass', 0x3a2a16, 2, 3); b.surround('stucco', TRIM, o1, 0.2, 0.08, true);
    b.panel('plaster', WASH, 0, L, 4.9, H, [o2], 0.25); b.window(o2, 0.25, 0xe6e0d2, 'glass', 0x4a3418, 2, 3); b.surround('stucco', TRIM, o2, 0.18, 0.08, true);
    if (!b.detail) return;
    for (const x of [0.28, L - 0.28]) { b.box('brick', lin(BRICK, 0.94), x, 0, 0.08, 0.56, 4.7, 0.16, 'bk'); b.box('stucco', TRIM, x, 4.9, 0.06, 0.42, H - 5.5, 0.12, 'bk'); }
    b.lathe('stucco', TRIM, L / 2, 0, 0, [[0, 0]], 4); // keep material order stable
    b.atE(L / 2, H - 0.95, 0.03, Math.PI / 2, 0, 0, () => { b.lathe('stucco', TRIM, 0, 0, 0, [[0.42, 0], [0.5, 0.06], [0.58, 0.0]], 18); b.cyl('paint', RED, 0, 0, 0, 0.42, 0.42, 0.03, 18); });
  });
  b.sweep('stucco', TRIM, P, [[0, -0.1], [0.16, 0], [0.16, 0.2], [0, 0.25]], y + 4.8, true);
  b.sweep('stucco', TRIM, P, [[0, -0.35], [0.14, -0.28], [0.14, -0.1], [0.45, 0.12], [0.45, 0.3], [0.2, 0.36]], y + H, true);
  if (b.detail) for (let i = 0; i < 4; i++) b.onWall(P[i], P[(i + 1) % 4], y + H, (L) => { for (let k = 0; k <= 7; k++) b.box('stucco', TRIM, 0.15 + k * (L - 0.3) / 7, -0.3, 0.2, 0.16, 0.26, 0.32, 'k'); });
  // tent roof in tin with a flared foot, ball and pennant
  const h = big ? 4.6 : 3.2, e = s / 2 + 0.5; const lv: V2[] = [[e, 0.34], [e * 0.72, 0.95], [e * 0.36, h * 0.62], [0.12, h]];
  for (let i = 0; i < lv.length - 1; i++) { const [a, ya] = lv[i], [c, yc] = lv[i + 1]; const q = [[1, -1], [-1, -1], [-1, 1], [1, 1]]; for (let k = 0; k < 4; k++) { const m = q[k], n = q[(k + 1) % 4]; b.quad('roof', 0x5f7f6a, [u + m[0] * a, y + H + ya, v + m[1] * a], [u + n[0] * a, y + H + ya, v + n[1] * a], [u + n[0] * c, y + H + yc, v + n[1] * c], [u + m[0] * c, y + H + yc, v + m[1] * c]); } }
  b.lathe('metal', 0xc9a24a, u, y + H + h, v, [[0.05, 0], [0.16, 0.16], [0.05, 0.34], [0.02, 1.2]], 8);
  if (b.detail) { b.quad('metal', 0xc9a24a, [u, y + H + h + 0.8, v], [u + 0.6, y + H + h + 0.95, v], [u + 0.6, y + H + h + 1.0, v], [u, y + H + h + 1.15, v]); b.quad('metal', 0xc9a24a, [u + 0.6, y + H + h + 0.95, v], [u, y + H + h + 0.8, v], [u, y + H + h + 1.15, v], [u + 0.6, y + H + h + 1.0, v]); }
}
function* pavilion(b: Builder, f: Box4, y: number, seed: string, signs: Sign[]) {
  const r = rngFor('pav', seed); const T = 3.9, G = 4.9, H = 9.1; const P = pts(box(f));
  const names = ['ФРУКТИ', 'СУХОФРУКТИ', 'ЧАЙ · КАВА', 'М\'ЯСО', 'КОВБАСИ', 'ГОРІХИ', 'СИР', 'ХЛІБ', 'КОНСЕРВИ', 'РИБА', 'СПЕЦІЇ', 'ДІМ. ПТИЦЯ', 'КРУПИ', 'МЕД'];
  for (let i = 0; i < 4; i++) {
    yield; const A = P[i], B = P[(i + 1) % 4]; const long = i % 2 === 0;
    b.onWall(A, B, y, (L) => {
      const x0 = T - 0.3, x1 = L - T + 0.3; const n = Math.max(1, Math.round((x1 - x0) / (long ? 5.1 : 5.3))); const bw = (x1 - x0) / n; const c = (n - 1) / 2;
      b.quad('brick', lin(BRICK, 0.6), [x0, -0.8, 0], [x1, -0.8, 0], [x1, 0, 0], [x0, 0, 0]);
      for (let k = 0; k < n; k++) {
        const xa = x0 + k * bw, cx = xa + bw / 2; const mid = long && Math.abs(k - c) < 0.75;
        const o: Open = { x: cx, y: 0, w: Math.min(3.7, bw - 1.1), h: 4.15, arch: true, seg: 14 };
        b.panel('brick', BRICK, xa, xa + bw, 0, G, [o], 0.42, lin(BRICK, 0.7)); b.surround(k % 1 ? 'brick' : 'stucco', TRIM, o, 0.24, 0.1);
        const ys = o.h - o.w / 2; const kind = mid ? 'gate' : r() < 0.42 ? 'shut' : 'shop';
        if (b.detail) {
          if (kind !== 'shop' && !mid) b.box('stucco', TRIM, cx, o.h - 0.05, 0.14, 0.4, 0.62, 0.16, 'k'); // keystone
          const z = -0.42; // fanlight in the arch head
          const half = Builder.outline({ ...o, y: ys, h: o.w / 2 }).slice(1); b.polyXY('glass', litCol(r, 0.8), [...half], z);
          for (let q = 1; q < 6; q++) { const a = q / 6 * Math.PI; b.bar('paint', 0x4a3a2a, [cx, ys, z + 0.04], [cx + Math.cos(a) * o.w / 2, ys + Math.sin(a) * o.w / 2, z + 0.04], 0.06); }
          b.box('paint', 0x4a3a2a, cx, ys - 0.12, z + 0.05, o.w, 0.2, 0.12, '');
          if (kind === 'shut') { b.quad('corr', [0x8c9196, 0x5f7f6a, 0x7a8f9a, 0xa7604b][Math.floor(r() * 4)], [cx - o.w / 2, 0, z], [cx + o.w / 2, 0, z], [cx + o.w / 2, ys, z], [cx - o.w / 2, ys, z]); }
          else if (kind === 'shop') { const dw = 1.1; b.quad('glass', litCol(r, 0.85), [cx - o.w / 2, 0.55, z], [cx + o.w / 2 - dw, 0.55, z], [cx + o.w / 2 - dw, ys, z], [cx - o.w / 2, ys, z]); b.box('wood', [0x5f7f6a, 0x7a4a34, 0x3f5f7a][Math.floor(r() * 3)], cx - dw / 2, 0, z + 0.05, o.w - dw, 0.6, 0.14, 'k'); b.quad('glass', litCol(r, 0.9), [cx + o.w / 2 - dw, 0, z - 0.1], [cx + o.w / 2, 0, z - 0.1], [cx + o.w / 2, ys, z - 0.1], [cx + o.w / 2 - dw, ys, z - 0.1]); for (const x of [cx - o.w / 2 + 0.05, cx - 0.55, cx + o.w / 2 - dw, cx + o.w / 2 - 0.05]) b.box('paint', 0x4a3a2a, x, 0, z + 0.03, 0.09, ys, 0.1, 'b');
            signs.push({ x: cx, y: G - 0.36, z: 0.16, ry: 0, h: 0.52, w: bw - 1.0, text: names[Math.floor(r() * names.length)], style: r() < 0.5 ? 'shop_painted' : 'shop_modern' });
            // striped canvas awning
            const a0 = cx - o.w / 2 - 0.15, a1 = cx + o.w / 2 + 0.15; if (r() < 0.7) { const cs: Col[] = [[0x4f7f62, 0xefe4c8], [0xb5493a, 0xefe4c8], [0x3f6f9a, 0xefe4c8], [0xd9a24a, 0xf3eee2]][Math.floor(r() * 4)] as Col[]; const N = 10; for (let s = 0; s < N; s++) { const p = a0 + (a1 - a0) * s / N, q = a0 + (a1 - a0) * (s + 1) / N; const cc = cs[s % 2]; b.quad('tarp', cc, [p, 2.75, 1.5], [q, 2.75, 1.5], [q, 3.35, 0.05], [p, 3.35, 0.05]); b.quad('tarp', cc, [p, 2.5, 1.5], [q, 2.5, 1.5], [q, 2.75, 1.5], [p, 2.75, 1.5]); } for (const x of [a0, a1]) b.bar('paint', 0x55585a, [x, 2.75, 1.5], [x, 2.75, 0], 0.03); } }
          else { // carriage gate with forged leaves standing open
            b.quad('paint', 0x14110e, [cx - o.w / 2, 0, -2.5], [cx + o.w / 2, 0, -2.5], [cx + o.w / 2, ys, -2.5], [cx - o.w / 2, ys, -2.5]); for (const s of [-1, 1]) for (let q = 0; q < 8; q++) b.bar('paint', 0x22302b, [cx + s * (o.w / 2 - 0.06), 0.1, -0.42 + q * 0.2], [cx + s * (o.w / 2 - 0.06), 2.2 + q * 0.03, -0.42 + q * 0.2], 0.025); }
          b.box('brick', lin(BRICK, 0.9), xa, 0, 0.1, 0.7, G - 0.35, 0.2, 'bk'); b.box('stucco', TRIM, xa, ys - 0.2, 0.13, 0.82, 0.24, 0.28, 'k'); b.box('stone', 0xb9ad94, xa, 0, 0.13, 0.84, 0.6, 0.28, 'bk');
        } else b.polyXY('glass', 0x2a1e10, Builder.outline(o), 0.04);
        // upper floor: a triplet of narrow arched lights in a red-brick field
        const w3 = 0.98, g3 = 1.28; const op = [-1, 0, 1].map((s): Open => ({ x: cx + s * g3, y: G + 0.95, w: w3, h: s ? 2.1 : 2.45, arch: true, seg: 8 }));
        b.panel('plaster', WASH, xa, xa + bw, G, H, op, 0.28, lin(WASH, 0.72)); for (const w of op) { b.window(w, 0.28, 0xefe9dc, 'glass', litCol(r), 2, 3, 0.06); b.surround('stucco', TRIM, w, 0.13, 0.07); }
        if (b.detail) { b.box('stucco', TRIM, cx, G + 0.8, 0.1, g3 * 2 + w3 + 0.5, 0.15, 0.24, 'k'); b.box('brickred', RED, cx, G + 0.32, 0.03, g3 * 2 + w3 + 0.3, 0.42, 0.06, 'bk'); b.box('plaster', lin(WASH, 1.03), xa, G + 0.2, 0.08, 0.55, H - G - 0.55, 0.16, 'bk'); b.box('stucco', TRIM, xa, H - 0.65, 0.12, 0.7, 0.22, 0.24, 'k');
          for (let q = 0; q < 8; q++) b.box('stucco', TRIM, xa + (q + 0.5) * bw / 8, H - 0.34, 0.12, 0.2, 0.26, 0.24, 'k'); }
        if (mid) signs.push({ x: cx, y: G - 0.33, z: 0.14, ry: 0, h: 0.5, w: bw - 1, text: 'ФРУКТОВИЙ ПАСАЖ', style: 'shop_painted' });
      }
      b.quad('plaster', WASH, [0, 0, -0.01], [x0, 0, -0.01], [x0, H, -0.01], [0, H, -0.01]); b.quad('plaster', WASH, [x1, 0, -0.01], [L, 0, -0.01], [L, H, -0.01], [x1, H, -0.01]);
      if (long) { // curved central attic with the date
        const cx = L / 2, w = 3.6; const o: V2[] = [[cx - w, H], [cx + w, H], [cx + w, H + 0.9]]; for (let q = 0; q <= 12; q++) { const a = q / 12 * Math.PI; o.push([cx + Math.cos(a) * w * 0.72, H + 1.0 + Math.sin(a) * 1.5]); } o.push([cx - w, H + 0.9]);
        b.extrudeXY('plaster', WASH, o, -0.35, 0.12, true); const arc = o.slice(2); if (b.detail) for (let q = 0; q < arc.length - 1; q++) b.bar('stucco', TRIM, [arc[q][0], arc[q][1], 0.05], [arc[q + 1][0], arc[q + 1][1], 0.05], 0.5, 0.16);
        signs.push({ x: cx, y: H + 1.35, z: 0.16, ry: 0, h: 1.25, text: '1913', style: 'shop_painted' });
      }
    });
  }
  yield; b.sweep('stucco', TRIM, P, [[0, -0.12], [0.18, 0], [0.18, 0.16], [0, 0.24]], y + G, true);
  b.sweep('stucco', TRIM, P, [[0, -0.1], [0.16, 0], [0.5, 0.16], [0.5, 0.32], [0, 0.36]], y + H, true);
  b.sweep('plaster', WASH, P, [[0, 0.3], [0, 0.95], [-0.3, 0.95]], y + H, true);
  hip(b, rectRing(f.u0 + 0.35, f.v0 + 0.35, f.u1 - 0.35, f.v1 - 0.35), y + H + 0.45, 0, 0x9a5442, 0.36);
  if (b.detail) for (let k = 0; k < 5; k++) { const u = f.u0 + 14 + k * (f.u1 - f.u0 - 28) / 4; const v = (f.v0 + f.v1) / 2 + 2.6 * (k % 2 ? 1 : -1); b.box('brickred', 0xc07a5c, u, y + H + 1.2, v, 0.8, 1.7, 0.6); b.box('stucco', TRIM, u, y + H + 2.9, v, 1.0, 0.14, 0.8); }
  const s = T, i = T / 2 - 0.35; for (const [u, v] of [[f.u0 + i, f.v0 + i], [f.u1 - i, f.v0 + i], [f.u1 - i, f.v1 - i], [f.u0 + i, f.v1 - i]]) turret(b, u, v, y, s, 11.2, (u < -200 && v < -20) || (u > -60 && v < -20));
}
/** wall with an arch spanning a lane between two pavilions; a→b as in onWall */
function gateArch(b: Builder, a: V2, c: V2, y: number, text: string | null, signs: Sign[]) {
  b.onWall(a, c, y, (L) => {
    const o: Open = { x: L / 2, y: 0, w: Math.min(6.2, L - 1.6), h: L > 8 ? 6.3 : 4.9, arch: true, seg: 16 }; const H = L > 8 ? 8.0 : 6.6, t = 1.1;
    b.panel('brick', BRICK, 0, L, 0, H, [o], t, lin(BRICK, 0.75)); b.surround('stucco', TRIM, o, 0.3, 0.12); b.at(L, 0, -t, Math.PI, () => { b.panel('brick', BRICK, 0, L, 0, H, [{ ...o, x: L - o.x }], 0.01); b.surround('stucco', TRIM, { ...o, x: L - o.x }, 0.3, 0.12); });
    b.box('stucco', TRIM, L / 2, H, -t / 2, L, 0.3, t + 0.5, '');
    const w = Math.min(3.2, L * 0.36); b.extrudeXY('plaster', WASH, [[L / 2 - w, H + 0.3], [L / 2 + w, H + 0.3], [L / 2 + w, H + 1.4], [L / 2 + w * 0.6, H + 1.4], [L / 2 + w * 0.6, H + 2.0], [L / 2 - w * 0.6, H + 2.0], [L / 2 - w * 0.6, H + 1.4], [L / 2 - w, H + 1.4]], -t + 0.2, -0.2, true);
    if (b.detail) { b.bar('metal', 0xc9a24a, [L / 2, H + 2, -t / 2], [L / 2, H + 3.1, -t / 2], 0.06); // forged gate leaves, open against the piers, and a grille in the arch
      const ys = o.h - o.w / 2; for (let q = 1; q < 12; q++) { const ang = q / 12 * Math.PI; b.bar('paint', 0x22302b, [L / 2 + Math.cos(ang) * 0.9, ys + Math.sin(ang) * 0.9, -t / 2], [L / 2 + Math.cos(ang) * o.w / 2, ys + Math.sin(ang) * o.w / 2, -t / 2], 0.035); } for (let q = 0; q < 14; q++) { const a0 = q / 14 * Math.PI, a1 = (q + 1) / 14 * Math.PI; for (const R of [0.9, o.w / 2 * 0.7]) b.bar('paint', 0x22302b, [L / 2 + Math.cos(a0) * R, ys + Math.sin(a0) * R, -t / 2], [L / 2 + Math.cos(a1) * R, ys + Math.sin(a1) * R, -t / 2], 0.04); } b.box('paint', 0x22302b, L / 2, ys - 0.05, -t / 2, o.w, 0.08, 0.06, '');
      for (const s of [-1, 1]) for (let q = 0; q < 12; q++) { const x = L / 2 + s * (o.w / 2 + 0.05), z = 0.15 + q * 0.2; b.bar('paint', 0x22302b, [x, 0.08, z], [x, 2.6 + 0.5 * Math.sin(q / 11 * 1.57), z], 0.03); } }
    if (text) for (const s of [0, 1]) signs.push(s ? { x: L / 2, y: H - 0.72, z: -t - 0.05, ry: Math.PI, h: 0.75, w: L * 0.8, text, style: 'shop_painted' } : { x: L / 2, y: H - 0.72, z: 0.05, ry: 0, h: 0.75, w: L * 0.8, text, style: 'shop_painted' });
  });
}
export function* fruitPassage(b: Builder, g: Ground, emit: (y: number, fn: (list: Sign[]) => void) => void) {
  const D = 0; const list: [Box4, string][] = [[FP.pavA, 'A'], [FP.pavB, 'B'], [FP.pavC, 'C'], [FP.pavD, 'D']];
  for (const [f, s] of list) { yield; const [u, v] = mid(f); const y = g(u, v) + 0.05 + D; let sink: Sign[] = []; emit(y, (sg) => { sink = sg; }); yield* pavilion(b, f, y, s, sink); }
  yield; const y1 = g(-131.8, -16); emit(y1, (sg) => { gateArch(b, [FP.pavA.u1, -30.6], [FP.pavC.u0, -31.4], y1, 'ФРУКТОВИЙ ПАСАЖ', sg); gateArch(b, [FP.pavD.u0, 0.6], [FP.pavB.u1, 0.6], y1, 'ПРИВОЗ', sg); });
  const y2 = g(-217, -15); emit(y2, (sg) => gateArch(b, [-216.4, FP.pavB.v0], [-216.6, FP.pavA.v1], y2, null, sg)); const y3 = g(-45, -15); emit(y3, (sg) => gateArch(b, [-44.9, FP.pavC.v1], [-44.8, FP.pavD.v0], y3, null, sg));
}

// ───────────────────────────────────────── big steel roofs
function* gableRow(b: Builder, vals: number[], axis: 'u' | 'v', p0: number, p1: number, yE: number, seed: string, cols: Col[]) {
  // vals = valley lines across; ridge runs along `axis`' other direction p0..p1
  const P = (c: number, y: number, p: number) => (axis === 'v' ? [c, y, p] : [p, y, c]); const fl = axis === 'u'; const r = rngFor('gable', seed);
  const face = (mat: string, col: Col, c0: number, y0: number, c1: number, y1: number, a: number, e: number) => { const q = [P(c0, y0, a), P(c0, y0, e), P(c1, y1, e), P(c1, y1, a)]; if (fl === c1 > c0) q.reverse(); const l = Math.hypot(c1 - c0, y1 - y0); const uv = fl === c1 > c0 ? [a, l, e, l, e, 0, a, 0] : [a, 0, e, 0, e, l, a, l]; b.quad(mat, col, q[0], q[1], q[2], q[3], uv); };
  for (let i = 0; i < vals.length - 1; i++) {
    yield;     const a = vals[i], e = vals[i + 1], m = (a + e) / 2, h = Math.min(2.9, (e - a) * 0.2); const N = Math.round((p1 - p0) / 3.1); const st = (p1 - p0) / N;
    for (let k = 0; k < N; k++) { // sheets: every fourth one is translucent plastic, so light falls in stripes
      const s0 = p0 + k * st, s1 = s0 + st; const c = lin(cols[Math.floor(r() * cols.length)], 0.92 + 0.16 * r()); const tr = b.detail && (k + i) % 4 === 2;
      for (const [x0, x1] of [[a, m], [e, m]]) { if (tr) { const f = 0.16, g = 0.84; const ip = (t: number) => [x0 + (x1 - x0) * t, yE + h * t]; const A = ip(0), B = ip(f), C = ip(g), D = ip(1); face('corr', c, A[0], A[1], B[0], B[1], s0, s1); face('poly', [0xe6e2b8, 0xcfe0c4, 0xd9e6e6][Math.floor(r() * 3)], B[0], B[1], C[0], C[1], s0, s1); face('corr', c, C[0], C[1], D[0], D[1], s0, s1); } else face('corr', c, x0, yE, x1, yE + h, s0, s1); }
    }
    if (b.detail) { b.bar('paint', 0x6a6f70, P(m, yE + h + 0.05, p0), P(m, yE + h + 0.05, p1), 0.4, 0.05);
      const nT = Math.round((p1 - p0) / 6.6); for (let k = 0; k <= nT; k++) { const p = p0 + (p1 - p0) * k / nT; const c: Col = 0x5a6468; b.bar('paint', c, P(a, yE - 0.12, p), P(m, yE + h - 0.12, p), 0.1); b.bar('paint', c, P(e, yE - 0.12, p), P(m, yE + h - 0.12, p), 0.1); b.bar('paint', c, P(a, yE - 0.2, p), P(e, yE - 0.2, p), 0.09); b.bar('paint', c, P(m, yE - 0.2, p), P(m, yE + h - 0.1, p), 0.06); for (const t of [0.25, 0.5, 0.75]) for (const s of [a, e]) { const x = s + (m - s) * t; b.bar('paint', c, P(x, yE - 0.2, p), P(x, yE + h * t - 0.12, p), 0.045); if (t < 0.7) b.bar('paint', c, P(x, yE + h * t - 0.12, p), P(s + (m - s) * (t + 0.25), yE - 0.2, p), 0.045); } } }
    for (const p of [p0, p1]) { const q = [P(a, yE, p), P(e, yE, p), P(m, yE + h, p)]; b.tri('corr', 0x9aa4a4, q[0], q[1], q[2]); }
  }
  for (const c of vals) if (b.detail) b.bar('paint', 0x7a8284, P(c, yE - 0.05, p0), P(c, yE - 0.05, p1), 0.24, 0.16);
}
export interface LampPt { u: number; v: number; y: number; color: number; range: number; k: number }
export function* bigRoofs(b: Builder, g: Ground, L: Layout, lamps: LampPt[], signs: (y: number, s: Sign) => void) {
  const E = FP.roofE, W = FP.roofW; const yE = g(...mid(E)) + 4.6, yW = g(...mid(W)) + 4.4;
  yield* gableRow(b, VALLEYS_E, 'v', E.v0, E.v1, yE, 'E', [0x9fb0a8, 0x8fa4a0, 0xa9b3ac, 0x7f9a94]); yield* gableRow(b, VALLEYS_W, 'u', W.u0, W.u1, yW, 'W', [0x8fa0b0, 0x9aa6ae, 0x7f93a6, 0xa6a89e]);
  const post = (u: number, v: number, top: number) => { const y = g(u, v); b.box('paint', 0x4f6a78, u, y, v, 0.2, top - y - 0.1, 0.2, 'bt', 0.7); if (b.detail) { b.box('concrete', 0x9a958a, u, y - 0.2, v, 0.5, 0.65, 0.5, 'b', 0.7); b.box('paint', 0xe0b83a, u, y + 0.45, v, 0.206, 0.5, 0.206, 'bt'); } };
  yield; const pE = (i: number) => E.v0 + (E.v1 - E.v0) * i / 9; for (const c of VALLEYS_E.slice(1)) for (let i = 0; i <= 9; i++) if (c > FISH_U1 || (i > 0 && i < 9)) post(c, pE(i), yE);
  const pW = (i: number) => W.u0 + (W.u1 - W.u0) * i / 22; yield; for (const c of VALLEYS_W) { yield; for (let i = 0; i <= 22; i++) post(pW(i), c, yW); }
  // ── fish hall enclosure: whitewashed brick arcade on the west, north and south sides and towards the vegetables
  const y = g(62, 37); const H = yE - y - 0.15; const X0 = E.u0, X1 = FISH_U1, Z0 = E.v0, Z1 = E.v1; const R = pts(rectRing(X0, Z0, X1, Z1));
  yield; for (let i = 0; i < 4; i++, yield) b.onWall(R[i], R[(i + 1) % 4], y, (len) => {
    const n = Math.round(len / 4.45), bw = len / n;
    for (const back of [0, 1]) b.at(back ? len : 0, 0, back ? -0.5 : 0, back ? Math.PI : 0, () => {
      for (let k = 0; k < n; k++) { const c = (k + 0.5) * bw; const op: Open = { x: c, y: 0, w: bw - 1.25, h: 3.75, arch: true, seg: 12 }; const inner = !!back; b.panel(inner ? 'tile' : 'plaster', inner ? 0xe6ece8 : 0xe9e2d0, k * bw, (k + 1) * bw, 0, H, [op], 0.25, 0xd9d6ca); b.surround('stucco', inner ? 0xdfe6e4 : 0x7fa6b8, op, 0.2, 0.06); if (!b.detail) continue; b.box(inner ? 'tile' : 'tile', inner ? 0x7fa6c2 : 0x6f9ab4, k * bw + (k === 0 ? 0.31 : 0), 0, 0.02, k === 0 ? 0.62 : 1.25, 1.25, 0.04, 'bk'); if (k === n - 1) b.box('tile', 0x7fa6c2, len - 0.31, 0, 0.02, 0.62, 1.25, 0.04, 'bk'); }
      if (!b.detail) return; if (!back) for (let k = 0; k <= n; k++) b.box('plaster', 0xf3eee2, Math.min(len - 0.2, Math.max(0.2, k * bw)), 1.25, 0.06, 0.4, H - 1.5, 0.12, 'bk');
    });
    if (!b.detail) return; b.quad('plaster', 0xe9e2d0, [0, -0.6, 0.0], [len, -0.6, 0], [len, 0, 0], [0, 0, 0]); b.box('stucco', 0xf3eee2, len / 2, H - 0.3, 0.12, len, 0.25, 0.24, 'k');
  });
  const s0 = Math.PI / 2; void s0; signs(y, { x: X0 - 0.1, y: 4.15, z: (Z0 + Z1) / 2, ry: -Math.PI / 2, h: 0.62, text: 'РИБНИЙ КОРПУС', style: 'shop_painted' }); signs(y, { x: (X0 + X1) / 2, y: 4.15, z: Z1 + 0.1, ry: 0, h: 0.62, text: 'РИБНИЙ КОРПУС', style: 'shop_painted' }); signs(y, { x: (X0 + X1) / 2, y: 4.15, z: Z0 - 0.1, ry: Math.PI, h: 0.62, text: 'РИБА · РАКИ · МІДІЇ', style: 'shop_painted' }); signs(y, { x: X1 + 0.1, y: 4.15, z: (Z0 + Z1) / 2, ry: Math.PI / 2, h: 0.62, text: 'РИБНИЙ КОРПУС', style: 'shop_painted' });
  yield; if (!b.detail) return;
  // wet floor with drains
  const N = 6; for (let i = 0; i < N; i++) for (let j = 0; j < 10; j++) { const u0 = X0 + (X1 - X0) * i / N, u1 = X0 + (X1 - X0) * (i + 1) / N, v0 = Z0 + (Z1 - Z0) * j / 10, v1 = Z0 + (Z1 - Z0) * (j + 1) / 10; const q = (u: number, v: number) => [u, g(u, v) + 0.075, v]; b.quad('wet', 0xb4bcb8, q(u0, v1), q(u1, v1), q(u1, v0), q(u0, v0)); }
  // hanging lamps along every aisle and over the counters, price boards in the fish hall
  yield; for (const a of L.aisles) { if (!/^(fish|veg|west)-\d/.test(a.id)) continue; const [p, q] = a.pts; const len = Math.hypot(q[0] - p[0], q[1] - p[1]); const n = Math.max(2, Math.round(len / 7.5)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; const u = p[0] + (q[0] - p[0]) * t, v = p[1] + (q[1] - p[1]) * t; if (u > 133 || u < -200) continue; const top = u > 45 ? yE : yW; const fish = a.id.startsWith('fish'); const yy = top - 1.35; b.bar('paint', 0x222426, [u, yy + 0.2, v], [u, top - 0.2, v], 0.02); b.lathe('paint', fish ? 0xe6e2d6 : 0x3f6a58, u, yy, v, [[0.3, 0], [0.12, 0.14], [0.05, 0.24]], 10); b.lathe('paint', 0xe6e2d6, u, yy, v, [[0.05, 0.2], [0.12, 0.12], [0.29, -0.01]], 10); b.lathe('lit', fish ? 0xeaf2ff : 0xffd9a0, u, yy - 0.06, v, [[0, 0], [0.07, 0.03], [0.07, 0.1], [0, 0.14]], 7); lamps.push({ u, v, y: yy - 0.1, color: fish ? 0xe4eeff : 0xffcf90, range: 11, k: 0.75 }); } }
  const boards = ['Бички 120\nТюлька 60', 'Глоса 220\nКамбала 450', 'СВІЖА РИБА\nщодня з 6:00', 'Раки живі\nвеликі 250', 'Скумбрія\nХЕК · ЛОСОСЬ', 'Чистимо рибу\n10 грн/кг'];
  L.islands.filter((i) => i.area === 'fish').forEach((is, k) => { for (let v = is.from + 4; v < is.to - 2; v += 6.8) { const t = boards[Math.floor(rngFor('board', k, v)() * boards.length)]; const gy = g(is.at, v); b.box('paint', 0x2f3a36, is.at, gy + 2.45, v, 0.05, 0.72, 1.9, ''); for (const s of [-0.7, 0.7]) b.bar('paint', 0x55585a, [is.at, gy + 3.1, v + s], [is.at, yE - 0.2, v + s], 0.02); for (const s of [-1, 1]) signs(gy, { x: is.at + s * 0.04, y: 2.81, z: v, ry: s * Math.PI / 2, h: 0.62, w: 1.75, text: t, style: 'chalk_price' }); } });
  // steel frames + canvas valances over the islands in the other rows
  const VC: Col[] = [0x4f7f62, 0x3f6f9a, 0xb5493a, 0xe6cf8e, 0xefe4c8]; for (const is of L.islands) { yield; if (is.area !== 'veg' && is.area !== 'west') continue; const hp = is.area === 'west' ? 2.02 : 1.9; const r = rngFor('val', is.at, is.from); const n = Math.max(1, Math.round((is.to - is.from) / 5.6)); for (let i = 0; i < n; i++) { const p0 = is.from + (is.to - is.from) * i / n, p1 = is.from + (is.to - is.from) * (i + 1) / n - 0.06; const c = VC[Math.floor(r() * 5)], c2 = VC[(Math.floor(r() * 4) + 1) % 5]; const Q = (o: number, y: number, p: number) => { const u = is.axis === 'v' ? is.at + o : p, v = is.axis === 'v' ? p : is.at + o; return [u, g(is.axis === 'v' ? is.at : (p0 + p1) / 2, is.axis === 'v' ? (p0 + p1) / 2 : is.at) + y, v]; };
      for (const s of [-1, 1]) { b.bar('paint', 0x6a7478, Q(s * hp, 0, p0), Q(s * hp, 2.42, p0), 0.05); b.bar('paint', 0x6a7478, Q(s * hp, 2.42, p0), Q(s * hp, 2.42, p1 + 0.06), 0.05); b.quad('tarp', c, Q(s * (hp + 0.45), 2.12, p0), Q(s * (hp + 0.45), 2.12, p1), Q(s * (hp + 0.45), 2.44, p1), Q(s * (hp + 0.45), 2.44, p0)); } b.bar('paint', 0x6a7478, Q(-hp, 2.42, p0), Q(hp, 2.42, p0), 0.05); void c2; } }
}

// ───────────────────────────────────────── tarpaulins and umbrellas of the open rows
const TARP: Col[] = [0x3f74a8, 0x4a82b4, 0x4f7f62, 0xe9e2cc, 0xd9a24a, 0xb5493a, 0xefe4c8, 0x6f9ab4];
export function* openCovers(b: Builder, g: Ground, L: Layout, lamps: LampPt[]) {
  const umbrella = (u: number, v: number, r: Rng) => { const stand = offPaths(u, v, 0.1); const y = g(u, v), c = TARP[Math.floor(r() * 8)], c2: Col = r() < 0.5 ? 0xf3eee2 : c; const R = 1.65, h = 2.6 + 0.3 * r(), t = 0.1 * (r() - 0.5); const N = 8; if (!stand) return; const P = (a: number, k: number, yy: number) => [u + Math.cos(a) * k + t * yy * 0.4, y + yy + t * Math.cos(a) * k, v + Math.sin(a) * k]; for (let i = 0; i < N; i++) { const a = i / N * 6.2832 + 0.2, e = (i + 1) / N * 6.2832 + 0.2, c0 = i % 2 ? c : c2; b.quad('tarp', c0, P(e, R, h - 0.42), P(a, R, h - 0.42), P(a, 0.8, h - 0.12), P(e, 0.8, h - 0.12)); b.tri('tarp', c0, P(e, 0.8, h - 0.12), P(a, 0.8, h - 0.12), P(0, 0, h)); if (b.detail) b.quad('tarp', c0, P(e, R, h - 0.6), P(a, R, h - 0.6), P(a, R, h - 0.42), P(e, R, h - 0.42)); } if (!b.detail) return; b.bar('paint', 0xd9d6ca, [u, y, v], P(0, 0, h + 0.06), 0.045); b.cyl('concrete', 0xb0aba0, u, y, v, 0.26, 0.22, 0.1, 10); };
  /** a sagging sheet: `at(o, p)` gives plan points, o across −1…1, p along 0…1 */
  const sheet = (at: (o: number, p: number) => V2, hgt: (o: number, p: number) => number, c: Col, r: Rng, tin: boolean, flip: boolean, nA: number, nB: number, pc: Col) => { const S = (i: number, j: number) => { const [u, v] = at(-1 + 2 * i / nA, j / nB); return [u, hgt(-1 + 2 * i / nA, j / nB), v]; };
    for (let i = 0; i < nA; i++) for (let j = 0; j < nB; j++) { const q = [S(i, j), S(i, j + 1), S(i + 1, j + 1), S(i + 1, j)]; if (flip) q.reverse(); b.quad(tin ? 'corr' : 'tarp', tin ? 0xa9a79a : lin(r() < 0.13 ? pc : c, 0.9 + 0.16 * r()), q[0], q[1], q[2], q[3]); } };
  for (const is of L.islands) {
    yield; if (is.cover === 'hall') continue; const r = rngFor('cover', is.area, is.at, is.from); const Q = (o: number, p: number): V2 => (is.axis === 'v' ? [is.at + o, p] : [p, is.at + o]);
    if (is.cover === 'umbrella') { const n = Math.max(1, Math.round((is.to - is.from) / 2.7)); for (let i = 0; i < n; i++) { const p = is.from + (is.to - is.from) * (i + 0.5) / n; for (const s of [-1, 1]) { const q = Q(s * 1.5, p + (r() - 0.5) * 0.5); umbrella(q[0], q[1], r); } } }
    else { let p = is.from - 0.5; const hi = 0.32 * (Math.abs(Math.round(is.at * 3.1)) % 3); while (p < is.to - 0.6) { const len = Math.min(3.6 + r() * 3.4, is.to + 0.5 - p); const c = TARP[Math.floor(r() * 8)], pc = TARP[Math.floor(r() * 8)]; const tin = r() < 0.14; const hh = 2.62 + hi + 0.2 * r(), W = 2.75 + 0.45 * r(); const cc = g(...Q(0, p + len / 2)), p1 = p;
        sheet((o, k) => Q(o * W, p1 + len * k), (o, k) => cc + hh + 0.6 - Math.abs(o) * W * 0.2 - (tin ? 0 : 0.2 * Math.sin(Math.PI * k) * (0.4 + Math.abs(Math.cos(o * 4)) * 0.6)), c, r, tin, is.axis === 'u', b.detail ? 6 : 2, b.detail ? 3 : 1, pc);
        if (b.detail) { const eh = cc + hh + 0.6 - W * 0.2, ph = cc + hh + 0.22; for (const s of [-1, 1]) { const e0 = Q(s * 1.9, p + 0.05), e1 = Q(s * 1.9, p + len - 0.05); if (offPaths(e0[0], e0[1], 0.06)) b.bar('paint', 0x7a7468, [e0[0], g(...e0), e0[1]], [e0[0], ph, e0[1]], 0.05); b.bar('paint', 0x7a7468, [e0[0], ph - 0.03, e0[1]], [e1[0], ph - 0.03, e1[1]], 0.035);
            const f0 = Q(s * W, p + 0.02), f1 = Q(s * W, p + len - 0.02); if (!tin) b.quad('tarp', lin(c, 0.9), [f0[0], eh - 0.22, f0[1]], [f1[0], eh - 0.26, f1[1]], [f1[0], eh, f1[1]], [f0[0], eh, f0[1]]); }
          const q = Q(0, p + len / 2); b.lathe('lit', 0xffd9a0, q[0], cc + 2.3, q[1], [[0, 0], [0.05, 0.03], [0.04, 0.1], [0, 0.13]], 6); b.bar('paint', 0x222426, [q[0], cc + 2.43, q[1]], [q[0], cc + hh + 0.4, q[1]], 0.012); lamps.push({ u: q[0], v: q[1], y: cc + 2.25, color: 0xffcf90, range: 8, k: 0.55 }); }
        p += len + (r() < 0.2 ? 0.4 : -0.12); } }
  }
  // ── sheets laced from row to row above the aisles: two thirds of the sky is gone
  for (const a of L.aisles) { if (!/^(yard-(?!n|s|x)|dairy-\d|lane-\d|mid-|main|south-1)/.test(a.id)) continue; yield; const r = rngFor('lace', a.id); for (let i = 1; i < a.pts.length; i++) { const A = a.pts[i - 1], B = a.pts[i], len = Math.hypot(B[0] - A[0], B[1] - A[1]), du = (B[0] - A[0]) / len, dv = (B[1] - A[1]) / len; let p = i === 1 && a.id === 'main' ? 12 : 1.5 + r() * 2;
      while (p < len - 2) { const l = Math.min(len - 0.5 - p, 2.6 + r() * 3.6); if (r() < 0.68) { const p0 = p, W = a.width / 2 + 0.5 + r() * 0.5, c = TARP[Math.floor(r() * 8)], cc = g(A[0] + du * (p + l / 2), A[1] + dv * (p + l / 2)), hh = 3.28 + 0.42 * r(), sk = (r() - 0.5) * 0.9, tl = (r() - 0.5) * 0.3; sheet((o, k) => [A[0] + du * (p0 + l * k + o * sk) - dv * o * W, A[1] + dv * (p0 + l * k + o * sk) + du * o * W], (o, k) => cc + hh + o * tl - 0.24 * (1 - o * o) * (0.5 + 0.5 * Math.sin(Math.PI * k)), c, r, false, false, b.detail ? 4 : 1, b.detail ? 3 : 1, TARP[Math.floor(r() * 8)]);
          if (b.detail) for (const o of [-1, 1]) for (const k of [0, 1]) { const u = A[0] + du * (p + l * k + o * sk) - dv * o * W, v = A[1] + dv * (p + l * k + o * sk) + du * o * W; b.bar('paint', 0xcfc6b0, [u, cc + hh + o * tl, v], [u - dv * o * 0.7, cc + hh - 0.35, v + du * o * 0.7], 0.012); } }
        p += l + 0.15 + r() * 0.9; } } }
  yield; const r = rngFor('umb-line'); for (const s of L.stalls) if ((s.area === 'front' || s.area === 'passage' || (s.cover === 'umbrella' && !L.islands.some((q) => q.area === s.area && q.cover === 'umbrella' && Math.abs((q.axis === 'v' ? s.u : s.v) - q.at) < 1.5))) && r() < (s.area === 'passage' ? 0.55 : 0.95)) umbrella(s.u - Math.sin(s.a) * 0.35, s.v - Math.cos(s.a) * 0.35, r);
}
/** the ways in: brick posts, a steel lattice arch and the name of the place on both sides */
export function* gates(b: Builder, g: Ground, list: Sign[]) {
  for (const q of GATES) { yield; const y = g(q.u, q.v), H = q.big ? 4.3 : 3.5, X = q.half + 0.27, T = 0.54; b.at(q.u, y, q.v, q.a, () => {
    for (const s of [-1, 1]) { b.box('brick', 0xd9c49a, s * X, -0.3, 0, T, H + 0.3, T, 'b'); b.box('stucco', 0xf3eee2, s * X, 0, 0, T + 0.1, 0.5, T + 0.1, 'b'); b.box('stucco', 0xf3eee2, s * X, H, 0, T + 0.16, 0.16, T + 0.16, ''); if (b.detail) b.lathe('stucco', 0xf3eee2, s * X, H + 0.16, 0, [[0.05, 0], [0.19, 0.1], [0.2, 0.22], [0.1, 0.38], [0, 0.42]], 12); }
    if (!b.detail) { b.box('paint', 0x24563f, 0, H - 0.55, 0, 2 * X, 1.1, 0.12, ''); return; }
    const N = 14, rise = q.big ? 1.25 : 0.7, y0 = H - 0.5, C: Col = 0x24563f; const A = (i: number, k: number): number[] => { const x = -X + 2 * X * i / N; return [x, y0 + rise * Math.sin(Math.PI * i / N) + k, 0]; };
    for (const z of [-0.13, 0.13]) for (let i = 0; i < N; i++) { const p = A(i, 0.62), e = A(i + 1, 0.62), l = A(i, 0), m = A(i + 1, 0); for (const w of [p, e, l, m]) w[2] = z; b.bar('paint', C, p, e, 0.06); b.bar('paint', C, l, m, 0.06); b.bar('paint', C, i % 2 ? p : l, i % 2 ? m : e, 0.035); }
    const bw = q.big ? 3.7 : 2.7, bh = q.big ? 0.98 : 0.62, by = y0 + rise + (q.big ? -0.1 : 0.05); b.box('paint', 0xf0e6cc, 0, by, 0, bw, bh, 0.34, '', 0.95); b.box('paint', 0x9a2a22, 0, by - 0.05, 0, bw + 0.12, 0.05, 0.4, ''); b.box('paint', 0x9a2a22, 0, by + bh, 0, bw + 0.12, 0.05, 0.4, '');
    // forged leaves folded back against the posts, a string of small flags
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const z = -0.32 - i * 0.17; b.bar('paint', 0x22302b, [s * (X + 0.05), 0.1, z], [s * (X + 0.05), 2.1 + 0.35 * Math.sin(i / 8 * 1.57), z], 0.028); if (i < 8) for (const h of [0.25, 1.9]) b.bar('paint', 0x22302b, [s * (X + 0.05), h, z], [s * (X + 0.05), h, z - 0.17], 0.03); }
    if (q.big) for (let i = 0; i < 17; i++) { const x = -X + 0.3 + i * (2 * X - 0.6) / 16, fy = y0 - 0.05 + 0.9 * rise * Math.sin(Math.PI * (x + X) / (2 * X)); b.tri('tarp', [0x3f6f9a, 0xe6b83a, 0xb5493a, 0xf3eee2, 0x4f7f62][i % 5], [x - 0.09, fy, 0.16], [x + 0.09, fy, 0.16], [x, fy - 0.24, 0.17]); }
    const c = Math.cos(q.a), sn = Math.sin(q.a); for (const s of [1, -1]) { list.push({ x: q.u + s * 0.18 * sn, y: y + by + bh / 2, z: q.v + s * 0.18 * c, ry: q.a + (s > 0 ? 0 : Math.PI), h: bh * 0.92, w: bw - 0.15, text: q.text, style: 'shop_soviet', variant: 0 }); if (q.big) for (const t of [-1, 1]) { const lx = t * X, lz = s * (T / 2 + 0.012); list.push({ x: q.u + lx * c + lz * sn, y: y + 2.5, z: q.v - lx * sn + lz * c, ry: q.a + (s > 0 ? 0 : Math.PI), h: 0.5, w: 0.5, text: t * s > 0 ? 'РИБА\nпрямо' : 'М\'ЯСО\nСИР →', style: 'chalk_price' }); } }
  }); }
}

// ───────────────────────────────────────── halls, shops, Novyi Pryvoz
export const RINGS = {
  meat: [81.4, -26.2, 121.8, -26.5, 121.9, -14.9, 122.0, -5.3, 109.0, -5.2, 109.0, 1.5, 80.9, 1.7, 64.8, 1.9, 64.8, -4.8, 40.7, -4.6, 40.5, -25.8],
  dairy: [222.2, -29.7, 222.0, -15.0, 215.2, -15.0, 215.0, -1.1, 221.9, -1.0, 221.7, 14.0, 148.4, 13.3, 148.6, 1.3, 150.2, 1.3, 150.4, -19.5, 148.7, -19.5, 148.8, -30.4],
  bent: [-27.8, 36.1, -21.5, 36.6, -12.8, 36.9, -3.9, 38.8, 4.1, 43.3, 9.2, 41.0, 8.8, 37.4, 21.9, 37.1, 22.8, 52.3, 19.3, 53.1, 27.0, 60.5, 23.7, 66.7, 19.1, 62.3, 6.5, 53.3, -5.7, 48.1, -14.8, 45.7, -26.7, 45.9],
};
export function* halls(b: Builder, g: Ground, signs: (y: number, s: Sign) => void) {
  const W = (h: number, w: number, oh: number, sill: number, arch = false, kind: Floor['kind'] = 'win'): Floor => ({ h, w, oh, sill, arch, kind });
  const ym = g(80, -12) + 0.1; yield* building(b, RINGS.meat, ym, { mat: 'plaster', col: 0xe6d6ac, bay: 4.7, seed: 'meat', pil: true, floors: [W(4.6, 2.6, 3.5, 0, false, 'shop'), W(4.6, 2.4, 3.3, 0.7, true)], parapet: 1.1 });
  signs(ym, { x: 80, y: 9.75, z: -26.45, ry: Math.PI, h: 0.95, text: "М'ЯСНИЙ КОРПУС", style: 'shop_soviet' }); signs(ym, { x: 86, y: 9.75, z: 1.75, ry: 0, h: 0.95, text: "М'ЯСНИЙ КОРПУС", style: 'shop_soviet' });
  yield; const yd = g(185, -8) + 0.1; yield* building(b, RINGS.dairy, yd, { mat: 'plaster', col: 0xb9c9c4, bay: 4.9, seed: 'dairy', pil: true, floors: [W(4.4, 3.0, 3.4, 0, false, 'shop'), W(3.8, 2.6, 2.4, 0.8), W(3.6, 2.6, 2.3, 0.7)], parapet: 0.9 });
  signs(yd, { x: 185, y: 12.35, z: 13.75, ry: 0, h: 1.0, text: 'МОЛОЧНИЙ КОРПУС', style: 'shop_soviet' }); signs(yd, { x: 185, y: 12.35, z: -30.15, ry: Math.PI, h: 1.0, text: 'МОЛОЧНИЙ КОРПУС', style: 'shop_soviet' }); signs(yd, { x: 148.3, y: 12.35, z: -25, ry: -Math.PI / 2, h: 0.7, text: 'БРИНЗА · СИР', style: 'shop_painted' });
  const S: [Box4, string, Col, Floor[], 'hip' | 'flat', string?][] = [
    [FP.small1, 's1', 0xd9a08b, [W(4, 2.4, 2.9, 0, false, 'shop'), W(3.6, 1.5, 2.1, 0.8)], 'hip'], [FP.small2, 's2', 0xe6cf8e, [W(4, 2.4, 2.9, 0, false, 'shop'), W(3.6, 1.5, 2.1, 0.8)], 'hip'], [FP.low365, 'l1', 0xefe4c8, [W(3.5, 2.6, 2.5, 0, false, 'shut')], 'flat'], [FP.low366, 'l2', 0xa9bbc9, [W(4, 2.6, 2.7, 0, false, 'shop')], 'hip'], [FP.low367, 'l3', 0xe9e2d0, [W(4.4, 2.8, 3, 0, false, 'shut')], 'flat'],
    [FP.kiosksN1, 'k1', 0xd8d3c6, [W(3.4, 2.5, 2.4, 0, false, 'shop')], 'flat'], [FP.kiosksN0, 'k0', 0xd8d3c6, [W(3.4, 2.5, 2.4, 0, false, 'shut')], 'flat'], [FP.kiosksN2, 'k2', 0xe6cf8e, [W(3.4, 2.5, 2.4, 0, false, 'shop')], 'flat'], [FP.shopsS, 'ss', 0xefe4c8, [W(3.9, 2.8, 2.7, 0, false, 'shop')], 'flat'], [FP.shopsS2, 'ss2', 0xb9c9a3, [W(3.9, 2.8, 2.7, 0, false, 'shop')], 'flat'], [FP.police, 'pl', 0xa9bbc9, [W(3.4, 1.4, 1.7, 0.9), W(3.1, 1.4, 1.6, 0.9)], 'hip'], [FP.stripE, 'se', 0xe9e2d0, [W(3.5, 2.6, 2.6, 0, false, 'shop')], 'flat'] ];
  for (const [f, s, col, floors, roof] of S) { yield; yield* building(b, box(f), g(...mid(f)) + 0.08, { mat: 'plaster', col, bay: 3.6, seed: s, floors, roof, roofCol: s === 's2' ? 0x5f7f6a : 0x8e4b3a, parapet: 0.5 }); }
  { const ye = g(223, 78) + 0.08; const t = ['КВІТИ', 'АПТЕКА', 'НАСІННЯ', 'ПРОДУКТИ', 'ОПТИКА', 'ТЮТЮН · ПРЕСА', 'РЕМОНТ ВЗУТТЯ', 'КЛЮЧІ', 'РИБАЛЬСЬКІ СНАСТІ', 'ХЛІБ', 'ВСЕ ДЛЯ КУХНІ']; for (let i = 0; i < 2; i++) signs(ye, { x: 221.35 + i * 3.8, y: 3.05, z: 77.95, ry: 0, h: 0.42, w: 2.9, text: ['КАВА З СОБОЮ', 'КВІТИ'][i], style: 'shop_painted' }); for (let i = 0; i < 11; i++) for (const e of [0, 1]) signs(ye, { x: e ? 227.45 : 219.05, y: 3.05, z: 75.6 - i * 4.04, ry: e ? Math.PI / 2 : -Math.PI / 2, h: 0.42, w: 2.9, text: t[(i + e * 5) % 11], style: i % 3 ? 'shop_painted' : 'shop_modern' }); }
  yield; yield* building(b, RINGS.bent, g(0, 47) + 0.08, { mat: 'plaster', col: 0xd9b26a, bay: 3.6, seed: 'bent', floors: [W(4, 2.6, 2.7, 0, false, 'shop')], parapet: 0.6 });
}
export function* novyi(b: Builder, g: Ground, signs: (y: number, s: Sign) => void) {
  const y = g(-80, -70); const W = (h: number, w: number, oh: number, sill: number, kind: Floor['kind']): Floor => ({ h, w, oh, sill, kind }); const C: Col = 0xe9dcc0, GL: Col = 0x3f5a66;
  const blk = (r: number[], y0: number, n: number, seed: string, col: Col, shop = false) => building(b, r, y0, { mat: 'panel', col, bay: 5.6, seed, frame: 0x6f7c82, trim: 0xf3eee2, parapet: 0.9, floors: Array.from({ length: n }, (_, i) => (shop && i === 0 ? W(5, 4.7, 4, 0, 'shop') : W(3.6, 4.6, 2.3, 0.8, 'strip'))) }); void GL;
  yield; yield* blk([-147.9, -92.4, -14.3, -92.6, -14.3, -46.8, -147.8, -46.4], y, 1, 'np0', 0xd9c49a, true); yield; yield* blk([-125.6, -89.4, -35.3, -89.2, -35.6, -53.4, -125.9, -53.6], y + 5, 5, 'np7', C); yield; yield* blk([-147.6, -85.4, -14.5, -85.5, -14.5, -59.1, -147.6, -58.9], y + 5, 3, 'np5', 0xe6cf9e); yield; yield* blk([-103.9, -89.6, -58.1, -89.5, -58.1, -53.2, -103.9, -53.3], y + 5, 7, 'np9', 0xf0e6cc);
  yield;  const cu = -80.9, cv = -71.6; b.lathe('panel', C, cu, y + 30, cv, [[6.2, 0], [6.2, 4.2], [6.7, 4.3], [6.7, 4.8]], 24); b.lathe('dome', 0x7fa6b8, cu, y + 34.8, cv, [[6.4, 0], [5.9, 2.2], [4.2, 4.3], [2, 5.5], [0, 5.9]], 24, { ribs: 12, ribH: 0.03, ribCol: 0xe6e2d6 }); b.lathe('metal', 0xc9a24a, cu, y + 40.6, cv, [[0.3, 0], [0.1, 1], [0.03, 3.4]], 8);
  signs(y, { x: -81, y: 27.2, z: -89.75, ry: Math.PI, h: 2.2, text: 'НОВИЙ ПРИВОЗ', style: 'shop_modern' }); signs(y, { x: -81, y: 27.2, z: -53.0, ry: 0, h: 2.2, text: 'НОВИЙ ПРИВОЗ', style: 'shop_modern' }); signs(y, { x: -81, y: 6.0, z: -92.8, ry: Math.PI, h: 1.1, text: 'ТОРГОВИЙ ЦЕНТР', style: 'shop_modern' });
  const side = function* (r: number[], seed: string, vr: number[], t: string, tu: number): Generator<void, void> { const y1 = g((r[0] + r[2]) / 2, -70); yield* building(b, r, y1, { mat: 'panel', col: 0xdcc9a0, bay: 5.4, seed, frame: 0x6f7c82, parapet: 0.8, floors: seed === 'mr' ? [W(5, 4.6, 4, 0, 'shop'), W(4, 4.4, 2.5, 0.8, 'strip')] : [W(5.4, 4.6, 4.2, 0, 'shop')] }); const h = seed === 'mr' ? 9 : 5.4; const [u0, v0, u1, v1] = vr; const N = 12, m = (v0 + v1) / 2, R = (v1 - v0) / 2; for (let i = 0; i < N; i++) { const a = i / N * Math.PI, e = (i + 1) / N * Math.PI; b.quad('dome', 0x8aa8b4, [u0, y1 + h + Math.sin(a) * 5.4, m + Math.cos(a) * R], [u1, y1 + h + Math.sin(a) * 5.4, m + Math.cos(a) * R], [u1, y1 + h + Math.sin(e) * 5.4, m + Math.cos(e) * R], [u0, y1 + h + Math.sin(e) * 5.4, m + Math.cos(e) * R]); } for (const [u, s] of [[u0, -1], [u1, 1]] as V2[]) { const o: V2[] = []; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI; o.push([Math.cos(a) * R, Math.sin(a) * 5.4]); } b.at(u, y1 + h, m, s * Math.PI / 2, () => b.polyXY('glass', 0x6a5434, o, 0)); } signs(y1, { x: tu, y: h - 0.9, z: r[1] - 0.25, ry: Math.PI, h: 1.1, text: t, style: 'shop_modern' }); };
  yield; yield; yield* side([-208.8, -91.9, -147.9, -92.4, -147.8, -46.4, -208.3, -45.7], 'nl', [-201.6, -83.6, -156.9, -55.2], 'НОВИЙ ПРИВОЗ', -178); yield; yield* side([-14.4, -92.7, 80.3, -92.9, 80.6, -47.6, -14.3, -46.8], 'mr', [29.5, -84.1, 80.5, -56.2], "М'ЯСНИЙ РЯД", 33);
}
/** Paved ground of the whole market, draped on the terrain. */
export const YARD: number[] = [-218, -36.6, 231, -36.6, 231.5, 86, 56, 85.5, 30, 70, 6, 53.5, -20, 47.4, -217, 51, -222, 45, -222, 0];
export function* ground(b: Builder, g: Ground) {
  const S = 6; const inside = (u: number, v: number) => { let c = false; for (let i = 0, j = YARD.length - 2; i < YARD.length; j = i, i += 2) if ((YARD[i + 1] > v) !== (YARD[j + 1] > v) && u < (YARD[j] - YARD[i]) * (v - YARD[i + 1]) / (YARD[j + 1] - YARD[i + 1]) + YARD[i]) c = !c; return c; };
  const q = (u: number, v: number) => [u, g(u, v) + 0.055, v]; const col = (u: number, v: number): Col => { const t = 0.86 + 0.14 * Math.sin(u * 0.13 + Math.sin(v * 0.21) * 2); return [2.1 * t, 1.98 * t, 1.8 * t]; };
  for (let u = -222; u < 232; u += S, yield) for (let v = -36.6; v < 86; v += S) { const n = [inside(u, v), inside(u + S, v), inside(u + S, v + S), inside(u, v + S)].filter(Boolean).length; if (n === 4) b.quad('asphalt', col(u, v), q(u, v + S), q(u + S, v + S), q(u + S, v), q(u, v)); else if (n) { const h = S / 6; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if (inside(u + (i + 0.5) * h, v + (j + 0.5) * h)) b.quad('asphalt', col(u, v), q(u + i * h, v + (j + 1) * h), q(u + (i + 1) * h, v + (j + 1) * h), q(u + (i + 1) * h, v + j * h), q(u + i * h, v + j * h)); } }
}
