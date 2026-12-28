// Streets, courtyards, markets, beaches with people in them.
import { curve, D, LP1, lerp, midi, Osc, smooth, SVF, TAU } from '../dsp/core';
import { babblePhrase, cry, randomSpeaker, SPEAKERS, talker, type Speaker } from '../dsp/voice';
import type { Recipes } from './types';

/** Baked courtyard: hard limewashed walls, short and bright. */
const yard = (d: D, x: Float32Array, wet = 0.4, t60 = 0.75) => d.space(x, { size: 0.9, t60, wet, damp: 3800, pre: 0.012 });
const street = (d: D, x: Float32Array, wet = 0.25) => d.space(x, { size: 1.6, t60: 0.9, wet, damp: 2600, pre: 0.02 });
/** Heard through a window: the room's boom and the curtain's dullness. */
const window_ = (d: D, x: Float32Array, lo = 260, hi = 1700) => d.filt(d.filt(d.space(x, { size: 0.6, t60: 0.45, wet: 0.5, damp: 2500 }), 'hp', lo), 'lp', hi, 0.6);

function crowd(d: D, T: number, voices: number, o: { effort?: number; lp?: [number, number]; speaker?: (d: D) => Speaker; dens?: number } = {}) {
  const x = d.buf(T), [a, b] = o.lp ?? [900, 4200];
  for (let i = 0; i < voices; i++) { const near = Math.pow(d.r(), 2.2); talker(d, x, (o.speaker ?? randomSpeaker)(d), lerp(0.25, 1, near), o.dens ?? 1.3, T, { effort: o.effort ?? 0.5, lp: lerp(a, b, near) }); }
  return x;
}
/** Wrap a reverb tail back into a loop. */
function wetLoop(d: D, x: Float32Array, o: Parameters<D['space']>[1]) { const y = d.space(x, { ...o, dry: 1 }), r = new Float32Array(x.length); for (let i = 0; i < y.length; i++) r[i % r.length] += y[i]; return r; }

const plate = (d: D, f = d.r(1700, 3200)) => d.modal(0.4, [[f, 1, 0.16], [f * 1.62, 0.6, 0.11], [f * 2.41, 0.4, 0.08], [f * 3.3, 0.2, 0.05]], 0.35, 5500);
const steel = (d: D, f = d.r(2400, 4200)) => d.modal(0.5, [[f, 1, 0.3], [f * 1.51, 0.5, 0.25], [f * 2.27, 0.45, 0.18]], 0.3, 7000);
const woodHit = (d: D, f: number, dull = 1) => d.modal(0.2, [[f, 1, 0.07 * dull], [f * 1.7, 0.6, 0.05], [f * 2.9, 0.3, 0.03]], 0.8, f * 4);

function bark(d: D, f: number, len: number) { const o = new Osc(d.sr), a = new SVF(d.sr, 720, 3), b = new SVF(d.sr, 1500, 3), pc = curve([[0, f * 0.8], [len * 0.2, f * 1.5], [len, f * 0.65]]), e = curve([[0, 0], [0.012, 1], [len * 0.5, 0.7], [len, 0]]); return d.gen(len, (t) => { const x = o.saw(pc(t)) * 0.8 + d.white() * 0.35; a.set(lerp(600, 950, e(t)), 2.5); a.tick(x); b.tick(x); return (a.bp + 0.55 * b.bp + 0.1 * x) * e(t); }); }

