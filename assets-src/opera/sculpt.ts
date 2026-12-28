// Builds every sculpture of the Opera quarter:  pnpm exec tsx assets-src/opera/sculpt.ts [name …]
// -> data/work/opera/sculpt/<name>.json cache, public/assets/models/opera-sculpture.glb
import fs from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { Sculpt, V3, v, add, Mesh, mix } from './sdf';
import { figure, headAt, beast } from './figures';

type Def = { cell: number; tris: number; ao?: number; floor?: number; build(S: Sculpt): void };
const rock = (S: Sculpt, c: V3, r: V3, n = 9, seed = 1) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + seed, q = 0.35 + 0.6 * ((i * 0.618 + seed * 0.37) % 1); S.box([c[0] + Math.cos(a) * r[0] * q * 0.8, c[1] + ((i * 0.37 + seed) % 1 - 0.5) * r[1], c[2] + Math.sin(a) * r[2] * q * 0.8], [r[0] * 0.42, r[1] * 0.55, r[2] * 0.42], 0.05, 0.03, a); } S.ell(c, [r[0] * 0.9, r[1] * 1.05, r[2] * 0.9], 0.04); };
const plinth = (S: Sculpt, w: number, d: number, h = 0.06) => S.box([0, h / 2, 0], [w, h / 2, d], 0.01, 0.005);
const lyre = (S: Sculpt, c: V3, s = 1) => S.at(c, 0, s, false, () => {
  S.ell([0, -0.12, 0], [0.1, 0.07, 0.04], 0.02);
  for (const q of [-1, 1]) S.tube([[q * 0.07, -0.1, 0], [q * 0.15, 0.02, 0], [q * 0.12, 0.16, 0], [q * 0.09, 0.24, 0], [q * 0.13, 0.3, 0]], [0.024, 0.02, 0.016, 0.014, 0.018], 0.01);
  S.cap([-0.12, 0.23, 0], [0.12, 0.23, 0], 0.014); for (const q of [-0.045, 0, 0.045]) S.cap([q, -0.1, 0.02], [q, 0.23, 0.01], 0.007);
});
const mask = (S: Sculpt, c: V3, s: number, sad: boolean) => S.at(c, 0, s, false, () => { S.ell([0, 0, 0], [0.09, 0.12, 0.05], 0.02); S.cap([-0.05, sad ? -0.075 : -0.04, 0.045], [0, sad ? -0.05 : -0.07, 0.05], 0.014, 0.018, 0.005); S.cap([0.05, sad ? -0.075 : -0.04, 0.045], [0, sad ? -0.05 : -0.07, 0.05], 0.014, 0.018, 0.005); for (const q of [-1, 1]) S.ell([q * 0.036, 0.03, 0.05], [0.02, 0.013, 0.02], 0.004, undefined, undefined, 's'); });

