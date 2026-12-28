// Human voices without words: a Klatt-style cascade formant synthesiser and a syllable engine with the rhythm of
// Odessa speech (stress-timed, heavy vowel reduction, the famous rising-falling question tune).
// Everything is deliberately unintelligible at conversational level; cries keep only the melody of real ones.
import { D, LP1, Osc, Reso, SVF, clamp, curve, lerp, smooth, type Curve } from './core';

/** F1 F2 F3 for an adult male; other speakers are scaled by vocal-tract length. ь = reduced schwa */
const V: Record<string, [number, number, number]> = {
  a: [740, 1250, 2500], o: [500, 880, 2450], u: [310, 700, 2300], e: [500, 1750, 2500], i: [280, 2200, 2950], y: [330, 1500, 2350], ь: [560, 1350, 2450],
};
/** consonants: duration, type, locus F2, burst/friction centre */
const C: Record<string, { d: number; t: 'stop' | 'fric' | 'nas' | 'liq' | 'aff'; f2: number; nf: number; v?: boolean }> = {
  p: { d: 0.07, t: 'stop', f2: 800, nf: 900 }, b: { d: 0.06, t: 'stop', f2: 800, nf: 700, v: true },
  t: { d: 0.07, t: 'stop', f2: 1700, nf: 4200 }, d: { d: 0.06, t: 'stop', f2: 1700, nf: 3500, v: true },
  k: { d: 0.08, t: 'stop', f2: 1500, nf: 1900 }, g: { d: 0.06, t: 'fric', f2: 1300, nf: 1100, v: true }, // southern fricative г
  s: { d: 0.1, t: 'fric', f2: 1700, nf: 6200 }, z: { d: 0.08, t: 'fric', f2: 1700, nf: 5500, v: true },
  S: { d: 0.1, t: 'fric', f2: 1600, nf: 2900 }, Z: { d: 0.08, t: 'fric', f2: 1500, nf: 2600, v: true },
  h: { d: 0.08, t: 'fric', f2: 1300, nf: 1500 }, f: { d: 0.08, t: 'fric', f2: 1000, nf: 4500 }, C: { d: 0.1, t: 'aff', f2: 1900, nf: 3300 },
  v: { d: 0.05, t: 'liq', f2: 900, nf: 0 }, m: { d: 0.07, t: 'nas', f2: 900, nf: 0 }, n: { d: 0.06, t: 'nas', f2: 1600, nf: 0 },
  l: { d: 0.05, t: 'liq', f2: 1000, nf: 0 }, r: { d: 0.07, t: 'liq', f2: 1300, nf: 0 }, j: { d: 0.05, t: 'liq', f2: 2200, nf: 0 },
};
export interface Speaker { f0: number; tract: number; breath: number; jitter: number; bright: number; vib?: number }
export const SPEAKERS: Record<string, Speaker> = {
  man: { f0: 118, tract: 1, breath: 0.05, jitter: 0.012, bright: 1 },
  baritone: { f0: 98, tract: 0.96, breath: 0.07, jitter: 0.02, bright: 0.85 },
  oldman: { f0: 132, tract: 0.99, breath: 0.14, jitter: 0.03, bright: 0.8 },
  woman: { f0: 212, tract: 1.17, breath: 0.08, jitter: 0.012, bright: 0.9 },
  tetya: { f0: 236, tract: 1.13, breath: 0.05, jitter: 0.02, bright: 1.35 }, // Privoz soprano: chest voice, pushed
  girl: { f0: 290, tract: 1.32, breath: 0.1, jitter: 0.015, bright: 0.9 },
  child: { f0: 340, tract: 1.42, breath: 0.08, jitter: 0.02, bright: 1.1 },
};
/** One syllable: consonant(s) + vowel, seconds, pitch as a ratio of the speaker's f0 at start/end, loudness */
export interface Syl { c?: string; v: string; d: number; p0: number; p1: number; a: number; pm?: number }

