// The band. Every instrument is  (d, midi, seconds, velocity 0..1, ornament) => Float32Array, about −12 dB peak at v = 1.
import { clamp, curve, D, lerp, LP1, midi, Osc, smooth, SVF, TAU } from '../dsp/core';

export type Inst = (d: D, m: number, sec: number, v: number, orn?: string, to?: number) => Float32Array;

/** pitch multiplier with the ornaments of the eastern tradition. ^ grace  ! krekhts (sob)  / scoop  % trill  > slide to next */
function pitch(d: D, sec: number, orn = '', vibHz = 5.4, vibCents = 12, to?: number) {
  const w = d.drift(6), semi = (s: number) => Math.pow(2, s / 12), vd = Math.min(0.35, sec * 0.4);
  return (t: number) => {
    let s = 0.03 * w(t) + (vibCents / 100) * Math.sin(TAU * vibHz * t) * smooth((t - vd) / 0.25);
    if (orn.includes('^') && t < 0.075) s += t < 0.055 ? 1.6 : 1.6 * (0.075 - t) / 0.02;
    if (orn.includes('/')) s -= 1.4 * Math.exp(-t / 0.05);
    if (orn.includes('%')) s += Math.sin(TAU * 7.5 * t) > 0 ? 1 : 0;
    if (orn.includes('!') && t > sec - 0.12) s += 2.4 * smooth((t - sec + 0.12) / 0.05);
    if (orn.includes('>') && to !== undefined && t > sec - 0.1) s += to * smooth((t - sec + 0.1) / 0.1);
    return semi(s);
  };
}
const ar = (sec: number, a: number, r: number, sus: (t: number) => number = () => 1) => (t: number) => smooth(t / a) * smooth((sec + r - t) / r) * sus(t);

/** Free reeds with musette tuning: a dry middle rank and one a few cents sharp, beating slowly. */
function reeds(cents: number, ranks: [number, number][], body: number): Inst {
  return (d, m, sec, v, orn) => {
    const f = midi(m), r = 0.07, T = sec + r + 0.01, pc = pitch(d, sec, orn, 5, orn?.includes('~') ? 14 : 0), e = ar(sec, 0.028, r, (t) => 0.86 + 0.14 * smooth(t / 0.25)), wob = d.drift(3);
    const os = ranks.flatMap(([oct, g], i) => [{ o: new Osc(d.sr, d.r()), k: oct, g }, ...(i === 0 ? [{ o: new Osc(d.sr, d.r()), k: oct * Math.pow(2, cents / 1200), g: g * 0.9 }] : [])]);
    const lp = new SVF(d.sr, body * (0.7 + 0.6 * v), 0.7), h1 = new SVF(d.sr, 820, 1.4), h2 = new SVF(d.sr, 2300, 1.6), br = new SVF(d.sr, 3500, 0.8);
    return d.gen(T, (t) => {
      const p = f * pc(t); let x = 0; for (const o of os) x += (o.o.pulse(p * o.k, 0.32) * 0.6 + 0.0) * o.g; lp.tick(x); h1.tick(lp.lp); h2.tick(x); br.tick(d.white());
      return (lp.lp * 0.7 + h1.bp * 0.55 + h2.bp * 0.22 + br.bp * 0.015) * e(t) * (0.25 + 0.75 * v) * 0.17 * (1 + 0.05 * wob(t));
    });
  };
}
export const accordion = reeds(9, [[1, 1], [0.5, 0.35]], 2600);
export const bayan = reeds(5, [[1, 1], [2, 0.2]], 2100);
/** left hand: bass button (two octaves of low reeds) */
export const bayanBass: Inst = (d, m, sec, v) => { const f = midi(m), a = new Osc(d.sr), b = new Osc(d.sr), c = new Osc(d.sr), lp = new SVF(d.sr, 900, 0.8), e = ar(sec, 0.02, 0.07); return d.gen(sec + 0.08, (t) => lp.tick(a.pulse(f, 0.35) * 0.6 + b.pulse(f * 2.003, 0.3) * 0.45 + c.pulse(f * 4, 0.3) * 0.12) * e(t) * v * 0.24); };

