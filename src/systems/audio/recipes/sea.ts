// Black Sea, port and railway.
import { curve, LP1, midi, Osc, SVF, TAU, smooth, type D } from '../dsp/core';
import type { Recipes } from './types';

/** One small Black Sea wave: gathers, spills, hisses up the sand, drags back. */
function wave(d: D, big: number) {
  const T = d.r(7, 9.5), br = d.r(2.0, 2.7), o = d.buf(T);
  const rough = d.drift(11), swell = d.drift(1.3);
  d.add(o, d.noise(T, curve([[0, 0], [br * 0.8, 0.7], [br + 0.15, 1], [br + 1.2, 0.35], [T, 0]]), { lp: curve([[0, 120], [br, 420 + 250 * big], [br + 2, 160]]) }), 0, 2.2);
  d.add(o, d.noise(T, (t) => curve([[br - 0.5, 0], [br - 0.1, 0.35], [br + 0.08, 1], [br + 0.5, 0.45], [br + 1.3, 0.12], [br + 2.4, 0]])(t) * (0.8 + 0.3 * rough(t)), { lp: curve([[br - 0.5, 700], [br + 0.1, 3800], [br + 1.5, 1500]]), hp: 180 }), 0, 1.5);
  // the wash: foam hissing up the sand
  d.add(o, d.noise(T, (t) => curve([[br, 0], [br + 0.7, 0.55], [br + 1.5, 0.75], [br + 3, 0.28], [T - 0.2, 0]])(t) * (0.75 + 0.35 * swell(t)), { hp: curve([[br, 1200], [br + 2, 2600], [T, 3800]]), lp: 9000 }), 0, 0.8);
  // backwash: thousands of little bubbles and shell grains
  const t0 = br + 1.8, span = T - t0 - 0.4;
  for (let i = 0; i < 260; i++) {
    const k = Math.pow(d.r(), 1.5), t = t0 + k * span, f = d.r(2200, 7500), n = d.n(0.012), s = Math.round(t * d.sr), a = d.r(0.02, 0.1) * (1 - k);
    for (let j = 0; j < n && s + j < o.length; j++) o[s + j] += Math.sin(TAU * f * (j / d.sr) * (1 + j / n * 0.15)) * a * Math.exp(-j / n * 5);
  }
  return d.fade(o, 0.2, 0.6);
}
/** Trapped air: a bubble rings at its Minnaert pitch, rising as it reaches the surface. */
export function bubble(d: D, f: number, len = 0.06) { const o = new Osc(d.sr); return d.gen(len, (t) => o.sin(f * (1 + 0.9 * (t / len))) * Math.exp(-t / len * 5) * Math.min(1, t * 900)); }

function slap(d: D) {
  const T = 1.6, o = d.buf(T);
  d.add(o, d.noise(0.5, curve([[0, 0], [0.03, 1], [0.12, 0.4], [0.5, 0]]), { lp: curve([[0, 1100], [0.4, 260]]) }), 0.05, 1.6);
  for (let k = 0, m = 2 + d.r(0, 3); k < m; k++) d.add(o, bubble(d, d.r(150, 420), d.r(0.08, 0.16)), d.r(0.05, 0.6), d.r(0.3, 0.8));
  for (let k = 0; k < 14; k++) d.add(o, bubble(d, d.r(700, 2600), d.r(0.015, 0.05)), 0.15 + d.r(0, 1.2), d.r(0.04, 0.2));
  return d.fade(o);
}

/** One gull syllable. The throat is driven hard, so the tone cracks (subharmonics) at the top of the glide. */
function gullNote(d: D, f: number, len: number, o: { up?: number; down?: number; rasp?: number } = {}) {
  const { up = 1.28, down = 0.74, rasp = 0.35 } = o, os = new Osc(d.sr), sub = new Osc(d.sr), a = new SVF(d.sr, 1700, 2.2), b = new SVF(d.sr, 3300, 3), w = d.drift(30);
  const pc = curve([[0, f * 0.82], [len * 0.22, f * up], [len * 0.55, f * 1.08], [len, f * down]]), e = curve([[0, 0], [0.025, 0.8], [len * 0.35, 1], [len * 0.75, 0.55], [len, 0]]);
  return d.gen(len, (t) => {
    const p = pc(t) * (1 + 0.012 * w(t)), s = os.saw(p), g = sub.sin(p / 2), x = s * (1 - rasp * 0.5 + rasp * g) + d.white() * 0.06;
    a.tick(x); b.tick(x); return (a.bp * 1 + b.bp * 0.7 + x * 0.12) * e(t);
  });
}
const far = (d: D, x: Float32Array, wet = 0.3, t60 = 1.4, lp = 6000) => d.filt(d.space(x, { size: 2.4, t60, wet, damp: 2600 }), 'lp', lp, 0.6);