export const DEFS: Record<string, Def> = {
  panther: { cell: 0.017, tris: 3400, build: (S) => beast(S, { phase: 0.5, headUp: 0.05 }) },
  panther2: { cell: 0.017, tris: 3400, build: (S) => beast(S, { phase: 2.4, headUp: -0.04 }) },
  // Melpomene standing in her chariot: torch in the raised left hand, right hand greeting the audience
  melpomene: { cell: 0.018, tris: 13000, ao: 0.35, build(S) {
    // chariot: curved front shell, wheels, pole
    S.at([0, 0, -0.1], 0, 1, false, () => {
      S.box([0, 0.5, -0.1], [0.5, 0.05, 0.5], 0.03);
      for (let i = -6; i <= 6; i++) { const a = i * 0.225, a2 = a + 0.225; if (i === 6) break; const R = 0.55, q = (t: number, y: number): V3 => [Math.sin(t) * R, y, Math.cos(t) * R * 0.85 - 0.05]; const top = 1.12 - 0.045 * Math.abs(i) ; S.scarf([q(a, 0.55), q(a, top)], 0.075, 0.03, [Math.sin(a), 0, Math.cos(a)], 0, 0, 0.02); S.cap(q(a, top), q(a2, top - (i >= 0 ? 0.045 : -0.045)), 0.038, 0.038, 0.01); S.ell(q(a, 0.82), [0.05, 0.09, 0.05], 0.015); }
      for (const s of [-1, 1]) {
        const wx = s * 0.68; S.torus([wx, 0.52, -0.15], 0.47, 0.045, [1, 0, 0]); S.disc([wx, 0.52, -0.15], 0.1, 0.08, [1, 0, 0]);
        for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; S.cap([wx, 0.52, -0.15], [wx, 0.52 + Math.cos(a) * 0.45, -0.15 + Math.sin(a) * 0.45], 0.03, 0.022, 0.012); }
        S.tube([[s * 0.5, 0.78, -0.35], [s * 0.52, 1.0, -0.55], [s * 0.5, 0.95, -0.72], [s * 0.5, 0.84, -0.66]], [0.05, 0.045, 0.04, 0.03]);
      }
      S.cap([-0.7, 0.52, -0.15], [0.7, 0.52, -0.15], 0.05); S.tube([[0, 0.5, 0.4], [0, 0.55, 1.1], [0, 0.72, 1.9]], [0.05, 0.04, 0.035]);
      mask(S, [0, 0.86, 0.47], 1.5, true);
    });
    S.at([0, 0.52, -0.12], 0, 1.22, false, () => {
      figure(S, { sex: 'f', elL: [0.33, 1.56, 0.06], haL: [0.36, 1.86, 0.12], elR: [-0.37, 1.44, 0.12], haR: [-0.5, 1.68, 0.3], hair: 'bun', wreath: true, sash: true, knL: [0.1, 0.5, 0.16],
        robe: { hem: [0.02, 0.0, -0.08], r: [0.29, 0.31], folds: 11, amp: 0.05 } });
      S.cap([0.36, 1.72, 0.12], [0.37, 2.12, 0.14], 0.02, 0.038); for (let i = 0; i < 5; i++) S.cap([0.37 + Math.cos(i * 1.26) * 0.02, 2.13, 0.14 + Math.sin(i * 1.26) * 0.02], [0.37 + Math.cos(i * 1.5) * 0.045 - 0.05, 2.3 + (i % 3) * 0.05, 0.1 + Math.sin(i * 1.5) * 0.04], 0.036, 0.008);
      S.scarf([[0.18, 1.45, -0.1], [0.3, 1.32, -0.35], [0.22, 1.1, -0.62], [0.34, 0.98, -0.85]], 0.14, 0.02, [0, 1, 0.4], 9, 0.03);
      S.scarf([[-0.18, 1.45, -0.1], [-0.28, 1.25, -0.36], [-0.2, 1.0, -0.6]], 0.13, 0.02, [0, 1, 0.4], 9, 0.03);
    });
  } },
  // Orpheus seated on a rock with the kithara, the centaur listening
  orpheus: { cell: 0.02, tris: 10500, ao: 0.35, floor: 0, build(S) {
    plinth(S, 1.05, 0.72, 0.08);
    rock(S, [-0.5, 0.3, 0.05], [0.42, 0.3, 0.4], 9, 1.3);
    S.at([-0.5, 0.05, 0.08], 0.35, 1.05, false, () => {
      figure(S, { sex: 'm', pelvis: [0, 0.62, 0], chest: [0.02, 0.98, 0.0], head: [0.04, 1.37, 0.05], face: [0.35, 0.25, 0.9], elL: [0.36, 0.86, 0.16], haL: [0.3, 1.02, 0.36], elR: [-0.3, 0.84, 0.12], haR: [-0.02, 0.92, 0.36], knL: [0.16, 0.6, 0.45], ftL: [0.2, 0.14, 0.42], knR: [-0.16, 0.56, 0.42], ftR: [-0.2, 0.13, 0.28], hair: 'curls', wreath: true });
      lyre(S, [0.2, 1.0, 0.36], 1.35);
      S.cloth([0, 0.72, -0.02], [0.0, 0.22, 0.3], [0.2, 0.18], [0.36, 0.26], 10, 0.05, 0.04, 1);
      S.scarf([[0.1, 1.12, -0.15], [0.0, 0.8, -0.24], [-0.1, 0.4, -0.3]], 0.2, 0.025, [0, 0, 1], 9, 0.025);
    });
    S.at([0.5, 0.06, -0.2], -0.75, 0.86, false, () => {
      beast(S, { horse: true, phase: 0.2, noNeck: true });
      figure(S, { sex: 'm', noLegs: true, pelvis: [0, 1.12, 0.62], chest: [0, 1.52, 0.7], head: [0, 1.9, 0.74], face: [-0.4, -0.25, 0.9], elL: [0.3, 1.3, 0.86], haL: [0.08, 1.42, 1.02], elR: [-0.36, 1.36, 0.66], haR: [-0.42, 1.08, 0.8], hair: 'curls', beard: true });
      S.ell([0, 1.12, 0.6], [0.2, 0.22, 0.22], 0.08);
    });
  } },
  // Terpsichore dancing with a little girl
  terpsichore: { cell: 0.019, tris: 10500, ao: 0.35, floor: 0, build(S) {
    plinth(S, 0.95, 0.65, 0.08);
    S.at([-0.22, 0.04, 0], 0.15, 1.12, false, () => {
      figure(S, { sex: 'f', pelvis: [0, 0.97, 0], chest: [-0.05, 1.32, 0.03], head: [-0.02, 1.69, 0.07], face: [0.5, -0.2, 0.85], side: [1, 0.12, 0], elL: [0.27, 1.22, 0.2], haL: [0.5, 1.12, 0.28], elR: [-0.33, 1.62, 0.02], haR: [-0.22, 1.92, 0.08], hair: 'bun', wreath: true, knL: [0.18, 0.62, 0.3], ftL: [0.2, 0.2, 0.1], knR: [-0.08, 0.5, 0.02], ftR: [-0.06, 0.08, -0.05],
        robe: { hem: [0.12, 0.1, -0.12], r: [0.34, 0.3], folds: 10, amp: 0.055, phase: 0.7 } });
      S.disc([-0.2, 2.02, 0.1], 0.14, 0.025, [0.3, 0.2, 1], 0.012); for (let i = 0; i < 8; i++) S.ell([-0.2 + Math.cos(i * 0.785) * 0.14, 2.02 + Math.sin(i * 0.785) * 0.14, 0.1], [0.022, 0.022, 0.022], 0.004);
      S.scarf([[-0.25, 1.62, -0.05], [-0.38, 1.35, -0.25], [-0.42, 1.0, -0.35], [-0.6, 0.72, -0.42]], 0.12, 0.018, [0.3, 0.2, 1], 9, 0.03);
      S.scarf([[0.1, 0.8, -0.15], [0.35, 0.6, -0.35], [0.5, 0.42, -0.42]], 0.16, 0.02, [0, 1, 0.5], 9, 0.03);
    });
    S.at([0.48, 0.05, 0.2], -0.7, 0.72, false, () => figure(S, { sex: 'c', pelvis: [0, 0.95, 0], chest: [0, 1.28, 0.02], head: [0, 1.68, 0.04], face: [-0.1, 0.45, 0.9], elL: [0.3, 1.45, 0.05], haL: [0.34, 1.72, 0.12], elR: [-0.28, 1.36, 0.16], haR: [-0.38, 1.5, 0.34], hair: 'long', knL: [0.12, 0.6, 0.22], ftL: [0.12, 0.2, 0.02], robe: { hem: [-0.02, 0.38, -0.05], r: [0.3, 0.28], folds: 9, amp: 0.045 } }));
  } },
  // Comedy — Aristophanes, "The Birds": two bird-headed players and Peisetaerus between them
  comedy: { cell: 0.02, tris: 10500, ao: 0.35, floor: 0, build(S) {
    plinth(S, 0.95, 0.7, 0.09); rock(S, [0.05, 0.28, -0.1], [0.42, 0.26, 0.36], 8, 2.2);
    S.at([0.05, 0.02, -0.06], 0, 1.05, false, () => { figure(S, { sex: 'm', pelvis: [0, 0.62, 0], chest: [0, 0.98, -0.06], head: [0, 1.36, 0], face: [-0.35, 0.05, 0.95], elL: [0.36, 0.86, -0.02], haL: [0.4, 0.66, 0.2], elR: [-0.34, 1.12, 0.12], haR: [-0.4, 1.4, 0.24], knL: [0.2, 0.6, 0.42], ftL: [0.24, 0.13, 0.46], knR: [-0.16, 0.56, 0.4], ftR: [-0.14, 0.13, 0.56], hair: 'curls', beard: true, wreath: true, sash: true }); S.cloth([0, 0.72, -0.02], [0.02, 0.2, 0.32], [0.2, 0.18], [0.36, 0.24], 10, 0.05, 0.04); });
    const bird = (at: V3, ry: number, mx: boolean) => S.at(at, ry, 1.0, mx, () => {
      figure(S, { sex: 'm', chest: [0.02, 1.28, 0.06], head: [0.04, 1.62, 0.16], hair: 'bird', face: [0.2, -0.15, 1], elL: [0.38, 1.24, 0.14], haL: [0.42, 1.5, 0.28], elR: [-0.34, 1.1, -0.06], haR: [-0.3, 0.86, 0.12], tunic: { hem: [0, 0.6, 0], r: [0.24, 0.2] }, knL: [0.13, 0.5, 0.14] });
      for (let i = 0; i < 6; i++) { S.cap([0.12 + i * 0.05, 1.38 - i * 0.02, -0.08], [0.24 + i * 0.07, 0.78 + i * 0.07, -0.22], 0.045, 0.016, 0.012); S.cap([-0.1 - i * 0.035, 1.36 - i * 0.02, -0.1], [-0.16 - i * 0.055, 0.72 + i * 0.05, -0.24], 0.045, 0.016, 0.012); }
    });
    bird([-0.62, 0.08, 0.05], 0.45, false); bird([0.68, 0.08, 0.05], -0.45, true);
  } },
  // Tragedy — Euripides, "Hippolytus": the dying youth held by a companion, Phaedra veiled behind
  tragedy: { cell: 0.02, tris: 10500, ao: 0.35, floor: 0, build(S) {
    plinth(S, 0.95, 0.7, 0.09); rock(S, [-0.3, 0.2, 0.1], [0.5, 0.18, 0.36], 9, 4.1);
    figure(S, { sex: 'm', pelvis: [-0.2, 0.42, 0.2], chest: [0.12, 0.7, 0.12], head: [0.4, 0.93, 0.18], face: [0.3, 0.75, 0.6], side: [0.55, -0.62, 0.35], hipSide: [0.2, -0.3, 0.9], elL: [0.4, 0.45, 0.4], haL: [0.44, 0.2, 0.5], elR: [0.08, 0.98, -0.12], haR: [0.36, 1.12, -0.18], knL: [-0.56, 0.42, 0.42], ftL: [-0.82, 0.16, 0.46], knR: [-0.5, 0.62, 0.2], ftR: [-0.7, 0.2, 0.18], toeL: [-0.92, 0.12, 0.5], toeR: [-0.82, 0.13, 0.22], hair: 'curls' });
    S.scarf([[-0.5, 0.6, 0.3], [-0.2, 0.58, 0.36], [0.05, 0.42, 0.42], [0.15, 0.14, 0.5]], 0.17, 0.025, [0, 0.8, 0.6], 9, 0.03);
    S.at([0.42, 0.08, -0.22], -0.3, 1.02, false, () => figure(S, { sex: 'm', pelvis: [0, 0.8, 0], chest: [-0.08, 1.1, 0.16], head: [-0.1, 1.44, 0.28], face: [-0.2, -0.7, 0.7], elL: [0.28, 0.92, 0.32], haL: [0.12, 0.72, 0.46], elR: [-0.38, 0.95, 0.3], haR: [-0.3, 0.72, 0.48], knL: [0.18, 0.46, 0.26], ftL: [0.2, 0.08, 0.05], hair: 'short', beard: true, tunic: { hem: [0, 0.45, 0.03], r: [0.26, 0.24] }, sash: true }));
    S.at([-0.42, 0.08, -0.28], 0.25, 1.05, false, () => { figure(S, { sex: 'f', head: [0.05, 1.63, 0.1], face: [0.3, -0.5, 0.8], elL: [0.24, 1.14, 0.2], haL: [0.08, 1.42, 0.2], elR: [-0.3, 1.1, 0.06], haR: [-0.12, 0.98, 0.2], hair: 'long', robe: { hem: [0, 0, -0.03], r: [0.27, 0.27], folds: 10, amp: 0.045 } }); S.cloth([0.04, 1.8, 0.02], [0, 0.75, -0.14], [0.06, 0.07], [0.27, 0.16], 9, 0.03, 0.03, 2); });
  } },
  // garland-bearing putto for the parapet
  putto: { cell: 0.018, tris: 1700, floor: 0, build(S) {
    S.at([0, 0, 0], 0, 0.62, false, () => { figure(S, { sex: 'c', pelvis: [0, 0.95, 0], chest: [0.02, 1.26, 0.02], head: [0.0, 1.66, 0.05], face: [0.3, -0.1, 1], elL: [0.32, 1.42, 0.06], haL: [0.46, 1.62, 0.12], elR: [-0.3, 1.12, 0.1], haR: [-0.36, 0.9, 0.26], hair: 'curls', knL: [0.14, 0.52, 0.12] });
      S.ell([0, 1.02, 0.05], [0.19, 0.2, 0.17], 0.08); for (const q of [-1, 1]) { S.ell([q * 0.11, 0.72, 0.05], [0.12, 0.2, 0.12], 0.05); S.ell([q * 0.12, 0.32, 0.0], [0.08, 0.15, 0.08], 0.04); S.ell([q * 0.05, 1.63, 0.1], [0.05, 0.045, 0.05], 0.03); } for (const s of [-1, 1]) for (let i = 0; i < 4; i++) S.cap([s * 0.06, 1.38 - i * 0.03, -0.12], [s * (0.42 - i * 0.05), 1.62 - i * 0.16, -0.26], 0.05, 0.018, 0.02);
      for (let i = 0; i <= 9; i++) { const t = i / 9, x = 0.46 - t * 0.82, y = 1.6 - t * 0.72 - Math.sin(t * Math.PI) * 0.32; S.ell([x, y, 0.24 + 0.05 * Math.sin(t * 9)], [0.065, 0.06, 0.06], 0.015); } S.box([0, 0.06, 0], [0.25, 0.06, 0.22], 0.02); S.scarf([[0.15, 1.0, 0.1], [-0.15, 0.92, 0.14], [-0.3, 0.6, 0]], 0.09, 0.02, [0, 0, 1], 7, 0.02); });
  } },
  ...Object.fromEntries((['pushkin', 'glinka', 'griboyedov', 'gogol'] as const).map((n, i) => ['bust_' + n, { cell: 0.011, tris: 1700, build(S: Sculpt) {
    S.ell([0, 0.0, 0], [0.21, 0.17, 0.11], 0.04); for (const s of [-1, 1]) S.cap([0, 0.1, 0], [s * 0.19, 0.03, -0.01], 0.07, 0.07, 0.04); S.cap([0, 0.1, 0], [0, 0.26, 0.02], 0.065, 0.06, 0.03);
    S.disc([0, -0.2, 0], 0.09, 0.05); S.cap([-0.05, 0.13, 0.08], [0, -0.05, 0.12], 0.03, 0.02); S.cap([0.05, 0.13, 0.08], [0, -0.05, 0.12], 0.03, 0.02); S.torus([0, 0.17, 0.02], 0.068, 0.02);
    headAt(S, [0, 0.38, 0.03], [0, 0, 1], { sex: 'm', hair: i === 3 ? 'long' : i === 0 ? 'curls' : 'short' });
    if (i === 0) for (const s of [-1, 1]) S.cap([s * 0.066, 0.39, 0.03], [s * 0.056, 0.29, 0.06], 0.022, 0.016, 0.008); if (i === 2) S.torus([0, 0.388, 0.11], 0.026, 0.004, [0, 0, 1]); if (i === 3) S.cap([-0.03, 0.337, 0.108], [0.03, 0.337, 0.108], 0.009); if (i === 1) for (const s of [-1, 1]) S.cap([s * 0.062, 0.36, 0.04], [s * 0.05, 0.3, 0.07], 0.018, 0.014, 0.008);
  } } as Def])),
  // ornament (faces +z, back at z=0)
  keymask: { cell: 0.02, tris: 420, build(S) { S.box([0, 0, 0.03], [0.2, 0.36, 0.05], 0.02, 0.02); S.at([0, 0.02, 0.1], 0, 1.7, false, () => headAt(S, [0, 0, 0], [0, 0, 1], { sex: 'f', hair: 'curls' })); for (const s of [-1, 1]) S.tube([[s * 0.13, 0.12, 0.1], [s * 0.2, -0.04, 0.1], [s * 0.13, -0.2, 0.1], [0, -0.28, 0.11]], [0.05, 0.05, 0.045, 0.04]); } },
  festoon: { cell: 0.022, tris: 620, build(S) { for (let i = 0; i <= 12; i++) { const t = i / 12, x = (t - 0.5) * 1.5, y = -Math.sin(t * Math.PI) * 0.26; const r = 0.05 + 0.045 * Math.sin(t * Math.PI); S.ell([x, y, 0.05], [r, r, r * 0.9], 0.015); S.ell([x + 0.04, y + r * 0.7, 0.07], [r * 0.5, r * 0.5, r * 0.5], 0.01); } for (const s of [-1, 1]) { S.ell([s * 0.78, 0.03, 0.05], [0.07, 0.07, 0.05], 0.01); S.scarf([[s * 0.8, 0, 0.04], [s * 0.86, -0.34, 0.04]], 0.05, 0.015, [0, 0, 1], 6, 0.012); } } },
  cartouche: { cell: 0.03, tris: 1600, build(S) { S.ell([0, 0, 0.05], [0.42, 0.58, 0.16], 0.03); S.torus([0, 0, 0.1], 0.46, 0.07, [0, 0, 1]); for (const s of [-1, 1]) { S.tube([[s * 0.3, 0.62, 0.08], [s * 0.62, 0.66, 0.08], [s * 0.72, 0.42, 0.08], [s * 0.54, 0.36, 0.08]], [0.09, 0.09, 0.08, 0.06]); S.tube([[s * 0.5, -0.1, 0.08], [s * 0.72, -0.4, 0.08], [s * 0.42, -0.62, 0.08], [0, -0.7, 0.08]], [0.09, 0.09, 0.09, 0.09]); S.tube([[s * 0.7, 0, 0.06], [s * 1.0, -0.2, 0.05], [s * 1.35, -0.1, 0.05], [s * 1.5, -0.34, 0.04]], [0.08, 0.09, 0.07, 0.03]); } lyre(S, [0, -0.05, 0.2], 2.0); headAt(S, [0, 0.68, 0.16], [0, 0, 1], { sex: 'f', hair: 'curls' }); } },
  corinthian: { cell: 0.026, tris: 1500, floor: 0, build(S) { // unit capital: column radius 0.5 at y=0, height 1.25
    S.cap([0, 0, 0], [0, 0.95, 0], 0.46, 0.56, 0.02); S.torus([0, 0.0, 0], 0.5, 0.05); S.box([0, 1.16, 0], [0.74, 0.07, 0.74], 0.03);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) { const a = ((i + r * 0.5) * Math.PI) / 4, y0 = 0.05, h = r ? 0.72 : 0.42, c = Math.cos(a), s = Math.sin(a); S.tube([[c * 0.5, y0, s * 0.5], [c * 0.57, y0 + h * 0.7, s * 0.57], [c * 0.72, y0 + h, s * 0.72], [c * 0.76, y0 + h - 0.09, s * 0.76]], [0.11, 0.12, 0.08, 0.05], 0.03); }
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a); S.tube([[c * 0.5, 0.62, s * 0.5], [c * 0.72, 0.95, s * 0.72], [c * 0.92, 1.03, s * 0.92]], [0.06, 0.07, 0.08], 0.03); S.torus([c * 0.9, 0.96, s * 0.9], 0.075, 0.045, [-s, 0, c]); const b = (i * Math.PI) / 2; S.ell([Math.cos(b) * 0.72, 1.1, Math.sin(b) * 0.72], [0.09, 0.09, 0.09], 0.02); }
  } },
  ionic: { cell: 0.028, tris: 800, floor: 0, build(S) { // unit capital r=0.5, height 0.5, volutes face ±z
    S.torus([0, 0.05, 0], 0.5, 0.045); S.disc([0, 0.18, 0], 0.55, 0.09, [0, 1, 0], 0.05); S.box([0, 0.32, 0], [0.62, 0.08, 0.5], 0.03); S.box([0, 0.45, 0], [0.7, 0.05, 0.62], 0.02);
    for (const x of [-1, 1]) { S.cap([x * 0.62, 0.16, -0.5], [x * 0.62, 0.16, 0.5], 0.17, 0.17, 0.01); for (const z of [-1, 1]) { S.torus([x * 0.62, 0.16, z * 0.55], 0.15, 0.04, [0, 0, 1]); S.ell([x * 0.62, 0.16, z * 0.62], [0.05, 0.05, 0.05], 0.01); } }
  } },
  console: { cell: 0.02, tris: 220, build(S) { S.tube([[0, 0.16, 0.06], [0, 0.17, 0.26], [0, 0.08, 0.32], [0, 0.0, 0.24], [0, -0.1, 0.1], [0, -0.18, 0.04]], [0.09, 0.09, 0.08, 0.07, 0.07, 0.07], 0.03); } },
  // Palais-Royal
  cupidpsyche: { cell: 0.017, tris: 13000, ao: 0.3, floor: 0, build(S) {
    S.disc([0, 0.05, 0], 0.62, 0.05);
    S.at([-0.17, 0.08, 0], 0.55, 1, false, () => { figure(S, { sex: 'm', chest: [0.03, 1.31, 0.05], head: [0.1, 1.66, 0.13], face: [0.5, -0.35, 0.8], elL: [0.34, 1.32, 0.2], haL: [0.36, 1.5, 0.42], elR: [-0.3, 1.12, 0.12], haR: [-0.06, 1.05, 0.3], hair: 'curls', knR: [-0.12, 0.52, 0.12] });
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) S.cap([s * 0.08, 1.4 - i * 0.03, -0.12], [s * (0.5 - i * 0.055), 1.92 - i * 0.17, -0.34 - i * 0.01], 0.055, 0.032, 0.035);
      S.scarf([[-0.2, 1.0, 0.12], [0.05, 0.92, 0.18], [0.2, 0.75, 0.05], [0.2, 0.4, -0.1]], 0.11, 0.02, [0, 0, 1], 8, 0.025); });
    S.at([0.22, 0.08, 0.16], -2.2, 0.95, false, () => figure(S, { sex: 'f', chest: [-0.03, 1.29, 0.05], head: [-0.05, 1.65, 0.1], face: [-0.3, 0.35, 0.9], elL: [0.26, 1.5, 0.2], haL: [0.1, 1.62, 0.4], elR: [-0.27, 1.12, 0.12], haR: [-0.16, 1.24, 0.34], hair: 'bun', robe: { hem: [0, 0, -0.05], r: [0.25, 0.26], folds: 10, amp: 0.045 } }));
  } },
  nymph: { cell: 0.018, tris: 9000, ao: 0.3, floor: 0, build(S) { // fountain nymph seated on a coquina rock
    rock(S, [0, 0.42, 0], [0.62, 0.42, 0.56], 14, 0.7); rock(S, [0.05, 0.9, -0.02], [0.32, 0.18, 0.3], 7, 3.1);
    S.at([0, 0.42, 0.02], 0.2, 0.95, false, () => { figure(S, { sex: 'f', pelvis: [0, 0.66, 0], chest: [-0.03, 1.0, 0.04], head: [-0.04, 1.36, 0.12], face: [-0.4, -0.35, 0.85], elL: [0.28, 0.92, -0.06], haL: [0.34, 0.66, -0.02], elR: [-0.3, 1.08, 0.18], haR: [-0.24, 1.34, 0.32], knL: [0.14, 0.66, 0.42], ftL: [0.1, 0.24, 0.5], knR: [-0.12, 0.7, 0.4], ftR: [0.0, 0.32, 0.6], hair: 'bun' }); S.scarf([[0.2, 0.75, 0.05], [0.05, 0.8, 0.28], [-0.12, 0.62, 0.42], [-0.2, 0.25, 0.42]], 0.16, 0.022, [0, 0.8, 0.6], 9, 0.03); });
  } },
  // "Youth" (Max Blondat): three little ones on a boulder, peering down at the frogs
  molodist: { cell: 0.016, tris: 8000, ao: 0.3, floor: 0, build(S) {
    rock(S, [0, 0.32, 0], [0.4, 0.34, 0.4], 11, 0.4);
    for (let i = 0; i < 3; i++) S.at([0, 0.62, 0], i * 0.85 - 0.85, 0.62, false, () => { figure(S, { sex: 'c', pelvis: [0, 0.14, 0.18], chest: [0.02 * i, 0.46, 0.26], head: [0.04 * (i - 1), 0.84, 0.42], face: [0.15 * (1 - i), -0.6, 0.8], elL: [0.28, 0.32, 0.36], haL: [0.2, 0.12, 0.5], elR: [-0.28, 0.32, 0.36], haR: [-0.2, 0.12, 0.5], knL: [0.14, 0.2, 0.6], ftL: [0.13, -0.18, 0.58], knR: [-0.13, 0.2, 0.6], ftR: [-0.13, -0.2, 0.55], hair: i === 1 ? 'long' : 'curls' }); S.ell([0.01 * i, 0.28, 0.24], [0.15, 0.17, 0.14], 0.05); });
  } },
  frog: { cell: 0.012, tris: 900, floor: 0, build(S) { S.ell([0, 0.09, -0.02], [0.095, 0.075, 0.12], 0.02, [0, 0.95, 0.3]); S.ell([0, 0.15, 0.09], [0.075, 0.045, 0.07], 0.02); for (const q of [-1, 1]) { S.ell([q * 0.045, 0.19, 0.08], [0.022, 0.022, 0.022], 0.006); S.cap([q * 0.09, 0.07, -0.05], [q * 0.13, 0.03, 0.03], 0.038, 0.022); S.cap([q * 0.13, 0.025, 0.03], [q * 0.12, 0.012, -0.08], 0.018, 0.02); S.cap([q * 0.06, 0.09, 0.09], [q * 0.08, 0.015, 0.12], 0.02, 0.018); } } },
  // Passage: Mercury astride a locomotive
  mercury: { cell: 0.024, tris: 12000, ao: 0.35, floor: 0, build(S) {
    S.box([0, 0.12, 0], [0.62, 0.12, 1.5], 0.03); S.disc([0, 0.95, 0.35], 0.42, 0.78, [0, 0, 1], 0.03); for (const z of [-0.2, 0.3, 0.75]) S.torus([0, 0.95, z], 0.42, 0.02, [0, 0, 1]); S.disc([0, 0.95, 1.12], 0.44, 0.06, [0, 0, 1]); S.disc([0, 0.95, 1.2], 0.3, 0.04, [0, 0, 1]);
    S.cap([0, 1.3, 0.8], [0, 1.95, 0.8], 0.13, 0.13); S.disc([0, 2.0, 0.8], 0.24, 0.09); S.ell([0, 1.4, 0.25], [0.2, 0.2, 0.2], 0.03); S.box([0, 1.15, -0.95], [0.56, 0.75, 0.45], 0.04); S.box([0, 1.95, -0.95], [0.64, 0.06, 0.55], 0.03); S.box([0, 1.5, -0.45], [0.36, 0.2, 0.1], 0.02, 0.005, 0, 's');
    for (const s of [-1, 1]) { for (const [z, r] of [[-0.85, 0.42], [0.0, 0.42], [0.85, 0.27]]) { S.torus([s * 0.56, r + 0.05, z], r - 0.05, 0.05, [1, 0, 0]); S.disc([s * 0.56, r + 0.05, z], 0.08, 0.07, [1, 0, 0]); for (let i = 0; i < 6; i++) S.cap([s * 0.56, r + 0.05, z], [s * 0.56, r + 0.05 + Math.cos(i * 1.047) * (r - 0.05), z + Math.sin(i * 1.047) * (r - 0.05)], 0.022); } S.cap([s * 0.64, 0.42, -0.85], [s * 0.64, 0.42, 0.8], 0.03); S.disc([s * 0.4, 0.5, 1.45], 0.1, 0.06, [0, 0, 1]); }
    S.at([0, 1.0, -0.1], 0, 1.1, false, () => { figure(S, { sex: 'm', pelvis: [0, 0.72, -0.05], chest: [0, 1.08, 0.0], head: [0, 1.46, 0.06], elL: [0.36, 1.2, 0.14], haL: [0.42, 1.46, 0.3], elR: [-0.36, 1.3, 0.05], haR: [-0.4, 1.62, 0.12], knL: [0.26, 0.56, 0.36], ftL: [0.42, 0.18, 0.2], knR: [-0.26, 0.56, 0.36], ftR: [-0.42, 0.18, 0.2], hair: 'short' });
      S.disc([0, 1.55, 0.05], 0.14, 0.015); S.ell([0, 1.57, 0.03], [0.09, 0.07, 0.1], 0.01); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) S.cap([s * 0.08, 1.57, 0], [s * (0.22 - i * 0.03), 1.7 - i * 0.06, -0.06], 0.02, 0.008, 0.01);
      S.cap([-0.4, 1.45, 0.12], [-0.4, 2.1, 0.12], 0.016); S.torus([-0.4, 1.9, 0.12], 0.07, 0.014, [0, 0, 1]); S.torus([-0.4, 2.04, 0.12], 0.055, 0.013, [0, 0, 1]); for (const s of [-1, 1]) S.cap([-0.4, 2.1, 0.12], [-0.4 + s * 0.16, 2.17, 0.12], 0.025, 0.008); S.scarf([[0.15, 1.2, -0.12], [0.2, 0.95, -0.4], [0.1, 0.75, -0.65]], 0.16, 0.02, [0, 1, 0.5], 9, 0.03); });
  } },
  // standing muse/allegory used along the Passage gallery and the roofs
  muse: { cell: 0.019, tris: 3600, floor: 0, build(S) { figure(S, { sex: 'f', chest: [0.03, 1.3, 0.01], head: [0.02, 1.67, 0.05], face: [0.35, -0.1, 0.95], elL: [0.3, 1.14, 0.08], haL: [0.2, 1.0, 0.3], elR: [-0.3, 1.16, -0.02], haR: [-0.3, 0.88, 0.1], hair: 'bun', wreath: true, sash: true, knL: [0.12, 0.52, 0.16], robe: { hem: [0, 0.05, -0.02], r: [0.24, 0.24], folds: 11, amp: 0.045 } }); S.box([0, 0.04, 0], [0.32, 0.04, 0.3], 0.01); lyre(S, [0.2, 1.06, 0.3], 1.1); } },
  mercuryfig: { cell: 0.019, tris: 5200, floor: 0, build(S) { figure(S, { sex: 'm', elL: [0.34, 1.14, 0.04], haL: [0.36, 0.9, 0.2], elR: [-0.34, 1.52, 0.04], haR: [-0.38, 1.82, 0.12], hair: 'short', knL: [0.13, 0.54, 0.16], sash: true }); S.box([0, 0.03, 0], [0.3, 0.05, 0.28], 0.01); S.disc([0, 1.79, 0.02], 0.13, 0.014); S.ell([0, 1.81, 0], [0.085, 0.06, 0.095], 0.01); S.cap([0.36, 0.7, 0.24], [0.36, 1.5, 0.2], 0.014); S.torus([0.36, 1.4, 0.205], 0.06, 0.013, [0, 0, 1]); } },
  atlas: { cell: 0.02, tris: 3600, build(S) { figure(S, { sex: 'm', pelvis: [0, 0.6, 0.05], chest: [0, 0.98, 0.12], head: [0, 1.3, 0.24], face: [0.2, -0.45, 0.9], elL: [0.36, 1.32, 0.12], haL: [0.16, 1.52, 0.05], elR: [-0.36, 1.32, 0.12], haR: [-0.16, 1.52, 0.05], hair: 'curls', beard: true, noLegs: true }); S.cloth([0, 0.72, 0.05], [0, 0.32, 0.03], [0.17, 0.13], [0.2, 0.16], 9, 0.03, 0.03); S.tube([[0, 0.35, 0.05], [0, 0.0, 0.03], [0, -0.35, 0.0]], [0.17, 0.12, 0.05]); S.box([0, 1.58, 0.05], [0.34, 0.06, 0.22], 0.02); } },
};

