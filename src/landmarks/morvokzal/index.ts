// Одеський морський вокзал: upper deck of the New Mole, plaza with the Golden Child, the terminal building.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { LandmarkModule } from '@/systems/landmarks/api';
import { rngFor } from '@/shared/rng';
import { ccw, MB } from '../port_lib/mesh';
import { bake, disposeGroup, instanced, registerLamps, type Inst } from '../port_lib/mats';
import { winColor, windows } from '../port_lib/models';
import { ARC, bench, curtain, DECK, DECK_RING, flagpole, flight, flowerBowl, globeLamp, letters, MoleKit, QUAY, textWidth } from '../port_lib/mole';
import { BACK, HALL, PASS, SOFF, undercroft, WELLS, wellRing } from '../port_lib/under';
import { terminalLife } from '../port_lib/life';
import { goldenChild } from './sculpture';

const WHITE = 0xeceae2, STONE = 0xc9bfa9;
/** balustrades of the deck: every edge with a drop, open only at the viaduct, the two ramps and the tip stairs */
const EDGE: number[][] = [[-197.6, 29.2, -199, 27.2, -196, 28.2, -187, 37.2, 174.8, 37.2, 174.8, 33.6], [174.8, -33.6, 174.8, -37.2, -190, -37.2, -201, -40.6, -209.9, -38.2, -208.6, -39.9], [-222.7, -34.8, -214.2, -37.1], [-222.6, -7, -213, 9.6, -204, 24.8, -203, 25.2]];
export const PAVED = [...ARC.slice().reduce<number[]>((a, _, i, s) => (i % 2 ? a : [...a, s[i], s[i + 1]]), []), -187, 37.5, 175, 37.5, 175, -37.5, -190, -37.5];

