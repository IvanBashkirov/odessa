// Things the player does: feet, water, doors, horns, tyres, crunches, interface.
import { curve, D, lerp, midi, Osc, smooth, SVF, TAU } from '../dsp/core';
import { bubble } from './sea';
import type { Recipe, Recipes } from './types';

/** heel + toe; each surface is a small set of numbers */
function step(d: D, s: { heel: number; hz: number; body?: number; bodyHz?: number; grit?: number; gritHz?: number; len?: number; q?: number }) {
  const { heel, hz, body = 0, bodyHz = 200, grit = 0, gritHz = 4000, len = 0.05, q = 0.8 } = s, x = d.buf(0.34), toe = d.r(0.07, 0.1);
  for (const [at, a] of [[0.004, 1], [toe, 0.55]] as const) {
    d.add(x, d.noise(len, curve([[0, 0], [0.002, 1], [len * 0.4, 0.3], [len, 0]]), { bp: hz * d.r(0.9, 1.12), q }), at, heel * a * 2);
    if (body) d.add(x, d.modal(0.16, [[bodyHz * d.r(0.95, 1.05), 1, 0.06], [bodyHz * 2.4, 0.4, 0.035]], 0), at, body * a);
    if (grit) for (let i = 0; i < 16; i++) d.add(x, d.noise(0.008, curve([[0, 1], [0.008, 0]]), { bp: gritHz * d.r(0.6, 1.6), q: 1.4, pink: false }), at + Math.pow(d.r(), 1.4) * 0.13, grit * a * d.r(0.1, 1));
  }
  return d.fade(x);
}
const stepR = (level: number, s: Parameters<typeof step>[1]): Recipe => ({ level, variants: 7, ref: 2, range: 32, make: (d) => step(d, s) });
const water = (d: D, big: number) => { const T = 0.5 + big * 1.3, x = d.noise(T, curve([[0, 0], [0.015, 1], [0.1 + 0.15 * big, 0.5], [T, 0]]), { lp: curve([[0, 4200], [T, 900]]), hp: lerp(500, 140, big) }); d.gain(x, 1.4); for (let i = 0; i < 16 + big * 50; i++) d.add(x, bubble(d, d.r(300, 2600) / (1 + big * 0.5), d.r(0.02, 0.07)), Math.pow(d.r(), 1.3) * (T - 0.1), d.r(0.05, 0.35)); return d.fade(x); };

function hornTone(d: D, f: number[], L: number, w: number, formant: number, wob = 0) { const os = f.map(() => new Osc(d.sr, d.r())), b = new SVF(d.sr, formant, 1.2), c = new SVF(d.sr, formant * 2.1, 1.6); return d.gen(L, (t) => { const e = Math.min(1, t * 120) * smooth((L - t) * 28); let x = 0; f.forEach((h, i) => { x += os[i].pulse(h * (1 - 0.03 * Math.exp(-t * 40) + wob * Math.sin(TAU * 7 * t)), w); }); b.tick(x); c.tick(x); return (b.bp + 0.6 * c.bp + 0.15 * x) * e; }); }
/** folded steel: dull panel boom + latch */
function carDoor(d: D, f: number, tin: number, open: boolean) { const x = d.buf(0.7); if (open) { d.add(x, d.modal(0.1, [[1900, 1, 0.03], [3100, 0.6, 0.02]], 0.6, 3000), 0.01, 0.7); d.add(x, d.noise(0.3, curve([[0, 0], [0.12, 1], [0.3, 0]]), { bp: 900, q: 4 }), 0.05, 0.25); } else { d.add(x, d.modal(0.4, [[f, 1, 0.13], [f * 2.1, 0.6, 0.09], [f * 3.7, 0.4 * tin, 0.12], [f * 6.3, 0.35 * tin, 0.1]], 0.9, 900), 0.01); d.add(x, d.modal(0.12, [[1500, 1, 0.05], [2700, 0.6, 0.04]], 0.5, 2600), 0.03, 0.3); } return d.fade(x); }
/** Gong of a Tatra T3: a clapper on a steel cup, struck by a solenoid about eleven times a second. */
export const gong = (d: D, f: number) => d.modal(1.3, [[f, 1, 1.1], [f * 1.006, 0.5, 1], [f * 2.41, 0.7, 0.55], [f * 4.05, 0.45, 0.3], [f * 5.9, 0.28, 0.18], [f * 0.52, 0.18, 0.3]], 0.35, 6500);
const tyre = (d: D, T: number, joints: number, hit: number, hiss: number, lp: number) => { const x = d.loop(d.noise(T + 0.5, () => hiss, { lp, hp: 90 }), 0.5); const n = Math.round(T * joints); for (let i = 0; i < n; i++) d.addWrap(x, d.modal(0.06, [[d.r(75, 105), 1, 0.04], [d.r(180, 260), 0.7, 0.025], [d.r(500, 900), 0.2, 0.012]], 0.35, 900), (i + d.r(-0.18, 0.18)) / joints, hit * d.r(0.55, 1)); return x; };
const tap = (d: D, f: number, L: number, soft: number) => d.modal(L, [[f, 1, L * 0.7], [f * 2.76, 0.35, L * 0.4], [f * 5.4, 0.15, L * 0.2]], soft, 4500, 0.001); // enamel sign tapped with a fingernail

