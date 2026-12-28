// Bays of the wrapped facade. Each function works in a bay frame: origin on the wall line at the terrace level, +x right, +z out.
import * as THREE from 'three';
import { Mason, PROFILES, openingOutline, placement, rustication, windowFill, pediment, type Opening } from '@/systems/landmarks/kit';
import type { Rng } from '@/shared/rng';
import { L1, L2, L3, S1, S2, S3, CORN, P2 } from './plan';

export const C = { base: 0xd6c096, wall: 0xe8d0a0, trim: 0xf0e7d3, inner: 0xd2bc8e, granite: 0x9a948c, zinc: 0x8f969b, gold: 0xd9a93e, bronze: 0x5f7f6a, door: 0x5a3a24, frame: 0x6b4c33, night: 0xffc070, sculpt: 0xe9dfc8 };

/** everything that is instanced */
export interface Spots { tuscan: THREE.Matrix4[]; ionic: THREE.Matrix4[]; corinthian: THREE.Matrix4[]; baluster: THREE.Matrix4[]; urn: THREE.Matrix4[]; sculpt: Map<string, THREE.Matrix4[]>; lamps: { x: number; y: number; z: number; color: number; range: number; intensity: number; kind?: 'street' | 'bulb' | 'sign' | 'shop' | 'facade' | 'glow'; role?: 'heritage'; size?: number }[] }
export const newSpots = (): Spots => ({ tuscan: [], ionic: [], corinthian: [], baluster: [], urn: [], sculpt: new Map(), lamps: [] });
export function put(sp: Spots, name: string, m: THREE.Matrix4) { const a = sp.sculpt.get(name); if (a) a.push(m); else sp.sculpt.set(name, [m]); }

/** arch ring (archivolt) in front of the wall, from the springing up */
export function archivolt(b: Mason, op: Opening, z: number, w: number, out: number, segs = 14, legs = 0) {
  const r = op.w / 2, cy = op.y + op.h - r, x = op.x;
  const P = (a: number, q: number): [number, number] => [x + Math.cos(a) * q, cy + Math.sin(a) * q];
  const prof: P2[] = [[r, 0], [r, out * 0.7], [r + w * 0.55, out * 0.7], [r + w * 0.6, out], [r + w, out], [r + w, 0]];
  for (let i = 0; i < segs; i++) {
    const a = (Math.PI * i) / segs, c = (Math.PI * (i + 1)) / segs;
    for (let k = 0; k < prof.length - 1; k++) { const [q0, z0] = prof[k], [q1, z1] = prof[k + 1]; const A = P(a, q0), B = P(a, q1), D = P(c, q0), E = P(c, q1); b.quad([A[0], A[1], z + z0], [B[0], B[1], z + z1], [E[0], E[1], z + z1], [D[0], D[1], z + z0]); }
  }
  if (legs > 0) for (const s of [-1, 1]) { b.box(x + s * r, cy - legs, z, x + s * (r + w), cy, z + out); b.box(x + s * (r - 0.05), cy - 0.2, z, x + s * (r + w + 0.05), cy, z + out + 0.06, ''); }
}
export function balusterRow(b: Mason, sp: Spots, m: THREE.Matrix4, x0: number, x1: number, y: number, z: number, h = 0.85, gap = 0.27, d = 0.24) {
  b.box(x0, y, z - d / 2, x1, y + 0.12, z + d / 2); b.box(x0, y + h - 0.13, z - d / 2 - 0.03, x1, y + h, z + d / 2 + 0.03, '');
  const n = Math.max(1, Math.round((x1 - x0) / gap));
  for (let i = 0; i < n; i++) sp.baluster.push(m.clone().multiply(placement({ x: x0 + (x1 - x0) * (i + 0.5) / n, y: y + 0.12, z, sy: (h - 0.25) / 0.7, sx: 1.05, sz: 1.05 })));
}