/** Closed pipe: odd harmonics; opens up with breath pressure; a chuckle of air in front of each note. */
export const clarinet: Inst = (d, m, sec, v, orn, to) => {
  const f = midi(m), o = new Osc(d.sr), o2 = new Osc(d.sr), pc = pitch(d, sec, orn, 5.6, m > 74 ? 16 : 9, to), r = orn?.includes('!') ? 0.02 : 0.05, e = ar(sec, 0.03, r, (t) => 0.8 + 0.2 * Math.sin(Math.PI * clamp(t / sec, 0, 1))), lp = new SVF(d.sr), air = new SVF(d.sr, 2800, 0.8), reg = smooth((m - 66) / 10);
  return d.gen(sec + r, (t, i) => { const p = f * pc(t), en = e(t); if (!(i & 15)) lp.set(Math.min(9000, p * lerp(3.2, 6.5, v * en)), 0.8); const x = o.pulse(p, 0.5) * 0.8 + o2.sin(p * 2) * 0.28 * reg; lp.tick(x); air.tick(d.white()); return (lp.lp + air.bp * 0.05 * (1 - 0.6 * smooth(t / 0.1))) * en * (0.3 + 0.7 * v) * 0.2; });
};

export const violin: Inst = (d, m, sec, v, orn, to) => {
  const f = midi(m), o = new Osc(d.sr), pc = pitch(d, sec, orn, 5.7, 24, to), a = lerp(0.12, 0.05, v), r = 0.12, e = ar(sec, a, r, (t) => 0.75 + 0.25 * Math.sin(Math.PI * clamp(t / (sec + 0.01), 0, 1))), body = [[285, 3, 0.9], [470, 4, 0.8], [720, 3, 0.6], [1250, 2.5, 0.7], [2700, 1.8, 0.75], [3900, 2, 0.25]].map(([q, k, g]) => ({ s: new SVF(d.sr, q, k), g })), lp = new SVF(d.sr, 6200, 0.7), bow = new SVF(d.sr, 3000, 0.7), gr = d.drift(40);
  return d.gen(sec + r, (t) => { const s = o.saw(f * pc(t) * (1 + 0.0012 * gr(t))), n = d.white(); bow.tick(n); const x = s + bow.bp * (0.05 + 0.25 * Math.exp(-t * 30)); let y = x * 0.22; for (const b of body) { b.s.tick(x); y += b.s.bp * b.g * 0.55; } return lp.tick(y) * e(t) * (0.3 + 0.7 * v) * 0.17; });
};

export const upright: Inst = (d, m, sec, v) => { const f = midi(m), T = Math.min(2.4, sec + 0.35), k = d.pluck(T, f, 0.22, 2.2, 0.3), a = new Osc(d.sr), th = d.modal(0.12, [[95, 1, 0.06], [210, 0.4, 0.03]], 0.4, 900); for (let i = 0; i < k.length; i++) { const t = i / d.sr; k[i] = (k[i] * 0.9 + a.sin(f) * 0.5 * Math.exp(-t * 1.6)) * smooth(t / 0.008) * smooth((T - t) / 0.12) * v * 0.34; } d.add(k, th, 0, 0.07 * v); return k; };
export const guitar: Inst = (d, m, sec, v) => { const T = Math.min(3.2, sec + 0.9), k = d.pluck(T, midi(m), 0.38 + 0.3 * v, 2.6, 0.16); d.peak(k, 108, 2.5, 1.9); d.peak(k, 215, 2.5, 1.5); d.peak(k, 2400, 1, 1.25); d.fade(k, 0.001, 0.15); return d.gain(k, 0.42 * v); };
/** short percussive swing guitar / banjo-ish chunk */
export const chunk: Inst = (d, m, _sec, v) => { const k = d.pluck(0.16, midi(m), 0.6, 0.25, 0.1); d.filt(k, 'hp', 260); d.fade(k, 0.001, 0.05); return d.gain(k, 0.5 * v); };

