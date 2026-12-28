// All tunes here were written for this game. Traditional idioms, no existing melodies.
import { type D, lerp } from '../dsp/core';
import { changes, improvise, melody, near, scaleOf, voicing, type Note, type Piece, type Section } from './score';

type Ch = ReturnType<typeof changes>;
const hits = (i: string, bs: number[], v = 0.8, d = 0.1): Note[] => bs.map((b) => ({ b, d, m: 60, v, i }));
const every = (from: number, to: number, step: number) => { const o: number[] = []; for (let b = from; b < to - 1e-6; b += step) o.push(b); return o; };
const mel = (n: Note[]) => n; // readability
const shift = (n: Note[], b: number): Note[] => n.map((x) => ({ ...x, b: x.b + b }));
const oct = (n: Note[], k: number, i?: string, v = 1): Note[] => n.map((x) => ({ ...x, m: x.m + 12 * k, i: i ?? x.i, v: x.v * v }));
/** the second voice a third (diatonic) below, from the chord scale */
function thirds(n: Note[], ch: Ch, i: string, v = 0.6): Note[] { return n.filter((x) => x.d >= 0.5).map((x) => { const c = ch.find((q) => x.b >= q.b && x.b < q.b + q.d)?.c; if (!c) return x; let m = x.m - 3; const tones = c.iv.map((k) => (k + c.root) % 12), sc = scaleOf(c); for (const t of [x.m - 3, x.m - 4, x.m - 5]) if (tones.includes(t % 12)) return { ...x, m: t, i, v: x.v * v, o: undefined }; for (const t of [x.m - 3, x.m - 4]) if (sc.includes(t % 12)) { m = t; break; } return { ...x, m, i, v: x.v * v, o: undefined }; }); }
/** decorate a repeat: odd passing graces and little sobs where the tune holds */
const dress = (d: D, n: Note[], k = 0.25): Note[] => n.map((x) => (x.o ? x : d.r() < k ? { ...x, o: x.d >= 1.5 ? d.pick(['~', '!', '/']) : '^' } : x));
function waltz(ch: Ch, bass: string, chordI: string, o: { bc?: number; cc?: number; v?: number; alt?: boolean } = {}): Note[] { const out: Note[] = []; ch.forEach((h, k) => { for (let b = h.b; b < h.b + h.d - 0.01; b += 3) { const fifth = o.alt && (k & 1), m = near((h.c.bass + (fifth && h.c.bass === h.c.root ? 7 : 0)) % 12, o.bc ?? 41); out.push({ b, d: 0.8, m, v: 0.85, i: bass }); for (const q of [1, 2]) for (const m2 of voicing(h.c, o.cc ?? 60)) out.push({ b: b + q, d: 0.38, m: m2, v: (o.v ?? 0.5) * (q === 1 ? 1 : 0.85), i: chordI }); } }); return out; }
function twoBeat(ch: Ch, bass: string, chordI: string, o: { bc?: number; cc?: number; v?: number; len?: number } = {}): Note[] { const out: Note[] = []; for (const h of ch) for (let b = h.b, k = 0; b < h.b + h.d - 0.01; b++, k++) { if (k % 2 === 0) out.push({ b, d: 0.7, m: near((h.c.bass + (k % 4 === 2 ? 7 : 0)) % 12, o.bc ?? 41), v: 0.85, i: bass }); else for (const m of voicing(h.c, o.cc ?? 60)) out.push({ b, d: o.len ?? 0.3, m, v: o.v ?? 0.5, i: chordI }); } return out; }
function walking(d: D, ch: Ch, i: string): Note[] { const out: Note[] = []; let m = 40; ch.forEach((h, k) => { const nx = ch[(k + 1) % ch.length].c, n = Math.round(h.d); for (let q = 0; q < n; q++) { let t: number; if (q === 0) t = near(h.c.bass, m); else if (q === n - 1) { const g = near(nx.bass, m); t = g + d.pick([1, -1, -1]); } else t = near((h.c.root + d.pick(h.c.iv)) % 12, m + d.pick([-2, 2])); while (t < 31) t += 12; while (t > 53) t -= 12; m = t; out.push({ b: h.b + q, d: 0.92, m, v: q % 2 ? 0.78 : 0.86, i }); } }); return out; }
function comp(d: D, ch: Ch, i: string, center = 62, v = 0.42): Note[] { const out: Note[] = []; for (const h of ch) for (const [b, l] of h.d >= 4 ? d.pick([[[0, 1.4], [2.5, 0.4]], [[0.5, 0.4], [2, 1.5]], [[1, 0.4], [2.5, 1.2]], [[0, 0.4], [1.5, 1.5]]] as [number, number][][]) : d.pick([[[0, 1.2]], [[0.5, 1.1]], [[0, 0.35], [1.5, 0.4]]] as [number, number][][])) for (const m of voicing(h.c, center, 4)) out.push({ b: h.b + b, d: l, m, v: v * d.r(0.85, 1.1), i }); return out; }

