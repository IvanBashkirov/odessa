// Synth toolbox. Pure functions over Float32Array: runs in the render worker, on the main thread and in node (tests).
// A recipe is a small function  (d: D) => Float32Array | [L, R]  built from these parts.
import { mulberry32, hash3, hashStr, type Rng } from '@/shared/rng';

export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const db = (d: number) => Math.pow(10, d / 20);
export const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** Breakpoint curve [[t, value], …] with linear or exponential-looking (geometric) interpolation. */
export type Curve = (t: number) => number;
export function curve(pts: [number, number][], geo = false): Curve {
  return (t) => {
    if (t <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      if (t < pts[i][0]) {
        const [t0, a] = pts[i - 1], [t1, b] = pts[i], k = (t - t0) / (t1 - t0);
        return geo && a > 0 && b > 0 ? a * Math.pow(b / a, k) : a + (b - a) * k;
      }
    }
    return pts[pts.length - 1][1];
  };
}
const val = (c: Curve | number, t: number) => (typeof c === 'number' ? c : c(t));

// ───────────────────────────────────────────────────────── filters (tick objects)

/** Topology-preserving state-variable filter: stable under fast cutoff modulation. */
export class SVF {
  private s1 = 0; private s2 = 0; private a1 = 0; private a2 = 0; private a3 = 0; private k = 1;
  lp = 0; bp = 0; hp = 0;
  constructor(private sr: number, f = 1000, q = 0.707) { this.set(f, q); }
  set(f: number, q = 0.707) {
    const g = Math.tan(Math.PI * clamp(f, 5, this.sr * 0.47) / this.sr);
    this.k = 1 / q;
    this.a1 = 1 / (1 + g * (g + this.k)); this.a2 = g * this.a1; this.a3 = g * this.a2;
    return this;
  }
  tick(x: number) {
    const v3 = x - this.s2;
    const v1 = this.a1 * this.s1 + this.a2 * v3;
    const v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3;
    this.s1 = 2 * v1 - this.s1; this.s2 = 2 * v2 - this.s2;
    this.lp = v2; this.bp = v1 * this.k; this.hp = x - this.k * v1 - v2; // bp has unity peak gain
    return v2;
  }
}
/** One-pole low-pass. */
export class LP1 {
  y = 0; private a = 0;
  constructor(private sr: number, f: number) { this.set(f); }
  set(f: number) { this.a = 1 - Math.exp(-TAU * clamp(f, 0.01, this.sr * 0.49) / this.sr); return this; }
  tick(x: number) { return (this.y += this.a * (x - this.y)); }
}
/** Klatt resonator (unity gain at DC) for cascade formant synthesis. */
export class Reso {
  private a = 0; private b = 0; private c = 0; private y1 = 0; private y2 = 0;
  constructor(private sr: number, f = 500, bw = 80) { this.set(f, bw); }
  set(f: number, bw: number) {
    f = Math.min(f, this.sr * 0.47);
    this.c = -Math.exp(-TAU * bw / this.sr);
    this.b = 2 * Math.exp(-Math.PI * bw / this.sr) * Math.cos(TAU * f / this.sr);
    this.a = 1 - this.b - this.c;
  }
  tick(x: number) { const y = this.a * x + this.b * this.y1 + this.c * this.y2; this.y2 = this.y1; this.y1 = y; return y; }
}

// ───────────────────────────────────────────────────────── oscillators

function blep(p: number, dp: number) {
  if (p < dp) { p /= dp; return p + p - p * p - 1; }
  if (p > 1 - dp) { p = (p - 1) / dp; return p * p + p + p + 1; }
  return 0;
}
export class Osc {
  constructor(private sr: number, public p = 0) {}
  private adv(f: number) { const dp = f / this.sr; this.p += dp; if (this.p >= 1) this.p -= Math.floor(this.p); return dp; }
  sin(f: number) { this.adv(f); return Math.sin(TAU * this.p); }
  saw(f: number) { const d = this.adv(f); return 2 * this.p - 1 - blep(this.p, d); }
  tri(f: number) { this.adv(f); return 1 - 4 * Math.abs(this.p - 0.5); }
  pulse(f: number, w = 0.5) {
    const d = this.adv(f); let q = this.p + 1 - w; if (q >= 1) q -= 1;
    return (this.p < w ? 1 : -1) + blep(this.p, d) - blep(q, d) - (2 * w - 1);
  }
}

// ───────────────────────────────────────────────────────── the workbench

