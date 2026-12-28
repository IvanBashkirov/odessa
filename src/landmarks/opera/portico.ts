// The frontispiece: two-storey portico, high attic with the Roman dates, Melpomene's quadriga, flanking groups, steps and pedestals.
import * as THREE from 'three';
import { Mason, PROFILES, castIronLamp, entablature, placement, rustication, windowFill, column, type Opening } from '@/systems/landmarks/kit';
import type { Rng } from '@/shared/rng';
import { PORT, PORT_Z, PORT_Z2, FRONT, L1, L2, L3, S1, S2, S3, CORN } from './plan';
import { C, Spots, archivolt, balusterRow, put, roman, voussoirs } from './facade';

const FLOOR = 0.45;
export function* portico(b: Mason, sp: Spots, rng: Rng): Generator<void> {
  const I = new THREE.Matrix4();
  // ── flat panels either side of the portico, with the round niches of the poets and composers
  const pw = (FRONT - PORT) , pc = (FRONT + PORT) / 2;
  for (const s of [-1, 1]) {
    yield; const m = placement({ x: s * pc }), h = pw / 2;
    b.at(m, () => {
      const op: Opening = { x: 0, y: 0.15, w: 1.9, h: 3.55, arch: true };
      b.mat('stone', C.base); b.wall(-h, h, 0, S1, 0, [op], 0.45); rustication(b, -h, h, L1, S1, 0, [{ ...op, w: 2.4, h: 3.8 }], { course: 0.48, out: 0.07 }); voussoirs(b, op, 0, 0.4, 0.1, 9);
      windowFill(b, op, 0, { depth: 0.45, surround: 0, sill: false, door: true, frame: C.door, trimMat: 'stone', trim: C.base });
      const o2: Opening = { x: 0, y: L2 + 0.55, w: 1.45, h: 2.5 };
      b.mat('stone', C.base); b.wall(-h, h, L2, S2, 0, [o2], 0.35); rustication(b, -h, h, L2, S2, 0, [{ ...o2, w: 2.0, y: o2.y - 0.3, h: 3.1 }], { course: 0.5, out: 0.045 });
      windowFill(b, o2, 0, { depth: 0.35, surround: 0.22, frame: C.frame, rows: 3, rng, lit: 1, trimMat: 'stone', trim: C.trim, keystone: true });
      // upper storey: tall door-window with balcony, two round niches above it
      const o3: Opening = { x: 0, y: L3 + 0.12, w: 1.55, h: 2.7 };
      const n1: Opening = { x: -0.86, y: 12.33, w: 1.26, h: 1.26, arch: true }, n2: Opening = { ...n1, x: 0.86 };
      b.mat('plaster', C.wall); b.wall(-h, h, L3, S3, 0, [o3], 0.3);
      windowFill(b, o3, 0, { depth: 0.3, surround: 0.18, frame: C.frame, rows: 3, rng, lit: 1, trim: C.trim, head: 'cornice', sill: false });
      for (const n of [n1, n2]) b.at({ x: n.x, y: n.y + 0.63 + 0.08, z: 0 }, () => {
        b.mat('plaster', C.inner); b.at({ rx: Math.PI / 2 }, () => b.lathe([[0, 0.012], [0.63, 0.012]], 28)); b.mat('stone', C.trim); b.at({ rx: Math.PI / 2 }, () => b.lathe([[0.6, 0], [0.6, 0.05], [0.64, 0.14], [0.74, 0.17], [0.8, 0.1], [0.82, 0]], 28));
        b.color(0xcdb98c); b.at({ rx: Math.PI / 2 }, () => b.lathe([[0, 0.02], [0.6, 0.02]], 28));
      });
      const names = s < 0 ? ['bust_pushkin', 'bust_glinka'] : ['bust_griboyedov', 'bust_gogol'];
      put(sp, names[0], m.clone().multiply(placement({ x: n1.x, y: 12.92, z: 0.13, s: 1.35 }))); put(sp, names[1], m.clone().multiply(placement({ x: n2.x, y: 12.92, z: 0.13, s: 1.35 })));
      b.mat('stone', C.trim); for (const q of [-1, 1]) { b.box(q * (h - 0.0), L3, 0, q * (h - 0.36), S3 - 0.3, 0.13, 'b'); b.box(q * h, S3 - 0.3, 0, q * (h - 0.42), S3, 0.2, ''); }
      b.box(-1.15, L3 - 0.12, 0, 1.15, L3 + 0.05, 0.7, ''); balusterRow(b, sp, m, -1.1, 1.1, L3 + 0.05, 0.58, 0.8, 0.24);
      // attic above the cornice
      b.mat('plaster', C.wall); b.box(-h, CORN, -4, h, 18.0, -0.25, 'bn'); b.mat('stone', C.trim); b.sweep(PROFILES.cornice(0.45, 0.35), [h, -0.25, -h, -0.25], 17.6);
      b.at({ y: 16.6, z: -0.22 }, () => 0);
      put(sp, 'festoon', m.clone().multiply(placement({ y: 17.1, z: -0.25, s: 1.3 })));
    });
  }
  yield;
  // ── lower tier walls: front arch and side arches (the carriage passes through)
  const front: Opening = { x: 0, y: FLOOR, w: 4.7, h: 5.85, arch: true };
  b.mat('stone', C.base).grounded(0, 2, 0.75, () => {
    b.at({ z: PORT_Z }, () => { b.wall(-PORT, PORT, -0.6, 7, 0, [front], 1.15); rustication(b, -PORT, PORT, 1.0, 6.9, 0, [{ ...front, w: 5.6, h: 6.2 }], { course: 0.49, out: 0.07 }); voussoirs(b, front, 0, 0.62, 0.13, 13); });
    b.at({ z: PORT_Z - 1.15 }, () => { b.at({ ry: Math.PI }, () => b.wall(-PORT + 0.9, PORT - 0.9, 0, 7, 0, [front], 0)); });
    for (const s of [-1, 1]) b.at({ x: s * PORT, z: PORT_Z / 2, ry: s * Math.PI / 2 }, () => { const o: Opening = { x: 0, y: 0.25, w: 4.2, h: 5.4, arch: true }; b.wall(-PORT_Z / 2, PORT_Z / 2, -0.6, 7, 0, [o], 0.9); rustication(b, -PORT_Z / 2, PORT_Z / 2, 1.0, 6.9, 0, [{ ...o, w: 5.0, h: 5.75 }], { course: 0.49, out: 0.07 }); voussoirs(b, o, 0, 0.5, 0.12, 11); });
    for (const s of [-1, 1]) b.at({ x: s * (PORT - 0.9), z: (PORT_Z - 1.15) / 2, ry: -s * Math.PI / 2 }, () => b.wall(-(PORT_Z - 1.15) / 2, (PORT_Z - 1.15) / 2, 0, 7, 0, [{ x: s * 0.575, y: 0.25, w: 4.2, h: 5.4, arch: true }], 0));
  });
  b.mat('plaster', C.inner); b.quad([-PORT, 6.95, 0], [PORT, 6.95, 0], [PORT, 6.95, PORT_Z], [-PORT, 6.95, PORT_Z], 0.8);
  b.mat('stone', C.trim); for (const r of [1.5, 2.2]) b.at({ y: 6.94, z: 3.1, rx: Math.PI }, () => b.lathe([[r, 0], [r, 0.08], [r + 0.16, 0.08], [r + 0.16, 0]], 36));
  yield;
  // foyer wall with three doors under the porch
  const doors = [-3.4, 0, 3.4].map((x): Opening => ({ x, y: FLOOR, w: 2.1, h: 4.1, arch: true }));
  b.mat('stone', C.base); b.at({ z: 0.02 }, () => b.wall(-PORT + 0.9, PORT - 0.9, 0, 7, 0, doors, 0.3));
  for (const d of doors) b.at({ z: 0.02 }, () => { windowFill(b, { ...d, y: d.y + 2.55, h: d.h - 2.55 }, 0, { depth: 0.3, surround: 0, sill: false, frame: C.door, rng, lit: 1, rows: 1, cols: 3 }); b.mat('wood', C.door); b.box(d.x - 1.05, d.y, -0.24, d.x + 1.05, d.y + 2.6, -0.16, 'b'); for (const q of [-0.52, 0.52]) { b.mat('glass').color(C.night, 0.8); b.quad([d.x + q - 0.34, d.y + 0.9, -0.15], [d.x + q + 0.34, d.y + 0.9, -0.15], [d.x + q + 0.34, d.y + 2.3, -0.15], [d.x + q - 0.34, d.y + 2.3, -0.15]); b.mat('brass', 0xd8b060); b.box(d.x + q * 0.12 - 0.02, d.y + 1.0, -0.16, d.x + q * 0.12 + 0.02, d.y + 1.4, -0.08, 'n'); b.mat('wood', C.door); b.box(d.x + q - 0.36, d.y + 0.15, -0.16, d.x + q + 0.36, d.y + 0.75, -0.11, 'n'); } b.mat('stone', C.trim); archivolt(b, d, 0, 0.22, 0.1, 14, 2.9); });
  // projecting pedestals with paired Tuscan columns below
  for (const s of [-1, 1]) {
    const cx = s * 5.03; b.mat('granite', C.granite); b.block(cx, -0.6, 7.82, 2.25, 1.55, 1.35, 0.05);
    b.mat('stone', C.base); b.block(cx, 0.95, 7.8, 2.1, 0.75, 1.2, 0.04); b.mat('stone', C.trim); b.box(cx - 1.12, 1.68, PORT_Z, cx + 1.12, 1.85, 8.48, '');
    for (const q of [-0.5, 0.5]) sp.tuscan.push(placement({ x: cx + q, y: 1.85, z: 7.87, sx: 1.42, sz: 1.42, sy: 5.15 / 2.8 }));
  }
  const path = [PORT, 0, PORT, PORT_Z, 5.98, PORT_Z, 5.98, PORT_Z2, 4.09, PORT_Z2, 4.09, PORT_Z, -4.09, PORT_Z, -4.09, PORT_Z2, -5.98, PORT_Z2, -5.98, PORT_Z, -PORT, PORT_Z, -PORT, 0];
  b.mat('stone', C.trim); entablature(b, path, 7, { h: 2.0, proj: 0.55, dentils: false }); b.prism([...path], 7.0, 9.02, { sides: false, bottom: true }); 
  for (const s of [-1, 1]) b.at(I, () => { for (let i = 0; i < 1; i++) put(sp, 'keymask', placement({ x: 0, y: 6.55, z: PORT_Z + 0.12, s: 1.25 })); void s; });
  yield;
  // ── upper tier: giant arch between coupled Corinthian columns
  const y0 = 9.02, zw = 6.75; const arch: Opening = { x: 0, y: y0, w: 5.3, h: 7.35, arch: true };
  b.mat('plaster', C.wall); b.at({ z: zw }, () => b.wall(-PORT + 0.2, PORT - 0.2, y0, 17, 0, [arch], 0.9)); b.at({ z: zw - 0.9, ry: Math.PI }, () => b.wall(-PORT + 0.2, PORT - 0.2, y0, 17, 0, [arch], 0));
  b.mat('stone', C.trim); b.at({ z: zw }, () => { archivolt(b, arch, 0, 0.5, 0.16, 20, 0.001); for (const s of [-1, 1]) { b.box(s * 2.65, 13.4, 0, s * 3.75, 13.72, 0.2, ''); b.box(s * 2.65, y0, 0, s * 3.2, 13.42, 0.1, 'b'); } });
  for (const s of [-1, 1]) { const o: Opening = { x: 0, y: y0, w: 3.7, h: 6.6, arch: true }; const zc = zw / 2 - 0.1; b.mat('plaster', C.wall); b.at({ x: s * (PORT - 0.2), z: zc, ry: s * Math.PI / 2 }, () => { b.wall(s > 0 ? -zc - 0.2 : -zc, s > 0 ? zc : zc + 0.2, y0, 17, 0, [o], 0.8); b.mat('stone', C.trim); archivolt(b, o, 0, 0.36, 0.12, 16, 0.001); }); b.mat('plaster', C.inner); b.at({ x: s * (PORT - 1.0), z: zc, ry: -s * Math.PI / 2 }, () => b.wall(-zc - 0.2, zc, y0, 17, 0, [o], 0));
    balusterRow(b, sp, placement({ x: s * (PORT - 0.55), z: zc, ry: s * Math.PI / 2 }), -1.8, 1.8, y0, 0, 0.95, 0.26); }
  b.mat('stone', C.trim); balusterRow(b, sp, placement({ z: zw - 0.4 }), -2.6, 2.6, y0, 0, 0.95, 0.27);
  b.mat('plaster', C.inner); b.quad([-PORT, 16.98, 0], [PORT, 16.98, 0], [PORT, 16.98, zw], [-PORT, 16.98, zw], 0.85);
  yield;
  const big: Opening = { x: 0, y: y0 + 0.2, w: 4.4, h: 6.9, arch: true }, sideW = [-3.95, 3.95].map((x): Opening => ({ x, y: y0 + 0.2, w: 1.35, h: 4.6, arch: true }));
  b.at({ z: 0.05 }, () => { b.mat('plaster', C.inner); b.wall(-PORT + 0.2, PORT - 0.2, y0, 17, 0, [big, ...sideW], 0.3); windowFill(b, big, 0, { depth: 0.3, surround: 0.3, frame: C.frame, rows: 5, cols: 4, rng, lit: 1, sill: false, trim: C.trim, keystone: true }); for (const w of sideW) windowFill(b, w, 0, { depth: 0.3, surround: 0.16, frame: C.frame, rows: 4, cols: 2, rng, lit: 1, sill: false, trim: C.trim }); });
  for (const s of [-1, 1]) {
    const cx = s * 5.03; b.mat('stone', C.trim); b.block(cx, y0, 7.72, 2.02, 0.95, 1.18, 0.03); b.box(cx - 1.06, y0 + 0.93, 7.0, cx + 1.06, y0 + 1.08, 8.38, '');
    b.mat('stone', C.trim); b.box(cx - 0.95, y0, zw, cx + 0.95, 17, zw + 0.12, 'nb');
    for (const q of [-0.5, 0.5]) sp.corinthian.push(placement({ x: cx + q, y: y0 + 1.08, z: 7.78 }));
  }
  entablature(b, path, 17, { h: 1.75, proj: 0.7, modillions: true }); b.prism([...path], 17, 18.76, { sides: false, bottom: true });
  yield;
  // ── attic with the dates, stepped blocking course, pedestal
  const az = 6.7; b.mat('plaster', C.wall); b.box(-5.95, 18.75, -2.5, 5.95, 22.3, az, 'b'); b.mat('stone', C.trim);
  b.sweep(PROFILES.base(0.4, 0.16), [5.95, -2.5, 5.95, az, -5.95, az, -5.95, -2.5], 18.75); b.sweep(PROFILES.cornice(0.85, 0.55), [5.95, -2.5, 5.95, az, -5.95, az, -5.95, -2.5], 21.7);
  for (const x of [-5.45, -3.1, 3.1, 5.45]) { b.box(x - 0.42, 19.15, az, x + 0.42, 21.7, az + 0.14, 'n'); }
  b.box(-2.55, 19.3, az, 2.55, 21.55, az + 0.06, 'n'); b.color(0xe9dfc6); b.box(-2.4, 19.45, az, 2.4, 21.4, az + 0.075, 'n');
  b.mat('gold', C.gold); roman(b, 'MDCCCLXXXIV', 0, 20.78, az + 0.075, 0.42); roman(b, 'MDCCCLXXXVII', 0, 20.13, az + 0.075, 0.42); roman(b, 'MCMXXV - MCMLXVII', 0, 19.6, az + 0.075, 0.26);
  for (const s of [-1, 1]) { put(sp, 'festoon', placement({ x: s * 4.27, y: 21.0, z: az + 0.02, s: 0.92 })); put(sp, 'keymask', placement({ x: s * 4.27, y: 20.0, z: az, s: 0.8 })); for (const z of [1.4, 4.4]) put(sp, 'festoon', placement({ x: s * 5.96, y: 20.6, z, ry: s * Math.PI / 2, s: 1.35 })); }
  b.mat('stone', C.trim); b.block(0, 22.3 + 0.27, 2.1, 10.6, 0.85, 8.2, 0.1); b.block(0, 23.4, 3.0, 7.0, 0.62, 7.0, 0.08); b.block(0, 24.0, 3.7, 5.26, 0.85, 5.6, 0.06); b.sweep(PROFILES.cornice(0.3, 0.2), [2.63, 0.9, 2.63, 6.5, -2.63, 6.5, -2.63, 0.9], 24.6);
  yield;
  // sculpture: scale 1.35 -> Melpomene ≈ 3 m, panthers ≈ 2.6 m long
  const Y = 24.88, k = 1.55; b.mat('stone', C.trim); b.block(0, Y - 0.05, 2.1, 3.3, 1.15, 3.1, 0.08); b.sweep(PROFILES.cornice(0.22, 0.14), [1.65, 0.55, 1.65, 3.65, -1.65, 3.65, -1.65, 0.55], Y + 0.88); put(sp, 'melpomene', placement({ y: Y + 1.08, z: 2.3, s: k }));
  [-1.62, -0.56, 0.56, 1.62].forEach((x, i) => put(sp, i % 2 ? 'panther' : 'panther2', placement({ x: x, y: Y + 0.0, z: 5.05 + (i === 0 || i === 3 ? -0.25 : 0.15), ry: [-0.16, -0.05, 0.05, 0.16][i], s: 1.42, sx: i > 1 ? -1.42 : 1.42 })));
  for (const s of [-1, 1]) { b.mat('stone', C.trim); b.block(s * 5.0, 18.75, 7.55, 2.3, 0.65, 1.7, 0.05); put(sp, s < 0 ? 'orpheus' : 'terpsichore', placement({ x: s * 5.0, y: 19.4, z: 7.6, s: 1.28, ry: s * 0.12 })); }
  for (const s of [-1, 1]) for (const z of [-0.8, 5.4]) put(sp, 'putto', placement({ x: s * 4.6, y: 23.4, z, ry: s * 0.6, s: 1.5 }));
  // ── terrace, steps, Comedy and Tragedy
  b.mat('granite', C.granite); b.box(-PORT + 0.2, -0.8, -0.2, PORT - 0.2, FLOOR, PORT_Z + 0.3, 'b');
  for (let i = 0; i < 3; i++) b.block(0, -0.8, 7.5 + 0, 7.6, 0.8 + 0.45 - i * 0.15, 2 * (1.0 + i * 0.4), 0.02);
  for (const s of [-1, 1]) { const x0 = s * (PORT - 0.25), x1 = s * (PORT + 3.4); b.quad([x0, FLOOR, 5.8], [x1, 0.03, 5.8], [x1, 0.03, 1.4], [x0, FLOOR, 1.4]); if (s < 0) b.quad([x0, FLOOR, 1.4], [x1, 0.03, 1.4], [x1, 0.03, 5.8], [x0, FLOOR, 5.8]); for (const z of [1.25, 5.95]) b.box(x0, -0.6, z - 0.15, x1, 0.52, z + 0.15); }
  for (const s of [-1, 1]) {
    const x = s * 5.1, z = 10.15; b.mat('granite', C.granite); b.block(x, -0.6, z, 3.0, 1.0, 2.3, 0.05); b.block(x, 0.4, z, 2.7, 0.3, 2.0, 0.06); b.mat('granite', 0xb3aba0); b.block(x, 0.7, z, 2.3, 1.55, 1.62, 0.03); b.mat('stone', C.trim);
    b.sweep(PROFILES.cornice(0.28, 0.2), [x + 1.15, z - 0.81, x + 1.15, z + 0.81, x - 1.15, z + 0.81, x - 1.15, z - 0.81], 2.25, { closed: true }); b.box(x - 1.15, 2.3, z - 0.81, x + 1.15, 2.53, z + 0.81);
    b.mat('gold', C.gold); 
    put(sp, s < 0 ? 'comedy' : 'tragedy', placement({ x, y: 2.53, z, s: 1.16, ry: s * -0.1 }));
  }
  yield;
  // hanging lantern in the porch + candelabra on the terrace
  b.mat('bronze', C.bronze); b.tube([[0, 6.9, 3.1], [0, 5.6, 3.1]], 0.025, 5); b.mat('lampglass', 0xffe2b0); b.ellipsoid(0, 5.2, 3.1, 0.34, 0.42, 0.34, 12, 8); b.mat('bronze', C.bronze); b.at({ y: 5.2, z: 3.1 }, () => { b.lathe([[0.36, -0.05], [0.37, 0.05]], 12); b.lathe([[0.2, 0.38], [0.05, 0.5]], 10); });
  sp.lamps.push({ x: 0, y: 5.2, z: 3.1, color: 0xffc98a, range: 10, intensity: 1.0, kind: 'bulb', role: 'heritage', size: 1.1 });
  for (const [x, z] of [[-8.7, 11.4], [8.7, 11.4], [-13.6, 5.6], [13.6, 5.6]]) b.at({ x, z }, () => { b.mat('granite', C.granite); b.block(0, -0.8, 0, 1.0, 1.15, 1.0, 0.05); b.at({ y: 0.35 }, () => { for (const g of castIronLamp(b, { globes: 5, h: 4.6, arm: 0.6, r: 0.2 })) if (g[0] === 0) sp.lamps.push({ x, y: g[1] + 0.35, z, color: 0xffd9a0, range: 19, intensity: 1.1, kind: 'bulb', role: 'heritage', size: 1.6 }); }); });
  // uplighting of the portico, and of Melpomene over everything
  for (const s of [-1, 1]) sp.lamps.push({ x: s * 2.6, y: 27.2, z: 6.2, color: 0xffc078, range: 8, intensity: 0.7, kind: 'facade', size: 0.01 });
  for (const s of [-1, 1]) { sp.lamps.push({ x: s * 5.0, y: 10.3, z: 9.3, color: 0xffb25c, range: 11, intensity: 1.0, kind: 'facade', size: 0.01 }, { x: s * 3.4, y: 19.2, z: 9.4, color: 0xffc078, range: 10, intensity: 0.9, kind: 'facade', size: 0.01 }, { x: s * 3.6, y: 23.9, z: 8.0, color: 0xffd9a8, range: 8, intensity: 1.0, kind: 'facade', size: 0.01 }, { x: s * 3.2, y: 11, z: 3.4, color: 0xffb25c, range: 8, intensity: 0.9, kind: 'facade', size: 0.01 }, { x: s * 5.1, y: 0.8, z: 13, color: 0xffc078, range: 8, intensity: 0.9, kind: 'facade', size: 0.01 }); }
}
void column;