function deck(m: MB, low: boolean, kit?: MoleKit, inner?: MB) {
  // retaining facade of the deck: ashlar piers, dark undercroft doors and windows, white band, cornice
  const r = rngFor('deck'), face = (ax: number, az: number, bx: number, bz: number, bay: number, arcade = false) => {
    const Ln = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(Ln / bay)); m.push(ax, 0, az, Math.atan2(-(bz - az), bx - ax));
    // which bays are open: the whole landward side, a gate each side of the hall, the passage through the mole
    const wx = (t: number) => ax + (bx - ax) * t / Ln, long = Ln > 200, open = (i: number) => { if (arcade) return true; if (!long) return false; const c = wx((i + 0.5) * Ln / n); return Math.abs(c + 134.5) < 3 || (c > PASS[0] && c < PASS[1]); };
    for (let i = 0, a = 0; i <= n; i++) if (i === n || open(i)) { const x0 = a * Ln / n, x1 = i * Ln / n; if (i > a) { m.mat('concrete', 0xd8d0bf).quad([x0, QUAY - 1.5, 0], [x1, QUAY - 1.5, 0], [x1, DECK, 0], [x0, DECK, 0], 0.72, 1); m.mat('plaster', 0xe2dccd).quad([x1, QUAY - 0.5, -0.28], [x0, QUAY - 0.5, -0.28], [x0, SOFF, -0.28], [x1, SOFF, -0.28], 0.62, 0.72); } a = i + 1; if (i < n) { m.mat('concrete', 0xd8d0bf).quad([i * Ln / n, SOFF - 0.4, 0], [(i + 1) * Ln / n, SOFF - 0.4, 0], [(i + 1) * Ln / n, DECK, 0], [i * Ln / n, DECK, 0]); m.mat('plaster', 0xe0dbcf, 0.75).box((i + 0.5) * Ln / n, SOFF - 0.45, -0.16, Ln / n, 0.5, 0.3, { bottom: true, top: false }); } }
    m.mat('paint', WHITE).box(Ln / 2, DECK - 1.15, 0.18, Ln + 0.3, 1.15, 0.5, { bottom: true }); m.box(Ln / 2, DECK - 0.12, 0.34, Ln + 0.6, 0.16, 0.9, { bottom: true });
    for (let i = 0; i < n; i++) { const x = (i + 0.5) * Ln / n, w = Ln / n, gate = open(i) || (i > 0 && open(i - 1)); m.mat('matte', STONE).box(i * w, QUAY - 1, gate ? 0.03 : 0.22, 0.75, DECK - QUAY - 0.1, gate ? 0.88 : 0.5, { ao: 0.7 }); if (gate && kit) { const [c, s] = [(bx - ax) / Ln, (bz - az) / Ln]; kit.circle(ax + c * i * w, az + s * i * w, 0.46, QUAY - 0.5, SOFF, 'pole'); }
      if (open(i)) continue;
      const k = r(); if (k < 0.62) { m.mat('win', ...winColor(r, 0.28)); m.box(x, QUAY + 1.1, 0.03, w - 1.7, 2.9, 0.08); if (!low) { m.mat('paint', 0x8b9296); for (let q = 0; q <= 3; q++) m.box(x - (w - 1.7) / 2 + q * (w - 1.7) / 3, QUAY + 1.1, 0.08, 0.08, 2.9, 0.08); m.box(x, QUAY + 2.6, 0.08, w - 1.7, 0.07, 0.08); } }
      else { m.mat('corr', k < 0.8 ? 0x4f6d84 : 0x6d7a72).box(x, QUAY - 0.4, 0.04, w - 1.9, 4.2, 0.1); } }
    m.pop(); };
  face(-187, 37.5, 175, 37.5, 6); face(175, -37.5, -190, -37.5, 6); face(175, 33.5, 175, 10.4, 6); face(175, -10.4, 175, -33.5, 6); face(175, 10.4, 175, -10.4, 7); face(-190, -37.5, -201, -41, 6, true); face(-201, -41, -223, -35, 6, true); face(-223, -35, -223, -7, 7, true); face(-223, -7, -213, 10, 6, true); face(-213, 10, -204, 25, 6, true); face(-204, 25, -196, 28.5, 6, true); face(-196, 28.5, -187, 37.5, 6, true); undercroft(m, low, kit, inner);
  // paving with darker bands, turning circle in asphalt with a lawn
  m.mat('paving', 0xcfc7b8).poly(PAVED, DECK, false, WELLS.map(wellRing));
  if (!low) { m.mat('granite', 0x8f8a84); for (let x = -176; x < 174; x += 12.2) for (const [z0, z1] of x > WELLS[0][0] - 0.3 && x < WELLS[0][2] + 0.3 ? [[-31.2, -21.5], [20.5, 32.1]] : [[-37, -21.5], [20.5, 37]]) m.box(x, DECK - 0.1, (z0 + z1) / 2, 0.5, 0.115, z1 - z0); for (let x = -170; x < -116; x += 9) for (const s of [-1, 1]) m.box(x, DECK - 0.1, s * 17, 0.5, 0.115, 10); }
  m.mat('tar', 0x8d8d90).poly(DECK_RING, DECK - 0.06, false, WELLS.map(wellRing));
  const lawn = [-218.5, -25, -213, -15, -208, -4, -204.5, 5, -199, 10, -194.5, 9, -191, 3, -190.2, -4, -192, -12, -195, -18, -200, -21.5, -208, -23]; m.mat('matte', 0xbdb6a6).prism(lawn, DECK - 0.1, DECK + 0.14, { top: false }); m.mat('grass', 0xffffff).poly(lawn, DECK + 0.12);
  if (!low) { const g = rngFor('bed'); for (let k = 0; k < 240; k++) { const a = g() * 6.28, q = 2 + g() * 3.4; m.mat('matte', [0xc8385a, 0xe9c24c, 0xf0ece4, 0xb8322a][Math.floor(q) % 4]).box(-202 + Math.cos(a) * q, DECK + 0.12, -8 + Math.sin(a) * q, 0.22, 0.3, 0.22); } }
  // kerb between road and plaza + bollards come as furniture
  m.mat('matte', 0xb7b0a2); for (let i = 2; i < ARC.length; i += 2) m.beam([ARC[i - 2], DECK, ARC[i - 1]], [ARC[i], DECK, ARC[i + 1]], 0.3, 0.12);
  // stairs down to the tip of the mole
  for (const [a, b] of [[-33.5, -10.4], [10.4, 33.5]]) { flight(m, 186, QUAY, 175, DECK, a, b, 0xcfc8ba, 'concrete'); m.mat('matte', STONE); for (const z of [a, b]) { m.push(0, 0, 0); m.quad([175, QUAY, z + 0.25], [186.4, QUAY, z + 0.25], [186.4, QUAY + 0.5, z + 0.25], [175, DECK + 0.5, z + 0.25]); m.quad([186.4, QUAY, z - 0.25], [175, QUAY, z - 0.25], [175, DECK + 0.5, z - 0.25], [186.4, QUAY + 0.5, z - 0.25]); m.quad([175, DECK + 0.5, z + 0.25], [186.4, QUAY + 0.5, z + 0.25], [186.4, QUAY + 0.5, z - 0.25], [175, DECK + 0.5, z - 0.25]); m.box(186.6, QUAY, z, 0.8, 1.1, 0.8); m.pop(); } }
  // balustrade
  m.mat('paint', 0xe6e6e0); const st = low ? 9 : 1.8, rl = low ? 2 : 4; for (const p of [...EDGE, [174.8, 10.2, 174.8, 7.6], [174.8, -8.4, 174.8, -10.2]]) { m.railing(p, DECK, 1.1, st, rl, 0.06); for (let i = 2; i < p.length; i += 2) m.beam([p[i - 2], DECK + 0.07, p[i - 1]], [p[i], DECK + 0.07, p[i + 1]], 0.34, 0.3); }
}