/** Felted upright piano: stretched partials, double decay, two slightly unlike strings, a knock of wood. */
export const piano: Inst = (d, m, sec, v) => {
  const f = midi(m), T = Math.min(6, sec + 0.5), sr = d.sr, o = d.buf(T), B = 0.00018 * Math.pow(2, (m - 48) / 14), life = 5.5 * Math.pow(2, -(m - 48) / 17), N = clamp(Math.floor(sr * 0.42 / f), 3, 14), roll = lerp(2.1, 1.15, v);
  for (let n = 1; n <= N; n++) {
    const fn = f * n * Math.sqrt(1 + B * n * n), a = Math.pow(n, -roll) * Math.abs(Math.sin(Math.PI * n * 0.127) / Math.sin(Math.PI * 0.127) / n * 0.6 + 0.45), tau = life / (1 + 0.32 * n);
    for (const det of m > 40 ? [-0.35, 0.4] : [0]) {
      const w = TAU * fn * Math.pow(2, det / 1200) / sr, c = 2 * Math.cos(w); let y1 = Math.sin(-w), y2 = Math.sin(-2 * w), fast = 0.62 * a, slow = 0.38 * a; const df = Math.exp(-6.9 / (tau * 0.35 * sr)), ds = Math.exp(-6.9 / (tau * 1.6 * sr)), g = m > 40 ? 0.5 : 1;
      for (let i = 0; i < o.length; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; o[i] += y * (fast + slow) * g; fast *= df; slow *= ds; }
    }
  }
  const kn = d.modal(0.08, [[180, 1, 0.04], [420, 0.5, 0.025]], 0.7, 1500); d.add(o, kn, 0, 0.035 + 0.05 * v);
  const na = d.n(0.0025); for (let i = 0; i < na; i++) o[i] *= i / na; const rel = 0.22; for (let i = 0; i < o.length; i++) { const t = i / sr; if (t > sec) o[i] *= Math.exp(-(t - sec) / (rel * 0.3)); }
  return d.gain(d.fade(o, 0.0005, 0.04), 0.3 * (0.2 + 0.8 * v * v));
};

export const trumpetMute: Inst = (d, m, sec, v, orn, to) => { const f = midi(m), o = new Osc(d.sr), pc = pitch(d, sec, orn ?? '/', 5.5, 18, to), e = ar(sec, 0.035, 0.05), lp = new SVF(d.sr), a = new SVF(d.sr, 1350, 2.4), b = new SVF(d.sr, 2600, 2.6); return d.gen(sec + 0.05, (t, i) => { const p = f * pc(t), en = e(t); if (!(i & 15)) lp.set(Math.min(8000, p * lerp(2, 8, en * (0.4 + 0.6 * v))), 0.7); const x = lp.tick(o.saw(p)); a.tick(x); b.tick(x); return (x * 0.18 + a.bp * 0.9 + b.bp * 0.5) * en * (0.3 + 0.7 * v) * 0.24; }); };
export const brassOpen: Inst = (d, m, sec, v, orn, to) => { const f = midi(m), o = new Osc(d.sr), o2 = new Osc(d.sr, 0.3), pc = pitch(d, sec, orn, 5.3, 12, to), e = ar(sec, 0.03, 0.06, (t) => 0.8 + 0.2 * Math.exp(-t * 8)), lp = new SVF(d.sr); return d.gen(sec + 0.06, (t, i) => { const p = f * pc(t), en = e(t); if (!(i & 15)) lp.set(Math.min(9000, p * lerp(1.5, 7, en * v)), 0.8); return lp.tick(o.saw(p) + 0.5 * o2.saw(p * 1.004)) * en * (0.3 + 0.7 * v) * 0.13; }); };
export const whistle: Inst = (d, m, sec, v, orn, to) => { const f = midi(m), o = new Osc(d.sr), pc = pitch(d, sec, orn ?? '/', 5.2, 26, to), e = ar(sec, 0.05, 0.07), n = new SVF(d.sr, f, 9); return d.gen(sec + 0.07, (t) => { n.tick(d.white()); return (o.sin(f * pc(t)) + n.bp * 0.35) * e(t) * v * 0.15; }); };