// ═══════════════════════════════════════════ the main theme: «Вернуться»
/** Every phrase reaches up for something and comes down a little short of it, until the last one, which gets home. */
export const THEME_A = 'E4:1 C5:1.5 B4:.5 | B4:1 A4:2 | F4:1 D5:1.5 C5:.5 | C5:1 G4:2 | A4:1 F5:1.5 E5:.5 | E5:1 C5:1 A4:1 | D5:1.5 C5:.5 B4:1 | G#4:2 E4:1 | E4:1 C5:1.5 B4:.5 | A4:1 G5:2 | G5:.5 F5:1.5 E5:.5 D5:.5 | D5:1 B4:1 G4:1 | E5:2 G4:1 | D5:.5 C5:1.5 A4:1 | B4:1 D5:.5 C5:.5 B4:.5 G#4:.5 | A4:3';
export const THEME_A_CH = 'Am | Am/G | F | C/E | Dm | Am/C | Bm7b5 | E7 | Am | A7/C# | Dm | G7 | C | F | Bm7b5 E7 | Am';
export const THEME_B = 'G4:1 E5:1.5 D5:.5 | D5:1 B4:1 G4:1 | A4:1 C5:1 E5:1 | G5:2 E5:1 | A5:1.5 G5:.5 F5:1 | E5:1.5 D5:.5 C5:1 | D5:1 F5:.5 E5:.5 D5:.5 C5:.5 | B4:2 G#4:1';
export const THEME_B_CH = 'C | G/B | Am | Em | F | C/E | Dm7 | E7';
/** left hand: broken chords that leave the third beat to breathe */
function broken(ch: Ch, i: string, v: number, lo = 45): Note[] { const out: Note[] = []; for (const h of ch) { const b0 = near(h.c.bass, lo), v3 = voicing(h.c, 57); const seq = h.d >= 3 ? [b0, v3[0], v3[1], v3[2] ?? v3[1] + 3, v3[1]] : [b0, v3[1], v3[2] ?? v3[1]]; seq.forEach((m, k) => out.push({ b: h.b + k * 0.5, d: k === 0 ? h.d : h.d - k * 0.5, m, v: k === 0 ? v * 1.15 : v * 0.78, i })); } return out; }
export const theme: Piece = {
  title: 'Вернуться', gain: 1.1, room: { size: 2.4, t60: 2.6, damp: 3200, wet: 0.34 },
  mix: { piano: { gain: 1, pan: -0.12, send: 0.8 }, accordion: { gain: 0.52, pan: 0.28, send: 1.1 }, violin: { gain: 0.75, pan: -0.4, send: 1.4 }, upright: { gain: 1.2, send: 0.3 }, celesta: { gain: 0.5, pan: 0.4, send: 1.5 } },
  compose(n, d) {
    const A = changes(THEME_A_CH, 3), B = changes(THEME_B_CH, 3), t = mel(melody(THEME_A, 'piano', 0.74)), tb = melody(THEME_B, 'accordion', 0.6); const base = { bpm: 88, human: 0.018 };
    if (n === 0) return { ...base, beats: 12, notes: [...broken(changes('Am | F | Dm | E7', 3), 'piano', 0.36), ...melody('r:9 E5:1 C5:1 B4:1', 'celesta', 0.4)] };
    const k = (n - 1) % 4, pass = Math.floor((n - 1) / 4);
    if (k === 0) return { ...base, beats: 48, notes: [...t, ...broken(A, 'piano', 0.4), ...(pass ? oct(t.filter((x) => x.b >= 24), 1, 'celesta', 0.4) : [])] };
    if (k === 1) return { ...base, bpm: 92, beats: 24, notes: [...tb.map((x) => ({ ...x, o: x.d >= 1.5 ? '~' : x.o })), ...broken(B, 'piano', 0.42), ...B.map((h) => ({ b: h.b, d: 2.8, m: near((h.c.root + h.c.iv[1]) % 12, 67), v: 0.42, i: 'violin' })), ...B.map((h) => ({ b: h.b, d: 2.6, m: near(h.c.bass, 38), v: 0.5, i: 'upright' }))], rit: 3 };
    if (k === 2) return { ...base, beats: 48, notes: [...dress(d, t, 0.15).map((x) => ({ ...x, i: 'accordion', v: 0.72, o: x.d >= 1.5 ? '~' : x.o })), ...broken(A, 'piano', 0.42), ...oct(thirds(t.filter((x) => x.b >= 24 && x.d >= 1), A, 'violin', 0.6), 0), ...oct(t.filter((x) => x.b >= 24), 1, 'piano', 0.5), ...A.map((h) => ({ b: h.b, d: h.d - 0.3, m: near(h.c.bass, 38), v: 0.5, i: 'upright' }))], rit: 4 };
    // the way home: F – Dm6 – A major
    return { ...base, bpm: 80, beats: 21, rit: 6, notes: [...broken(changes('F | C/E | Dm | Am/C | Dm6 | A | A', 3), 'piano', 0.36), ...melody('A4:1 F5:1.5 E5:.5 | E5:1 C5:1 G4:1 | A4:1 F5:1 E5:.5 D5:.5 | C5:2 A4:1 | B4:1.5 A4:.5 F4:1 | A4:2 C#5:1 | E5:3', 'piano', 0.62), ...melody('r:12 F4:3 | E4:6', 'accordion', 0.4)] };
  },
};
export const discovery: Piece = {
  title: 'Вернуться (фраза)', gain: 1.4, room: theme.room, mix: theme.mix,
  compose(n, d) { if (n > 0) return null; const [src, ch] = d.pick([['E4:1 C5:1.5 B4:.5 | A4:1 G5:2 | F5:1.5 E5:.5 D5:1 | E5:3', 'Am | A7/C# | Dm | A'], ['G4:1 E5:1.5 D5:.5 | G5:2 E5:1 | A5:1.5 G5:.5 F5:1 | E5:3', 'C | Em | F | C'], ['A4:1 F5:1.5 E5:.5 | E5:1 C5:1 A4:1 | D5:.5 C5:1.5 B4:1 | C5:3', 'Dm | Am/C | G7 | C']] as const); const t = melody(src, 'piano', 0.7); return { beats: 12, bpm: 92, human: 0.015, rit: 3, notes: [...t, ...oct(t.filter((x) => x.d >= 1), 1, 'celesta', 0.45), ...broken(changes(ch, 3), 'piano', 0.36), ...melody('r:6 r:3 C5:3', 'accordion', 0.3).slice(0, src.includes('A5') ? 1 : 0)] }; },
};