const want = process.argv.slice(2), dir = 'data/work/opera/sculpt'; fs.mkdirSync(dir, { recursive: true });
for (const [n, d] of Object.entries(DEFS)) {
  if (want.length && !want.includes(n)) continue;
  const t = Date.now(), S = new Sculpt(); d.build(S); const m = await S.mesh(d.cell, d.tris, d.ao ?? 0.22, d.floor);
  // orient consistently with normals
  let s = 0; for (let i = 0; i < m.ind.length; i += 3) { const [a, b, c] = [m.ind[i] * 3, m.ind[i + 1] * 3, m.ind[i + 2] * 3], P = m.pos; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2]; s += Math.sign((uy * wz - uz * wy) * m.nor[a] + (uz * wx - ux * wz) * m.nor[a + 1] + (ux * wy - uy * wx) * m.nor[a + 2]); }
  if (s < 0) for (let i = 0; i < m.ind.length; i += 3) [m.ind[i + 1], m.ind[i + 2]] = [m.ind[i + 2], m.ind[i + 1]];
  fs.writeFileSync(`${dir}/${n}.json`, JSON.stringify(m)); console.log(n, m.ind.length / 3, 'tris', Date.now() - t, 'ms');
}
if (process.env.PART) process.exit(0);
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(); doc.createExtension;
let total = 0;
for (const n of Object.keys(DEFS)) {
  const f = `${dir}/${n}.json`; if (!fs.existsSync(f)) continue; const m: Mesh = JSON.parse(fs.readFileSync(f, 'utf8')); total += m.ind.length / 3;
  const nv = m.pos.length / 3, col = new Uint8Array(nv * 4); for (let i = 0; i < nv; i++) { const a = Math.round(Math.min(1, m.ao[i]) * 255); col.set([a, a, a, 255], i * 4); }
  const nn = new Int8Array(nv * 4); for (let i = 0; i < nv; i++) for (let j = 0; j < 3; j++) nn[i * 4 + j] = Math.round(m.nor[i * 3 + j] * 127);
  const acc = (a: any, t: any, norm = false) => doc.createAccessor().setArray(a).setType(t).setNormalized(norm).setBuffer(buf);
  const n3 = new Int8Array(nv * 3); for (let i = 0; i < nv; i++) n3.set(nn.subarray(i * 4, i * 4 + 3), i * 3);
  const prim = doc.createPrimitive().setAttribute('POSITION', acc(new Float32Array(m.pos), 'VEC3')).setAttribute('NORMAL', acc(new Float32Array(m.nor), 'VEC3')).setAttribute('COLOR_0', acc(col, 'VEC4', true)).setIndices(acc(nv < 65536 ? new Uint16Array(m.ind) : new Uint32Array(m.ind), 'SCALAR'));
  scene.addChild(doc.createNode(n).setMesh(doc.createMesh(n).addPrimitive(prim)));
}
await new NodeIO().write('public/assets/models/opera-sculpture.glb', doc);
console.log('total tris', total, 'bytes', fs.statSync('public/assets/models/opera-sculpture.glb').size);
void add; void mix; void v;