/** quay-level concrete under and around the deck; the coast layer paves the outer 11 m */
function quay(m: MB) { m.mat('concrete', 0xb9b3a8).poly([-196, -53, 196, -53, 196, 56, -178, 56, -196, 34], QUAY + 0.02); }

function plaza(m: MB, low: boolean) {
  // concentric granite rings round the Golden Child
  const cx = -154.2, cz = -0.9; m.mat('granite', 0xa89c94).cyl(cx, DECK - 0.1, cz, 10.4, 10.3, 0.13, low ? 20 : 48); m.color(0x7d6f6a).cyl(cx, DECK, cz, 7.2, 7.1, 0.06, low ? 20 : 48); m.color(0xb4aaa2).cyl(cx, DECK, cz, 5.2, 5.1, 0.32, low ? 16 : 40); m.cyl(cx, DECK + 0.32, cz, 4.4, 4.3, 0.17, low ? 16 : 40);
  // two fan-shaped glass pavilions behind it, stair pavilions with long canopies on both flanks
  const r = rngFor('pav'), pav = (ring0: number[], h: number) => { const ring = ccw(ring0); m.mat('matte', STONE).prism(ring, DECK, DECK + 0.45, { top: false }); for (let i = 0; i < ring.length; i += 2) { const j = (i + 2) % ring.length; curtain(m, ring[j], ring[j + 1], ring[i], ring[i + 1], DECK + 0.45, DECK + h, { bay: 1.4, rows: 2, low, lit: () => winColor(r, 0.55, 0.7) }); } const o = ring.map((v, i) => { const c = i % 2 ? ring.filter((_, k) => k % 2).reduce((a, b) => a + b) / (ring.length / 2) : ring.filter((_, k) => k % 2 === 0).reduce((a, b) => a + b) / (ring.length / 2); return c + (v - c) * 1.16; }); m.mat('paint', WHITE).prism(o, DECK + h, DECK + h + 0.45, { bottom: true }); m.color(0x2d5f86).prism(o.map((v) => v), DECK + h + 0.12, DECK + h + 0.28, { top: false }); };
  pav([-145.1, -9.1, -142.1, -7.9, -136.3, -13.6, -138.1, -15.2, -140.3, -16.4, -142.6, -17.1, -145, -17.3], 3.4); pav([-142.6, 8.6, -145.6, 10, -145.3, 18.1, -142.9, 17.8, -140.6, 17.1, -138.5, 15.9, -136.7, 14.3], 3.4);
  for (const [z0, z1] of [[-36.1, -30.5], [31.4, 36.9]]) { pav([-160.5, z0, -153.5, z0, -153.5, z1, -160.5, z1], 3.5); m.mat('paint', WHITE).box(-166.8, DECK + 3.1, (z0 + z1) / 2, 12.6, 0.3, z1 - z0 + 0.6, { bottom: true }); for (const x of [-172.4, -167.6, -163]) for (const z of [z0 + 0.2, z1 - 0.2]) m.cyl(x, DECK, z, 0.11, 0.11, 3.1, 8); m.mat('glass', 0x000000).box(-166.5, DECK + 0.1, z0 < 0 ? z0 : z1, 11.4, 1.3, 0.05); }
  // «Я ♥ ОДЕСУ» facing the arriving visitor
  m.push(-179.8, DECK, -18, -Math.PI / 2 - 0.32); m.mat('matte', 0xd9d2c4).box(0, 0, 0, 10.4, 0.35, 1.1); m.push(0, 0.5, 0); m.push(-4.4, 0, 0); letters(m, 'Я', 1.5, 0.3, 0.35, 'paint', 0x2a5f9a); m.pop();
  m.mat('paint', 0xc8322c); m.push(-2.75, 0.75, 0); for (const s of [-1, 1]) { m.push(s * 0.34, 0.28, 0, 0, Math.PI / 2); m.cyl(0, -0.18, 0, 0.44, 0.44, 0.36, 14, { bottom: true }); m.pop(); } m.quad([-0.7, 0.04, 0.18], [0, -0.75, 0.18], [0.7, 0.04, 0.18], [0, 0.4, 0.18]); m.quad([0.7, 0.04, -0.18], [0, -0.75, -0.18], [-0.7, 0.04, -0.18], [0, 0.4, -0.18]); m.quad([0, -0.75, 0.18], [0, -0.75, -0.18], [0.7, 0.04, -0.18], [0.7, 0.04, 0.18]); m.quad([0, -0.75, -0.18], [0, -0.75, 0.18], [-0.7, 0.04, 0.18], [-0.7, 0.04, -0.18]); m.pop();
  m.push(1.75, 0, 0); letters(m, 'ОДЕСУ', 1.5, 0.3, 0.35, 'paint', 0x2a5f9a); m.pop(); m.pop(); m.pop();
}