/** Render syllables into one utterance. */
export function say(d: D, syls: Syl[], sp: Speaker, o: { effort?: number; vib?: number; tail?: number } = {}): Float32Array {
  const sr = d.sr, effort = o.effort ?? 0.5, vib = o.vib ?? sp.vib ?? 0.004;
  // timeline of control points
  type K = { t: number; f: [number, number, number]; av: number; an: number; nf: number; nas: number };
  const ks: K[] = [], pit: [number, number][] = []; let t = 0.03;
  let last: [number, number, number] = V['ь'];
  const push = (t: number, f: [number, number, number], av: number, an = 0, nf = 3000, nas = 0) => ks.push({ t, f, av, an, nf, nas });
  push(0, last, 0);
  for (const s of syls) {
    const vf = V[s.v] ?? V['ь'];
    for (const ch of s.c ?? '') {
      const c = C[ch]; if (!c) continue; const loc: [number, number, number] = [c.t === 'liq' ? 380 : 250, c.f2, 2500], cd = c.d * lerp(1.1, 0.8, effort);
      if (c.t === 'stop' || c.t === 'aff') {
        push(t + 0.012, loc, c.v ? 0.12 : 0); push(t + cd * 0.7, loc, c.v ? 0.12 : 0); push(t + cd * 0.72, loc, 0.05, 0.8 * s.a, c.nf); push(t + cd * (c.t === 'aff' ? 1.4 : 1), loc, 0.15, 0.3 * s.a, c.nf);
        t += c.t === 'aff' ? cd * 0.4 : 0;
      } else if (c.t === 'fric') { push(t + 0.02, loc, c.v ? 0.3 : 0, 0.55 * s.a, c.nf); push(t + cd * 0.8, loc, c.v ? 0.3 : 0, 0.55 * s.a, c.nf); }
      else if (c.t === 'nas') { push(t + 0.012, [260, c.f2, 2300], 0.45 * s.a, 0, 3000, 1); push(t + cd, [260, c.f2, 2300], 0.45 * s.a, 0, 3000, 1); }
      else if (ch === 'r') { push(t + 0.015, loc, 0.2 * s.a); push(t + 0.035, loc, 0.6 * s.a); push(t + 0.05, loc, 0.2 * s.a); }
      else { push(t + 0.02, loc, 0.5 * s.a); }
      t += cd;
    }
    const on = Math.min(0.05, s.d * 0.3);
    pit.push([t, s.p0]); if (s.pm) pit.push([t + s.d * 0.45, s.pm]); pit.push([t + s.d, s.p1]);
    push(t + on, vf, s.a); push(t + s.d * 0.8, vf, s.a * 0.85); last = vf; t += s.d;
  }
  push(t + 0.05, last, 0); const total = t + (o.tail ?? 0.12);
  const pc = curve(pit.length ? pit : [[0, 1]]), wob = d.drift(9), shim = d.drift(23);
  const out = d.buf(total), osc = new Osc(sr), tilt = new LP1(sr, lerp(900, 4600, effort) * sp.bright), nz = new SVF(sr, 3000, 1.4);
  const R = [new Reso(sr), new Reso(sr), new Reso(sr), new Reso(sr), new Reso(sr)];
  let ki = 0, av = 0, an = 0, prev = 0, dc = 0; const T = sp.tract;
  for (let i = 0; i < out.length; i++) {
    const tt = i / sr;
    if ((i & 31) === 0) {
      while (ki < ks.length - 2 && ks[ki + 1].t <= tt) ki++;
      const a = ks[ki], b = ks[Math.min(ki + 1, ks.length - 1)], k = smooth((tt - a.t) / Math.max(1e-4, b.t - a.t));
      av = lerp(a.av, b.av, k); an = lerp(a.an, b.an, k); const nas = lerp(a.nas, b.nas, k);
      R[0].set(lerp(a.f[0], b.f[0], k) * T * (1 + 0.12 * effort), lerp(70, 130, effort) + nas * 60); R[1].set(lerp(a.f[1], b.f[1], k) * T, 95 + nas * 160);
      R[2].set(lerp(a.f[2], b.f[2], k) * T, 140 + nas * 160); R[3].set(3500 * T, 260); R[4].set(5000 * T, 420);
      nz.set(lerp(a.nf, b.nf, k) * Math.sqrt(T), 1.6);
    }
    const f0 = sp.f0 * pc(tt) * (1 + sp.jitter * wob(tt) + vib * Math.sin(37 * tt) * smooth(tt * 2));
    // glottal source: tilted saw, breath noise gated by the open phase
    const g = tilt.tick(osc.saw(f0)); const br = d.white() * sp.breath * (0.4 + 0.6 * osc.p);
    let x = (g + br) * av * (1 + 0.12 * shim(tt));
    for (const r of R) x = r.tick(x);
    nz.tick(d.white()); x += nz.bp * an * 0.35;
    const y = x - prev; prev = x; dc = y + 0.6 * dc; out[i] = dc; // lip radiation
  }
  return d.fade(out, 0.005, 0.03);
}

