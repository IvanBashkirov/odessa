// Clean cloth: mesh the uncut volume, cut it exactly along the pattern line, decimate, then turn every hem inwards.
// Collars and straps are swept explicitly (they are thinner than any sane grid).
import { decimate, grad, meshSDF, mix, type F, type Raw } from './sdf';
import type { Body } from './body';
import type { PartDef } from './garments';

export interface Overlay { raw: F; edge: F; tris: number; lo?: number[]; hi?: number[] }

/** keep edge < 0; new vertices are shared between neighbours so the cut is one continuous line */
export function clip(m: Raw, edge: F, surf: F): Raw {
  const n = m.pos.length / 3, e = new Float32Array(n), P = Array.from(m.pos), N = Array.from(m.nor), out: number[] = [], cut = new Map<number, number>(), g = [0, 0, 0];
  for (let i = 0; i < n; i++) { e[i] = edge(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); if (Math.abs(e[i]) < 2e-4) e[i] = -2e-4; }
  const at = (a: number, b: number) => { const k = a < b ? a * 4194304 + b : b * 4194304 + a; let v = cut.get(k); if (v !== undefined) return v;
    let lo = 0, hi = 1; const A = e[a] < 0 ? a : b, B = e[a] < 0 ? b : a, q = (t: number) => [0, 1, 2].map((c) => mix(P[A * 3 + c], P[B * 3 + c], t)); for (let i = 0; i < 9; i++) { const t = (lo + hi) / 2, r = q(t); if (edge(r[0], r[1], r[2]) < 0) lo = t; else hi = t; }
    const r = q((lo + hi) / 2), l = grad(surf, r[0], r[1], r[2], 0.0015, g), d = Math.max(-0.002, Math.min(0.002, surf(r[0], r[1], r[2]) / Math.max(l, 0.5))); v = P.length / 3; P.push(r[0] - g[0] * d, r[1] - g[1] * d, r[2] - g[2] * d); N.push(g[0], g[1], g[2]); cut.set(k, v); return v; };
  for (let i = 0; i < m.idx.length; i += 3) {
    const t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]], ins = t.map((v) => e[v] < 0), c = ins.filter(Boolean).length;
    if (c === 3) out.push(...t); else if (c) { const k = c === 1 ? ins.indexOf(true) : ins.indexOf(false), a = t[k], b = t[(k + 1) % 3], d = t[(k + 2) % 3], ab = at(a, b), ad = at(a, d); if (c === 1) out.push(a, ab, ad); else out.push(ab, b, d, ab, d, ad); }
  }
  return { pos: Float32Array.from(P), nor: Float32Array.from(N), idx: Uint32Array.from(out) };
}
/** drop scraps, relax the border polyline */
function tidy(m: Raw, surf: F, minShare = 0.04): Raw {
  const n = m.pos.length / 3, par = new Int32Array(n).map((_, i) => i), find = (a: number) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let i = 0; i < m.idx.length; i += 3) { const a = find(m.idx[i]); par[find(m.idx[i + 1])] = a; par[find(m.idx[i + 2])] = a; }
  const cnt = new Map<number, number>(); for (let i = 0; i < m.idx.length; i += 3) { const a = find(m.idx[i]); cnt.set(a, (cnt.get(a) ?? 0) + 1); }
  const big = Math.max(...cnt.values()), out: number[] = []; for (let i = 0; i < m.idx.length; i += 3) if (cnt.get(find(m.idx[i]))! > big * minShare) out.push(m.idx[i], m.idx[i + 1], m.idx[i + 2]);
  const r = { ...m, idx: Uint32Array.from(out) }, g = [0, 0, 0];
  for (let it = 0; it < 6; it++) { const nb = new Map<number, number[]>(); for (const [a, b] of borders(r.idx)) { (nb.get(a) ?? nb.set(a, []).get(a)!).push(b); (nb.get(b) ?? nb.set(b, []).get(b)!).push(a); }
    const np = new Map<number, number[]>(); for (const [v, l] of nb) if (l.length === 2) np.set(v, [0, 1, 2].map((c) => 0.5 * r.pos[v * 3 + c] + 0.25 * (r.pos[l[0] * 3 + c] + r.pos[l[1] * 3 + c])));
    for (const [v, p] of np) { const l = grad(surf, p[0], p[1], p[2], 0.0015, g), d = Math.max(-0.002, Math.min(0.002, surf(p[0], p[1], p[2]) / Math.max(l, 0.5))); for (let c = 0; c < 3; c++) { r.pos[v * 3 + c] = p[c] - g[c] * d; r.nor[v * 3 + c] = g[c]; } } }
  return r;
}
export function borders(idx: ArrayLike<number>): [number, number][] {
  const M = new Map<number, [number, number] | null>(); for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = idx[i + k], b = idx[i + ((k + 1) % 3)], key = a < b ? a * 4194304 + b : b * 4194304 + a; M.set(key, M.has(key) ? null : [a, b]); }
  return [...M.values()].filter((v): v is [number, number] => !!v);
}
/** hems: cloth thickness, then a facing turned to the inside. The result has no visible raw edge. */
export function hem(m: Raw, th = 0.0032, depth = 0.013): Raw {
  const B = borders(m.idx), P = Array.from(m.pos), N = Array.from(m.nor), I = Array.from(m.idx), T = new Map<number, number[]>();
  for (const [a, b] of B) { const e = [0, 1, 2].map((c) => m.pos[b * 3 + c] - m.pos[a * 3 + c]); for (const v of [a, b]) { const n = [m.nor[v * 3], m.nor[v * 3 + 1], m.nor[v * 3 + 2]], t = T.get(v) ?? [0, 0, 0]; t[0] += n[1] * e[2] - n[2] * e[1]; t[1] += n[2] * e[0] - n[0] * e[2]; t[2] += n[0] * e[1] - n[1] * e[0]; T.set(v, t); } }
  const R = new Map<number, [number, number]>();
  for (const [v, t] of T) { const l = Math.hypot(t[0], t[1], t[2]) || 1, a = P.length / 3; for (let c = 0; c < 3; c++) P.push(m.pos[v * 3 + c] - m.nor[v * 3 + c] * th); for (let c = 0; c < 3; c++) N.push((-t[c] / l) * 0.8 - m.nor[v * 3 + c] * 0.6); for (let c = 0; c < 3; c++) P.push(m.pos[v * 3 + c] - m.nor[v * 3 + c] * (th + 0.0012) + (t[c] / l) * depth); for (let c = 0; c < 3; c++) N.push(-m.nor[v * 3 + c]); R.set(v, [a, a + 1]); }
  for (const [a, b] of B) { const [a1, a2] = R.get(a)!, [b1, b2] = R.get(b)!; I.push(b, a, a1, b, a1, b1, b1, a1, a2, b1, a2, b2); }
  const own = new Uint8Array(P.length / 3); own.fill(1, m.pos.length / 3);
  return { pos: Float32Array.from(P), nor: Float32Array.from(N), idx: Uint32Array.from(I), own };
}
export function clothMesh(raw: F, edge: F, lo: number[], hi: number[], h: number, tris: number, th?: number, depth?: number, share?: number): Raw {
  const m = tidy(clip(meshSDF(raw, lo, hi, h), edge, raw), raw, share); return hem(decimate(m, tris), th, depth);
}
export function join(ms: Raw[]): Raw {
  const P: number[] = [], N: number[] = [], I: number[] = [], O: number[] = []; ms.forEach((m, q) => { const o = P.length / 3; for (const v of m.pos) P.push(v); for (const v of m.nor) N.push(v); for (const v of m.idx) I.push(v + o); for (let i = 0; i < m.pos.length / 3; i++) O.push(q ? 2 : m.own?.[i] ?? 0); });
  return { pos: Float32Array.from(P), nor: Float32Array.from(N), idx: Uint32Array.from(I), own: Uint8Array.from(O) };
}
/** closed tube through sections (same point count each), capped */
function loft(sec: number[][][], closed = false): Raw {
  const S = sec.length, K = sec[0].length, P: number[] = sec.flat(2), I: number[] = []; for (let i = 0; i < (closed ? S : S - 1); i++) for (let k = 0; k < K; k++) { const a = i * K + k, b = i * K + ((k + 1) % K), c = ((i + 1) % S) * K + k, d = ((i + 1) % S) * K + ((k + 1) % K); I.push(a, b, d, a, d, c); }
  if (!closed) for (let k = 1; k < K - 1; k++) { I.push(0, k + 1, k); const o = (S - 1) * K; I.push(o, o + k, o + k + 1); }
  // orientation: outward = away from the section centre
  let vol = 0; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3]; vol += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); }
  if (vol < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; }
  const N = new Float32Array(P.length); for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, b, c]) for (let k = 0; k < 3; k++) N[q + k] += n[k]; }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return { pos: Float32Array.from(P), nor: N, idx: Uint32Array.from(I) };
}
/** radius at which f reaches `off`, going out from the neck axis */
function out(f: F, th: number, y: number, z0: number, off: number, r0 = 0.03, r1 = 0.2): number { const sx = Math.sin(th), cz = Math.cos(th); let r = r0; for (let i = 0; i < 60 && r < r1; i++) { const d = f(sx * r, y, z0 + cz * r); if (d >= off) break; r += Math.max(0.0012, (off - d) * 0.7); } return r; }