// ═══════════════════════════════════════════ street musicians
export const VALSE_A = 'D5:1 G5:1 Bb5:1 | A5:.5 G5:.5 F#5:.5 G5:.5 D5:1 | C5:1 F#5:1 A5:1 | G5:.5 F#5:.5 E5:.5 F#5:.5 D5:1 | F#5:.5 G5:.5 A5:1 C6:1 | Bb5:.5 A5:.5 G5:.5 F#5:.5 A5:1 | Bb5:1.5 A5:.5 G5:1 | D5:3 | B4:1 D5:1 F5:1 | Ab5:1.5 G5:.5 F5:1 | Eb5:.5 F5:.5 G5:1 C6:1 | Bb5:.5 C6:.5 Bb5:.5 Ab5:.5 G5:1 | Bb5:1 A5:.5 G5:.5 D5:1 | C6:1 Bb5:.5 A5:.5 F#5:1 | G5:2 D5:1 | G5:1 r:2';
export const VALSE_A_CH = 'Gm | Gm | D7 | D7 | D7 | D7 | Gm | Gm | G7 | G7 | Cm | Cm | Gm | D7 | Gm | Gm';
export const VALSE_B = 'F5:2 D5:1 | Bb5:2 F5:1 | G5:.5 F5:.5 Eb5:1 C5:1 | A4:1 C5:1 Eb5:1 | G5:2 F5:1 | Eb5:.5 D5:.5 C5:.5 D5:.5 Eb5:1 | D5:1.5 C5:.5 Bb4:1 | D5:1 F5:1 Bb5:1 | Ab5:2 F5:1 | D5:1 F5:1 Ab5:1 | G5:1.5 Ab5:.5 G5:1 | Eb5:1 G5:1 Bb5:1 | D6:1.5 C6:.5 Bb5:1 | A5:1 F#5:1 D5:1 | G5:1.5 A5:.5 Bb5:1 | G5:2 r:1';
export const VALSE_B_CH = 'Bb | Bb | F7 | F7 | F7 | F7 | Bb | Bb | Bb7 | Bb7 | Eb | Eb | Bb/F | D7 | Gm | Gm';
export const accordionWaltz: Piece = {
  title: 'Вальс с Мясоедовской', gain: 0.72, mix: { accordion: { gain: 1 }, bayan: { gain: 0.62 }, bayanBass: { gain: 0.62 } }, room: { size: 0.8, t60: 0.7, damp: 3500, wet: 0.16 },
  compose(n, d) { const k = n % 4, A = k !== 2, ch = changes(A ? VALSE_A_CH : VALSE_B_CH, 3); let t = melody(A ? VALSE_A : VALSE_B, 'accordion', 0.82); if (n > 0) t = dress(d, t, 0.2); const two = k === 1 || k === 2 ? thirds(t, ch, 'accordion', 0.55) : []; return { beats: 48, bpm: k === 2 ? 156 : 170, human: 0.012, rit: k === 3 ? 4 : 0, notes: [...t, ...two, ...waltz(ch, 'bayanBass', 'bayan', { bc: 43, cc: 60, v: 0.55, alt: true })] }; },
};