/** The kit hangs a different curtain in every lit window, as in a block of flats; a theatre has one chandelier light behind all of them. */
export function warmGlass(b: Mason) { const c = b['buckets'].get('glass')?.c; if (c) for (let i = 0; i < c.length; i += 3) { const l = Math.max(c[i], c[i + 1], c[i + 2]); c[i] = l; c[i + 1] = l * 0.55; c[i + 2] = l * 0.2; } }

export interface BayOpts { rng: Rng; doors?: boolean; pair?: number; solid?: boolean; ornament?: boolean }

/** Loggia bay: rusticated arch below, Tuscan loggia, arcaded Ionic loggia above. Columns stand at the bay joints. */
export function loggiaBay(b: Mason, sp: Spots, m: THREE.Matrix4, w: number, o: BayOpts) {
  const h = w / 2, off = o.pair ?? 0.42;
  b.at(m, () => {
    // ── ground storey
    const op: Opening = { x: 0, y: o.doors ? 0.12 : L1 + 0.15, w: Math.min(2.35, w * 0.53), h: 0, arch: true }; op.h = 3.85 - op.y;
    b.mat('stone', C.base); b.wall(-h, h, o.doors ? 0 : L1, S1, 0, [op], 0.45);
    rustication(b, -h, h, L1, S1, 0, [{ ...op, w: op.w + 0.5, h: op.h + 0.25 }], { course: 0.48, out: 0.07 });
    voussoirs(b, op, 0, 0.42, 0.1, 9);
    windowFill(b, op, 0, { depth: 0.45, surround: 0, sill: false, frame: C.frame, rows: 3, cols: 2, rng: o.rng, lit: 0.9, trimMat: 'stone', trim: C.base, door: false });
    // ── second storey: Tuscan loggia
    const wy = L2 + 0.72, D = 1.45;
    b.mat('stone', C.base).shade((_x, y) => 0.55 + 0.25 * Math.min(1, Math.max(0, (S2 - y) / 3)), () => {
      b.wall(-h, h, L2, S2, -D, [{ x: 0, y: L2 + 0.1, w: 1.55, h: 2.75 }], 0.2);
      b.quad([-h, S2, -D], [h, S2, -D], [h, S2, 0], [-h, S2, 0]);           // ceiling
      b.quad([-h, L2, 0], [h, L2, 0], [h, L2, -D], [-h, L2, -D]);           // floor
    });
    windowFill(b, { x: 0, y: L2 + 0.1, w: 1.55, h: 2.75 }, -D, { depth: 0.2, surround: 0.2, frame: C.frame, rows: 3, cols: 2, rng: o.rng, lit: 0.85, trimMat: 'stone', trim: C.trim, sill: false });
    b.mat('stone', C.base);
    for (const s of [-1, 1]) { // square pier behind the pair + pedestal
      const x0 = s * h, x1 = s * (h - 0.68); b.box(x0, L2, -0.98, x1, S2, -0.5, 'bt'); b.box(x0, L2, -0.5, x1, wy, 0, 'bt'); b.box(x0, wy - 0.12, -0.52, s * (h - 0.72), wy, 0.05, '');
      sp.tuscan.push(m.clone().multiply(placement({ x: s * (h - off), y: wy, z: -0.27 })));
    }
    b.color(C.trim); balusterRow(b, sp, m, -h + 0.68, h - 0.68, L2, -0.27, 0.72, 0.25);
    // ── third storey: arcaded Ionic loggia
    const py = L3 + 0.85, zA = -0.5, Z = -2.15; const ar: Opening = { x: 0, y: L3, w: Math.min(3.3, w - 1.62), h: 0, arch: true }; ar.h = 13.62 - L3;
    b.mat('plaster', C.wall); b.shade((_x, _y, z) => 1, () => b.wall(-h, h, L3, S3, zA, [ar], 0.55));
    b.quad([h, L3, zA - 0.55], [-h, L3, zA - 0.55], [-h, S3, zA - 0.55], [h, S3, zA - 0.55], 0.5);
    b.mat('plaster', C.inner).shade((_x, y) => 0.5 + 0.4 * Math.min(1, Math.max(0, (S3 - y) / 4)), () => {
      b.wall(-h, h, L3, S3, Z, [{ x: 0, y: L3 + 0.06, w: 1.95, h: 4.0, arch: true }], 0.22);
      b.quad([-h, S3 - 0.02, Z], [h, S3 - 0.02, Z], [h, S3 - 0.02, 0], [-h, S3 - 0.02, 0]);
      b.quad([-h, L3 + 0.02, 0], [h, L3 + 0.02, 0], [h, L3 + 0.02, Z], [-h, L3 + 0.02, Z]);
    });
    const iw: Opening = { x: 0, y: L3 + 0.06, w: 1.95, h: 4.0, arch: true };
    windowFill(b, iw, Z, { depth: 0.22, surround: 0.22, frame: C.frame, rows: 4, cols: 3, rng: o.rng, lit: 1, sill: false, trim: C.trim });
    b.mat('stone', C.trim);
    archivolt(b, ar, zA, 0.26, 0.1, 14, 0.001); b.box(-h, ar.y + ar.h - ar.w / 2 - 0.24, zA, -ar.w / 2 + 0.04, ar.y + ar.h - ar.w / 2, zA + 0.13, ''); b.box(ar.w / 2 - 0.04, ar.y + ar.h - ar.w / 2 - 0.24, zA, h, ar.y + ar.h - ar.w / 2, zA + 0.13, '');
    put(sp, 'keymask', m.clone().multiply(placement({ x: 0, y: 13.72, z: zA + 0.05, s: 0.95 })));
    put(sp, 'festoon', m.clone().multiply(placement({ y: 14.83, z: 0.01, s: 0.62 }))); // frieze garland
    for (const s of [-1, 1]) b.at({ x: s * (ar.w / 2 - 0.12), y: 13.42, z: zA + 0.002, rx: Math.PI / 2 }, () => b.lathe([[0.2, 0], [0.2, 0.05], [0.12, 0.05], [0.1, 0.1], [0, 0.12]], 10));
    for (const s of [-1, 1]) { const x0 = s * h, x1 = s * (h - 0.72); b.box(x0, L3, -0.5, x1, py, 0.0, 'bt'); b.box(x0, py - 0.13, -0.52, s * (h - 0.76), py, 0.06, ''); sp.ionic.push(m.clone().multiply(placement({ x: s * (h - off), y: py, z: -0.24 })));
       }
    balusterRow(b, sp, m, -h + 0.72, h - 0.72, L3, -0.27, 0.85, 0.27);
  });
  // night: loggia glow + uplight
  const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(m);
  const a = p(0, 12.4, -1.3); sp.lamps.push({ x: a.x, y: a.y, z: a.z, color: 0xffc37a, range: 6.5, intensity: 0.75, kind: 'facade', size: 0.01 });
  const c = p(0, 7.3, -0.8); sp.lamps.push({ x: c.x, y: c.y, z: c.z, color: 0xffb765, range: 5, intensity: 0.5, kind: 'facade', size: 0.01 });
}
export function voussoirs(b: Mason, op: Opening, z: number, w: number, out: number, n: number) {
  const r = op.w / 2, cy = op.y + op.h - r;
  for (let i = 0; i < n; i++) {
    const g = 0.014 / r * 1.4, a = (Math.PI * i) / n + g, c = (Math.PI * (i + 1)) / n - g, key = i === (n - 1) / 2; const ro = r + w * (key ? 1.25 : 1), o = out * (key ? 1.7 : 1), q = (t: number, k: number, zz: number): [number, number, number] => [op.x + Math.cos(t) * k, cy + Math.sin(t) * k, z + zz];
    const mid = (a + c) / 2; for (const [u, v] of [[a, mid], [mid, c]]) { b.quad(q(u, r, o), q(u, ro, o), q(v, ro, o), q(v, r, o)); b.quad(q(u, ro, o), q(u, ro, 0), q(v, ro, 0), q(v, ro, o)); b.quad(q(u, r, 0), q(u, r, o), q(v, r, o), q(v, r, 0), 0.8); }
    b.quad(q(a, r, 0), q(a, ro, 0), q(a, ro, o), q(a, r, o), 0.75); b.quad(q(c, r, o), q(c, ro, o), q(c, ro, 0), q(c, r, 0), 0.75);
  }
  for (const s of [-1, 1]) b.box(op.x + s * r, Math.max(op.y, L1), z, op.x + s * (r + w), cy, z + out * 0.8, 'b');
}

