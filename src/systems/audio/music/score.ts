// A tiny score language, harmony helpers and the section renderer.
//   melody('E4:1 C5:1.5^ B4:.5 | r:1 …')   name octave ":" beats ornament   ("|" is decoration, checked by tests)
import { clamp, D, lerp } from '../dsp/core';
import { DRUMS, INSTR } from './instruments';

export interface Note { b: number; d: number; m: number; v: number; i: string; o?: string; to?: number }
export interface Channel { gain: number; pan?: number; send?: number }
export interface Section { beats: number; bpm: number; notes: Note[]; swing?: number; /** seconds of random timing slack */ human?: number; /** slow down over the last n beats */ rit?: number }
export interface Piece {
  title: string; mix: Record<string, Channel>; gain: number;
  room?: { size: number; t60: number; damp: number; wet: number };
  /** 'gramophone' | 'tape' colour */
  colour?: 'gramophone' | 'tape';
  /** n-th section of an endless performance; null ends the piece */
  compose(n: number, d: D): Section | null;
}
const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function noteNum(s: string) { const m = s.match(/^([A-G])(#|b)?(-?\d)$/); if (!m) throw new Error('bad note ' + s); return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (Number(m[3]) + 1); }
export function melody(src: string, i: string, v = 0.8, at = 0, tr = 0): Note[] {
  const out: Note[] = []; let b = at;
  for (const tok of src.split(/[\s|]+/).filter(Boolean)) { const m = tok.match(/^([^:]+):([\d.]+)(.*)$/); if (!m) throw new Error('bad token ' + tok); const d = Number(m[2]); if (m[1] !== 'r') out.push({ b, d, m: noteNum(m[1]) + tr, v, i, o: m[3] || undefined }); b += d; }
  for (let k = 0; k < out.length - 1; k++) out[k].to = out[k + 1].m - out[k].m;
  return out;
}
export const beatsOf = (src: string) => src.split(/[\s|]+/).filter(Boolean).reduce((s, t) => s + Number(t.match(/:([\d.]+)/)![1]), 0);
const Q: Record<string, number[]> = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9], dim: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], '9': [0, 4, 10, 14], add9: [0, 4, 7, 14], maj9: [0, 4, 11, 14], m9: [0, 3, 10, 14] };
export interface Chord { root: number; bass: number; iv: number[]; q: string }
export function chord(s: string): Chord { const m = s.match(/^([A-G])(#|b)?([^/]*)(?:\/([A-G][#b]?))?$/); if (!m || !(m[3] in Q)) throw new Error('bad chord ' + s); const r = (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12; return { root: r, bass: m[4] ? (noteNum(m[4] + '0') + 120) % 12 : r, iv: Q[m[3]], q: m[3] }; }
/** bars of chords: 'Am | F G | …' → per half-bar resolution list [{b, d, c}] */
export function changes(src: string, bar: number) { const out: { b: number; d: number; c: Chord }[] = []; src.split('|').forEach((x, i) => { const cs = x.trim().split(/\s+/).filter(Boolean); cs.forEach((c, k) => out.push({ b: i * bar + k * bar / cs.length, d: bar / cs.length, c: chord(c) })); }); return out; }
export const near = (pc: number, center: number) => { let m = Math.round((center - pc) / 12) * 12 + pc; if (m > center + 6) m -= 12; return m; };
export const voicing = (c: Chord, center: number, n = 3) => c.iv.slice(-Math.max(n, 3)).map((iv) => near((c.root + iv) % 12, center)).sort((a, b) => a - b).slice(0, 5);
/** chord-scale for improvising */
export function scaleOf(c: Chord): number[] { const s = c.q.startsWith('m7b5') || c.q === 'dim' ? [0, 2, 3, 5, 6, 8, 10] : c.q.startsWith('m') && !c.q.startsWith('maj') ? [0, 2, 3, 5, 7, 9, 10] : c.q === '7' || c.q === '9' ? [0, 2, 4, 5, 7, 9, 10] : [0, 2, 4, 6, 7, 9, 11]; return s.map((x) => (x + c.root) % 12); }

/** A modest improviser: eighth-note phrases that aim for chord tones on the beat and breathe between ideas. */
export function improvise(d: D, ch: ReturnType<typeof changes>, i: string, o: { lo: number; hi: number; v?: number; dens?: number; start?: number }): Note[] {
  const out: Note[] = []; let m = o.start ?? (o.lo + o.hi) >> 1, dir = 1, b = 0; const end = ch[ch.length - 1].b + ch[ch.length - 1].d; let motif: number[] = [];
  while (b < end - 1) {
    if (!motif.length || d.r() < 0.4) motif = d.pick([[1, .5, .5, 1], [.5, .5, .5, .5, 1], [1.5, .5, 1], [.5, .5, 1, 2], [.5, 1, .5, 1.5], [.5, .5, .5, .5, .5, .5, 1]]);
    for (const len of motif) {
      if (b + len > end) break; const h = ch.find((c) => b >= c.b && b < c.b + c.d)!.c, strong = Number.isInteger(b);
      const pool = (strong ? h.iv.map((x) => (h.root + x) % 12) : scaleOf(h)); let best = m; const step = strong ? 3 : 2; const target = m + dir * d.r(1, step + 1);
      let bd = 99; for (let q = o.lo; q <= o.hi; q++) if (pool.includes(q % 12) && q !== m) { const k = Math.abs(q - target); if (k < bd) { bd = k; best = q; } }
      m = best; if (m > o.hi - 3) dir = -1; else if (m < o.lo + 3) dir = 1; else if (d.r() < 0.22) dir = -dir;
      out.push({ b, d: len * (len > 0.9 ? 0.92 : 0.96), m, v: (o.v ?? 0.7) * (strong ? 1 : 0.82) * d.r(0.9, 1.05), i, o: len >= 1.5 ? '/' : d.r() < 0.08 ? '^' : undefined }); b += len;
    }
    b = Math.ceil(b * 2) / 2 + d.pick([0.5, 1, 1, 1.5, 2]) / (o.dens ?? 1);
  }
  return out;
}

export function timeline(s: Section) { // beat → seconds, with swing and closing ritardando
  const spb = 60 / s.bpm; return (b: number) => { const w = Math.floor(b), f = b - w; let x = w + (s.swing && f > 0 ? (f <= 0.5 ? f * 2 * s.swing : s.swing + (f - 0.5) * 2 * (1 - s.swing)) : f); if (s.rit) { const k = x - (s.beats - s.rit); if (k > 0) x += k * k / s.rit * 0.28; } return x * spb; };
}
const DRUMSET = new Set(Object.keys(DRUMS));
/** Render one section. Returned buffers are longer than `sec`: the tail overlaps the next section. */
export function renderSection(p: Piece, n: number, seed: number, sr: number, opts: { solo?: string; dry?: boolean } = {}): { sec: number; ch: [Float32Array, Float32Array]; s: Section } | null {
  const d = new D(sr, seed * 1009 + n), s = p.compose(n, d); if (!s) return null;
  const tl = timeline(s), sec = tl(s.beats), room = p.room ?? { size: 1, t60: 0.8, damp: 3500, wet: 0.2 }, T = sec + 3.2, L = d.buf(T), R = d.buf(T), S = d.buf(T); const cache = new Map<string, Float32Array>();
  for (const x of s.notes) {
    if (opts.solo && x.i !== opts.solo) continue; const c = p.mix[x.i] ?? { gain: 1 }, t0 = tl(x.b), dur = Math.max(0.04, tl(x.b + x.d) - t0), v = clamp(x.v, 0.05, 1), key = `${x.i}|${x.m}|${dur.toFixed(2)}|${v.toFixed(1)}|${x.o ?? ''}|${x.o?.includes('>') ? x.to : ''}|${Math.floor(d.r(0, 2))}`;
    let w = cache.get(key); if (!w) { w = DRUMSET.has(x.i) ? DRUMS[x.i](d, v, dur) : INSTR[x.i](d, x.m, dur, v, x.o, x.to); cache.set(key, w); }
    const at = Math.max(0, t0 + (s.human ?? 0.006) * d.r(-1, 1)), pan = (c.pan ?? 0) * Math.PI / 4 + Math.PI / 4;
    d.add(L, w, at, c.gain * Math.cos(pan) * 1.414); d.add(R, w, at, c.gain * Math.sin(pan) * 1.414); if (!opts.dry) d.add(S, w, at, c.gain * (c.send ?? 1));
  }
  if (!opts.dry) { const a = d.space(S, { ...room, dry: 0, tail: 0 }), b = d.space(S, { ...room, size: room.size * 1.13, dry: 0, tail: 0, pre: 0.017 }); for (let i = 0; i < L.length; i++) { L[i] += a[i]; R[i] += b[i]; } }
  for (const x of [L, R]) {
    if (p.colour === 'gramophone') { d.filt(x, 'hp', 190); d.filt(x, 'lp', 4300, 0.9); d.peak(x, 1500, 1, 1.5); d.drive(x, 1.6); }
    else if (p.colour === 'tape') { d.filt(x, 'lp', 5200, 0.6); d.drive(x, 1.4); const y = x.slice(); for (let i = 0; i < x.length; i++) { const t = i / sr, q = i - sr * (0.0022 + 0.0012 * Math.sin(3.3 * t) + 0.0004 * Math.sin(41 * t)); if (q > 1) { const j = q | 0; x[i] = lerp(y[j], y[j + 1] ?? 0, q - j); } } }
    for (let i = 0; i < x.length; i++) { const q = x[i] * p.gain; x[i] = Math.abs(q) < 0.6 ? q : Math.sign(q) * (0.6 + 0.35 * Math.tanh((Math.abs(q) - 0.6) / 0.35)); }
    d.fade(x, 0.001, 0.4);
  }
  return { sec, ch: [L, R], s };
}