export const FREY_A = 'A4:.5 D5:.5 Eb5:.5 F#5:.5 G5:1^ F#5:1 | A5:.5 G5:.5 F#5:.5 Eb5:.5 F#5:2! | G5:.5 F#5:.5 Eb5:.5 D5:.5 Eb5:1^ C5:1 | D5:.5 Eb5:.5 D5:.5 C5:.5 D5:2 | F#5:.5 G5:.5 A5:.5 Bb5:.5 A5:1^ D6:1 | C6:.5 Bb5:.5 A5:.5 G5:.5 A5:2! | Bb5:.5 A5:.5 G5:.5 F#5:.5 Eb5:.5 F#5:.5 G5:.5 Eb5:.5 | D5:1 D5:.5 D5:.5 D5:2';
export const FREY_A_CH = 'D | D | Cm | D | D | Gm D | Cm | D';
export const FREY_B = 'D6:1.5! C6:.5 Bb5:.5 A5:.5 G5:1 | Bb5:.5 A5:.5 Bb5:.5 C6:.5 D6:2% | Eb6:1^ D6:.5 C6:.5 D6:1 Bb5:1 | A5:.5 Bb5:.5 C6:.5 Bb5:.5 A5:2! | G5:.5 A5:.5 Bb5:.5 G5:.5 D6:1 D5:1 | Eb5:.5 F#5:.5 G5:.5 A5:.5 Bb5:1! A5:1 | C6:.5 Bb5:.5 A5:.5 G5:.5 F#5:.5 G5:.5 A5:.5 F#5:.5 | G5:.5 F#5:.5 Eb5:1 D5:2';
export const FREY_B_CH = 'Gm | Gm | Cm Gm | D | Gm | Cm | D | Cm D';
export const klezmer: Piece = {
  title: 'Фрейлехс на Дерибасовской', gain: 0.7, mix: { clarinet: { gain: 1, pan: -0.1 }, accordion: { gain: 0.62, pan: 0.2 }, bayanBass: { gain: 0.6 }, tamb: { gain: 0.7 }, poyk: { gain: 0.8 } }, room: { size: 1.3, t60: 0.8, damp: 3000, wet: 0.14 },
  compose(n, d) { const k = n % 6, A = k < 2 || k >= 4, ch = changes(A ? FREY_A_CH : FREY_B_CH, 4), bpm = lerp(116, 152, k / 5); let t = melody(A ? FREY_A : FREY_B, 'clarinet', 0.85); if (n % 2) t = dress(d, t, 0.25); const low = k === 4 ? oct(t, -1) : t; const notes = [...low, ...twoBeat(ch, 'bayanBass', 'accordion', { bc: 43, cc: 62, v: 0.6 }), ...hits('tamb', every(1, 32, 2), 0.8), ...hits('poyk', every(0, 32, 4).flatMap((b) => [b, b + 1.5, b + 3]), 0.65)]; if (k % 2) notes.push(...thirds(t, ch, 'accordion', 0.75)); return { beats: 32, bpm, human: 0.01, notes }; },
};

export const ROMANCE = 'B4:1.5 E5:.5 G5:1 F#5:1 | E5:1.5 C5:.5 A4:2~ | D#5:1.5 F#5:.5 A5:1 G5:1 | F#5:.5 E5:.5 B4:3~ | C5:1 E5:.5 G5:.5 B5:1.5 A5:.5 | G5:1 D5:1 B4:2~ | A4:.5 C5:.5 E5:.5 F#5:.5 A5:1 C5:1 | B4:1 D#5:1 F#5:2~ | G5:1.5/ F#5:.5 E5:1 B5:1 | D6:1.5/ C6:.5 B5:1 G#5:1 | A5:1.5 B5:.5 C6:1 E5:1 | F#5:1.5 G5:.5 A5:1 C6:1 | B5:1.5 A5:.5 G5:1 D5:1 | E5:1 G5:.5 F#5:.5 E5:1 C5:1 | B4:1 F#5:1 A4:1 D#5:1 | E5:4~';
export const ROMANCE_CH = 'Em | Am | B7 | Em | C | G | F#m7b5 | B7 | Em | E7 | Am | D7 | G | C | B7 | Em';
export const violinRomance: Piece = {
  title: 'Романс у Оперы', gain: 2.25, mix: { violin: { gain: 1 }, guitar: { gain: 0.3 } }, room: { size: 2, t60: 1.5, damp: 2800, wet: 0.24 },
  compose(n, d) { const ch = changes(ROMANCE_CH, 4), t = melody(ROMANCE, 'violin', 0.8).map((x) => (x.to !== undefined && Math.abs(x.to) >= 5 && Math.abs(x.to) <= 9 && !x.o ? { ...x, o: '>' } : x)); const notes = n % 2 ? [...dress(d, t, 0.15), ...thirds(t.filter((x) => x.d >= 1.5), ch, 'violin', 0.5)] : t.map((x) => (n % 4 === 2 && x.b < 32 ? { ...x, m: x.m - 0 } : x)); return { beats: 64, bpm: 66, human: 0.03, rit: 5, notes }; },
};