/** Cries of Privoz: the tunes of real ones (what they sell is anybody's guess). seconds : pitch ratio > glide */
const CRIES: [string, keyof typeof SPEAKERS][] = [
  ['ri:.1:1 bь:.09:1.06 ri:.12:1.12 bь:.08:1.12 svь:.1:1.2 Za:.48:1.5>1.34 ja:.3:1.26>1.12', 'tetya'],
  ['pь:.08:1 mi:.12:1.1 do:.42:1.5>1.42 rь:.1:1.3 pь:.09:1.2 mi:.1:1.2 do:.55:1.42>1.06', 'tetya'],
  ['ka:.12:1.05 mu:.34:1.5>1.45 bra:.12:1.33 bri:.1:1.26 nzu:.4:1.42>1.2', 'woman'],
  ['pь:.09:1.12 dь:.08:1.12 ho:.38:1.5>1.42 di:.1:1.3 pь:.09:1.1 ku:.09:1.1 pa:.42:1.34>1.1 jim:.2:1', 'tetya'],
  ['ho:.24:1.5>1.4 ro:.1:1.3 Sь:.1:1.2 ja:.3:1.12>1', 'tetya'],
  ['vi:.1:1 no:.3:1.33>1.4 grad:.36:1.5>1.12', 'baritone'],
  ['mь:.08:1 la:.1:1.05 Co:.46:1.4>1.5 smi:.1:1.3 ta:.3:1.25>1 na:.24:1', 'woman'],
  ['da:.12:1.2 mь:.1:1.2 Cka:.3:1.5>1.3 bi:.1:1.1 ri:.34:1.1>1.6', 'oldman'],
  ['si:.1:1.1 li:.1:1.1 do:.1:1.15 Cka:.52:1.6>1.36 svi:.1:1.2 Za:.24:1.26>1.1 ja:.2:1', 'tetya'],
  ['ka:.1:1 vu:.42:1.42>1.5 ni:.2:1.33>1.2 di:.1:1.2 nь:.09:1.12 slad:.4:1.33>1', 'man'],
  ['skь:.08:1 ka:.36:1.1>1.75', 'tetya'],
  ['ta:.1:1.4 rь:.08:1.3 nka:.3:1.5>1.3 ta:.1:1.4 rь:.08:1.3 nka:.3:1.33>1.05', 'baritone'],
];
/** Beach vendor: walks the sand singing the same little tune all day. Almost a song: held notes, falling thirds. */
const BEACH: [string, keyof typeof SPEAKERS][] = [
  ['pa:.14:1 hla:.16:1 va:.62:1.335 me:.14:1.335 do:.36:1.335>1.3 vь:.12:1.19 ja:.7:1.12>1', 'woman'],
  ['ku:.12:1.12 ku:.12:1.12 ru:.5:1.5 za:.24:1.335 ga:.12:1.335 ra:.12:1.335 Ca:.5:1.26>1.12 ja:.4:1', 'baritone'],
  ['ho:.12:1.12 lo:.14:1.12 dnь:.12:1.19 jь:.1:1.19 pi:.5:1.5>1.45 vo:.34:1.335 ri:.1:1.12 bь:.1:1.12 ra:.12:1.12 ki:.6:1.335>1', 'man'],
  ['tru:.4:1.5 bь:.1:1.335 Cki:.3:1.26 kre:.12:1.12 vet:.2:1.12 ki:.56:1.335>1.12', 'tetya'],
];
const KID: Speaker = SPEAKERS.child;
function shriek(d: D) { const s: Speaker = { ...KID, f0: d.r(360, 480) }; const k = d.pick(['a:.5:1.4>2.1', 'i:.6:1.8>1.5', 'na:.16:1.1 da:.4:1.5>1.9', 'ma:.18:1.2 ma:.5:1.6>1.2', 'da:.12:1.3 vaj:.4:1.7>1.3', 'uj:.3:2>1.4']).replace(/j:/g, ':'); return cry(d, k, s, { effort: 0.9 }); }