/** how far the neckline falls below the nape line, by angle from the front */
export const neckDrop = (th: number) => 0.034 * (0.5 + 0.5 * Math.cos(th)) - 0.044 * Math.sin(th) ** 4;
export function collarMesh(b: Body, raw: F, kind: 'shirt' | 'polo' | 'stand' | 'lapel'): Raw {
  const s = b.s, z0 = -0.028 * s, neck: F = (x, y, z) => b.all(x, y, z), M = kind === 'lapel' ? 26 : 34, g = kind === 'lapel' ? 0.95 : kind === 'stand' ? 0.05 : 0.10, sec: number[][][] = [];
  const lap = kind === 'lapel', base = lap ? 0.021 : 0.006;
  for (let i = 0; i < M; i++) {
    const u = i / (M - 1), th = g + (Math.PI * 2 - 2 * g) * u, c = Math.cos(th), drop = neckDrop(th) + (kind === 'lapel' ? 0.004 : 0), front = Math.exp(-((Math.min(u, 1 - u) / 0.09) ** 2)), dirF = u < 0.5 ? 1 : -1;
    const yT = ((lap ? 1.510 : 1.522) - drop) * s, yB = (1.468 - drop) * s, pt = (r: number, y: number, a = th) => [Math.sin(a) * r, y, z0 + Math.cos(a) * r];
    const cap = (0.071 + base * 0.75) * (s < 1 ? 0.90 : 1), rT = Math.min(cap, out(neck, th, yT, z0, base * s)), rB = Math.min(cap + 0.004, Math.max(rT - 0.002, out(neck, th, yB, z0, base * s, 0.03, rT + 0.012)));
    if (kind === 'stand') { const w = 0.0062; sec.push([pt(rB, yB), pt(rT + 0.002, yT), pt(rT + 0.002 + w * 0.5, yT + 0.0025), pt(rT + 0.002 + w, yT), pt(rB + w + 0.002, (yT + yB) / 2), pt(rB + w + 0.003, yB)]); continue; }
    const len = (kind === 'lapel' ? 0.046 : 0.042 + 0.022 * front) * s, a2 = th + dirF * (kind === 'lapel' ? 0 : 0.20 * front);
    // the leaf falls outwards and rests on the shirt
    const rest = (r: number, y: number, a: number, off: number) => { let yy = y; for (let k = 0; k < 24; k++) { const p = pt(r, yy, a); if (raw(p[0], p[1], p[2]) >= off) break; yy += 0.002; } return pt(r, yy, a); };
    const spread = lap ? 0.018 + 0.010 * (1 - Math.abs(c)) : 0.013 + 0.006 * (1 - Math.abs(c)) + 0.004 * front, rE = rT + spread * s, mid = rT + 0.0085 + spread * 0.42 * s;
    sec.push([pt(rB, yB), pt(rT, (yT + yB) / 2), pt(rT, yT - 0.001), pt(rT + 0.0035, yT + 0.0025), pt(rT + 0.0085, yT - 0.0015), rest(mid, yT - len * 0.5, mix(th, a2, 0.5), 0.0055), rest(rE + 0.001, yT - len, a2, 0.0048), rest(rE - 0.002, yT - len + 0.001, a2, 0.0015), pt(rT + 0.0045, yT - 0.007)]);
  }
  return loft(sec);
}
/** flat strap along a path of guide points, laid on f = off */
export function ribbon(path: number[][], f: F, off: number, w: number, th: number, n = 16): Raw {
  const P: number[][] = [], N: number[][] = [], g = [0, 0, 0], L = path.length - 1;
  for (let i = 0; i <= n; i++) { const u = (i / n) * L, k = Math.min(L - 1, Math.floor(u)), t = u - k, p0 = path[Math.max(0, k - 1)], p1 = path[k], p2 = path[k + 1], p3 = path[Math.min(L, k + 2)], p = [0, 1, 2].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t)); for (let it = 0; it < 5; it++) { const l = grad(f, p[0], p[1], p[2], 0.004, g), d = (f(p[0], p[1], p[2]) - off) / Math.max(l, 0.5); for (let c = 0; c < 3; c++) p[c] -= g[c] * Math.max(-0.02, Math.min(0.02, d)); } P.push(p); N.push([...g]); }
  const sec = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], t = [0, 1, 2].map((c) => b[c] - a[c]), m = N[i], q = [t[1] * m[2] - t[2] * m[1], t[2] * m[0] - t[0] * m[2], t[0] * m[1] - t[1] * m[0]], l = Math.hypot(q[0], q[1], q[2]) || 1, S = q.map((v) => (v / l) * w * 0.5); return [[-1, 0], [-0.9, 1], [0.9, 1], [1, 0]].map(([a2, h]) => [0, 1, 2].map((c) => p[c] + S[c] * a2 + m[c] * h * th)); });
  return loft(sec);
}