export const BEACH = 'E5:1 E5:.5 D5:.5 C5:1 A4:1 | F5:1.5 E5:.5 D5:2 | D5:.5 C5:.5 B4:1 G#4:1 B4:1 | C5:.5 B4:.5 A4:3 | E5:1 A5:1 G5:.5 F5:.5 E5:1 | F5:1 D5:1 A5:2 | G5:1 F5:.5 D5:.5 B4:1 G4:1 | E5:3 r:1 | G5:1.5 F5:.5 E5:1 C#5:1 | F5:1 A5:1 D5:2 | F5:1 E5:.5 D5:.5 B4:1 D5:1 | C5:1 E5:1 G5:2 | A5:1 G5:.5 F5:.5 D5:2 | E5:1 D5:.5 C5:.5 A4:2 | B4:1 C5:.5 D5:.5 E5:1 G#4:1 | A4:3 r:1';
export const BEACH_CH = 'Am | Dm | E7 | Am | Am | Dm | G | C | A7 | Dm | G | C | Dm | Am | E7 | Am';
export const beachGuitar: Piece = {
  title: 'Пляжная, у костра', gain: 1.2, mix: { guitar: { gain: 1 }, whistle: { gain: 0.75 } }, room: { size: 1.2, t60: 0.5, damp: 3000, wet: 0.08 },
  compose(n, d) { const ch = changes(BEACH_CH, 4), notes: Note[] = []; const strum = n % 3 === 2; for (const h of ch) { const v = voicing(h.c, 58), b0 = near(h.c.bass, 44), five = near((h.c.root + 7) % 12, 47); if (strum) { for (const [q, up, w] of [[0, 0, 0.9], [1, 0, 0.6], [1.5, 1, 0.45], [2.5, 1, 0.5], [3, 0, 0.65], [3.5, 1, 0.45]] as const) { const st = [b0, ...v, ...v.map((m) => m + 12)].slice(up ? 2 : 0); (up ? st.reverse() : st).forEach((m, k) => notes.push({ b: h.b + q + k * 0.022, d: 0.5, m, v: w * 0.62, i: 'guitar' })); } } else [b0, v[0], v[1], v[2], five, v[0], v[2], v[1]].forEach((m, k) => notes.push({ b: h.b + k * 0.5, d: 0.9, m, v: (k % 4 === 0 ? 0.8 : 0.5) * d.r(0.88, 1.08), i: 'guitar' })); } if (n % 3 !== 0) notes.push(...dress(d, melody(BEACH, 'whistle', 0.75), 0.12)); return { beats: 64, bpm: strum ? 104 : 94, human: 0.014, notes, rit: strum ? 4 : 0 }; },
};

// ═══════════════════════════════════════════ radio
export const BLVD_A = 'A4:1.5 C5:.5 E5:1 D5:1 | C5:.5 A4:.5 F#4:1 A4:2 | Bb4:1.5 D5:.5 F5:1 E5:1 | D5:.5 Bb4:.5 G4:1 Bb4:2 | C5:1 E5:.5 C5:.5 Eb5:1 D5:1 | D5:.5 F5:.5 D5:1 Db5:1 C5:1 | A4:1.5 C5:.5 F#4:1 A4:1 | G4:3 r:1';
export const BLVD_A_CH = 'Fmaj7 | D7 | Gm7 | C7 | Am7 D7 | Gm7 C7 | F6 D7 | Gm7 C7';
export const BLVD_B = 'D5:1.5 F5:.5 A5:2 | G5:1 F5:1 Db5:2 | C5:1.5 A4:.5 F4:2 | r:1 A4:.5 C5:.5 F5:1 E5:1 | D5:1.5 B4:.5 G4:2 | r:1 B4:.5 D5:.5 F5:1 A5:1 | G5:1 F5:.5 D5:.5 Bb4:2 | C5:1 E5:1 G5:1 Bb5:1';
export const BLVD_B_CH = 'Bbmaj7 | Bbm6 | Fmaj7 | F6 | G7 | G9 | Gm7 | C7';
export const boulevardJazz: Piece = {
  title: 'Вечер на бульваре', gain: 1.15, mix: { trumpetMute: { gain: 1.25, pan: -0.2 }, piano: { gain: 0.85, pan: 0.3 }, upright: { gain: 0.62 }, brush: { gain: 0.5, pan: 0.15 }, brushtap: { gain: 0.42, pan: 0.15 }, ride: { gain: 0.5, pan: 0.3 }, clarinet: { gain: 0.75, pan: -0.3 } }, room: { size: 1.3, t60: 0.9, damp: 3200, wet: 0.16 },
  compose(n, d) { const f = n % 12, A = f % 4 !== 2, ch = changes(A ? BLVD_A_CH : BLVD_B_CH, 4), chorus = Math.floor(f / 4); const t = melody(A ? BLVD_A : BLVD_B, 'trumpetMute', 0.75); const lead = chorus === 0 || (chorus === 2 && f % 4 >= 2) ? dress(d, t, n > 11 ? 0.2 : 0.08) : chorus === 1 ? improvise(d, ch, 'piano', { lo: 60, hi: 84, v: 0.72, dens: 1.2, start: 72 }) : improvise(d, ch, 'clarinet', { lo: 57, hi: 81, v: 0.75, start: 69 }); const drums = [...every(0, 32, 2).map((b) => ({ b, d: 1.9, m: 0, v: 0.6, i: 'brush' })), ...hits('brushtap', every(1, 32, 2), 0.7), ...(chorus ? hits('ride', every(0, 32, 2).flatMap((b) => [b, b + 1, b + 1.5]), 0.7, 0.5) : [])]; return { beats: 32, bpm: 108, swing: 0.65, human: 0.012, notes: [...lead, ...walking(d, ch, 'upright'), ...comp(d, ch, 'piano', 60, chorus === 1 ? 0.28 : 0.4), ...drums] }; },
};

