// The talk station: two hosts who agree about nothing, a caller on a bad line. Rhythm and tune of Odessa talk, no words.
import { D, lerp } from '../dsp/core';
import { babblePhrase, SPEAKERS } from '../dsp/voice';

export function renderTalk(n: number, seed: number, sr: number): { sec: number; ch: [Float32Array, Float32Array] } {
  const d = new D(sr, seed * 733 + n), host = SPEAKERS.baritone, co = { ...SPEAKERS.woman, f0: 196 }, caller = { ...SPEAKERS.oldman, f0: 142 };
  const T = 22, x = d.buf(T + 2), withCall = n % 2 === 1; let t = 0.1, who = n % 2, last = 0;
  while (t < T - 1.5) {
    const phone = withCall && who === 1, sp = phone ? caller : who === 1 ? co : host, turns = 1 + Math.floor(d.r(0, 3));
    for (let k = 0; k < turns && t < T - 1.5; k++) {
      const p = babblePhrase(d, sp, { effort: phone ? 0.7 : 0.42, tune: k < turns - 1 ? d.pick(['list', 'fall', 'exclaim']) : d.pick(['ask', 'fall', 'exclaim']), rate: d.r(1, 1.25) });
      let m = 0; for (const v of p) m = Math.max(m, Math.abs(v)); d.gain(p, 0.5 / (m || 1));
      if (phone) { d.filt(p, 'hp', 420); d.filt(p, 'lp', 2700, 1.1); d.drive(p, 2.4); d.gain(p, 0.75); } else { d.peak(p, 140, 1, 1.5); d.peak(p, 3200, 1.2, 1.5); }
      d.add(x, p, t); t += p.length / sr + d.r(0.02, 0.35); last = t;
    }
    who = 1 - who; t += lerp(-0.25, 0.4, d.r());
  }
  void last; d.drive(x, 1.8); d.gain(x, 0.62); return { sec: T, ch: [x, x.slice()] };
}