/** Reed-stack horn: every harmonic opens as the pressure builds. */
function horn(d: D, notes: number[], T: number, o: { bright?: number; tail?: number; attack?: number; sag?: number } = {}) {
  const { bright = 1100, tail = 4.5, attack = 0.5, sag = 0.02 } = o, x = d.buf(T);
  for (const f of notes) {
    const os = [new Osc(d.sr, d.r()), new Osc(d.sr, d.r())], lp = new SVF(d.sr, 300, 0.8), w = d.drift(5);
    d.add(x, d.gen(T, (t, i) => {
      const e = smooth(t / attack) * smooth((T - t) / 0.35); if ((i & 31) === 0) lp.set(120 + bright * e * e, 0.8);
      const p = f * (1 - sag * (1 - e)) * (1 + 0.0015 * w(t)); return lp.tick(os[0].saw(p) + 0.6 * os[1].pulse(p * 1.003, 0.3)) * e;
    }), 0, 1 / notes.length);
  }
  return d.fade(d.space(d.drive(x, 1.6), { size: 4, t60: tail, wet: 0.5, damp: 900, pre: 0.09 }), 0.01, 1);
}
/** Heavy steel on steel, heard across the port. */
function clank(d: D, f: number, size = 1) {
  const p: [number, number, number][] = []; for (let i = 0; i < 9; i++) p.push([f * (1 + i * 0.83 + d.r(-0.2, 0.25)) , 0.9 / (1 + i * 0.35), (1.3 - i * 0.1) * size]);
  return d.modal(1.6 * size, p, 0.5, 1800, 0.001);
}