export const WAVE_V = 'A4:.5 C5:.5 E5:1 D5:.5 C5:.5 E5:1 | F5:1.5 E5:.5 D5:2 | G4:.5 B4:.5 D5:1 C5:.5 B4:.5 D5:1 | E5:1.5 D5:.5 C5:2 | F4:.5 A4:.5 C5:1 B4:.5 A4:.5 C5:1 | D5:1 F5:1 A5:1 F5:1 | E5:2 D5:.5 C5:.5 B4:1 | G#4:1 B4:1 E5:2';
export const WAVE_V_CH = 'Am | Dm | G | C | F | Dm | E7 | E7';
export const WAVE_C = 'A5:1.5 G5:.5 F5:1 C5:1 | G5:1.5 F5:.5 D5:1 B4:1 | G5:1 E5:.5 B4:.5 E5:2 | C5:.5 D5:.5 E5:1 A5:2 | A5:1.5 G5:.5 F5:1 A5:1 | B5:1.5 A5:.5 G5:1 D5:1 | C6:1 B5:.5 A5:.5 E5:2 | A5:3 r:1';
export const WAVE_C_CH = 'F | G | Em | Am | F | G | Am | Am';
export const synthPop: Piece = {
  title: 'Электричка на Каролино-Бугаз', gain: 0.7, mix: { synLead: { gain: 1.15, pan: 0.05, send: 1.2 }, synBass: { gain: 0.9, send: 0.1 }, pad: { gain: 1, pan: -0.2 }, synPluck: { gain: 0.55, pan: 0.45, send: 1.4 }, kick: { gain: 0.95, send: 0.05 }, gated: { gain: 0.75, send: 0.8 }, hat: { gain: 0.6, pan: -0.25, send: 0.2 }, ohat: { gain: 0.4, pan: -0.25 }, tom: { gain: 0.6, pan: 0.3 }, brassOpen: { gain: 0.5, pan: -0.3 } }, room: { size: 1.5, t60: 1.4, damp: 5200, wet: 0.2 },
  compose(n, d) { const form = ['i', 'v', 'v', 'c', 'c', 's', 'v', 'c'][n % 8], C = form === 'c' || form === 's', ch = changes(C ? WAVE_C_CH : WAVE_V_CH, 4), notes: Note[] = []; for (const h of ch) { for (const b of every(h.b, h.b + h.d, 0.5)) notes.push({ b, d: 0.42, m: near(h.c.bass, 38) + ((b * 2) % 2 ? 12 : 0), v: 0.8, i: 'synBass' }); for (const m of voicing(h.c, 62)) notes.push({ b: h.b, d: h.d - 0.05, m, v: 0.6, i: 'pad' }); const v = voicing(h.c, 74); if (form !== 'i' || h.b >= 16) every(h.b, h.b + h.d, 0.25).forEach((b, k) => notes.push({ b, d: 0.2, m: v[[0, 1, 2, 1][k % 4]] + (k % 8 >= 4 ? 12 : 0), v: k % 4 ? 0.45 : 0.7, i: 'synPluck' })); } notes.push(...hits('kick', every(0, 32, 1), 0.85), ...hits('hat', every(0.25, 32, 0.25), 0.5), ...hits('ohat', every(0.5, 32, 1), 0.6)); if (form !== 'i') notes.push(...hits('gated', every(1, 32, 2), 0.85), ...hits('tom', d.pick([[30, 30.5, 31, 31.25, 31.5], [31, 31.5], [30.5, 31, 31.5, 31.75]]), 0.8)); if (form === 'v') notes.push(...melody(WAVE_V, 'synLead', 0.65)); if (form === 'c') { const t = melody(WAVE_C, 'synLead', 0.8); notes.push(...t, ...thirds(t, ch, 'synLead', 0.5), ...ch.flatMap((h) => voicing(h.c, 65).flatMap((m) => [{ b: h.b + 2.5, d: 0.25, m, v: 0.7, i: 'brassOpen' }]))); } if (form === 's') notes.push(...improvise(d, ch, 'synLead', { lo: 69, hi: 88, v: 0.75, dens: 1.4, start: 76 })); return { beats: 32, bpm: 124, human: 0.001, notes }; },
};