const CONS = 'pbtdkgszShfvmnlrjZC', ONS = CONS.split('');
/** A phrase of invented syllables. tune: how the melody ends. */
export function babblePhrase(d: D, sp: Speaker, o: { len?: number; tune?: 'fall' | 'ask' | 'list' | 'exclaim'; rate?: number; effort?: number } = {}): Float32Array {
  const n = o.len ?? Math.floor(d.r(4, 11)), tune = o.tune ?? d.pick(['fall', 'fall', 'ask', 'list', 'exclaim'] as const), rate = o.rate ?? d.r(0.85, 1.2);
  const syls: Syl[] = []; let next = Math.floor(d.r(0, 2)); const nuc = Math.max(0, n - 1 - Math.floor(d.r(0, 3)));
  for (let i = 0; i < n; i++) {
    const stress = i === next || i === nuc; if (i === next) next += Math.floor(d.r(2, 4));
    const decl = lerp(1.14, 0.9, i / n); let p0 = decl * d.r(0.97, 1.05), p1 = p0 * 0.97, pm: number | undefined;
    if (stress) { p0 *= 1.05; pm = p0 * 1.1; }
    if (i === nuc) {
      if (tune === 'ask') { p0 = 1.0; pm = 1.3; p1 = 1.62; } else if (tune === 'exclaim') { p0 = 1.45; pm = 1.55; p1 = 1.05; }
      else if (tune === 'list') { p0 = 1.05; pm = 1.1; p1 = 1.26; } else { p0 = 1.12; pm = 1.05; p1 = 0.8; }
    } else if (i > nuc) { const k = tune === 'ask' ? 0.95 : tune === 'list' ? 1.2 : 0.78; p0 = tune === 'ask' ? 1.25 : k; p1 = k * 0.95; pm = undefined; }
    syls.push({ c: d.r() < 0.9 ? d.pick(ONS) + (d.r() < 0.12 ? d.pick(['r', 'l', 'v']) : '') : '', v: stress ? d.pick(['a', 'a', 'o', 'e', 'i', 'u', 'y']) : d.pick(['ь', 'ь', 'a', 'i', 'u']),
      d: (stress ? d.r(0.11, 0.17) : d.r(0.05, 0.08)) * (i === n - 1 ? 1.4 : 1) / rate, p0, p1, pm, a: stress ? 1 : 0.6 });
  }
  return say(d, syls, sp, { effort: o.effort ?? 0.4 });
}

/** Parse a compact cry: "ka:.2:1 pa:.5:1.3>1.6" → syllables. consonants+vowel : seconds : pitch[>pitch][~loud] */
export function cry(d: D, text: string, sp: Speaker, o: { effort?: number; vib?: number; stretch?: number } = {}): Float32Array {
  const syls = text.trim().split(/\s+/).map((w): Syl => {
    const [ph, du, pi] = w.split(':'); const [a, b] = pi.split('>').map(Number); const m = ph.match(/^(.*?)([aoueiyь])$/);
    return { c: m ? m[1] : '', v: m ? m[2] : 'ь', d: Number(du) * (o.stretch ?? 1) * d.r(0.94, 1.08), p0: a, p1: b ?? a, a: Number(du) > 0.15 ? 1 : 0.75 };
  });
  return say(d, syls, sp, { effort: o.effort ?? 0.95, vib: o.vib ?? 0.008, tail: 0.2 });
}

/** A steady conversation of one speaker with pauses, written into a wrapped loop. */
export function talker(d: D, dst: Float32Array, sp: Speaker, gain: number, dens: number, wrapSec: number, o: { effort?: number; lp?: number } = {}) {
  let t = d.r(0, 1.5);
  while (t < wrapSec - 0.3) {
    const p = babblePhrase(d, { ...sp, f0: sp.f0 * d.r(0.95, 1.06) }, { effort: o.effort }); if (o.lp) d.filt(p, 'lp', o.lp);
    d.addWrap(dst, p, t, gain * d.r(0.6, 1.1)); t += p.length / d.sr + d.r(0.15, 1.6) / dens;
  }
}
export function randomSpeaker(d: D): Speaker {
  const s = SPEAKERS[d.pick(['man', 'baritone', 'oldman', 'woman', 'woman', 'tetya', 'man', 'girl'])]; const k = d.r(0.88, 1.14);
  return { ...s, f0: s.f0 * k, tract: s.tract * lerp(1, k, 0.35), breath: s.breath * d.r(0.7, 1.4) };
}
export { clamp };
export type { Curve };