export const sea: Recipes = {
  wave: { level: -21, variants: 6, ref: 14, range: 320, dry: true, make: (d, v) => wave(d, v / 5) },
  sea_bed: { level: -27, loop: true, sr: 22050, make: (d) => { const ch = () => { const m = d.drift(0.22), k = d.drift(0.5); return d.loop(d.noise(17, (t) => 0.7 + 0.45 * m(t) + 0.15 * k(t), { lp: (t) => 420 + 260 * m(t), hp: 45 }), 3); }; return [ch(), ch()]; } },
  quay_slap: { level: -26, variants: 7, ref: 5, range: 60, make: (d) => slap(d) },
  quay_bed: { level: -32, loop: true, ref: 6, range: 70, make: (d) => {
    const m = d.drift(0.7), o = d.loop(d.noise(13, (t) => 0.35 + 0.35 * m(t), { lp: (t) => 500 + 260 * m(t), hp: 90 }), 1);
    for (let i = 0; i < 150; i++) d.addWrap(o, bubble(d, d.r(260, 1500), d.r(0.03, 0.1)), d.r(0, 12), d.r(0.03, 0.22)); return o; } },
  gull_cry: { level: -23, variants: 6, ref: 14, range: 380, make: (d, v) => {
    const f = d.r(760, 1050), x = d.buf(v < 3 ? 1.2 : 2.4); // single mews, or a short "kyow-kyow-kyow"
    if (v < 3) d.add(x, gullNote(d, f, d.r(0.45, 0.8), { up: 1.35, down: 0.8, rasp: 0.2 }), 0.02);
    else { let t = 0.02; const n = 3 + (v % 3); for (let i = 0; i < n; i++) { const L = d.r(0.2, 0.3); d.add(x, gullNote(d, f * d.r(0.95, 1.05), L), t, 1 - i * 0.12); t += L + d.r(0.06, 0.12); } }
    return far(d, x); } },
  gull_long: { level: -22, variants: 3, ref: 16, range: 450, make: (d) => { // the laughing "long call"
    const x = d.buf(5.4), f = d.r(800, 960); let t = 0.05;
    for (let i = 0; i < 2; i++) { d.add(x, gullNote(d, f * 0.8, 0.55, { up: 1.2, down: 0.85, rasp: 0.5 }), t, 0.6); t += 0.7; }
    for (let i = 0; i < 12; i++) { const L = 0.3 - i * 0.009; d.add(x, gullNote(d, f * (1.12 - i * 0.018), L, { rasp: 0.25 + i * 0.02 }), t, 1.05 - i * 0.065); t += L * 0.98; if (t > 5) break; }
    return far(d, x); } },
  ship_horn: { level: -19, variants: 3, sr: 16000, ref: 90, range: 6000, dry: true, make: (d, v) => horn(d, [[73.4], [61.7, 92.5], [87.3, 130.8]][v], [4.6, 5.4, 3.6][v], { tail: 6, attack: 0.7 }) },
  tug_horn: { level: -22, variants: 1, sr: 16000, ref: 60, range: 3000, dry: true, make: (d) => { const x = d.buf(8), h = horn(d, [196], 0.7, { attack: 0.12, tail: 3, bright: 1800 }); d.add(x, h, 0); d.add(x, h, 1.3); return d.fade(x, 0.01, 1); } },
  fog_horn: { level: -20, variants: 1, sr: 16000, ref: 90, range: 6000, dry: true, make: (d) => { const x = d.buf(11); d.add(x, horn(d, [116.5, 155.6], 3.2, { tail: 7, attack: 0.4, sag: 0.05 })); d.add(x, horn(d, [77.8], 0.6, { attack: 0.08, tail: 5 }), 3.2, 0.7); return d.fade(x, 0.01, 1.5); } },
  rigging: { level: -34, variants: 5, ref: 6, range: 90, make: (d) => { const x = d.buf(2.4); let t = 0.02; for (let i = 0; i < 3 + d.r(0, 5); i++) { d.add(x, d.modal(0.5, [[2350, 1, 0.3], [3870, 0.5, 0.22], [5210, 0.35, 0.15], [890, 0.25, 0.1]], 0.2, 5000), t, d.r(0.3, 1), d.r(0.97, 1.03)); t += d.r(0.14, 0.5); } return d.fade(x); } },
  // port at work
  crane_clank: { level: -22, variants: 5, ref: 45, range: 1600, dry: true, make: (d) => { const x = d.buf(3); d.add(x, clank(d, d.r(95, 210)), 0.02); if (d.r() < 0.6) d.add(x, clank(d, d.r(140, 300), 0.7), d.r(0.25, 0.8), 0.5); return d.filt(d.space(x, { size: 4, t60: 3.4, wet: 0.5, damp: 1800, pre: 0.06 }), 'lp', 2600); } },
  shunting: { level: -22, variants: 3, ref: 60, range: 2200, dry: true, make: (d) => { // slack running out along a string of wagons
    const x = d.buf(6.5); let t = 0.05, gap = d.r(0.2, 0.3); const n = 9 + Math.floor(d.r(0, 7)); for (let i = 0; i < n; i++) { d.add(x, clank(d, d.r(80, 150), 0.8), t, Math.exp(-i * 0.13)); t += gap * d.r(0.85, 1.15); gap *= 0.93; }
    return d.filt(d.space(x, { size: 4, t60: 3.2, wet: 0.45, damp: 1300, pre: 0.08 }), 'lp', 1900); } },
  crane_alarm: { level: -30, variants: 1, ref: 40, range: 1200, dry: true, make: (d) => { const o = new Osc(d.sr), x = d.gen(5, (t) => o.pulse(t % 0.9 < 0.28 ? 1180 : 0.001, 0.4) * (t % 0.9 < 0.28 ? Math.min(1, (t % 0.9) * 200) : 0)); return d.filt(d.space(d.fade(x), { size: 4, t60: 2.4, wet: 0.35, damp: 2200 }), 'lp', 2400); } },
  port_hum: { level: -33, loop: true, sr: 16000, ref: 200, range: 2500, make: (d) => { const a = new Osc(d.sr), b = new Osc(d.sr), c = new Osc(d.sr), n = d.drift(0.4), x = d.gen(14, (t) => a.saw(50) * 0.2 + b.sin(100) * 0.25 + c.sin(149.3) * 0.12 * (1 + n(t))); const lp = new LP1(d.sr, 380); for (let i = 0; i < x.length; i++) x[i] = lp.tick(x[i]); d.add(x, d.noise(14, (t) => 0.6 + 0.3 * n(t), { lp: 260, hp: 40 }), 0, 0.9); return d.loop(x, 2); } },
  // the station
  train_horn: { level: -20, variants: 3, sr: 22050, ref: 70, range: 5000, dry: true, make: (d, v) => { const L = [1.7, 0.5, 2.6][v], h = horn(d, [370, 466], L, { bright: 2300, tail: 4, attack: 0.09, sag: 0.04 }); if (v !== 1) return h; const x = d.buf(6.5); d.add(x, h, 0); d.add(x, h, 0.8); return d.fade(x, 0.01, 1); } },
  train_roll: { level: -25, variants: 2, sr: 22050, ref: 30, range: 1200, dry: true, make: (d) => { const T = 16, x = d.noise(T, curve([[0, 0], [5, 0.8], [9, 1], [T, 0]]), { lp: 420, hp: 50 }); for (let t = 0.5; t < T - 1; t += 0.78) for (const k of [0, 0.105, 0.39, 0.495]) d.add(x, d.modal(0.25, [[160, 1, 0.12], [410, 0.6, 0.08], [980, 0.25, 0.05]], 0.5, 1500), t + k, 0.55 * Math.sin(Math.PI * t / T)); return d.filt(d.space(x, { size: 3, t60: 1.8, wet: 0.35, damp: 1600 }), 'lp', 2200); } },
  station_chime: { level: -26, variants: 1, ref: 25, range: 450, dry: true, make: (d) => { const x = d.buf(3); [76, 72, 67, 71].forEach((m, i) => { const f = midi(m); d.add(x, d.modal(1.6, [[f, 1, 1.4], [f * 2, 0.3, 0.9], [f * 3.01, 0.12, 0.5]], 0, 1, 0.006), 0.05 + i * 0.34); }); return d.filt(d.filt(d.space(x, { size: 3, t60: 2.4, wet: 0.5, damp: 2400, pre: 0.05 }), 'hp', 380), 'lp', 3200); } },
};