export class D {
  rng: Rng;
  constructor(public sr: number, seed: number | string) { this.rng = mulberry32(typeof seed === 'string' ? hashStr(seed) : hash3(seed, 77)); }
  /** uniform in [a,b) */
  r(a = 0, b = 1) { return a + (b - a) * this.rng(); }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.rng() * a.length)]; }
  n(sec: number) { return Math.max(1, Math.round(sec * this.sr)); }
  buf(sec: number) { return new Float32Array(this.n(sec)); }

  /** Fill a buffer from a per-sample function of (t seconds, sample index). */
  gen(sec: number, f: (t: number, i: number) => number) {
    const o = this.buf(sec), dt = 1 / this.sr;
    for (let i = 0; i < o.length; i++) o[i] = f(i * dt, i);
    return o;
  }
  white() { return this.rng() * 2 - 1; }
  /** −3 dB/oct noise source */
  pink() {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    return () => {
      const w = this.white();
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      const o = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926; return o * 0.11;
    };
  }
  /** smooth random walk in [-1,1] at about `hz` wobbles per second */
  drift(hz: number): Curve {
    const pts: number[] = []; const rng = this.rng;
    return (t) => { const x = t * hz, i = Math.floor(x); while (pts.length < i + 2) pts.push(rng() * 2 - 1); return lerp(pts[i], pts[i + 1], smooth(x - i)); };
  }
  /** band noise shaped by an envelope */
  noise(sec: number, env: Curve, o: { lp?: Curve | number; hp?: Curve | number; bp?: Curve | number; q?: number; pink?: boolean } = {}) {
    const src = o.pink === false ? () => this.white() : this.pink();
    const l = o.lp !== undefined ? new SVF(this.sr) : null, h = o.hp !== undefined ? new SVF(this.sr) : null, b = o.bp !== undefined ? new SVF(this.sr) : null;
    return this.gen(sec, (t, i) => {
      if ((i & 15) === 0) { l?.set(val(o.lp!, t)); h?.set(val(o.hp!, t)); b?.set(val(o.bp!, t), o.q ?? 2); }
      let x = src();
      if (l) x = l.tick(x); if (h) { h.tick(x); x = h.hp; } if (b) { b.tick(x); x = b.bp; }
      return x * env(t);
    });
  }
  /** Struck object: a sum of decaying partials [freq, amp, t60]. A short noise contact makes it real. */
  modal(sec: number, partials: readonly (readonly [number, number, number])[], hit = 0.3, hitHz = 4000, attack = 0.0006) {
    const o = this.buf(sec), sr = this.sr;
    for (const [f, a, t60] of partials) {
      if (f > sr * 0.47) continue;
      const w = TAU * f / sr, r = Math.pow(0.001, 1 / (t60 * sr)), k = 2 * r * Math.cos(w);
      let ph = this.r(0, 0.4), y1 = Math.sin(ph - w) / r, y2 = Math.sin(ph - 2 * w) / (r * r);
      const n = Math.min(o.length, Math.ceil(t60 * 1.3 * sr));
      for (let i = 0; i < n; i++) { const y = k * y1 - r * r * y2; y2 = y1; y1 = y; o[i] += y * a; }
    }
    const an = Math.max(1, attack * sr); for (let i = 0; i < an && i < o.length; i++) o[i] *= i / an;
    if (hit) { const f = new SVF(sr, hitHz, 0.8), n = Math.min(o.length, sr * 0.03); for (let i = 0; i < n; i++) { f.tick(this.white()); o[i] += f.bp * hit * Math.exp(-i / (sr * 0.004)); } }
    return o;
  }
  /** Karplus–Strong pluck with fractional tuning. bright 0..1, t60 seconds. */
  pluck(sec: number, f: number, bright = 0.5, t60 = 3, pos = 0.18) {
    const sr = this.sr, o = this.buf(sec), S = lerp(0.5, 0.06, bright); // S = loop lowpass blend
    const per = sr / f - S, L = Math.max(2, Math.floor(per - 0.2)), fr = per - L, C = (1 - fr) / (1 + fr);
    const line = new Float32Array(L), ex = new LP1(sr, lerp(900, 9000, bright));
    let mean = 0; for (let i = 0; i < L; i++) { line[i] = ex.tick(this.white()); mean += line[i]; } mean /= L;
    const comb = Math.max(1, Math.floor(L * pos)), src = line.slice();
    for (let i = 0; i < L; i++) line[i] = (src[i] - mean) - 0.9 * (src[(i - comb + L) % L] - mean);
    const g = Math.pow(0.001, 1 / (t60 * f)); let p = 0, prev = 0, ax = 0, ay = 0;
    for (let i = 0; i < o.length; i++) {
      const x = line[p]; o[i] = x;
      const lpv = ((1 - S) * x + S * prev) * g; prev = x;
      const y = C * lpv + ax - C * ay; ax = lpv; ay = y; line[p] = y; if (++p >= L) p = 0;
    }
    return o;
  }

  // ─────────────────────────── arranging
  /** dst += src·gain starting at `at` seconds, optionally resampled by `rate` */
  add(dst: Float32Array, src: Float32Array, at = 0, gain = 1, rate = 1) {
    const o = Math.round(at * this.sr);
    if (rate === 1) { const n = Math.min(src.length, dst.length - o); for (let i = Math.max(0, -o); i < n; i++) dst[o + i] += src[i] * gain; return dst; }
    const n = Math.min(Math.floor((src.length - 1) / rate), dst.length - o);
    for (let i = Math.max(0, -o); i < n; i++) { const x = i * rate, j = x | 0, k = x - j; dst[o + i] += (src[j] + (src[j + 1] - src[j]) * k) * gain; }
    return dst;
  }
  /** Same, but wraps around the end: for building seamless loops. */
  addWrap(dst: Float32Array, src: Float32Array, at = 0, gain = 1, rate = 1) {
    const o = Math.round(at * this.sr), L = dst.length, n = Math.floor((src.length - 1) / rate);
    for (let i = 0; i < n; i++) { const x = i * rate, j = x | 0, k = x - j; dst[(((o + i) % L) + L) % L] += (src[j] + (src[j + 1] - src[j]) * k) * gain; }
    return dst;
  }
  filt(x: Float32Array, kind: 'lp' | 'hp' | 'bp', f: number, q = 0.707) {
    const s = new SVF(this.sr, f, q); for (let i = 0; i < x.length; i++) { s.tick(x[i]); x[i] = kind === 'lp' ? s.lp : kind === 'hp' ? s.hp : s.bp; } return x;
  }
  peak(x: Float32Array, f: number, q: number, gain: number) {
    const s = new SVF(this.sr, f, q); for (let i = 0; i < x.length; i++) { s.tick(x[i]); x[i] += s.bp * (gain - 1); } return x;
  }
  drive(x: Float32Array, k: number) { const n = Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / n; return x; }
  gain(x: Float32Array, g: number) { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
  env(x: Float32Array, e: Curve) { for (let i = 0; i < x.length; i++) x[i] *= e(i / this.sr); return x; }
  fade(x: Float32Array, a = 0.004, b = 0.02) {
    const na = Math.min(x.length, this.n(a)), nb = Math.min(x.length, this.n(b));
    for (let i = 0; i < na; i++) x[i] *= i / na; for (let i = 0; i < nb; i++) x[x.length - 1 - i] *= i / nb; return x;
  }
  /** Make a seamless loop: the last `x` seconds are equal-power crossfaded into the start; result is shorter by x. */
  loop(s: Float32Array, x = 1) {
    const n = Math.min(this.n(x), s.length >> 1), L = s.length - n, o = s.slice(0, L);
    for (let i = 0; i < n; i++) { const k = i / n; o[i] = s[i] * Math.sin(k * Math.PI / 2) + s[L + i] * Math.cos(k * Math.PI / 2); }
    return o;
  }
  /** Small room / big space baked into a sound: feedback delay network, 8 lines. Returns wet+dry of length sec+tail. */
  space(x: Float32Array, o: { size?: number; t60?: number; damp?: number; wet?: number; dry?: number; pre?: number; tail?: number } = {}) {
    const { size = 1, t60 = 1.2, damp = 4000, wet = 0.35, dry = 1, pre = 0.01, tail = t60 } = o, sr = this.sr;
    const len = [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0617, 0.0683, 0.0797].map((s) => Math.max(8, Math.round(s * size * sr)));
    const L = len.map((n) => new Float32Array(n)), P = len.map(() => 0), F = len.map(() => new LP1(sr, damp)), G = len.map((n) => Math.pow(0.001, n / (t60 * sr)));
    const out = new Float32Array(x.length + this.n(tail)), pn = this.n(pre), v = new Float64Array(8);
    for (let i = 0; i < out.length; i++) {
      const inp = i >= pn && i - pn < x.length ? x[i - pn] : 0; let s = 0, w = 0;
      for (let k = 0; k < 8; k++) { v[k] = F[k].tick(L[k][P[k]]) * G[k]; s += v[k]; w += k & 1 ? -v[k] : v[k]; }
      s *= 0.25;
      for (let k = 0; k < 8; k++) { L[k][P[k]] = inp + v[k] - s; if (++P[k] >= len[k]) P[k] = 0; }
      out[i] = (i < x.length ? x[i] * dry : 0) + w * wet;
    }
    return out;
  }
}

// ───────────────────────────────────────────────────────── levels
export function rms(x: Float32Array, from = 0, to = x.length) { let s = 0; for (let i = from; i < to; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, to - from)); }
export function peakOf(x: Float32Array) { let p = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } return p; }
/** Loudest 50 ms window — a fair "how loud does this hit" number for one-shots. */
export function loudest(x: Float32Array, sr: number) { const w = Math.min(x.length, Math.round(sr * 0.05)), h = Math.max(1, w >> 1); let m = 0; for (let i = 0; i + w <= x.length; i += h) m = Math.max(m, rms(x, i, i + w)); return m || rms(x); }
