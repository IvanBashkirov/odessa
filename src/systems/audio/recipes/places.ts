// Sounds of particular places that grew people: station, closing market, busy beach, quay, the Kirche.
import { curve, D, lerp, midi, Osc, smooth, SVF, TAU } from '../dsp/core';
import { TramKernel } from '../dsp/kernels';
import { babblePhrase, cry, SPEAKERS } from '../dsp/voice';
import { bell } from './bells';
import type { Recipes } from './types';

const lp = (d: D, x: Float32Array, f: number) => d.filt(x, 'lp', f, 0.6);
/** a hall loudspeaker: narrow, slightly overdriven, a long way down the platform */
const tannoy = (d: D, x: Float32Array) => { d.filt(x, 'hp', 380); lp(d, x, 2700); d.drive(x, 1.6); return d.fade(d.space(x, { size: 3.4, t60: 2.2, wet: 0.6, damp: 2000, pre: 0.06 }), 0.01, 0.8); };

export const places: Recipes = {
  // the three notes, then a woman reading out a train: melody of an announcement, no words
  platform_call: { level: -24, variants: 4, ref: 22, range: 360, dry: true, make: (d, v) => { const x = d.buf(10.5); [76, 72, 67].forEach((m, i) => d.add(x, d.modal(1.2, [[midi(m), 1, 0.9], [midi(m) * 2, 0.25, 0.4], [midi(m) * 3, 0.08, 0.2]], 0.05, 3000), 0.02 + i * 0.42, 0.5)); let t = 1.9; for (let i = 0; i < 2 + (v & 1); i++) { const p = babblePhrase(d, { ...SPEAKERS.woman, f0: 218 }, { effort: 0.45, rate: 0.82, len: [12, 8, 6][i], tune: i ? 'fall' : 'list' }); d.add(x, p, t); t += p.length / d.sr + 0.35; if (t > 8.2) break; } return tannoy(d, x.slice(0, d.n(Math.min(10.5, t)))); } },
  // a standing coach: transformer hum, ventilation, now and then the compressor breathing
  carriage_hum: { level: -36, loop: true, ref: 4, range: 38, make: (d) => { const T = 12, a = d.loop(d.noise(T + 1, () => 0.35, { lp: 700, hp: 120 }), 1); for (let i = 0; i < a.length; i++) { const t = i / d.sr; a[i] += 0.3 * Math.sin(TAU * 100 * t) + 0.16 * Math.sin(TAU * 200 * t) + 0.05 * Math.sin(TAU * 300 * t); } d.addWrap(a, lp(d, d.noise(1.1, curve([[0, 0], [0.03, 1], [0.3, 0.4], [1.1, 0]]), { hp: 900 }), 5200), 7.3, 0.6); return a; } },
  // four small wheels over tile joints
  suitcase: { level: -31, variants: 4, ref: 3, range: 40, make: (d) => { const T = d.r(3.2, 4.4), x = d.noise(T, () => 0.3, { bp: 850, q: 0.6 }), v = d.r(0.15, 0.2); for (let t = 0.05; t < T - 0.1; t += v) for (const o of [0, 0.035]) d.add(x, d.modal(0.05, [[d.r(330, 420), 1, 0.02], [d.r(1100, 1500), 0.5, 0.012]], 0.5, 2600), t + o, d.r(0.4, 0.9)); return lp(d, d.env(x, (t) => Math.sin(Math.PI * t / T)), 5200); } },
  // packing up: a stiff tarpaulin pulled over a counter
  tarp: { level: -30, variants: 5, ref: 4, range: 48, make: (d) => { const T = d.r(1.1, 1.9), k = d.drift(14), x = d.noise(T, (t) => Math.pow(Math.max(0, 0.45 + 0.75 * k(t)), 2) * Math.sin(Math.PI * t / T), { bp: 1900, q: 0.5 }); d.add(x, d.noise(0.16, curve([[0, 0], [0.01, 1], [0.16, 0]]), { lp: 900 }), T * d.r(0.55, 0.75), 1.2); return lp(d, d.fade(x), 6000); } },
  // the iron trolley, empty, going home
  handtruck: { level: -30, variants: 4, ref: 4, range: 60, make: (d) => { const T = d.r(3.4, 4.8), x = d.noise(T, () => 0.25, { bp: 420, q: 0.7 }); for (let t = 0.04; t < T - 0.2; t += d.r(0.08, 0.17)) d.add(x, d.modal(0.16, [[d.r(240, 300), 1, 0.07], [d.r(690, 820), 0.6, 0.05], [d.r(1800, 2300), 0.25, 0.03]], 0.6, 3000), t, d.r(0.15, 0.8)); return lp(d, d.env(x, (t) => Math.pow(Math.sin(Math.PI * t / T), 0.8)), 6000); } },
  roller_shutter: { level: -28, variants: 3, ref: 6, range: 110, make: (d) => { const T = 1.7, x = d.buf(T + 0.5); for (let i = 0, t = 0.02; t < T; i++, t += lerp(0.075, 0.032, t / T)) d.add(x, d.modal(0.1, [[d.r(420, 520), 1, 0.03], [d.r(1300, 1700), 0.6, 0.02]], 0.8, 3200), t, lerp(0.4, 0.8, t / T)); d.add(x, d.modal(0.4, [[88, 1, 0.12], [210, 0.8, 0.1], [640, 0.4, 0.06]], 1, 1500), T, 1.6); return lp(d, d.fade(x), 5500); } },
  // somebody runs in: slaps, spray, a squeal swallowed by the water
  splash_play: { level: -28, variants: 6, ref: 10, range: 170, make: (d) => { const x = d.buf(2.4); for (let i = 0, t = 0.02; i < 3 + Math.floor(d.r(0, 4)) && t < 1.7; i++) { d.add(x, d.noise(0.45, curve([[0, 0], [0.012, 1], [0.12, 0.4], [0.45, 0]]), { lp: curve([[0, 4800], [0.45, 1100]]), hp: 220 }), t, d.r(0.4, 1)); t += d.r(0.12, 0.42); } return lp(d, d.fade(x, 0.002, 0.3), 5000); } },
  // «На катер! На морскую прогулку!» — the tune of it
  barker: { level: -20, variants: 4, ref: 7, range: 130, make: (d, v) => cry(d, ['na:.16:1.05 ka:.42:1.5>1.4 tir:.22:1.1>.9', 'na:.14:1 mar:.2:1.1 sku:.34:1.5>1.45 ju:.12:1.15 pra:.2:1.1 gul:.3:1.35 ku:.26:1>.85', 'a:.3:1.3>1.5 ta:.14:1.1 plyi:.34:1.5>1.3 va:.18:1.05 jem:.3:1>.8', 'mi:.14:1.1 sta:.4:1.55>1.4 jest:.3:1.1>.9'][v].replace('plyi', 'pli').replace('jem', 'em').replace('jest', 'es').replace('ju:', 'u:'), { ...SPEAKERS.baritone, f0: 134 * d.r(0.97, 1.05) }, { effort: 1 }) },
  // a plank on rollers between a boat that moves and a quay that does not
  gangway: { level: -28, variants: 4, ref: 5, range: 55, make: (d) => { const T = 1.8, o = new Osc(d.sr), a = new SVF(d.sr, d.r(700, 950), 4), f = d.r(62, 90), w = d.drift(9); const x = d.gen(T, (t) => { const y = o.saw(f * (1 + 0.35 * w(t))); a.tick(y); return a.bp * Math.pow(Math.sin(Math.PI * t / T), 2) * Math.max(0, 0.5 + w(t)); }); d.add(x, d.modal(0.4, [[130, 1, 0.12], [420, 0.5, 0.08], [980, 0.2, 0.05]], 0.6, 1400), T * 0.62, 0.8); return lp(d, d.fade(x), 5000); } },
  // St Paul's: two German-sounding bells swinging against each other, brighter than the cathedral
  kirche_bell: { level: -21, variants: 1, sr: 22050, ref: 45, range: 1500, dry: true, make: (d) => { const x = d.buf(20), A = bell(d, midi(57), 5), B = bell(d, midi(60), 4); for (let t = 0.05, i = 0; t < 14; t += 1.32, i++) d.add(x, A, t, (i > 8 ? 0.6 : 1) * d.r(0.85, 1)); for (let t = 1.0, i = 0; t < 13.4; t += 1.14, i++) d.add(x, B, t, 0.7 * d.r(0.85, 1)); return d.fade(lp(d, d.space(x, { size: 3.4, t60: 2.2, wet: 0.3, damp: 2400, pre: 0.04 }), 4800), 0.005, 3); } },
  // a tram three streets away at night: motor rising, wheels, the curve, gone
  tram_far: { level: -33, variants: 2, sr: 22050, ref: 60, range: 900, dry: true, make: (d, v) => { const T = 13, x = d.buf(T), k = new TramKernel(d.sr, {}), q = [0, 0, 0, 1], b = new Float32Array(128); for (let i = 0; i + 128 <= x.length; i += 128) { const t = i / d.sr; q[0] = 9 * smooth(t / 6) * (t > 9 ? 1 - 0.5 * smooth((t - 9) / 3) : 1); q[1] = t < 6 ? 0.9 : -0.2; q[2] = v && t > 9.5 ? 0.035 : 0; b.fill(0); k.process(b, null, null, 128, q); x.set(b, i); } d.env(x, (t) => Math.pow(Math.sin(Math.PI * t / T), 1.4)); return d.fade(d.space(lp(d, d.filt(x, 'hp', 110), 1100), { size: 4, t60: 2, wet: 0.5, damp: 900 }), 0.3, 1.2); } },
};
