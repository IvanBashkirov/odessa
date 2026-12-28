// Time signals. Bell partials follow measured church-bell ratios (hum, prime, tierce, quint, nominal, …).
import { midi, type D } from '../dsp/core';
import type { Recipes } from './types';

/** A tuned bell of strike note f: ratio, level, decay (relative). Pairs of near-equal modes give the slow warble. */
export function bell(d: D, f: number, sec: number, o: { ring?: number; hit?: number } = {}) {
  const ring = o.ring ?? 1; const P: [number, number, number][] = [
    [0.5, 0.4, 1], [0.5012, 0.22, 1], [1, 0.8, 0.62], [1.0021, 0.4, 0.6], [1.19, 0.85, 0.5], [1.1935, 0.5, 0.5], [1.5, 0.28, 0.3], [2, 1, 0.34], [2.004, 0.5, 0.33],
    [2.51, 0.34, 0.2], [2.67, 0.3, 0.17], [3.01, 0.42, 0.16], [4.17, 0.32, 0.1], [5.43, 0.24, 0.07], [6.8, 0.16, 0.045]];
  return d.modal(sec, P.map(([r, a, t]) => [f * r, a, t * sec * ring] as [number, number, number]), o.hit ?? 0.5, Math.min(5000, f * 9), 0.0015);
}
const tower = (d: D, x: Float32Array) => d.filt(d.space(x, { size: 3.6, t60: 2.6, wet: 0.35, damp: 2400, pre: 0.05 }), 'lp', 5200, 0.6);

/** City-hall clock, on the half hour: my own eight-bar waltz, F major with a wink at the relative minor. [midi, beats] */
export const CITY_WALTZ: [number, number][] = [
  [72, 1], [77, 1], [81, 1], [79, 2], [76, 1], [77, 1], [74, 1], [69, 1], [72, 3],
  [70, 1], [74, 1], [79, 1], [77, 1.5], [76, 0.5], [74, 1], [76, 1], [72, 1], [67, 1], [69, 1], [73, 1], [76, 1],
  [77, 2], [81, 1], [84, 2], [82, 1], [81, 1], [79, 1], [76, 1], [77, 3],
];
const WALTZ_BASS = [65, 60, 62, 65, 58, 60, 60, 57, 62, 58, 60, 53]; // one low bell per bar

export const bells: Recipes = {
  // the big hour bell of the Transfiguration Cathedral
  bell_hour: { level: -18, variants: 1, sr: 22050, ref: 60, range: 2600, dry: true, make: (d) => tower(d, bell(d, 146.8, 9)) },
  // answering smaller bells for the zvon (variant = which bell)
  bell_small: { level: -23, variants: 6, ref: 60, range: 2000, dry: true, make: (d, v) => tower(d, bell(d, midi([57, 62, 66, 69, 74, 78][v]), [6, 5, 4, 3.4, 2.4, 1.8][v])) },
  city_chime: { level: -20, variants: 1, sr: 22050, ref: 35, range: 900, dry: true, make: (d) => {
    const beat = 0.44, bars = CITY_WALTZ.reduce((s, n) => s + n[1], 0), x = d.buf(bars * beat + 6); let t = 0.05;
    for (const [m, b] of CITY_WALTZ) { const slow = t > (bars - 6) * beat ? 1.12 : 1; d.add(x, bell(d, midi(m), 2.6, { hit: 0.25 }), t, 0.8 * d.r(0.88, 1)); t += b * beat * slow; }
    WALTZ_BASS.forEach((m, i) => d.add(x, bell(d, midi(m), 4, { hit: 0.2 }), 0.05 + i * 3 * beat, 0.34));
    return d.fade(tower(d, x), 0.005, 2); } },
};