export const FOX = 'D5:.5 E5:.5 F5:1 A5:1 F5:1 | E5:.5 D5:.5 A4:1 D5:2 | C#5:.5 D5:.5 E5:1 G5:1 E5:1 | D5:.5 C#5:.5 A4:1 C#5:2 | E5:.5 F5:.5 G5:1 Bb5:1 G5:1 | F5:.5 E5:.5 C#5:1 E5:2 | F5:1 A5:.5 F5:.5 E5:.5 D5:.5 A4:1 | D5:3 r:1 | F#5:.5 G5:.5 A5:1 C6:1 A5:1 | Bb5:.5 A5:.5 F#5:1 D5:2 | G5:1 Bb5:1 D6:1 Bb5:1 | A5:.5 G5:.5 D5:1 G5:2 | F5:1 A5:1 D6:1.5 C6:.5 | Bb5:.5 A5:.5 G5:.5 E5:.5 C#5:1 E5:1 | D5:1 F5:.5 D5:.5 A4:1 C#5:1 | D5:2 r:2';
export const FOX_CH = 'Dm | Dm | A7 | A7 | A7 | A7 | Dm | Dm | D7 | D7 | Gm | Gm | Dm | A7 | Dm A7 | Dm';
export const foxtrot: Piece = {
  title: 'Фокстрот «Гамбринус»', gain: 0.497, colour: 'gramophone', mix: { clarinet: { gain: 0.75 }, brassOpen: { gain: 1.1 }, trumpetMute: { gain: 1.15 }, violin: { gain: 1.25 }, chunk: { gain: 0.6 }, upright: { gain: 0.62 }, piano: { gain: 0.6 }, brushtap: { gain: 0.4 }, hat: { gain: 0.3 }, crackle: { gain: 1, send: 0 } }, room: { size: 1.4, t60: 0.7, damp: 2600, wet: 0.2 },
  compose(n, d) { const ch = changes(FOX_CH, 4), k = n % 4, notes: Note[] = [{ b: 0, d: 64, m: 0, v: 0.8, i: 'crackle' }]; const t = melody(FOX, ['violin', 'trumpetMute', 'clarinet', 'brassOpen'][k], 0.8); if (k === 2) notes.push(...improvise(d, ch, 'clarinet', { lo: 62, hi: 86, v: 0.78, dens: 1.5, start: 74 })); else { notes.push(...dress(d, t, 0.12)); if (k !== 1) notes.push(...thirds(t, ch, k === 3 ? 'clarinet' : 'violin', 0.7)); } for (const h of ch) for (const b of every(h.b, h.b + h.d, 1)) { for (const m of voicing(h.c, 58)) notes.push({ b, d: 0.2, m, v: b % 2 ? 0.75 : 0.5, i: 'chunk' }); if (b % 2 === 0) notes.push({ b, d: 0.9, m: near((h.c.bass + (b % 4 === 2 ? 7 : 0)) % 12, 38), v: 0.85, i: 'upright' }); } if (k === 1 || k === 3) for (const h of ch.filter((x) => x.b % 8 === 4)) for (const m of voicing(h.c, 65)) notes.push({ b: h.b + 2.5, d: 0.3, m, v: 0.6, i: 'brassOpen' }, { b: h.b + 3, d: 0.8, m, v: 0.6, i: 'brassOpen' }); notes.push(...hits('brushtap', every(1, 64, 2), 0.7), ...hits('hat', every(0.5, 64, 1), 0.4)); return { beats: 64, bpm: 184, swing: 0.6, human: 0.01, notes }; },
};

export const CHILL_CH = 'Fmaj9 | Em7 | Dm9 | Cmaj7 | Bbmaj7 | Am7 | Gm7 | C9';
const CHILL_M = ['r:1 C5:.5 E5:.5 G5:1.5 E5:.5 | D5:2 r:2 | r:1 F5:.5 E5:.5 C5:1.5 A4:.5 | B4:3 r:1 | r:1 D5:.5 F5:.5 A5:1.5 F5:.5 | E5:2 C5:2 | r:1 D5:.5 F5:.5 Bb4:2 | D5:1 E5:3', 'E5:3 C5:1 | D5:1 B4:3 | C5:1.5 A4:.5 F4:2 | r:2 G4:1 B4:1 | A4:3 D5:1 | C5:1 A4:3 | r:1 Bb4:1 D5:1 F5:1 | E5:4'];
export const beachChill: Piece = {
  title: 'Ланжерон, шесть вечера', gain: 0.8, colour: 'tape', mix: { rhodes: { gain: 0.9 }, guitar: { gain: 1.15, pan: 0.3 }, synBass: { gain: 0.45, send: 0.1 }, kick: { gain: 0.8, send: 0.1 }, brushtap: { gain: 0.8 }, hat: { gain: 0.35, pan: -0.2 }, crackle: { gain: 0.6, send: 0 }, pad: { gain: 0.35 } }, room: { size: 1.6, t60: 1.4, damp: 2600, wet: 0.22 },
  compose(n, d) { const ch = changes(CHILL_CH, 4), notes: Note[] = [{ b: 0, d: 32, m: 0, v: 0.6, i: 'crackle' }]; for (const h of ch) { voicing(h.c, 62, 4).forEach((m, k) => { notes.push({ b: h.b + k * 0.03, d: 2.3, m, v: 0.5, i: 'rhodes' }); if (d.r() < 0.6) notes.push({ b: h.b + 2.5 + k * 0.02, d: 1.2, m, v: 0.34, i: 'rhodes' }); }); const r = near(h.c.bass, 38); notes.push({ b: h.b, d: 1.4, m: r, v: 0.7, i: 'synBass' }, { b: h.b + 1.75, d: 0.6, m: r + 12, v: 0.4, i: 'synBass' }, { b: h.b + 2.5, d: 1.1, m: near((h.c.root + 7) % 12, 38), v: 0.6, i: 'synBass' }); } if (n > 0) { notes.push(...hits('kick', every(0, 32, 4).flatMap((b) => [b, b + 1.75, b + 2.5]), 0.7), ...hits('brushtap', every(1, 32, 2), 0.85), ...hits('hat', every(0, 32, 0.5).filter(() => d.r() < 0.9), 0.5)); } const s = n % 4; if (s === 1 || s === 2) notes.push(...melody(CHILL_M[s - 1], 'guitar', 0.65)); if (s === 3) notes.push(...improvise(d, ch, 'rhodes', { lo: 67, hi: 86, v: 0.5, dens: 0.6, start: 76 })); return { beats: 32, bpm: 80, swing: 0.58, human: 0.02, notes }; },
};