export const events: Recipes = {
  step_asphalt: stepR(-29, { heel: 1, hz: 1300, body: 0.35, bodyHz: 170, grit: 0.12, gritHz: 4200 }),
  step_sett: stepR(-28, { heel: 1, hz: 1900, body: 0.5, bodyHz: 260, grit: 0.06, gritHz: 5000, len: 0.035 }),
  step_tiles: stepR(-29, { heel: 1, hz: 2400, body: 0.4, bodyHz: 420, len: 0.03, q: 1.1 }),
  step_stone: stepR(-28, { heel: 1, hz: 1700, body: 0.55, bodyHz: 230, grit: 0.08, len: 0.035 }),
  step_sand: stepR(-32, { heel: 0.5, hz: 700, grit: 0.35, gritHz: 3200, len: 0.13, q: 0.5 }),
  step_dirt: stepR(-29, { heel: 0.9, hz: 520, body: 0.4, bodyHz: 105, grit: 0.25, gritHz: 2600, len: 0.07 }),
  step_gravel: stepR(-33, { heel: 0.5, hz: 1500, grit: 0.9, gritHz: 3600, len: 0.08 }),
  step_grass: stepR(-32, { heel: 0.7, hz: 900, grit: 0.3, gritHz: 5200, len: 0.11, q: 0.5 }),
  step_wood: stepR(-27, { heel: 0.6, hz: 900, body: 1.4, bodyHz: 135, len: 0.04 }),
  step_metal: { level: -28, variants: 6, ref: 2.5, range: 45, make: (d) => { const x = step(d, { heel: 1, hz: 2200 }); d.add(x, d.modal(0.3, [[310, 1, 0.2], [740, 0.6, 0.15], [1630, 0.3, 0.1]], 0), 0.004, 0.35); return d.fade(x); } },
  step_water: { level: -31, variants: 7, ref: 2.5, range: 40, make: (d) => water(d, 0.08) },
  jump: { level: -30, variants: 3, ref: 2, range: 25, make: (d) => d.noise(0.22, curve([[0, 0], [0.05, 1], [0.22, 0]]), { bp: 1500, q: 0.7 }) },
  land: { level: -28, variants: 4, ref: 2.5, range: 45, make: (d) => { const x = d.buf(0.4); d.add(x, d.modal(0.25, [[82, 1, 0.1], [165, 0.5, 0.06]], 0.8, 700), 0.004); d.add(x, step(d, { heel: 1, hz: 1100, grit: 0.4 }), 0.012, 0.6); return d.fade(x); } },
  splash: { level: -19, variants: 4, ref: 6, range: 130, make: (d) => water(d, 1) },
  stroke: { level: -28, variants: 6, ref: 3, range: 50, make: (d) => { const x = d.buf(1.2); d.add(x, water(d, 0.25), 0.02); d.add(x, d.noise(0.8, curve([[0, 0], [0.25, 1], [0.8, 0]]), { lp: 900, hp: 150 }), 0.12, 0.9); return d.fade(x, 0.01, 0.2); } },

  // vehicles
  door_car_open: { level: -29, variants: 2, ref: 3, range: 50, make: (d) => carDoor(d, 95, 1, true) },
  door_car: { level: -23, variants: 3, ref: 3.5, range: 80, make: (d, v) => carDoor(d, v ? 82 : 118, v ? 0.25 : 1.1, false) }, // variant 0 = tinny Zhiguli
  door_marsh: { level: -21, variants: 2, ref: 5, range: 130, make: (d) => { const x = d.buf(1.8); d.add(x, d.noise(0.75, (t) => (0.7 + 0.3 * Math.sin(TAU * 31 * t)) * curve([[0, 0], [0.08, 1], [0.7, 0.8], [0.75, 0]])(t), { bp: 640, q: 1 }), 0.02, 0.6); d.add(x, carDoor(d, 74, 1.3, false), 0.78, 1.5); return d.fade(x); } }, // sliding door flung home: "не хлопайте дверью!"
  starter: { level: -25, variants: 2, ref: 4, range: 60, make: (d) => { const T = 0.85, a = new Osc(d.sr), x = d.gen(T, (t) => a.saw(150 + 25 * Math.sin(TAU * 8.5 * t)) * (0.6 + 0.4 * Math.sin(TAU * 8.5 * t)) * smooth(t * 30) * smooth((T - t) * 14)); d.filt(x, 'bp', 700, 0.7); return x; } },
  gear: { level: -36, variants: 3, ref: 2, range: 12, make: (d) => d.modal(0.14, [[240, 1, 0.05], [980, 0.5, 0.03]], 0.7, 1800) },
  horn_zhiguli: { level: -20, variants: 1, ref: 8, range: 420, make: (d) => hornTone(d, [430], 0.42, 0.25, 1500) },
  horn_modern: { level: -20, variants: 1, ref: 8, range: 480, make: (d) => hornTone(d, [415, 522], 0.5, 0.3, 1700) },
  horn_truck: { level: -18, variants: 1, ref: 12, range: 900, make: (d) => hornTone(d, [174, 220, 261], 0.8, 0.25, 850) },
  horn_marshrutka: { level: -20, variants: 1, ref: 9, range: 500, make: (d) => { const x = d.buf(0.75), h = hornTone(d, [349, 440], 0.16, 0.3, 1500); d.add(x, h, 0.01); d.add(x, hornTone(d, [349, 440], 0.34, 0.3, 1500), 0.24); return d.fade(x); } },
  horn_moto: { level: -23, variants: 1, ref: 6, range: 250, make: (d) => hornTone(d, [505], 0.35, 0.15, 2300, 0.01) },
  impact: { level: -15, variants: 5, ref: 7, range: 260, make: (d) => { const x = d.buf(1.4); d.add(x, d.modal(0.5, [[70, 1, 0.16], [142, 0.7, 0.12], [305, 0.5, 0.1]], 1.4, 1500), 0.004, 1.2); d.add(x, d.noise(0.35, curve([[0, 1], [0.1, 0.35], [0.35, 0]]), { lp: 5200, hp: 250 }), 0.004, 1.2); for (let i = 0; i < 12; i++) d.add(x, d.modal(0.2, [[d.r(1500, 6000), 1, 0.08]], 0.2, 5000), 0.05 + Math.pow(d.r(), 1.6) * 0.9, d.r(0.04, 0.22)); return d.fade(x); } },
  bump: { level: -24, variants: 4, ref: 4, range: 70, make: (d) => d.modal(0.3, [[62, 1, 0.12], [131, 0.6, 0.08], [420, 0.25, 0.05]], 0.8, 700) },
  skid_loop: { level: -20, loop: true, ref: 7, range: 220, make: (d) => { const T = 3.5, w = d.drift(14), v = d.drift(5), o = [new Osc(d.sr), new Osc(d.sr), new Osc(d.sr)], x = d.gen(T, (t) => { const f = 820 * (1 + 0.03 * w(t) + 0.05 * v(t)); return (o[0].saw(f) * 0.6 + o[1].sin(f * 1.33) * 0.45 + o[2].sin(f * 2.07) * 0.3) * (0.7 + 0.3 * w(t + 9)); }); d.filt(x, 'lp', 3200); d.add(x, d.noise(T, () => 0.6, { bp: 1500, q: 0.8 })); return d.loop(x, 0.5); } },
  // recorded "at" 10 m/s; playback rate follows speed
  tyre_asphalt: { level: -27, loop: true, sr: 22050, ref: 5, range: 110, make: (d) => tyre(d, 4, 2, 0.05, 1, 1500) },
  tyre_sett: { level: -22, loop: true, sr: 22050, ref: 6, range: 170, make: (d) => tyre(d, 4, 62, 1, 0.35, 900) }, // 16 cm granite setts at 10 m/s: the drumming of брусчатка
  tyre_gravel: { level: -28, loop: true, sr: 32000, ref: 5, range: 100, make: (d) => { const x = d.loop(d.noise(4.5, () => 0.5, { lp: 2600, hp: 120 }), 0.5); for (let i = 0; i < 420; i++) d.addWrap(x, d.noise(0.01, curve([[0, 1], [0.01, 0]]), { bp: d.r(1500, 5500), q: 1.2, pink: false }), d.r(0, 4), d.r(0.1, 1)); return x; } },

  // trams & trolleybuses
  tram_bell: { level: -16, variants: 4, ref: 11, range: 520, make: (d, v) => { const x = d.buf(2.2), n = [3, 6, 9, 2][v], f = 1046 * d.r(0.985, 1.015); for (let i = 0; i < n; i++) d.add(x, gong(d, f), 0.01 + i * (v === 3 ? 0.3 : 0.092) * d.r(0.95, 1.05), d.r(0.8, 1)); return d.fade(x, 0.001, 0.3); } },
  tram_doors: { level: -25, variants: 2, ref: 5, range: 70, make: (d) => { const x = d.buf(1.9), a = new Osc(d.sr); d.add(x, d.gen(1.2, (t) => a.saw(118 + 40 * smooth(t * 4)) * smooth(t * 20) * smooth((1.2 - t) * 10)), 0.02, 0.25); d.filt(x, 'lp', 1300); for (let i = 0; i < 7; i++) d.add(x, d.modal(0.12, [[d.r(300, 700), 1, 0.05], [d.r(1200, 2000), 0.4, 0.03]], 0.7, 1800), 0.12 + i * 0.15, d.r(0.2, 0.45)); d.add(x, carDoor(d, 105, 0.8, false), 1.25, 0.9); return d.fade(x); } },
  bus_doors: { level: -27, variants: 2, ref: 5, range: 70, make: (d) => { const x = d.buf(1.4); d.add(x, d.noise(0.5, curve([[0, 0], [0.02, 1], [0.5, 0]]), { hp: 1800, pink: false }), 0.01, 0.8); d.add(x, carDoor(d, 90, 0.5, false), 0.7, 1); d.add(x, d.noise(0.25, curve([[0, 0], [0.01, 1], [0.25, 0]]), { hp: 2500, pink: false }), 0.9, 0.5); return d.filt(d.fade(x), 'lp', 4200, 0.6); } },
  trolley_arc: { level: -29, variants: 4, ref: 5, range: 70, make: (d) => { const L = d.r(0.12, 0.4), k = d.drift(60); return d.filt(d.noise(L, (t) => (k(t) > 0.1 ? 1 : 0.1) * smooth((L - t) * 20), { bp: 3600, q: 0.8, pink: false }), 'lp', 6000, 0.6); } },
  hoof: { level: -27, variants: 5, ref: 5, range: 110, make: (d) => { const x = d.buf(0.3); d.add(x, d.modal(0.2, [[d.r(620, 780), 1, 0.05], [d.r(1350, 1600), 0.7, 0.035], [2900, 0.3, 0.02]], 0.7, 2600), 0.004); d.add(x, d.modal(0.12, [[190, 1, 0.05]], 0.2, 700), 0.004, 0.6); return d.fade(x); } },
  bicycle_bell: { level: -28, variants: 2, ref: 4, range: 70, make: (d) => { const x = d.buf(1.2); for (let i = 0; i < 7; i++) d.add(x, d.modal(0.8, [[2350, 1, 0.7], [2374, 0.6, 0.6], [5900, 0.4, 0.25]], 0.2, 7000), 0.01 + i * 0.045 + (i > 3 ? 0.1 : 0), d.r(0.6, 1)); return d.fade(x); } },

  // interface — always soft
  ui_click: { level: -35, variants: 3, make: (d) => tap(d, 1150 * d.r(0.98, 1.02), 0.13, 0.4) },
  ui_hover: { level: -45, variants: 2, make: (d) => tap(d, 1700, 0.05, 0.3) },
  ui_open: { level: -36, variants: 1, make: (d) => { const x = d.buf(0.4); d.add(x, tap(d, 880, 0.2, 0.3)); d.add(x, tap(d, 1320, 0.24, 0.2), 0.07); return x; } },
  ui_close: { level: -37, variants: 1, make: (d) => { const x = d.buf(0.4); d.add(x, tap(d, 1320, 0.16, 0.3)); d.add(x, tap(d, 880, 0.24, 0.2), 0.07); return x; } },
  ui_banner: { level: -33, variants: 2, make: (d) => { const T = 1.5, x = d.noise(T, curve([[0, 0], [0.5, 1], [T, 0]]), { bp: curve([[0, 350], [0.55, 1900], [T, 600]]), q: 0.9 }); [74, 81].forEach((m, i) => d.add(x, tap(d, midi(m), 0.9, 0), 0.42 + i * 0.13, 0.18)); return d.fade(x); } },
  shutter: { level: -29, variants: 2, make: (d) => { const x = d.buf(0.34); for (const [t, g] of [[0.005, 0.8], [0.03, 0.5], [0.13, 1]] as const) d.add(x, d.modal(0.06, [[1450, 1, 0.02], [3300, 0.8, 0.016], [620, 0.6, 0.03]], 1, 4200), t, g); d.add(x, d.noise(0.09, curve([[0, 0], [0.02, 1], [0.09, 0]]), { hp: 3000 }), 0.04, 0.5); return d.fade(x); } }, // Zenit-E
  dial: { level: -36, variants: 2, make: (d) => { const T = 0.34, o = new Osc(d.sr), w = d.drift(24); const x = d.gen(T, (t) => (o.sin(900 + 2200 * t / T + 500 * w(t)) * 0.4 + d.white() * 0.5) * smooth(t * 60) * smooth((T - t) * 12)); d.filt(x, 'bp', 1800, 0.6); d.add(x, tap(d, 700, 0.06, 0.8), 0, 1.4); return x; } }, // between stations
  coins: { level: -31, variants: 3, ref: 2, range: 15, make: (d) => { const x = d.buf(0.8); for (let i = 0; i < 4; i++) d.add(x, d.modal(0.3, [[d.r(3400, 5600), 1, 0.15], [d.r(6600, 7900), 0.35, 0.1]], 0.2, 8000), 0.01 + i * d.r(0.05, 0.12), d.r(0.4, 1)); return d.fade(x); } },
};