/** halve every edge longer than `max` whose middle lies in `where`, so fine painted lines have vertices to hold on to */
export function refine(m: Raw, where: (x: number, y: number, z: number) => boolean, max: number, passes = 2): Raw {
  const P = Array.from(m.pos), N = Array.from(m.nor); let I = Array.from(m.idx);
  for (let k = 0; k < passes; k++) {
    const mid = new Map<number, number>(), out: number[] = [];
    const half = (a: number, b: number): number => { const key = Math.min(a, b) * 4194304 + Math.max(a, b), h = mid.get(key); if (h !== undefined) return h; const p = [0, 1, 2].map((c) => (P[a * 3 + c] + P[b * 3 + c]) / 2); let r = -1;
      if (where(p[0], p[1], p[2]) && Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) > max) { r = P.length / 3; P.push(...p); const n = [0, 1, 2].map((c) => N[a * 3 + c] + N[b * 3 + c]), l = Math.hypot(n[0], n[1], n[2]) || 1; N.push(n[0] / l, n[1] / l, n[2] / l); } mid.set(key, r); return r; };
    for (let i = 0; i < I.length; i += 3) { const v = [I[i], I[i + 1], I[i + 2]], h = [half(v[0], v[1]), half(v[1], v[2]), half(v[2], v[0])], c = h.filter((q) => q >= 0).length;
      if (!c) out.push(...v); else if (c === 3) out.push(v[0], h[0], h[2], h[0], v[1], h[1], h[2], h[1], v[2], h[0], h[1], h[2]);
      else if (c === 1) { const e = h.findIndex((q) => q >= 0), a = v[e], b = v[(e + 1) % 3], d = v[(e + 2) % 3]; out.push(a, h[e], d, h[e], b, d); }
      else { const e = h.findIndex((q) => q < 0), a = v[e], b = v[(e + 1) % 3], d = v[(e + 2) % 3], hb = h[(e + 1) % 3], hd = h[(e + 2) % 3]; out.push(a, b, hb, a, hb, hd, hd, hb, d); } }
    I = out;
  }
  return { ...m, pos: Float32Array.from(P), nor: Float32Array.from(N), idx: Uint32Array.from(I) };
}
/** split triangles exactly where the paint changes slot, so soles, bands and stripes have a sewn edge instead of teeth */
export function cutPaint(m: Raw, paint: NonNullable<PartDef['paint']>): Raw {
  const n = m.pos.length / 3, P = Array.from(m.pos), N = Array.from(m.nor), A = Array.from(m.pos), O = Array.from(m.own ?? new Uint8Array(n)), I: number[] = [], slot = (p: number[], i: number) => paint(p[0], p[1], p[2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2])?.slot ?? -1;
  const at = (i: number) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], S = Array.from({ length: n }, (_, i) => slot(at(i), i)), cut = new Map<number, [number, number]>();
  if (S.every((v) => v === S[0])) return m;
  /** two coincident vertices on edge a-b: the first belongs to a's colour, the second to b's */
  const split = (a: number, b: number): [number, number] => { const k = a < b ? a * 4194304 + b : b * 4194304 + a; let r = cut.get(k); if (!r) { const lo = Math.min(a, b), hi = Math.max(a, b), p = at(lo), q = at(hi); let u = 0, w = 1; const mid = (t: number) => p.map((v, c) => mix(v, q[c], t)); for (let i = 0; i < 9; i++) { const t = (u + w) / 2; if (slot(mid(t), lo) === S[lo]) u = t; else w = t; } const e = Math.min(0.97, Math.max(0.03, (u + w) / 2)), x = mid(e), id = P.length / 3;
      for (const [t, o] of [[Math.max(0, u - 0.01), lo], [Math.min(1, w + 0.01), hi]] as const) { P.push(...x); A.push(...(slot(mid(t), lo) === S[o] ? mid(t) : at(o))); const nn = [0, 1, 2].map((c) => mix(N[lo * 3 + c], N[hi * 3 + c], e)), l = Math.hypot(nn[0], nn[1], nn[2]) || 1; N.push(nn[0] / l, nn[1] / l, nn[2] / l); O.push(Math.max(O[lo], O[hi])); } cut.set(k, (r = [id, id + 1])); } return a < b ? r : [r[1], r[0]]; };
  for (let i = 0; i < m.idx.length; i += 3) { const t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]], q = t.map((v) => S[v]); if (q[0] === q[1] && q[1] === q[2]) { I.push(...t); continue; }
    const k = q[0] === q[1] ? 2 : q[1] === q[2] ? 0 : q[0] === q[2] ? 1 : -1; if (k < 0) { I.push(...t); continue; } const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], [ab, ba] = split(a, b), [ac, ca] = split(a, c); I.push(a, ab, ac, ba, b, c, ba, c, ca); }
  return { pos: Float32Array.from(P), nor: Float32Array.from(N), idx: Uint32Array.from(I), own: Uint8Array.from(O), at: Float32Array.from(A) };
}