export const T = { x0: -111.8, x1: 3.6, z0: -19.9, z1: 18.6, y1: 14.5, hx0: -99, hx1: -16.4, hz0: -13.4, hz1: 11.8, y2: 22.6 };
function terminal(m: MB, low: boolean) {
  const r = rngFor('terminal'), lit = (p: number, k = 0.75) => () => winColor(r, p, k), { x0, x1, z0, z1, y1, hx0, hx1, hz0, hz1, y2 } = T, in1 = 2.6;
  // ── concourse: glass box recessed behind white fins, thick slab-edge like a ship's deck
  m.mat('matte', 0xb9b0a0).prism([x0 + in1, z0 + in1, x1 - in1, z0 + in1, x1 - in1, z1 - in1, x0 + in1, z1 - in1], DECK, DECK + 0.5, { top: false });
  const g = (a: number, b: number, c: number, d: number, y0: number, yy: number, bay: number, rows: number, p: number, k = 0.75) => curtain(m, a, b, c, d, y0, yy, { bay, rows, lit: lit(p, k), low });
  const a0 = x0 + in1, a1 = x1 - in1, b0 = z0 + in1, b1 = z1 - in1, gy = y1 - 1.2;
  g(a0, b1, a1, b1, DECK + 0.5, gy, 1.9, 3, 0.85); g(a1, b0, a0, b0, DECK + 0.5, gy, 1.9, 3, 0.85); g(a1, b1, a1, b0, DECK + 0.5, gy, 1.9, 3, 0.8); g(a0, b0, a0, b1, DECK + 0.5, gy, 1.9, 3, 0.95, 0.95);
  // slab (observation deck) with blue line, soffit lights
  m.mat('paint', WHITE).prism([x0, z0, x1, z0, x1, z1, x0, z1], gy, y1, { bottom: true, top: false }); m.color(0x2d5f86).prism([x0 - 0.05, z0 - 0.05, x1 + 0.05, z0 - 0.05, x1 + 0.05, z1 + 0.05, x0 - 0.05, z1 + 0.05], gy + 0.42, gy + 0.68, { top: false, bottom: true });
  m.mat('paving', 0xc9c2b4).poly([x0, z0, x1, z0, x1, z1, x0, z1], y1);
  for (let x = x0 + 0.6, i = 0; x <= x1; x += 7.13, i++) for (const z of [z0 + 0.5, z1 - 0.5]) { m.mat('paint', WHITE).box(x, DECK, z, 0.42, gy - DECK, 0.9, { ao: 0.82 }); if (!low) { m.mat('glow', 0xffe0b8, 0.6).box(x + 3.5, gy - 0.05, z + (z < 0 ? 1 : -1), 1.2, 0.06, 0.18, { bottom: true, top: false }); } }
  for (const z of [-14, -8.5, 7, 13]) for (const x of [x0 + 0.5, x1 - 0.5]) m.mat('paint', WHITE).box(x, DECK, z, 0.9, gy - DECK, 0.42, { ao: 0.82 });
  // main doors
  m.mat('paint', 0x2d5f86).box(a0 - 1.1, DECK + 3.1, -10.6, 2.2, 0.35, 5, { bottom: true }); m.box(a0 - 1.1, DECK + 3.1, 9.3, 2.2, 0.35, 5, { bottom: true });
  // ── grand stair from the plaza to the observation deck
  flight(m, -124.6, DECK, x0, y1, -6.4, 5.2, 0xd6cfc1, 'concrete'); m.mat('paint', WHITE); for (const z of [-6.6, 5.4]) { m.beam([-124.6, DECK + 0.1, z], [x0, y1 + 0.1, z], 0.35, 0.7); m.mat('metal', 0xd4d8da).railing([-124.6, z, x0, z], (x) => DECK + (x + 124.6) / (x0 + 124.6) * (y1 - DECK) + 0.3, 1, low ? 6 : 1.6, 3, 0.05); m.mat('paint', WHITE); }
  // ── upper hall: 7 m of glass under a floating roof
  m.mat('matte', 0xb9b0a0).prism([hx0, hz0, hx1, hz0, hx1, hz1, hx0, hz1], y1, y1 + 0.4, { top: false });
  g(hx0, hz1, hx1, hz1, y1 + 0.4, y2 - 1.1, 1.9, 4, 0.6, 0.6); g(hx1, hz0, hx0, hz0, y1 + 0.4, y2 - 1.1, 1.9, 4, 0.6, 0.6); g(hx1, hz1, hx1, hz0, y1 + 0.4, y2 - 1.1, 1.9, 4, 0.5, 0.6); g(hx0, hz0, hx0, hz1, y1 + 0.4, y2 - 1.1, 1.9, 4, 0.9, 0.8);
  const R = [hx0 - 5.5, hz0 - 2.4, hx1 + 2.4, hz0 - 2.4, hx1 + 2.4, hz1 + 2.4, hx0 - 5.5, hz1 + 2.4]; m.mat('paint', WHITE).prism(R, y2 - 1.1, y2, { bottom: true, top: false }); m.color(0x2d5f86).prism(R.map((v, i) => v + (i % 2 ? Math.sign(v + 0.8) : v < -50 ? -1 : 1) * 0.05), y2 - 0.42, y2 - 0.24, { top: false, bottom: true }); m.mat('tar', 0xb9b9b6).poly(R, y2);
  m.mat('paint', WHITE); for (const z of [hz0 - 1.4, -5, 3.4, hz1 + 1.4]) m.cyl(hx0 - 4.6, y1, z, 0.3, 0.3, y2 - 1.1 - y1, low ? 8 : 14, { top: false }); for (let x = hx0 + 6; x < hx1; x += 12) for (const z of [hz0 - 1.5, hz1 + 1.5]) m.cyl(x, y1, z, 0.16, 0.16, y2 - 1.1 - y1, 8, { top: false });
  // rooftop: plant rooms, ventilation cowls like a liner's, bridge-like glazed lookout, mast
  m.mat('paint', 0xe2e1d9).box(-38, y2, -1, 17, 2.6, 9, { ao: 0.8 }); m.box(-72, y2, -1, 9, 1.7, 6, { ao: 0.8 }); if (!low) for (let k = 0; k < 5; k++) { m.tube([[-60 + k * 4, y2, 4], [-60 + k * 4, y2 + 1.6, 4], [-60.5 + k * 4, y2 + 2.2, 4], [-61.3 + k * 4, y2 + 2.3, 4]], 0.4, 8, 0.62); }
  m.mat('paint', WHITE).cyl(-82, y2, -0.8, 3.4, 3.1, 1.2, 10); curtainRound(m, -82, -0.8, 3.9, y2 + 1.2, y2 + 3.6, r, low); m.mat('paint', WHITE).cyl(-82, y2 + 3.6, -0.8, 4.6, 4.3, 0.5, 12, { bottom: true }); m.truss([-82, y2 + 4.1, -0.8], [-82, y2 + 14, -0.8], 1.1, 1.1, 0.25, 0.25, low ? 3 : 8, 0.09, 0.05); m.box(-82, y2 + 9, -0.8, 0.12, 0.12, 5, { bottom: true }); m.mat('glow', 0xff2a18, 0.8).sphere(-82, y2 + 14.2, -0.8, 0.22, 6, 4);
  // name of the city towards the stairs
  m.push(hx0 - 4.4, y2 + 0.5, -0.8, -Math.PI / 2); letters(m, 'ОДЕСА', 3.3, 0.62, 0.4, 'glow', 0xe8f0f8, 0.32); m.mat('paint', 0x8b9296); const tw = textWidth('ОДЕСА', 3.3); m.beam([-tw / 2 - 0.4, 0, -0.5], [tw / 2 + 0.4, 0, -0.5], 0.14); if (!low) for (let x = -tw / 2; x <= tw / 2; x += 1.6) { m.beam([x, -0.5, 0], [x, 0.1, 0], 0.1); m.beam([x, -0.5, -2], [x, 2.4, -0.25], 0.07); } m.pop();
  m.push(x0 - 0.12, gy + 0.03, -0.7, -Math.PI / 2); m.pop();
  m.push(hx0 - 5.62, y2 - 0.98, -0.8, -Math.PI / 2); letters(m, 'МОРСЬКИЙ ВОКЗАЛ', 0.62, 0.12, 0.12, 'glow', 0x9cc4e8, 0.35); m.pop();
  // terrace railing
  m.mat('metal', 0xd4d8da); m.railing([x0 + 0.2, 5.6, x0 + 0.2, z1 - 0.2, x1 - 0.2, z1 - 0.2, x1 - 0.2, z0 + 0.2, x0 + 0.2, z0 + 0.2, x0 + 0.2, -6.8], y1, 1.1, low ? 9 : 1.9, low ? 2 : 4, 0.055);
}
function curtainRound(m: MB, x: number, z: number, rad: number, y0: number, y1: number, r: () => number, low: boolean) { const n = low ? 8 : 16; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832; m.mat('glass', ...winColor(r as any, 0.6, 0.6)); m.quad([x + Math.cos(b) * rad, y0, z + Math.sin(b) * rad], [x + Math.cos(a) * rad, y0, z + Math.sin(a) * rad], [x + Math.cos(a) * rad, y1, z + Math.sin(a) * rad], [x + Math.cos(b) * rad, y1, z + Math.sin(b) * rad]); } }

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
async function level(ctx: GameContext, low: boolean, kit: MoleKit) {
  const g = kit.group(), m = new MB(); const inner = low ? m : new MB(); deck(m, low, low ? undefined : kit, inner); quay(m); if (!low) await tick(); plaza(m, low); terminal(m, low); await tick(); g.add(...bake(ctx, m, { name: 'morvokzal', cast: !low }).children); if (!low) { const n = bake(ctx, inner, { name: 'hall' }); n.userData.shadow = 'none'; g.add(n); } g.add(goldenChild(ctx, -154.2, DECK + 0.49, -0.9, low));
  const lampAt: [number, number][] = []; for (let x = -172; x <= 170; x += 15.5) for (const z of [-33.8, 33.8]) if (!(x > -175 && x < -150)) lampAt.push([x, z]); for (const [x, z] of [[-178, -10], [-177, 10], [-130, -10], [-130, 10], [-166, -20], [-166, 20], [15, -26], [15, 26]]) lampAt.push([x, z]);
  g.add(...instanced(ctx, globeLamp(low), lampAt.map(([x, z], i) => ({ x, y: DECK, z, ry: i })), { name: 'globe', cast: !low }));
  if (!low) {
    for (const [x, z] of lampAt) { kit.lamp(x, DECK + 4.6, z, { color: 0xffe2b8, range: 17, intensity: 1.1, size: 1.6 }); kit.circle(x, z, 0.16, DECK, DECK + 4.6, 'lamp'); }
    const b: Inst[] = [], f: Inst[] = []; for (let x = -115; x <= 165; x += 15.5) { b.push({ x: x + 4, y: DECK, z: 35.6, ry: 0 }, { x: x + 4, y: DECK, z: -35.6, ry: Math.PI }); if (((x + 115) / 15.5) % 2 < 1) f.push({ x: x + 8, y: DECK, z: 35.3, ry: 0 }, { x: x + 8, y: DECK, z: -35.3, ry: 0 }); } for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.39; b.push({ x: -154.2 + Math.cos(a) * 9.2, y: DECK + 0.03, z: -0.9 + Math.sin(a) * 9.2, ry: Math.PI / 2 - a }); f.push({ x: -154.2 + Math.cos(a + 0.39) * 11.8, y: DECK, z: -0.9 + Math.sin(a + 0.39) * 11.8, ry: 0 }); }
    for (const z of [-29, -11.5, 11.5, 27.5]) for (const k of [-1.1, 1.1]) b.push({ x: BACK - 0.7, y: HALL, z: z + k, ry: Math.PI / 2 });
    g.add(...instanced(ctx, bench(), b, { name: 'bench' }), ...instanced(ctx, flowerBowl('bowl'), f, { name: 'bowl' }), ...instanced(ctx, flowerBowl('flowers'), f, { name: 'flowers' }).map((o) => { o.userData.shadow = 'none'; return o; })); for (const q of b) { const c = Math.cos(q.ry), s = Math.sin(q.ry), R: number[] = []; for (const [i, j] of [[-0.9, -0.3], [0.9, -0.3], [0.9, 0.35], [-0.9, 0.35]]) R.push(q.x + i * c + j * s, q.z - i * s + j * c); kit.poly(R, q.y, q.y + 0.46, 'bench'); } for (const q of f) kit.circle(q.x, q.z, 0.9, DECK, DECK + 0.7, 'planter');
    const flags = new MB(); const F: [number, number[]][] = [[-9, [0x2f6fc4, 0xf0cc3c]], [-13.5, [0xc23a30, 0xf2efe6, 0xe8b93c]], [8, [0x2f6fc4, 0xf0cc3c]], [12.5, [0xf2efe6, 0x2a5f9a, 0xf2efe6]]]; F.forEach(([z, c], i) => { flags.push(-127, DECK, z, 0.5); const p = flagpole(11, c, i * 1.3, i === 1); mergeInto(flags, p); flags.pop(); kit.circle(-127, z, 0.12, DECK, DECK + 11); }); g.add(...bake(ctx, flags, { name: 'flags' }).children);
    // terrace + facade light
    for (let x = T.x0 + 4; x < T.x1; x += 14.2) for (const s of [-1, 1]) { kit.lamp(x, DECK + 5, s < 0 ? T.z0 + 1.6 : T.z1 - 1.6, { color: 0xffdcae, range: 12, intensity: 0.8, size: 0.7 }); } for (const z of [-10, -1, 8]) kit.lamp(T.hx0 - 3, T.y2 - 1.6, z, { color: 0xffe6c4, range: 16, intensity: 1.1, size: 0.8 });
    kit.lamp(-159, DECK + 0.8, -5, { color: 0xffe0a0, range: 13, intensity: 1.6, size: 0.4 }); kit.lamp(-159, DECK + 0.8, 4, { color: 0xffe0a0, range: 13, intensity: 1.6, size: 0.4 });
  }
  return g;
}
function mergeInto(a: MB, b: MB) { for (const [k, s] of b.bufs) { a.mat(k); const o = a.raw(), base = o.p.length / 3, e = a.matrix().elements; for (let i = 0; i < s.p.length; i += 3) { const [x, y, z] = [s.p[i], s.p[i + 1], s.p[i + 2]], [n, p, q] = [s.n[i], s.n[i + 1], s.n[i + 2]]; o.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); o.n.push(e[0] * n + e[4] * p + e[8] * q, e[1] * n + e[5] * p + e[9] * q, e[2] * n + e[6] * p + e[10] * q); } for (const v of s.u) o.u.push(v); for (const v of s.c) o.c.push(v); for (const i of s.i) o.i.push(i + base); } }