export const city: Recipes = {
  traffic_far: { level: -29, loop: true, sr: 16000, make: (d) => { const ch = () => { const a = d.drift(0.18), b = d.drift(0.4), x = d.loop(d.noise(20, (t) => 0.6 + 0.3 * a(t) + 0.15 * b(t), { lp: (t) => 330 + 130 * b(t), hp: 55 }), 3); return d.peak(x, 110, 1.2, 1.6); }; return [ch(), ch()]; } },
  traffic_near: { level: -26, loop: true, sr: 22050, make: (d) => { const ch = () => { const T = 17, x = d.buf(T); for (let i = 0; i < 9; i++) { const L = d.r(4, 7), pk = L * 0.45; d.addWrap(x, d.noise(L, (t) => Math.exp(-Math.pow((t - pk) / (L * 0.16), 2)), { lp: (t) => 500 + 1500 * Math.exp(-Math.pow((t - pk) / 1.1, 2)), hp: 70 }), d.r(0, T), d.r(0.4, 1)); } d.add(x, d.loop(d.noise(T + 2, () => 0.35, { lp: 420, hp: 50 }), 2)); return x; }; return [ch(), ch()]; } },
  car_far_horn: { level: -31, variants: 4, ref: 30, range: 500, make: (d) => { const f = d.r(390, 470), o = [new Osc(d.sr), new Osc(d.sr)], x = d.buf(1.2), g = (L: number) => d.gen(L, (t) => (o[0].pulse(f, 0.3) + o[1].pulse(f * 1.26, 0.3)) * Math.min(1, t * 80) * smooth((L - t) * 40)); d.add(x, g(0.16), 0.02); if (d.r() < 0.6) d.add(x, g(d.r(0.15, 0.5)), 0.28); return d.filt(street(d, x, 0.5), 'lp', 2200); } },
  signal_tick: { level: -36, loop: true, ref: 2.5, range: 28, make: (d) => { const x = d.buf(2); for (let i = 0; i < 4; i++) d.add(x, d.modal(0.05, [[1250, 1, 0.03], [2500, 0.4, 0.02]], 0.3, 3000), i * 0.5 + 0.01); return x; } },

  // ── courtyards
  tv_window: { level: -35, loop: true, variants: 3, ref: 5, range: 45, make: (d, v) => { const T = 16, x = d.buf(T); talker(d, x, SPEAKERS[['man', 'woman', 'baritone'][v]], 1, 2.4, T, { effort: 0.35 }); if (v !== 1) for (let i = 0; i < 16; i++) { const f = midi(d.pick([57, 60, 62, 64, 65, 67, 69])); d.addWrap(x, d.gen(1.1, (t) => Math.sin(TAU * f * t) * Math.exp(-t * 3)), i, 0.25); } return window_(d, x).subarray(0, d.n(T)).slice(); } },
  argument: { level: -31, variants: 4, ref: 7, range: 80, make: (d) => { const x = d.buf(9), a = { ...SPEAKERS.tetya }, b = { ...SPEAKERS.oldman }; let t = 0.05, k = 0; while (t < 7.4) { const p = babblePhrase(d, k % 2 ? b : a, { effort: 0.85, tune: d.pick(['ask', 'exclaim', 'ask', 'fall']), len: k % 2 ? Math.floor(d.r(2, 5)) : Math.floor(d.r(5, 11)), rate: 1.15 }); d.add(x, p, t, k % 2 ? 0.7 : 1); t += p.length / d.sr - d.r(-0.35, 0.15); k++; } return window_(d, d.fade(x, 0.01, 0.4), 230, 2400); } },
  dishes: { level: -33, variants: 5, ref: 5, range: 45, make: (d) => { const x = d.buf(2.6); let t = 0.02; const n = 3 + Math.floor(d.r(0, 7)); for (let i = 0; i < n; i++) { d.add(x, d.r() < 0.65 ? plate(d) : steel(d), t, d.r(0.25, 1)); t += d.pick([0.09, 0.14, 0.3, 0.45]) * d.r(0.8, 1.2); if (t > 2.2) break; } return window_(d, x, 300, 5200); } },
  carpet: { level: -26, variants: 3, ref: 7, range: 160, make: (d) => { const n = 4 + Math.floor(d.r(0, 4)), P = d.r(0.62, 0.76), x = d.buf(n * P + 0.4); for (let i = 0; i < n; i++) d.add(x, d.noise(0.16, curve([[0, 0], [0.003, 1], [0.04, 0.35], [0.16, 0]]), { lp: curve([[0, 1700], [0.1, 240]]) }), 0.02 + i * P * d.r(0.97, 1.03), d.r(0.75, 1)); return yard(d, x, 0.8, 1.1); } },
  ball: { level: -29, variants: 4, ref: 6, range: 90, make: (d) => { const x = d.buf(2.6); let t = 0.02; for (let i = 0; i < 4; i++) { d.add(x, d.modal(0.18, [[d.r(150, 175), 1, 0.12], [410, 0.35, 0.05]], 0.35, 900), t, 1); d.add(x, d.modal(0.15, [[190, 1, 0.09], [520, 0.3, 0.04]], 0.25, 700), t + d.r(0.26, 0.36), 0.6); t += d.r(0.62, 0.8); if (t > 2.2) break; } return yard(d, x, 0.6); } },
  kids: { level: -29, variants: 7, ref: 8, range: 140, make: (d) => { const x = d.buf(3.6); let t = 0.02; for (let i = 0; i < 3; i++) { const p = d.r() < 0.45 ? shriek(d) : babblePhrase(d, { ...KID, f0: d.r(300, 380) }, { effort: 0.75, tune: d.pick(['ask', 'exclaim', 'list']), len: Math.floor(d.r(2, 6)) }); d.add(x, p, t, d.r(0.5, 1)); t += p.length / d.sr * d.r(0.6, 1.3); if (t > 2.8) break; } return yard(d, d.fade(x, 0.01, 0.2), 0.5); } },
  dog: { level: -24, variants: 5, ref: 9, range: 420, make: (d, v) => { const f = v < 2 ? d.r(230, 300) : d.r(380, 620), L = v < 2 ? 0.19 : 0.12, x = d.buf(2.2); let t = 0.02; for (let i = 0, n = 2 + Math.floor(d.r(0, 4)); i < n; i++) { d.add(x, bark(d, f * d.r(0.94, 1.06), L), t, d.r(0.8, 1)); t += L + d.pick([0.12, 0.2, 0.42]); if (t > 1.9) break; } return street(d, x, 0.4); } },
  cat: { level: -31, variants: 4, ref: 4, range: 45, make: (d) => { const L = d.r(0.45, 0.8), f = d.r(520, 680), o = new Osc(d.sr), a = new SVF(d.sr), b = new SVF(d.sr), pc = curve([[0, f * 0.9], [L * 0.35, f * 1.22], [L, f * 0.8]]), F = curve([[0, 700], [L * 0.4, 1500], [L, 750]]), e = curve([[0, 0], [0.06, 0.7], [L * 0.45, 1], [L, 0]]); return yard(d, d.gen(L, (t, i) => { if (!(i & 31)) { a.set(F(t), 4); b.set(F(t) * 1.9, 5); } const x = o.saw(pc(t)) + d.white() * 0.04; a.tick(x); b.tick(x); return (a.bp + 0.5 * b.bp + 0.08 * x) * e(t); }), 0.35); } },
  broom: { level: -29, variants: 4, ref: 5, range: 90, make: (d) => { const n = 4, P = d.r(0.8, 0.95), x = d.buf(n * P + 0.4); for (let i = 0; i < n; i++) d.add(x, d.noise(0.46, curve([[0, 0], [0.1, 0.8], [0.22, 1], [0.46, 0]]), { bp: curve([[0, 2500], [0.25, 4600], [0.46, 3000]]), q: 0.9, pink: false }), 0.02 + i * P, d.r(0.8, 1)); return street(d, x, 0.35); } },
  aircon: { level: -38, loop: true, sr: 22050, ref: 3, range: 22, make: (d) => { const a = new Osc(d.sr), b = new Osc(d.sr), x = d.gen(6, () => a.saw(49) * 0.22 + b.sin(98) * 0.4), l = new LP1(d.sr, 500); for (let i = 0; i < x.length; i++) x[i] = l.tick(x[i]); d.add(x, d.noise(6, () => 0.7, { lp: 1100, hp: 120 })); return d.loop(x, 1); } },

  // ── the markets
  market_bed: { level: -26, loop: true, make: (d) => { const ch = () => { const T = 19, x = crowd(d, T, 24, { effort: 0.62, dens: 1.7, lp: [900, 6500] }); for (let i = 0; i < 26; i++) d.addWrap(x, d.r() < 0.5 ? plate(d) : woodHit(d, d.r(180, 500)), d.r(0, T), d.r(0.02, 0.14)); for (let i = 0; i < 40; i++) d.addWrap(x, d.noise(0.3, curve([[0, 0], [0.05, 1], [0.3, 0]]), { bp: 5200, q: 0.8 }), d.r(0, T), d.r(0.03, 0.16)); return d.filt(wetLoop(d, x, { size: 1.8, t60: 1.1, wet: 0.28, damp: 2600 }), 'hp', 150); }; return [ch(), ch()]; } },
  crowd_bed: { level: -28, loop: true, make: (d) => { const ch = () => { const T = 17, x = crowd(d, T, 15, { effort: 0.35, dens: 1.1, lp: [700, 4600] }); return wetLoop(d, x, { size: 1.8, t60: 0.9, wet: 0.35, damp: 2300 }); }; return [ch(), ch()]; } },
  cafe_loop: { level: -29, loop: true, ref: 6, range: 60, make: (d) => { const T = 15, x = crowd(d, T, 7, { effort: 0.3, dens: 1.2, lp: [1200, 3800] }); for (let i = 0; i < 22; i++) d.addWrap(x, d.r() < 0.6 ? plate(d, d.r(2600, 4400)) : steel(d), d.r(0, T), d.r(0.05, 0.3)); return wetLoop(d, x, { size: 1, t60: 0.6, wet: 0.3 }); } },
  cry: { level: -18, variants: CRIES.length, ref: 8, range: 120, make: (d, v) => { const [s, sp] = CRIES[v], S = SPEAKERS[sp]; return street(d, cry(d, s, { ...S, f0: S.f0 * d.r(0.95, 1.12) }, { effort: 1 }), 0.3); } },
  haggle: { level: -25, variants: 6, ref: 3, range: 35, make: (d) => { const x = d.buf(5), a = randomSpeaker(d), b = randomSpeaker(d); let t = 0.02, k = 0; while (t < 3.6) { const p = babblePhrase(d, k & 1 ? a : b, { effort: 0.55, tune: k & 1 ? 'ask' : d.pick(['exclaim', 'fall', 'list']), len: Math.floor(d.r(3, 8)) }); d.add(x, p, t); t += p.length / d.sr + d.r(0, 0.3); k++; } return d.fade(x, 0.01, 0.3); } },
  scale: { level: -29, variants: 4, ref: 3, range: 35, make: (d) => { const x = d.buf(1.4); d.add(x, steel(d, d.r(900, 1500)), 0.02); d.add(x, steel(d, d.r(2000, 2900)), d.r(0.1, 0.3), 0.6); d.add(x, woodHit(d, 320), 0.03, 0.5); return x; } },
  cleaver: { level: -24, variants: 4, ref: 4, range: 60, make: (d) => { const n = 1 + Math.floor(d.r(0, 4)), x = d.buf(n * 0.42 + 0.4); for (let i = 0; i < n; i++) { d.add(x, d.modal(0.2, [[128, 1, 0.1], [260, 0.7, 0.07], [610, 0.3, 0.04]], 1, 1300), 0.02 + i * 0.42 * d.r(0.93, 1.07), d.r(0.8, 1)); d.add(x, steel(d, 3300), 0.022 + i * 0.42, 0.08); } return street(d, x, 0.2); } },
  crate: { level: -27, variants: 5, ref: 4, range: 45, make: (d) => { const x = d.buf(1); let t = 0.02; for (let i = 0; i < 3; i++) { d.add(x, woodHit(d, d.r(190, 420), 1.3), t, d.r(0.4, 1)); t += d.r(0.04, 0.22); } return street(d, x, 0.2); } },
  cart: { level: -32, variants: 3, ref: 3, range: 30, make: (d) => { const T = 3.2, x = d.buf(T), o = new Osc(d.sr); for (let t = 0; t < T - 0.2; t += 0.11) d.add(x, woodHit(d, d.r(150, 300), 0.7), t, d.r(0.15, 0.6)); d.add(x, d.gen(T, (t) => { const k = (t % 0.8) / 0.8; return k < 0.3 ? o.saw(lerp(1700, 2100, k / 0.3)) * Math.sin(Math.PI * k / 0.3) * 0.12 : 0; })); return d.env(x, (t) => Math.sin(Math.PI * t / T)); } },

  // ── the beach
  beach_kids: { level: -30, variants: 7, ref: 16, range: 260, make: (d) => { const x = d.buf(3.4); for (let i = 0, n = 1 + Math.floor(d.r(0, 3)); i < n; i++) d.add(x, shriek(d), d.r(0.02, 1.8), d.r(0.5, 1)); if (d.r() < 0.6) d.add(x, d.noise(0.7, curve([[0, 0], [0.03, 1], [0.7, 0]]), { hp: 700, lp: 5000 }), d.r(0.3, 1.5), 0.5); return d.filt(d.space(d.fade(x, 0.01, 0.3), { size: 3, t60: 0.7, wet: 0.2, damp: 2200 }), 'lp', 3600); } },
  beach_vendor: { level: -25, variants: BEACH.length, ref: 8, range: 170, make: (d, v) => { const [s, sp] = BEACH[v], S = SPEAKERS[sp]; return cry(d, s, { ...S, f0: S.f0 * 1.12, vib: 0.012 }, { effort: 0.85, stretch: 1.12, vib: 0.013 }); } },
  volley: { level: -29, variants: 4, ref: 8, range: 110, make: (d) => { const x = d.buf(3.4); let t = 0.02; for (let i = 0; i < 3; i++) { d.add(x, d.modal(0.12, [[d.r(260, 330), 1, 0.05], [700, 0.4, 0.03]], 0.8, 1600), t, d.r(0.6, 1)); t += d.r(0.7, 1.2); } if (d.r() < 0.5) d.add(x, babblePhrase(d, { ...SPEAKERS.man, f0: 170 }, { len: 2, effort: 0.9, tune: 'exclaim' }), 1.2, 0.35); return x; } },

  // ── things with motors and water
  fountain_loop: { level: -24, loop: true, ref: 6, range: 75, make: (d) => { const T = 11, x = d.loop(d.noise(T + 1, () => 0.5, { hp: 500, lp: 7500 }), 1); for (let i = 0; i < 700; i++) { const f = d.r(500, 3200), L = d.r(0.015, 0.05), o = new Osc(d.sr); d.addWrap(x, d.gen(L, (t) => o.sin(f * (1 + t / L)) * Math.exp(-t / L * 5)), d.r(0, T), Math.pow(d.r(0.2, 1), 2) * 0.8); } return x; } },
  generator_loop: { level: -24, loop: true, sr: 22050, ref: 4, range: 80, make: (d) => { const T = 4, x = d.buf(T); for (let i = 0; i < T * 25; i++) d.addWrap(x, d.modal(0.09, [[82, 1, 0.05], [190, 0.7, 0.04], [460, 0.35, 0.02], [1500, 0.12, 0.012]], 0.35, 1300), i / 25, d.r(0.8, 1.05)); return x; } },
  transformer_loop: { level: -38, loop: true, sr: 16000, ref: 3, range: 25, make: (d) => { const o = [100, 200, 300, 400, 600].map(() => new Osc(d.sr)); return d.gen(2, (t) => o[0].sin(100) + 0.5 * o[1].sin(200) + 0.35 * o[2].sin(300) + 0.2 * o[3].sin(400) + 0.12 * o[4].sin(600) * (1 + 0.2 * Math.sin(TAU * t))); } },
  fridge_loop: { level: -37, loop: true, sr: 16000, ref: 2, range: 16, make: (d) => { const o = [new Osc(d.sr), new Osc(d.sr), new Osc(d.sr)], x = d.loop(d.noise(5, () => 0.35, { lp: 900, hp: 90 }), 1); return x.map((v, i) => v + 0.5 * o[0].sin(50) + 0.35 * o[1].sin(100) + 0.12 * o[2].sin(250) * (1 + 0.3 * Math.sin(TAU * i / d.sr * 0.5))); } },
  grill_loop: { level: -32, loop: true, ref: 2.5, range: 25, make: (d) => { const T = 9, x = d.loop(d.noise(T + 1, () => 0.18, { hp: 2000, lp: 6500 }), 1); for (let i = 0; i < 500; i++) d.addWrap(x, d.noise(0.012, curve([[0, 1], [0.012, 0]]), { bp: d.r(1000, 4800), q: 1.2, pink: false }), d.r(0, T), Math.pow(d.r(), 3) * 1.6); return d.filt(x, 'lp', 6000, 0.6); } },
  flag_loop: { level: -34, loop: true, sr: 22050, ref: 5, range: 45, make: (d) => { const T = 9, x = d.buf(T); for (let i = 0; i < 60; i++) d.addWrap(x, d.noise(0.14, curve([[0, 0], [0.015, 1], [0.14, 0]]), { bp: d.r(250, 900), q: 0.8 }), d.r(0, T), d.r(0.2, 1)); return x; } },
};
