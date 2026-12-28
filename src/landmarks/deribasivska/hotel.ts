// Велика Московська, Дерибасівська 29 (Lev Vlodek): five storeys, stucco faces, wavy gables and a corner turret. An interpretation on the real footprint.
import * as THREE from 'three';
import { Mason, Frame, windowFill, entablature, rustication, sculpt, PROFILES, type Opening, type V2, type V3 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import { mascaron } from '../centre_lib/figures';

export const RING = [-438.572, 423.312, -440.453, 442.743, -456.154, 441.242, -457.137, 451.402, -484.386, 448.779, -481.492, 418.887];
const CREAM = 0xe9d3a4, PALE = 0xf7efdc, ROSE = 0xd9b98a, F0 = 4.7, FH = 3.62, TOP = F0 + FH * 4 + 0.35;
export const EAVE = TOP + 1.15;
const N = 13;
export const hotelFrame = (y: number) => Frame.edge(RING[10], RING[11], RING[0], RING[1], { x: -460, z: 435 }, y);
const bump = (i: number) => (i < 2 || i > 10 || (i > 4 && i < 8) ? 0.38 : 0);
/** wavy gable silhouette, width w, height h */
function gable(b: Mason, x: number, w: number, h: number, z: number, y: number) {
  const s = new THREE.Shape(), a = w / 2; s.moveTo(-a, 0); s.lineTo(a, 0); s.lineTo(a, h * 0.22); s.bezierCurveTo(a * 0.92, h * 0.5, a * 0.62, h * 0.3, a * 0.56, h * 0.62); s.bezierCurveTo(a * 0.5, h * 0.95, a * 0.2, h, 0, h); s.bezierCurveTo(-a * 0.2, h, -a * 0.5, h * 0.95, -a * 0.56, h * 0.62); s.bezierCurveTo(-a * 0.62, h * 0.3, -a * 0.92, h * 0.5, -a, h * 0.22); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: false, curveSegments: 10 }), g2 = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false, curveSegments: 10 });
  b.mat('stone', PALE); b.at({ x, y, z: z - 0.4 }, () => { b.geometry(g); }); b.mat('plaster', CREAM); b.at({ x, y: y + 0.12, z: z - 0.1, sx: 0.88, sy: 0.86 }, () => { b.geometry(g2); }); g.dispose(); g2.dispose();
  b.mat('stone', PALE); for (let k = 0; k < 14; k++) { const t = (k / 14) * 6.2832; b.ellipsoid(x + Math.sin(t) * h * 0.21, y + h * 0.52 + Math.cos(t) * h * 0.21, z + 0.05, 0.085, 0.085, 0.07, 7, 5); } b.mat('glass').color(0xffc46b, 0.6); b.at({ x, y: y + h * 0.52, z: z + 0.03, rx: Math.PI / 2 }, () => { b.lathe([[h * 0.16, 0], [0, 0.005]], 18); });
  b.mat('stone', PALE); for (const q of [-1, 1]) b.lathe([[0.24, y + h * 0.2], [0.24, y + h * 0.3], [0.12, y + h * 0.36], [0.28, y + h * 0.55], [0.1, y + h * 0.72], [0, y + h * 0.82]], 10, { cx: x + q * (a - 0.2), cz: z - 0.22 });
}
export function hotel(low = false) {
  const b = new Mason('plaster'), f = hotelFrame(0), L = f.length, bay = L / N, rng = rngFor('w38427777'), masc: THREE.Matrix4[] = [], X = (i: number) => -L / 2 + bay * (i + 0.5), ring = f.ringLocal(RING), balcony: V3[] = [];
  b.mat('plaster', CREAM);
  if (low) { b.prism(ring, -1, EAVE, {}); b.mat('stone', PALE); for (const [i, w] of [[1, 6.4], [6.5, 9.6], [12, 6.4]]) b.box(-L / 2 + i * bay - w / 2, 0, 0, -L / 2 + i * bay + w / 2, EAVE + 1.8, 0.38); }
  else {
    b.mat('tin', 0x8a5148); b.cap([ring], EAVE - 0.35);
    // front: every bay is its own wall panel so that the three avant-corps can step forward
    for (let i = 0; i < N; i++) { const z = bump(i), x = X(i), o: Opening[] = [i === 6 ? { x: 0, y: 0.15, w: 2.0, h: 3.7, arch: true } : { x: 0, y: 0.55, w: 2.35, h: 3.2, rise: 0.5 }]; for (let k = 0; k < 4; k++) o.push({ x: 0, y: F0 + FH * k + (k === 0 || k === 2 ? 0.35 : 0.75), w: 1.35, h: k === 0 || k === 2 ? 2.55 : 2.1, ...(k === 3 ? { arch: true } : k === 1 ? {} : { rise: 0.3 }) } as Opening);
      b.at({ x, z }, () => { b.mat('plaster', z ? CREAM : ROSE); b.wall(-bay / 2, bay / 2, 0, TOP, 0, o, 0.32); if (z) for (const s of [-1, 1]) if (!bump(i + s) || i + s < 0 || i + s >= N) { const q = (s * bay) / 2, A: V3 = [q, 0, 0], B: V3 = [q, 0, -z], C: V3 = [q, TOP, -z], D: V3 = [q, TOP, 0]; if (s > 0) b.quad(A, B, C, D); else b.quad(B, A, D, C); }
        b.mat('stone', 0xdccaa4); rustication(b, -bay / 2, bay / 2, 0.5, F0 - 0.35, 0, [o[0]], { course: 0.46, out: 0.05 }); o.forEach((q, k) => windowFill(b, q, 0, { depth: 0.32, trimMat: 'stone', trim: PALE, surround: k ? 0.17 : 0.1, door: k === 0 && i === 6, sill: k > 0, head: k === 2 ? 'cornice' : 'none', keystone: k === 0 || k === 4, cols: k ? 2 : 3, rows: k ? 3 : 2, frame: k ? 0xeee6d4 : 0x4a3524, lit: k ? 0.45 : 1, rng }));
        b.mat('stone', PALE); if (z) for (const s of [-1, 1]) { b.box(s * (bay / 2 - 0.26) - 0.2, F0, 0, s * (bay / 2 - 0.26) + 0.2, TOP, 0.1, ''); for (let k = 0; k < 4; k++) b.ellipsoid(s * (bay / 2 - 0.26), F0 + FH * (k + 1) - 0.55, 0.1, 0.15, 0.3, 0.09, 9, 6); } b.at({ y: F0 + FH * 3 + 0.05, z: 0.02 }, () => { for (let j = -3; j <= 3; j++) b.ellipsoid(j * 0.2, 0.1 - 0.3 * (1 - (j / 3.4) ** 2), 0.04, 0.12, 0.1, 0.08, 7, 5); }); });
      masc.push(new THREE.Matrix4().makeTranslation(x, F0 + FH * 1 - 0.18 + 0.05, z + 0.02).multiply(new THREE.Matrix4().makeScale(0.8, 0.8, 0.8))); if (z) masc.push(new THREE.Matrix4().makeTranslation(x, TOP - 0.15, z + 0.02));
      if (i % 2 === 0 || i === 5 || i === 7) balcony.push([x, F0 + 0.32, z]); if (z) balcony.push([x, F0 + FH * 2 + 0.32, z]); }
    for (const [i0, i1] of [[0, 2], [2, 5], [5, 8], [8, 11], [11, 13]]) { const z = bump(i0), x0 = -L / 2 + i0 * bay, x1 = -L / 2 + i1 * bay, p = [x1, z, x0, z]; b.mat('stone', PALE); b.sweep(PROFILES.string(0.32, 0.24), p, F0 - 0.34); b.sweep(PROFILES.string(0.18, 0.12), p, F0 + FH * 2 - 0.05); entablature(b, p, TOP, { h: 1.15, proj: 0.75, modillions: true, caps: true }); b.mat('granite', 0x8b867e); b.sweep([[0.12, -0.8], [0.12, 0.42], [0, 0.5]], p, 0); }
    gable(b, X(0) + bay / 2, bay * 2 - 0.2, 2.9, 0.38, EAVE); gable(b, X(6), bay * 3 - 0.2, 4.0, 0.38, EAVE);
    // iron balconies
    for (const [x, y, z] of balcony) b.at({ x, y, z }, () => { b.mat('stone', PALE); b.box(-1.05, -0.16, 0, 1.05, 0, 0.85, ''); for (const s of [-1, 1]) b.quad([s * 0.75 + 0.09, -0.16, 0.7], [s * 0.75 - 0.09, -0.16, 0.7], [s * 0.75 - 0.09, -0.65, 0.02], [s * 0.75 + 0.09, -0.65, 0.02]); b.mat('iron', 0x1f2624); const n = 13; for (let k = 0; k <= n; k++) { const u = -1.0 + (2 * k) / n; b.bar([u, 0, 0.78], [u, 0.45, 0.78 + 0.13], 0.016); b.bar([u, 0.45, 0.91], [u, 0.95, 0.78], 0.016); } b.bar([-1.02, 0.97, 0.78], [1.02, 0.97, 0.78], 0.045); b.bar([-1.02, 0.06, 0.78], [1.02, 0.06, 0.78], 0.028); for (const s of [-1, 1]) { b.bar([s * 1.0, 0.97, 0], [s * 1.0, 0.97, 0.78], 0.04); for (let k = 1; k < 5; k++) b.bar([s * 1.0, 0, k * 0.17], [s * 1.0, 0.97, k * 0.17], 0.016); } });
    // the other walls, plainer
    for (let e = 0; e < ring.length / 2 - 1; e++) { const w = Frame.edge(ring[e * 2], ring[e * 2 + 1], ring[e * 2 + 2], ring[e * 2 + 3], { x: 0, z: -14 }), n = Math.max(1, Math.round(w.length / 3.5)), bw = w.length / n, side = e === 4, o: Opening[] = []; for (let i = 0; i < n; i++) { const x = -w.length / 2 + bw * (i + 0.5); o.push({ x, y: 1.0, w: 1.4, h: 2.5, rise: 0.3 }); for (let k = 0; k < 4; k++) o.push({ x, y: F0 + FH * k + 0.75, w: 1.2, h: 2.1 }); }
      b.at(w.matrix, () => { b.mat('plaster', side ? CREAM : 0xd9c69c); b.wall(-w.length / 2, w.length / 2, -0.8, TOP, 0, o, 0.25); for (const q of o) windowFill(b, q, 0, { depth: 0.25, trimMat: 'stone', trim: PALE, surround: side ? 0.13 : 0, rows: 2, sill: side, lit: 0.4, rng }); b.mat('stone', PALE); entablature(b, [w.length / 2, 0, -w.length / 2, 0], TOP, { h: 1.15, proj: 0.6, caps: true }); if (side) b.sweep(PROFILES.string(0.32, 0.2), [w.length / 2, 0, -w.length / 2, 0], F0 - 0.34); }); }
    b.mat('plaster', 0xb0654c); for (let k = 0; k < 5; k++) { const x = -15 + k * 7.4, z = -7 - (k % 2) * 6; b.box(x - 0.6, EAVE - 0.4, z - 0.35, x + 0.6, EAVE + 1.4, z + 0.35); b.box(x - 0.68, EAVE + 1.4, z - 0.42, x + 0.68, EAVE + 1.55, z + 0.42, ''); }
  }
  // corner turret with an onion-shouldered dome
  const tx = X(12) - bay / 2 + 0.1, tz = -2.75, s = low ? 8 : 24, dome: V2[] = [[3.0, EAVE + 5.2], [3.12, EAVE + 5.9], [2.9, EAVE + 6.9], [2.1, EAVE + 8.0], [1.2, EAVE + 8.8], [0.7, EAVE + 9.5], [0.55, EAVE + 10.2]];
  b.mat('plaster', CREAM); if (low) b.lathe([[2.8, EAVE - 1], [2.8, EAVE + 5]], s, { cx: tx, cz: tz }); else { const n = 8, r = 2.72, w = 2 * r * Math.tan(Math.PI / n); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, o: Opening = { x: 0, y: EAVE + 1.1, w: 1.05, h: 2.8, arch: true }; b.at({ x: tx + Math.sin(a) * r, z: tz + Math.cos(a) * r, ry: a }, () => { b.mat('plaster', CREAM); b.wall(-w / 2, w / 2, EAVE - 0.6, EAVE + 4.4, 0, [o], 0.25); windowFill(b, o, 0, { depth: 0.25, trimMat: 'stone', trim: PALE, surround: 0.15, keystone: true, rows: 3, lit: 1, rng }); b.mat('stone', PALE); b.box(-w / 2 - 0.12, EAVE - 0.4, -0.1, -w / 2 + 0.12, EAVE + 4.4, 0.12, ''); }); } const c: number[] = []; for (let i = 0; i < 24; i++) { const a = -(i / 24) * Math.PI * 2; c.push(tx + Math.cos(a) * 2.9, tz - Math.sin(a) * 2.9); } b.mat('stone', PALE); entablature(b, c, EAVE + 4.3, { h: 0.95, proj: 0.5, closed: true, dentils: true }); }
  b.mat('tin', 0x6f8c80); b.lathe(dome, s, { cx: tx, cz: tz }); b.mat('stone', PALE); b.lathe([[0.75, EAVE + 10.2], [0.75, EAVE + 10.4], [0.5, EAVE + 10.45], [0.5, EAVE + 11.5], [0.8, EAVE + 11.6], [0.8, EAVE + 11.75]], low ? 6 : 14, { cx: tx, cz: tz }); b.mat('tin', 0x6f8c80); b.lathe([[0.75, EAVE + 11.75], [0.6, EAVE + 12.3], [0.12, EAVE + 13], [0.05, EAVE + 15.2], [0, EAVE + 15.3]], low ? 6 : 14, { cx: tx, cz: tz });
  const m = new Mason('stone', PALE); if (!low) { const q = mascaron(); sculpt(m, q.f, q.bounds, 0.034); }
  return { b, m, masc };
}
