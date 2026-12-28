// Birds: a sculpted body (field of ellipsoids on bones) plus hand-lofted wings with a real planform.
import { cone, decimate, ellip, meshSDF, smax, type F } from '../characters/sdf';
import { BB, bi, BIRDS, BPAR, flyJoints, groundJoints, type BirdSpec } from '../../src/systems/animals/bird';
import { ap, inv, mm, rot, ss, tr, type V3 } from '../../src/systems/animals/math';
import { addRaw, MAT, newGeo, vert, type Geo } from './common';
import { field, type Form } from './prims';
const hex = (h: number): V3 => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** plumage by body region. u = along the body (−1 tail … 1 breast), v = −1 belly … 1 back, hd = 0 body … 1 head, hy = height on the head −1…1, hz = back … front of the head */
type Plum = (q: { u: number; v: number; side: number; hd: number; hy: number; hz: number; folded: number; tail: number }) => V3;
const PLUM: Record<string, Plum> = {
  gull: ({ u, v, hd, folded, tail }) => { const W = hex(0xf4f3ef), G = hex(0x9aa4ad); if (hd > 0.3) return W; const k = Math.max(folded, ss(0.3, 0.55, v) * ss(0.75, 0.45, u) * (1 - tail)); let c = lerp(W, G, k); if (folded > 0.5) c = lerp(c, hex(0x1c1d20), ss(-0.82, -0.98, u)); return c; },
  pigeon: ({ u, v, hd, folded, tail }) => { const G = hex(0x8d97a5), D = hex(0x56606f); let c = lerp(G, D, ss(0.45, 1, hd)); c = lerp(c, hex(0x6b7381), ss(0.3, 0.8, u) * 0.7); if (hd > 0.05 && hd < 0.6) c = lerp(c, hex(0x4f6a63), 0.55); if (folded > 0.4) c = hex(0xa3acb7); if (tail > 0.5) c = lerp(hex(0x8a93a0), hex(0x2f343c), ss(0.62, 0.72, tail)); return v < -0.6 ? lerp(c, hex(0x9ba4b0), 0.4) : c; },
  cormorant: ({ v, hd, hz, hy }) => { let c = lerp(hex(0x14181b), hex(0x26302f), ss(-0.2, 0.7, v)); if (hd > 0.7 && hz > 0.25 && hy < 0) c = hex(0xc9b98a); return c; },
  crow: ({ u, hd, folded, tail }) => { const K = hex(0x15161a), G = hex(0x9c9993); if (tail > 0.3 || folded > 0.4) return K; if (hd > 0.55) return K; return lerp(G, K, ss(0.55, 0.85, u) * 0.85); },
  sparrow: ({ u, v, hd, hy, hz, folded, tail }) => { const B = hex(0x8a5a36), G = hex(0xb9b1a4); if (hd > 0.5) { if (hz > 0.2 && hy < -0.05) return hex(0x1e1a18); if (hy > 0.45) return hex(0x7f7c78); return hy < 0.1 ? hex(0xd9d3c8) : B; } if (tail > 0.3) return hex(0x5a4636); if (folded > 0.4 || v > 0.35) return lerp(B, hex(0x3d2a1e), 0.25 + 0.3 * Math.sin(u * 28)); return u > 0.5 ? lerp(G, hex(0x2a2523), 0.7) : G; },
  swift: ({ hd, hy }) => (hd > 0.5 && hy < -0.3 ? hex(0x6d6459) : hex(0x2a2522)),
  swan: () => hex(0xf6f4ee),
  duck: ({ u, v, hd, hy, tail, folded }) => { if (hd > 0.45) return hex(0x1f5a43); if (hd > 0.3) return hex(0xeeeae0); if (tail > 0.4 || u < -0.72) return hex(0x1d1c1b); if (u > 0.42) return hex(0x5d3a26); void hy; return folded > 0.4 ? hex(0x8f8574) : v > 0.45 ? hex(0x6f675b) : hex(0xb9b4aa); },
  butterfly: () => hex(0x2c2620),
};
const EYE: Record<string, V3> = { gull: hex(0xe4c98a), pigeon: hex(0xd6702c), cormorant: hex(0x3f8f7a), crow: hex(0x1a1512), sparrow: hex(0x14100e), swift: hex(0x100c0a), swan: hex(0x14100e), duck: hex(0x1a1512), butterfly: hex(0x0c0a08) };
function form(s: BirdSpec, fly: boolean): Form {
  const p: Form['prims'] = []; const J = fly ? flyJoints(s) : groundJoints(s), T = fly ? 0 : s.tilt, h = fly ? 0 : s.h, X = mm(tr([0, h, 0]), rot(T)), I = inv(X); const u = s.L;
  const loc = (f: F): F => (x, y, z) => f(I[0] * x + I[1] * y + I[2] * z + I[3], I[4] * x + I[5] * y + I[6] * z + I[7], I[8] * x + I[9] * y + I[10] * z + I[11]);
  const add = (b: number, f: F, k: number) => p.push({ b, f, k });
  add(0, loc(ellip(0, 0, 0.1 * u, s.w, s.d, u * 0.82)), u * 0.2); add(0, loc(ellip(0, -s.d * 0.14, u * 0.42, s.w * 0.86, s.d * 0.86, u * 0.5)), u * 0.25); add(0, loc(ellip(0, s.d * 0.05, -u * 0.5, s.w * 0.66, s.d * 0.6, u * 0.55)), u * 0.25);
  const n1 = J[1], n2 = J[2], H: V3 = [0, J[3][1], J[3][2] + s.headR * 0.4], r = s.headR; const rn = s.name === 'swan' ? 0.95 : s.name === 'cormorant' ? 0.85 : 1;
  const nr = Math.min(s.w, s.d) * (s.name === 'swan' ? 0.42 : 0.72); add(1, cone(...n1, ...n2, nr, r * 0.95 * rn), u * 0.22); add(2, cone(...n2, ...J[3], r * 0.95 * rn, r * 0.86 * rn), r * 0.8);
  add(3, ellip(H[0], H[1], H[2], r * 0.86, r * 0.88, r * 1.12), r * 0.7);
  const bl = s.bill, by = H[1] - r * 0.14, bz = H[2] + r * 0.8; if (bl.flat) { add(4, ellip(0, by, bz + bl.l * 0.4, bl.r, bl.r * 0.55, bl.l * 0.62, 0.1), r * 0.35); } else { add(4, cone(0, by, bz, 0, by - bl.r * 0.35, bz + bl.l * (bl.hook ? 0.84 : 1), bl.r, bl.r * (bl.hook ? 0.62 : 0.2)), r * 0.3); if (bl.hook) add(4, cone(0, by - bl.r * 0.2, bz + bl.l * 0.82, 0, by - bl.r * (0.5 + bl.hook), bz + bl.l * 0.98, bl.r * 0.62, bl.r * 0.22), bl.r * 0.4); }
  const [tl, tw, fork] = s.tail; // tail: a flat fan (forked for the swift)
  const ta = u * 0.75; if (fork) for (const x of [1, -1]) add(5, loc(ellip(x * tw * 0.62, 0, -ta - tl * 0.52, tw * 0.3, u * 0.045, tl * 0.62, 0, x * 0.2)), u * 0.05); else add(5, loc((x, y, z) => { const q = Math.min(1, Math.max(0, (-ta + tl * 0.05 - z) / tl)), wd = tw * (fly ? 0.75 + 0.75 * q : 0.85 + 0.1 * q); return smax(smax(Math.abs(x) - wd, Math.abs(y - s.d * 0.12 * (1 - q)) - u * 0.03, u * 0.03), Math.max(z + ta - tl * 0.12, -z - ta - tl), u * 0.05) * 0.9; }), u * 0.12);
  if (!fly) { if (!s.dry) for (const [b, x] of [[6, 1], [9, -1]] as const) { // folded wing: shield + primaries crossing the tail
      const yaw = s.name === 'swan' ? 0.05 : 0.12; add(b, loc(ellip(x * s.w * 0.62, s.d * 0.26, u * 0.02, s.w * 0.46, s.d * 0.62, u * 0.78, 0.06, x * yaw, x * 0.32)), u * 0.05); if (s.tip > 0.021) add(b + 2, loc(cone(x * s.w * 0.62, s.d * 0.42, -u * 0.5, x * s.w * 0.12, s.d * 0.3, -u - s.tip, s.w * 0.24, s.w * 0.07)), u * 0.07); }
    if (s.leg.l) for (const [k, x] of [[12, 1], [15, -1]] as const) { const l = s.leg, K = J[k + 1], F2 = J[k + 2]; add(k, cone(x * l.x, l.l * 1.08, l.z, K[0], K[1] + l.l * 0.05, K[2], l.r * 4.2 + s.w * 0.06, l.r * 1.5), u * 0.1); add(k + 1, cone(...K, F2[0], l.r * 1.2, F2[2], l.r, l.r), l.r); for (const a of [-0.45, 0, 0.45]) add(k + 2, cone(F2[0], l.r, F2[2], F2[0] + Math.sin(a) * l.toe, l.r * 0.7, F2[2] + Math.cos(a) * l.toe, l.r * 1.1, l.r * 0.6), l.r * 1.4); add(k + 2, cone(F2[0], l.r, F2[2], F2[0], l.r * 0.7, F2[2] - l.toe * 0.4, l.r, l.r * 0.6), l.r); if (s.water || s.dry) add(k + 2, ellip(F2[0], l.r * 0.7, F2[2] + l.toe * 0.5, l.toe * 0.36, l.r * 0.45, l.toe * 0.44), l.r); } }
  return { prims: p, cuts: [], parent: BPAR, scale: u / 0.15, soft: (b) => (b === 0 || b === 1 ? u * 0.12 : b >= 12 ? s.leg.r * 2 + 1e-4 : u * 0.06) };
}
/** spread wing: bind pose straight out along ±X, front toward +Z */
function wing(g: Geo, s: BirdSpec, x: 1 | -1, nS: number, nC: number, dry = false) {
  const W = s.wing, J = flyJoints(s), root: V3 = [s.w * 0.45, s.d * 0.32, 0], S = W.s; const bf = s.name === 'butterfly';
  const lead = (t: number) => J[6][2] + (bf ? 0.004 + 0.018 * Math.sin(t * 2.4) : W.c * (0.32 + 0.22 * ss(0, W.wrist, t)) - W.sweep * Math.pow(Math.max(0, (t - W.wrist * 0.8) / (1 - W.wrist * 0.8)), 1.35));
  const chord = (t: number) => { if (bf) return W.c * (0.75 + 0.5 * Math.sin(t * 3)) * Math.sqrt(Math.max(0.02, 1 - Math.pow(t, 5))); const tip = Math.pow(Math.max(0, 1 - t), 0.35 + (1 - W.round) * 0.42); let c = W.c * (1 - 0.18 * t) * Math.min(1, tip * (1.06 + 0.35 * W.round)); if (s.name === 'swift') c = W.c * Math.pow(Math.max(0, 1 - t), 0.75) * (0.85 + 0.5 * t); return Math.max(c, W.c * 0.02); };
  const wd = (t: number): [number, number][] => { const b = x > 0 ? 6 : 9, e = W.wrist * 0.55, k1 = ss(e - 0.08, e + 0.08, t), k2 = ss(W.wrist - 0.1, W.wrist + 0.1, t); return [[0, (1 - ss(0, 0.07, t)) * 0.6], [b, (1 - k1) * (0.4 + 0.6 * ss(0, 0.07, t))], [b + 1, k1 * (1 - k2)], [b + 2, k2]]; };
  const inDry = (p: V3): V3 => { if (!dry) return p; const T = mm(tr([0, s.h, 0]), rot(s.tilt)); const q: V3 = [p[0], p[1], p[2]]; // wings held half open, hanging: rotate about the shoulder
    const a = Math.abs(q[0]) - root[0], el = S * 0.4; let X2 = root[0], Y = 0, Z = q[2]; const u1 = Math.min(a, el), u2 = Math.max(0, a - el); X2 += u1 * 0.86 + u2 * 0.66; Y += u1 * 0.42 - u2 * 0.42; Z += -u1 * 0.05 - u2 * 0.1; const droop = Math.min(0, q[2] - lead(0) + 0.02); Y += droop * 0.75; Z -= droop * 0.55; return ap(T, [Math.sign(q[0]) * X2, root[1] + Y + 0.02, Z + s.L * 0.25]); };
  const rows: [number, number][][] = []; for (const top of [1, -1]) { const base: number[][] = []; for (let i = 0; i <= nS; i++) { const t = Math.pow(i / nS, 0.92), c = chord(t), z0 = lead(t); base[i] = []; for (let j = 0; j <= nC; j++) { const v = j / nC; const thick = (bf ? 0 : W.c * 0.055) * (1 - t * 0.8) * Math.sin(Math.PI * Math.pow(v, 0.55)), camber = bf ? 0 : W.c * 0.07 * (1 - t) * Math.sin(Math.PI * Math.min(1, v * 1.1)); const P: V3 = [x * (root[0] + t * (S - root[0])), root[1] + camber + top * thick, z0 - v * c]; const n: V3 = [0, top, (v < 0.15 ? 0.5 : -0.12) * top]; const nl = Math.hypot(...n); base[i][j] = vert(g, inDry(P), n.map((q) => q / nl) as V3, [t, v, top > 0 ? 1 : 0], 0.85 + 0.15 * ss(0, 0.1, t), dry ? [[x > 0 ? 6 : 9, 1]] : wd(t), MAT.wing); } }
    for (let i = 0; i < nS; i++) for (let j = 0; j < nC; j++) { const a = base[i][j], b = base[i + 1][j], c = base[i][j + 1], d = base[i + 1][j + 1]; if (x * top > 0) g.idx.push(a, b, c, b, d, c); else g.idx.push(a, c, b, b, c, d); } void rows; }
}
export function buildBird(s: BirdSpec): Geo[] {
  const out: Geo[] = []; for (const fly of s.ground ? [false, true] : [true]) {
    const fm = form(s, fly), fl = field(fm), J = fly ? flyJoints(s) : groundJoints(s), T = fly ? 0 : s.tilt, C = inv(mm(tr([0, fly ? 0 : s.h, 0]), rot(T))), r = s.headR, H: V3 = [0, J[3][1], J[3][2] + r * 0.4];
    const lo: V3 = [-s.w * 1.5, fly ? -s.d * 1.8 : -0.004, -s.L - s.tail[0] - s.tip - 0.01], hi: V3 = [s.w * 1.5, Math.max(H[1] + r * 1.5, (fly ? 0 : s.h) + s.d * 1.6), H[2] + r + s.bill.l * 1.2 + 0.01];
    const h = Math.min(s.L / 42, r / 6.5, s.leg.l && !fly ? s.leg.r * 0.9 : 1); const raw = meshSDF(fl.f, lo, hi, h); const isH = (x: number, y: number, z: number) => Math.hypot(x, y - H[1], z - H[2]) < r * 1.6 + s.bill.l * 0.9 && z > H[2] - r * 1.4;
    const paint = (x: number, y: number, z: number) => { const w = fl.weights(x, y, z)[0]?.[0] ?? 0, q = ap(C, [x, y, z]); if ((w === 4 || (w === 3 && z > H[2] + r * 0.98)) && s.bill.l > 0.005) { const red = s.name === 'gull' && y < H[1] - r * 0.2 && z > H[2] + r * 0.8 + s.bill.l * 0.55 && z < H[2] + r * 0.8 + s.bill.l * 0.85; return { mat: MAT.plain, col: red ? hex(0xc8341f) : s.bill.col }; } if (w === 13 || w === 14 || w === 16 || w === 17) return { mat: MAT.plain, col: s.leg.col };
      const nh = Math.hypot(H[1] - J[1][1], H[2] - J[1][2]) || 1, hd = w === 3 ? 1 : w === 1 || w === 2 ? ((y - J[1][1]) * (H[1] - J[1][1]) + (z - J[1][2]) * (H[2] - J[1][2])) / (nh * nh) : 0;
      return { mat: MAT.plain, col: PLUM[s.name]({ u: q[2] / (s.L + (w > 5 && w < 12 ? s.tip : 0)), v: q[1] / s.d, side: Math.abs(x) / s.w, hd: Math.max(0, Math.min(1, hd)), hy: (y - H[1]) / r, hz: (z - H[2]) / r, folded: w >= 6 && w < 12 ? 1 : 0, tail: w === 5 ? Math.min(1, Math.max(0.51, (-q[2] - s.L * 0.8) / s.tail[0])) : 0 }) }; };
    for (const [lod, k] of [[0, 1], [1, 0.26]] as const) { const g = newGeo(s.name + (fly ? '_f' : ''), 'main', lod); const tris = s.tris * k * (fly ? 0.62 : 1);
      addRaw(g, decimate(raw, tris * 0.72, [{ in: isH, tris: tris * 0.28 }]), { f: fl.f, weights: fl.weights, ao: s.L * 0.18, paint, head: (_x: number, y: number, z: number) => (fly ? 0 : ss(J[1][1] + 0.1 * (H[1] - J[1][1]), H[1] - r * 0.5, y)) * (z > 0 ? 1 : 0) } as any);
      if (!lod && r > 0.012) for (const x of [1, -1] as const) { const e = r * 0.2, c: V3 = [x * r * 0.76, H[1] + r * 0.16, H[2] + r * 0.42]; const ring: number[] = []; const col = EYE[s.name]; const N: V3 = [x * 0.93, 0.1, 0.35]; const mid = vert(g, [c[0] + x * e * 0.5, c[1], c[2] + e * 0.15], N, [0.03, 0.03, 0.03], 1, [[3, 1]], MAT.plain, 1); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ring.push(vert(g, [c[0] - x * Math.cos(a) * e * 0.3, c[1] + Math.sin(a) * e, c[2] + Math.cos(a) * e], N, col, 1, [[3, 1]], MAT.plain, 1)); } for (let i = 0; i < 8; i++) { const a = ring[i], b = ring[(i + 1) % 8]; if (x > 0) g.idx.push(mid, b, a); else g.idx.push(mid, a, b); } }
      const small = s.name === 'butterfly' || s.name === 'swift'; if (fly || s.dry) for (const x of [1, -1] as const) wing(g, s, x, lod ? 6 : small ? 9 : 14, lod ? 1 : s.name === 'butterfly' ? 2 : 3, !fly);
      out.push(g); }
    console.log(s.name, fly ? 'fly' : 'ground', out.slice(-2).map((g) => g.idx.length / 3).join('/'));
  } return out;
}
export const buildBirds = (only?: string[]) => Object.values(BIRDS).filter((s) => !only || only.includes(s.name)).flatMap(buildBird); void bi; void BB;