// ── electric things
export const rhodes: Inst = (d, m, sec, v) => { const f = midi(m), a = new Osc(d.sr), b = new Osc(d.sr), T = Math.min(4, sec + 0.4), c = new Osc(d.sr); return d.fade(d.gen(T, (t) => { const i = (0.35 + 1.1 * v) * Math.exp(-t * 3.2), tine = Math.sin(TAU * b.p) * i; b.sin(f); const x = Math.sin(TAU * a.p + tine) + c.sin(f * 14) * 0.05 * Math.exp(-t * 26) * v; a.sin(f); return x * Math.exp(-t * (0.7 + m / 90)) * (t > sec ? Math.exp(-(t - sec) * 12) : 1) * v * 0.2; }), 0.003, 0.05); };
export const pad: Inst = (d, m, sec, v) => { const f = midi(m), os = [-7, 0, 6].map((c) => ({ o: new Osc(d.sr, d.r()), k: Math.pow(2, c / 1200) })), e = ar(sec, 0.35, 0.5), lp = new SVF(d.sr); return d.gen(sec + 0.5, (t, i) => { if (!(i & 31)) lp.set(700 + 900 * smooth(t / 1.2) * v, 0.9); let x = 0; for (const o of os) x += o.o.saw(f * o.k); return lp.tick(x) * e(t) * v * 0.055; }); };
export const synBass: Inst = (d, m, sec, v) => { const f = midi(m), a = new Osc(d.sr), b = new Osc(d.sr), lp = new SVF(d.sr); return d.fade(d.gen(sec + 0.03, (t, i) => { if (!(i & 15)) lp.set(180 + 1700 * Math.exp(-t * 11) * v, 2.2); return lp.tick(a.saw(f) + 0.7 * b.pulse(f * 1.004, 0.5)) * smooth((sec + 0.03 - t) / 0.03) * v * 0.2; }), 0.002, 0.01); };
export const synLead: Inst = (d, m, sec, v, orn, to) => { const f = midi(m), a = new Osc(d.sr), b = new Osc(d.sr, 0.4), pc = pitch(d, sec, orn, 5.8, 20, to), e = ar(sec, 0.012, 0.09, (t) => 0.75 + 0.25 * Math.exp(-t * 5)), lp = new SVF(d.sr); return d.gen(sec + 0.09, (t, i) => { if (!(i & 15)) lp.set(1500 + 3200 * Math.exp(-t * 4) * v, 1.1); const p = f * pc(t); return lp.tick(a.pulse(p, 0.5 + 0.2 * Math.sin(TAU * 0.6 * t)) + 0.7 * b.saw(p * 1.005)) * e(t) * v * 0.095; }); };
export const synPluck: Inst = (d, m, sec, v) => { const f = midi(m), a = new Osc(d.sr), lp = new SVF(d.sr); void sec; return d.fade(d.gen(0.4, (t, i) => { if (!(i & 15)) lp.set(400 + 4200 * Math.exp(-t * 18), 1.6); return lp.tick(a.pulse(f, 0.3)) * Math.exp(-t * 9) * v * 0.16; }), 0.001, 0.05); };
export const celesta: Inst = (d, m, _s, v) => { const f = midi(m); return d.gain(d.modal(2, [[f, 1, 1.6], [f * 2.0, 0.18, 0.8], [f * 3.93, 0.22, 0.35], [f * 9.2, 0.04, 0.1]], 0.05, 4000, 0.0015), 0.16 * v); };