/** Closed bay of the stage flanks and back: same storeys, windows instead of loggias, Ionic pilasters. */
export function wallBay(b: Mason, sp: Spots, m: THREE.Matrix4, w: number, o: BayOpts & { pil?: boolean; blank?: boolean }) {
  const h = w / 2;
  b.at(m, () => {
    const op: Opening = { x: 0, y: o.doors ? 0.1 : L1 + 0.35, w: o.doors ? 1.9 : 1.5, h: 0, arch: true }; op.h = 3.6 - op.y;
    b.mat('stone', C.base); b.wall(-h, h, o.doors ? 0 : L1, S1, 0, [op], 0.35); rustication(b, -h, h, L1, S1, 0, [{ ...op, w: op.w + 0.5, h: op.h + 0.25 }], { course: 0.48, out: 0.07 }); voussoirs(b, op, 0, 0.34, 0.1, 7);
    windowFill(b, op, 0, { depth: 0.35, surround: 0, sill: false, frame: C.frame, rows: 3, cols: 2, rng: o.rng, lit: 0.35, trimMat: 'stone', trim: C.base, door: o.doors });
    const o2: Opening = { x: 0, y: L2 + 0.75, w: 1.3, h: 2.15 };
    b.mat('stone', C.base); b.wall(-h, h, L2, S2, 0, [o2], 0.28); rustication(b, -h, h, L2, S2, 0, [{ ...o2, x: 0, y: o2.y - 0.3, w: o2.w + 0.6, h: o2.h + 0.6 }], { course: 0.5, out: 0.045 });
    windowFill(b, o2, 0, { depth: 0.28, surround: 0.2, frame: C.frame, rows: 2, rng: o.rng, lit: 0.4, trimMat: 'stone', trim: C.trim, keystone: true });
    const o3: Opening = { x: 0, y: L3 + 1.05, w: 1.7, h: 3.2, arch: true };
    b.mat('plaster', C.wall); b.wall(-h, h, L3, S3, 0, o.blank ? [] : [o3], 0.3);
    if (!o.blank) { windowFill(b, o3, 0, { depth: 0.3, surround: 0.22, frame: C.frame, rows: 3, cols: 2, rng: o.rng, lit: 0.45, trim: C.trim, keystone: true }); b.mat('stone', C.trim); b.box(-1.3, L3 + 0.1, 0, 1.3, L3 + 0.85, 0.05, 'n'); b.box(-1.0, L3 + 0.22, 0.05, 1.0, L3 + 0.73, 0.08, 'n'); }
    if (o.pil !== false) for (const s of [-1, 1]) { b.mat('stone', C.trim); b.box(s * h, L3, 0, s * (h - 0.42), L3 + 0.85, 0.2, 'b'); b.box(s * h, L3 + 0.85, 0, s * (h - 0.36), S3 - 0.45, 0.13, 'b'); b.box(s * h, S3 - 0.45, 0, s * (h - 0.42), S3 - 0.3, 0.18, ''); b.box(s * h, S3 - 0.3, 0, s * (h - 0.5), S3, 0.22, ''); }
  });
}