const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const kit = new MoleKit(), object = await level(ctx, false, kit); await tick(); const low = await level(ctx, true, new MoleKit()); await tick();
    for (const [a, b] of [[-33.5, -10.4], [10.4, 33.5]]) kit.floor([174.9, a, 186, a, 186, b, 174.9, b], (x) => QUAY + Math.max(0, Math.min(1, (186 - x) / 11)) * (DECK - QUAY), 'granite', 6);
    kit.floor([T.x0, T.z0, T.x1, T.z0, T.x1, T.z1, T.x0, T.z1], T.y1, 'granite', 1.2); kit.floor([-124.6, -6.4, T.x0 + 0.05, -6.4, T.x0 + 0.05, 5.2, -124.6, 5.2], (x) => DECK + Math.max(0, Math.min(1, (x + 124.6) / 12.8)) * (T.y1 - DECK), 'granite', 0.6);
    kit.rect(T.x0 + 2.6, T.z0 + 2.6, T.x1 - 2.6, T.z1 - 2.6, DECK, T.y1 - 1.3); kit.rect(T.hx0, T.hz0, T.hx1, T.hz1, T.y1, T.y2);
    for (let x = T.x0 + 0.6; x <= T.x1; x += 7.13) for (const z of [T.z0 + 0.5, T.z1 - 0.5]) kit.rect(x - 0.2, z - 0.45, x + 0.2, z + 0.45, DECK, T.y1 - 1.2, 'pole');
    kit.wall([T.x0 + 0.2, 5.6, T.x0 + 0.2, T.z1 - 0.2, T.x1 - 0.2, T.z1 - 0.2, T.x1 - 0.2, T.z0 + 0.2, T.x0 + 0.2, T.z0 + 0.2, T.x0 + 0.2, -6.8], T.y1, T.y1 + 1.1); kit.wall([-124.6, -6.6, T.x0, -6.6], DECK, T.y1 + 1); kit.wall([-124.6, 5.4, T.x0, 5.4], DECK, T.y1 + 1);
    for (const p of [...EDGE, [174.8, 10.2, 174.8, 7.6], [174.8, -8.4, 174.8, -10.2]]) kit.wall(p, DECK, DECK + 1.1); for (const z of [-33.5, -10.4, 10.4, 33.5]) kit.wall([175, z, 186.8, z], QUAY, DECK + 0.6, 'wall', 0.5);
    kit.circle(-154.2, -0.9, 1.5, DECK, DECK + 9, 'monument'); kit.floor(circ(-154.2, -0.9, 5.15), DECK + 0.32); kit.floor(circ(-154.2, -0.9, 4.35), DECK + 0.49);
    kit.poly([-145.1, -9.1, -142.1, -7.9, -136.3, -13.6, -138.1, -15.2, -142.6, -17.1, -145, -17.3], DECK, DECK + 3.8); kit.poly([-142.6, 8.6, -145.6, 10, -145.3, 18.1, -140.6, 17.1, -136.7, 14.3], DECK, DECK + 3.8); kit.rect(-160.5, -36.1, -153.5, -30.5, DECK, DECK + 4); kit.rect(-160.5, 31.4, -153.5, 36.9, DECK, DECK + 4);
    for (const z of [-37.4, 37.4]) { const a = z < 0 ? [-190, -136.2, -130.2] : [-187, -138.7, -132.7]; kit.wall([a[0], z, a[1], z], QUAY - 0.5, SOFF, 'wall', 0.3); kit.wall([a[2], z, BACK, z], QUAY - 0.5, SOFF, 'wall', 0.3); }
    const off = registerLamps(ctx, 'lm:morvokzal', kit.lamps);
    kit.floor([186.05, -50, 204, -50, 204, 54, 186.05, 54], QUAY + 0.03, 'granite', 1.2); // the shore terrain dips under the tip of the mole
    const life = terminalLife(ctx);
    return { object, low, collision: { statics: kit.statics, surfaces: kit.surfaces }, update(dt: number) { life.update(dt); }, dispose() { life.dispose(); off(); disposeGroup(object); disposeGroup(low); } };
  },
};
const circ = (x: number, z: number, r: number) => { const o: number[] = []; for (let i = 0; i < 20; i++) o.push(x + Math.cos(i / 20 * 6.2832) * r, z + Math.sin(i / 20 * 6.2832) * r); return o; };
void windows; void THREE; void HALL;
export default mod;