// ── drums (midi number ignored)
export const DRUMS: Record<string, (d: D, v: number, sec: number) => Float32Array> = {
  kick: (d, v) => { const o = new Osc(d.sr); return d.gen(0.34, (t) => (o.sin(48 + 95 * Math.exp(-t * 32)) * Math.exp(-t * 10) + d.white() * 0.12 * Math.exp(-t * 260)) * v * 0.5); },
  snare: (d, v) => { const x = d.noise(0.24, (t) => Math.exp(-t * 17), { hp: 900, lp: 7500, pink: false }); d.add(x, d.modal(0.16, [[186, 1, 0.09], [331, 0.6, 0.06]], 0), 0, 0.5); return d.gain(x, 0.6 * v); },
  gated: (d, v) => { const x = d.noise(0.3, (t) => (t < 0.19 ? 0.9 : Math.exp(-(t - 0.19) * 90)) * (0.55 + 0.45 * Math.exp(-t * 20)), { hp: 350, lp: 6500, pink: false }); d.add(x, d.modal(0.2, [[172, 1, 0.12]], 0), 0, 0.8); return d.gain(x, 0.6 * v); },
  tom: (d, v) => { const o = new Osc(d.sr); return d.gen(0.4, (t) => o.sin(105 + 60 * Math.exp(-t * 14)) * Math.exp(-t * 7) * v * 0.4); },
  hat: (d, v) => d.gain(d.noise(0.06, (t) => Math.exp(-t * 85), { hp: 7200, pink: false }), 0.55 * v),
  ohat: (d, v) => d.gain(d.noise(0.32, (t) => Math.exp(-t * 11), { hp: 6400, pink: false }), 0.34 * v),
  ride: (d, v) => { const x = d.modal(1.1, [[3120, 0.5, 0.7], [4417, 0.4, 0.8], [5893, 0.35, 0.7], [7411, 0.3, 0.6], [9120, 0.25, 0.5]], 0.5, 8000); d.add(x, d.noise(0.5, (t) => Math.exp(-t * 9), { hp: 6000 }), 0, 0.4); return d.gain(x, 0.1 * v); },
  brush: (d, v, sec) => { const T = Math.max(0.2, sec); return d.gain(d.noise(T, (t) => Math.pow(Math.sin(Math.PI * t / T), 1.5), { bp: curve([[0, 2600], [T, 4300]]), q: 0.6 }), 0.75 * v); },
  brushtap: (d, v) => d.gain(d.noise(0.12, (t) => Math.exp(-t * 34), { bp: 2300, q: 0.6 }), 2.6 * v),
  tamb: (d, v) => { const x = d.buf(0.25); for (let i = 0; i < 5; i++) d.add(x, d.modal(0.18, [[d.r(5200, 9500), 1, 0.1], [d.r(7000, 12000), 0.6, 0.08]], 0.3, 8000), i * 0.007, 1); return d.gain(x, 0.2 * v); },
  poyk: (d, v) => { const o = new Osc(d.sr), x = d.gen(0.3, (t) => o.sin(72 + 40 * Math.exp(-t * 25)) * Math.exp(-t * 14) * 0.5); d.add(x, d.noise(0.2, (t) => Math.exp(-t * 28), { hp: 4200 }), 0, 0.25); return d.gain(x, v * 0.7); }, // klezmer bass drum with a cymbal on top
  crackle: (d, v, sec) => { const x = d.noise(sec, () => 0.02, { lp: 6000, hp: 700 }); for (let i = 0; i < sec * 7; i++) d.add(x, d.noise(0.004, (t) => 1 - t / 0.004, { bp: d.r(1500, 5000), q: 1, pink: false }), d.r(0, sec - 0.01), Math.pow(d.r(), 4) * 0.7); return d.gain(x, v * 1.6); },
};
export const INSTR: Record<string, Inst> = { accordion, bayan, bayanBass, clarinet, violin, upright, guitar, chunk, piano, trumpetMute, brassOpen, whistle, rhodes, pad, synBass, synLead, synPluck, celesta };
void LP1;