// station idents: four or five notes and out
const ident = (src: string, ins: string[], bpm: number, ch: string, mix: Piece['mix'], gain: number, colour?: Piece['colour']): Piece => ({ title: 'ident', gain, mix, colour, room: { size: 2, t60: 1.8, damp: 4200, wet: 0.3 }, compose(n) { if (n) return null; const t = ins.flatMap((i, k) => melody(src, i, k ? 0.5 : 0.8, 0, k === 1 ? 12 : 0)), c = changes(ch, 1); const len = Math.max(...t.map((x) => x.b + x.d)); return { beats: len, bpm, notes: [...t, ...c.slice(-1).flatMap((h) => voicing(h.c, 60, 4).map((m) => ({ b: len - 2, d: 2, m, v: 0.45, i: ins[0] })))] }; } });
export const idents: Record<string, Piece> = {
  boulevard: ident('C5:.5 F5:.5 A5:1 G5:.5 E5:2.5', ['piano', 'celesta'], 112, 'Fmaj9', { piano: { gain: 1 }, celesta: { gain: 0.7 } }, 1.35),
  khvylia: ident('A4:.25 C5:.25 E5:.25 A5:.75 G5:.5 B5:2', ['synLead', 'synPluck'], 124, 'Em7', { synLead: { gain: 1.1 }, synPluck: { gain: 0.8 } }, 0.9),
  gambrinus: ident('D5:.5 F5:.5 A5:.5 Bb5:.5 A5:.5 F5:.5 D5:2', ['clarinet'], 176, 'Dm', { clarinet: { gain: 1.3 } }, 0.4, 'gramophone'),
  lanzheron: ident('E5:1 G5:.5 B5:1 A5:2.5', ['rhodes', 'celesta'], 84, 'Fmaj9', { rhodes: { gain: 1.2 }, celesta: { gain: 0.5 } }, 0.7, 'tape'),
  privoz: ident('G4:.5 C5:.5 E5:.5 G5:.5 F5:.5 D5:.5 C5:2', ['accordion', 'trumpetMute'], 150, 'C6', { accordion: { gain: 0.9 }, trumpetMute: { gain: 0.6 } }, 0.8),
};
export const PIECES: Record<string, Piece> = { theme, discovery, accordion: accordionWaltz, klezmer, violin: violinRomance, guitar: beachGuitar, boulevard: boulevardJazz, khvylia: synthPop, gambrinus: foxtrot, lanzheron: beachChill, ...Object.fromEntries(Object.entries(idents).map(([k, v]) => ['ident_' + k, v])) };
/** for tests: every written melody with its bar length and changes */
export const TUNES: [string, string, string, number, string][] = [
  ['themeA', THEME_A, THEME_A_CH, 3, 'piano'], ['themeB', THEME_B, THEME_B_CH, 3, 'accordion'], ['valseA', VALSE_A, VALSE_A_CH, 3, 'accordion'], ['valseB', VALSE_B, VALSE_B_CH, 3, 'accordion'], ['freyA', FREY_A, FREY_A_CH, 4, 'clarinet'], ['freyB', FREY_B, FREY_B_CH, 4, 'clarinet'], ['romance', ROMANCE, ROMANCE_CH, 4, 'violin'], ['beach', BEACH, BEACH_CH, 4, 'whistle'],
  ['blvdA', BLVD_A, BLVD_A_CH, 4, 'trumpetMute'], ['blvdB', BLVD_B, BLVD_B_CH, 4, 'trumpetMute'], ['waveV', WAVE_V, WAVE_V_CH, 4, 'synLead'], ['waveC', WAVE_C, WAVE_C_CH, 4, 'synLead'], ['fox', FOX, FOX_CH, 4, 'brassOpen'], ['chill1', CHILL_M[0], CHILL_CH, 4, 'guitar'], ['chill2', CHILL_M[1], CHILL_CH, 4, 'guitar'],
];
export type { Section };