/** plain rusticated corner strip with a pilaster above */
export function strip(b: Mason, m: THREE.Matrix4, w: number) {
  const h = w / 2;
  b.at(m, () => {
    b.mat('stone', C.base); b.wall(-h, h, L1, S1, 0); rustication(b, -h, h, L1, S1, 0, [], { course: 0.48, out: 0.07 }); b.wall(-h, h, L2, S2, 0); rustication(b, -h, h, L2, S2, 0, [], { course: 0.5, out: 0.045 });
    b.mat('plaster', C.wall); b.wall(-h, h, L3, S3, 0); if (w > 1) { b.mat('stone', C.trim); const pw = Math.min(0.72, w * 0.55) / 2; b.box(-pw - 0.05, L3, 0, pw + 0.05, L3 + 0.85, 0.2, 'b'); b.box(-pw, L3 + 0.85, 0, pw, S3 - 0.45, 0.13, 'b'); b.box(-pw - 0.05, S3 - 0.45, 0, pw + 0.05, S3 - 0.3, 0.18, ''); b.box(-pw - 0.1, S3 - 0.3, 0, pw + 0.1, S3, 0.22, ''); }
  });
}

/** Transform of a facet a->b (a = left as seen from outside), returns matrix + width */
export function facet(a: P2, c: P2): { m: THREE.Matrix4; w: number } {
  const dx = c[0] - a[0], dz = c[1] - a[1], w = Math.hypot(dx, dz);
  return { m: placement({ x: (a[0] + c[0]) / 2, z: (a[1] + c[1]) / 2, ry: Math.atan2(-dz, dx) }), w };
}
export const roman = (b: Mason, text: string, cx: number, y: number, z: number, h: number, d = 0.05) => {
  const W: Record<string, number> = { M: 0.95, D: 0.72, C: 0.72, L: 0.58, X: 0.72, V: 0.72, I: 0.26, '-': 0.6, A: 0.75, N: 0.75, ' ': 0.45, '.': 0.3 }; const t = h * 0.15;
  let tot = 0; for (const c of text) tot += (W[c] ?? 0.7) * h + h * 0.14; let x = cx - tot / 2;
  const seg = (x0: number, y0: number, x1: number, y1: number, k = t) => { const a = Math.atan2(y1 - y0, x1 - x0), l = Math.hypot(x1 - x0, y1 - y0); b.at({ x: x + x0 * h, y: y + y0 * h, z, rz: a }, () => b.box(-k * 0.2, -k / 2, 0, l * h + k * 0.2, k / 2, d, 'n')); };
  for (const c of text) {
    const w = W[c] ?? 0.7;
    if (c === 'M') { seg(0.06, 0, 0.12, 1); seg(0.12, 1, 0.47, 0.1); seg(0.47, 0.1, 0.83, 1); seg(0.83, 1, 0.89, 0); }
    else if (c === 'C' || c === 'D') { const n = 9; for (let i = 0; i < n; i++) { const r = (q: number) => c === 'C' ? [0.4 + Math.cos(Math.PI * (0.25 + 1.5 * q)) * 0.34, 0.5 + Math.sin(Math.PI * (0.25 + 1.5 * q)) * 0.5] : [0.14 + Math.cos(Math.PI * (-0.5 + q)) * 0.52, 0.5 + Math.sin(Math.PI * (-0.5 + q)) * 0.48]; const A = r(i / n), B = r((i + 1) / n); seg(A[0], A[1], B[0], B[1]); } if (c === 'D') seg(0.12, 0, 0.12, 1); }
    else if (c === 'L') { seg(0.1, 0, 0.1, 1); seg(0.1, 0.06, 0.55, 0.06); }
    else if (c === 'X') { seg(0.05, 0, 0.66, 1); seg(0.05, 1, 0.66, 0); }
    else if (c === 'V') { seg(0.03, 1, 0.36, 0.02); seg(0.36, 0.02, 0.69, 1); }
    else if (c === 'I') seg(0.13, 0, 0.13, 1);
    else if (c === 'A') { seg(0.03, 0, 0.37, 1); seg(0.37, 1, 0.72, 0); seg(0.18, 0.35, 0.57, 0.35); }
    else if (c === 'N') { seg(0.1, 0, 0.1, 1); seg(0.1, 1, 0.65, 0); seg(0.65, 0, 0.65, 1); }
    else if (c === '-') seg(0.08, 0.5, 0.52, 0.5);
    x += w * h + h * 0.14;
  }
};
void PROFILES; void openingOutline; void pediment; void CORN;
