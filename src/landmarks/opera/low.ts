// Far version (≤ 8k triangles): true massing, cornices, arcade rhythm painted with a few quads, domes, the quadriga as blocks.
import type * as THREE from 'three';
import { Mason, PROFILES, alongPath, placement, pediment, column } from '@/systems/landmarks/kit';
import { CORN, FRONT, L2, L3, S3, PORT, PORT_Z, PORT_Z2, S2, TOWER_X, TOWER_Z0, TOWER_Z1, UP, PARA, RIS_X, RIS_Z, PORCH_X, WING_X, WING_Z0, WING_Z1, FLANK_X, BACK_Z, ARC_BAYS, P2, arcPt, hallRing, offsetRing, outline } from './plan';
import { C, facet, type Spots } from './facade';
import { clipHall } from './building';
export function buildLow(b: Mason, sp?: Spots) {
  const O = outline(); b.mat('stone', C.base); b.prism(O, -3, L3, { top: false }); b.mat('plaster', C.wall); b.prism(O, L3, CORN, { top: false }); b.mat('stone', C.trim); b.color(C.trim, 0.9); b.prism(O, CORN, PARA, { top: false }); b.color(C.trim); b.sweep([[0.08, 0], [0.08, 0.14], [-0.4, 0.14]], O, PARA, { closed: true });
  b.sweep([[0, 0], [0.35, 0.5], [0.35, 0.9], [0, 0.9]], O, S2, { closed: true }); b.sweep([[0, 0], [0.2, 0.7], [0.7, 1.0], [0.7, 1.4], [0, 1.4]], O, 14.1, { closed: true });
  b.mat('tin', C.zinc); { const eave = offsetRing(O, -0.45), at = new Set<string>(); for (let i = 0; i < eave.length; i += 2) at.add(eave[i] + ',' + eave[i + 1]); b.cap([eave, [...clipHall(hallRing(2)), TOWER_X, TOWER_Z0, TOWER_X, TOWER_Z1, -TOWER_X, TOWER_Z1, -TOWER_X, TOWER_Z0]], (x, z) => (at.has(x + ',' + z) ? CORN + 0.35 : UP), 1); }
  const quad = (w: number, y0: number, y1: number, z: number, x = 0) => b.quad([x - w, y0, z], [x + w, y0, z], [x + w, y1, z], [x - w, y1, z]);
  /** round-headed: the arch in three strips */
  const round = (w: number, y0: number, y1: number, z: number, x = 0) => { const s = y1 - w; quad(w, y0, s, z, x); for (let i = 0; i < 3; i++) { const a = i * Math.PI / 6, c = a + Math.PI / 6; b.quad([x - w * Math.cos(a), s + w * Math.sin(a), z], [x + w * Math.cos(a), s + w * Math.sin(a), z], [x + w * Math.cos(c), s + w * Math.sin(c), z], [x - w * Math.cos(c), s + w * Math.sin(c), z]); } };
  const dark = () => b.mat('glass').color(0xffb45a, 0.8);
  const pane = (a: P2, c: P2, open: boolean) => { const f = facet(a, c), h = f.w / 2; b.at(f.m, () => {
    dark(); round(1.17, 0.9, 3.85, 0.03);
    if (!open) { quad(0.65, 5.35, 7.5, 0.03); round(0.85, 10.05, 13.25, 0.03); b.mat('stone', C.trim); for (const s of [-1, 1]) b.box(s * h, L3, 0, s * (h - 0.4), S3, 0.13, 'bn'); return; }
    // loggias: shaded back wall, dark window in it, the pairs of columns white in front
    b.mat('stone', C.base).color(C.base, 0.66); quad(h - 0.7, 4.7, S2, 0.03); dark(); quad(0.78, 4.7, 7.45, 0.06);
    b.mat('plaster', C.inner).color(C.inner, 0.7); round(Math.min(1.65, h - 0.81), L3, 13.62, 0.03); dark(); round(0.97, 9.06, 13.06, 0.06);
    b.mat('stone', C.trim); for (const s of [-1, 1]) { const x = s * (h - 0.42); b.box(x - 0.21, L3 + 0.85, 0, x + 0.21, S3, 0.3, 'bnt'); b.box(x - 0.2, L2 + 0.7, 0, x + 0.2, S2, 0.22, 'bnt'); }
    b.color(C.trim, 0.86); b.box(-h, L3, 0, h, L3 + 0.85, 0.2, 'bnwe'); b.box(-h, L2, 0, h, L2 + 0.7, 0.16, 'bnwe');
  }); };
  const both = (a: P2, c: P2, o: boolean) => { pane(a, c, o); pane([-c[0], c[1]], [-a[0], a[1]], o); };
  for (let k = 0; k < ARC_BAYS; k++) both(arcPt(k), arcPt(k + 1), true); for (let i = 0; i < 3; i++) both([WING_X, -28.8 - i * 5.26], [WING_X, -34.1 - i * 5.26], true); for (let i = 0; i < 7; i++) both([FLANK_X, WING_Z1 - i * 4.63], [FLANK_X, WING_Z1 - (i + 1) * 4.63], false);
  const D = hallRing(2); b.mat('plaster', C.wall); b.prism(D, CORN, 20.2, { top: false }); b.mat('tin', C.zinc);
  const n = D.length / 2, rows: [number, number, number][][] = []; for (let j = 0; j <= 6; j++) { const th = (j / 6) * 1.35, k = Math.cos(th); rows.push(Array.from({ length: n }, (_, i) => [D[i * 2] * k * 1.02, 20.2 + 5.4 * Math.sin(th) / Math.sin(1.35), -28 + (D[i * 2 + 1] + 28) * k * 1.02])); } b.grid(rows.map((r) => r.slice().reverse()));
  b.at({ z: -28, y: 24.6 }, () => { b.mat('plaster', C.wall); b.lathe([[3.5, 0], [3.4, 3.2], [3.95, 3.6]], 14); b.mat('tin', C.zinc); b.lathe([[3.8, 3.6], [3.2, 4.8], [1.8, 5.8], [0.3, 6.2], [0.1, 9]], 14); });
  // flat panels beside the portico
  for (const s of [-1, 1]) { const x = s * (FRONT + PORT) / 2; b.mat('plaster', C.wall); b.box(s * PORT, CORN, -4, s * FRONT, 17.6, -0.25, 'bn'); b.mat('stone', C.trim); b.box(s * PORT, 17.6, -4, s * (FRONT + 0.3), 18.05, 0.1, ''); b.mat('paint', C.door); round(0.95, 0.15, 3.7, 0.03, x); dark(); quad(0.72, 5.15, 7.65, 0.03, x); quad(0.77, 9.1, 11.8, 0.03, x); }
  // lantern windows, caps of the corner posts, vent roof, flag, the arched ends of the porte-cocheres
  for (let i = 0; i < 12; i++) b.at({ z: -28, y: 24.6, ry: i * Math.PI / 6 }, () => { dark(); quad(0.5, 1.15, 2.85, 3.53); });
  const cap = (x: number, z: number, y: number, rx: number, rz: number, h: number) => { for (let i = 0; i < 4; i++) b.at({ x, z, ry: i * Math.PI / 2 }, () => { const [a, c] = i % 2 ? [rz, rx] : [rx, rz]; b.quad([-a, y, c], [a, y, c], [0, y + h, 0], [0, y + h, 0]); }); };
  b.mat('tin', C.zinc); for (const s of [-1, 1]) for (const z of [TOWER_Z0 - 0.7, TOWER_Z1 + 0.7]) cap(s * (TOWER_X - 0.7), z, 36, 0.95, 0.95, 1.1); cap(0, -56.8, 40.2, 4, 4.4, 0.8);
  b.mat('iron', 0x33393b); b.box(-0.07, 40.6, -56.87, 0.07, 47.5, -56.73); b.mat('paint'); for (const r of [0, Math.PI]) for (const [c, y] of [[0x2f66b8, 46.1], [0xf2c63c, 44.9]] as const) { b.color(c); b.at({ y, z: -56.8, ry: r }, () => { const [u, v] = r ? [-3.6, -0.05] : [0.05, 3.6]; b.quad([u, 0, 0], [v, 0, 0], [v, 1.2, 0], [u, 1.2, 0]); }); }
  for (const s of [-1, 1]) for (const e of [0, 1]) b.at({ x: s * (WING_X + PORCH_X) / 2, z: e ? WING_Z1 - 0.2 : WING_Z0 + 0.2, ry: e ? Math.PI : 0 }, () => { b.mat('stone', C.base).color(C.base, 0.55); round(1.65, 0, 4.4, 0.03); });
  if (sp) { b.mat('stone', C.trim); for (const m of sp.urn) b.at(m, () => b.lathe([[0.26, 0], [0.12, 0.3], [0.4, 0.8], [0.26, 1.08], [0, 1.52]], 5)); }
  // drum: base, entablature and the row of round windows
  b.mat('stone', C.trim); const Dr = clipHall(D), neg = ringSign(Dr) < 0; b.sweep([[0.14, 0], [0.14, 0.35], [0, 0.35]], Dr, UP, { flip: neg }); b.sweep([[0.1, 0], [0.1, 0.45], [0.5, 0.7], [0.5, 0.95], [0, 0.95]], Dr, 19.35, { flip: neg });
  alongPath(Dr, 5.1, false, neg, (x, z, ry) => b.at({ x, z, ry }, () => { b.mat('glass').color(0, 0); b.quad([-0.4, 18.15, 0.04], [0.4, 18.15, 0.04], [0.4, 18.95, 0.04], [-0.4, 18.95, 0.04]); b.mat('stone', C.trim); }));
  // stage-house: the pilasters, panels, bands and windows of the near version on all four faces
  const T = [TOWER_X, TOWER_Z1, TOWER_X, TOWER_Z0, -TOWER_X, TOWER_Z0, -TOWER_X, TOWER_Z1], tz = (TOWER_Z0 + TOWER_Z1) / 2, td = (TOWER_Z0 - TOWER_Z1) / 2, tf = ringSign(T) < 0;
  b.mat('plaster', C.wall); b.prism(T, UP - 2, 32.3, { top: false }); b.mat('stone', C.trim); const ring = { closed: true, flip: tf };
  b.sweep([[0.2, 0], [0.2, 0.6], [0, 0.6]], T, UP, ring); b.sweep([[0, 0], [0.25, 0.25], [0.25, 0.5], [0, 0.5]], T, 26.3, ring); b.sweep([[0.12, 0], [0.12, 0.5], [0.02, 0.5], [0.02, 1.0], [0.3, 1.15], [0.8, 1.35], [0.8, 1.7], [0, 1.7]], T, 30.6, ring);
  const face = (m: THREE.Matrix4, W: number, k: number, front: boolean) => b.at(m, () => {
    b.mat('stone', C.trim); for (let i = 0; i <= k; i++) { const e = i === 0 || i === k, hw = e ? 0.68 : 0.36, x = -W + (2 * W * i) / k + (i === 0 ? hw : i === k ? -hw : 0); b.box(x - hw, UP + 0.6, 0, x + hw, 30.6, 0.16, 'bnt'); }
    for (let i = 0; i < k; i++) { const x = -W + (2 * W * (i + 0.5)) / k, w = W / k - 0.8, q = (hw: number, y0: number, y1: number, z: number) => b.quad([x - hw, y0, z], [x + hw, y0, z], [x + hw, y1, z], [x - hw, y1, z]);
      b.mat('stone', C.trim); q(w, 27.3, 30.12, 0.05); b.mat('plaster', C.inner); q(w - 0.12, 27.42, 30.0, 0.07);
      if (front) continue; b.mat('stone', C.trim); q(1.02, 19.4, 23.4, 0.05); b.quad([x - 1.02, 23.4, 0.05], [x + 1.02, 23.4, 0.05], [x + 0.55, 24.25, 0.05], [x - 0.55, 24.25, 0.05]); b.mat('glass').color(0xffc070, i % 3 === 1 ? 0.35 : 0); q(0.8, 19.6, 23.2, 0.08); b.quad([x - 0.8, 23.2, 0.08], [x + 0.8, 23.2, 0.08], [x + 0.45, 23.9, 0.08], [x - 0.45, 23.9, 0.08]); }
  });
  for (const s of [-1, 1]) face(placement({ x: s * TOWER_X, z: tz, ry: s * Math.PI / 2 }), td, 4, false); face(placement({ z: TOWER_Z0 }), TOWER_X, 6, true); face(placement({ z: TOWER_Z1, ry: Math.PI }), TOWER_X, 6, false);
  for (const r of [0, Math.PI]) { b.mat('plaster', C.wall); b.at({ z: tz, ry: r }, () => pediment(b, 32.3, td, 2 * TOWER_X, 4.4, r ? 0.6 : 2 * td - 0.5, { t: 0.7, proj: 0.7, roof: 'tin', roofColor: C.zinc })); }
  b.mat('stone', C.trim); for (const s of [-1, 1]) b.box(s * (TOWER_X - 0.5), 32, TOWER_Z1 + 0.05, s * (TOWER_X + 0.12), 32.94, TOWER_Z0 - 0.05, 'b');
  b.mat('tin', 0x828a90); b.box(-3.6, 34.5, -60.8, 3.6, 40.2, -52.8); b.mat('stone', C.trim); for (const s of [-1, 1]) for (const z of [TOWER_Z0 - 0.7, TOWER_Z1 + 0.7]) b.box(s * TOWER_X, 32, z - 0.7, s * (TOWER_X - 1.4), 36, z + 0.7);
  b.mat('plaster', C.wall); b.box(-RIS_X, 0, RIS_Z, RIS_X, 19.4, TOWER_Z1); for (const s of [-1, 1]) { b.mat('stone', C.base); b.box(s * WING_X, -2, WING_Z0 + 0.2, s * PORCH_X, 6.1, WING_Z1 - 0.2); b.mat('stone', C.trim); b.box(s * WING_X, 5, WING_Z0 + 0.4, s * (PORCH_X + 0.35), 7, WING_Z1 - 0.4); b.mat('glass').color(0xffb45a, 0.4); for (let i = 0; i < 3; i++) b.at({ x: s * (PORCH_X + 0.03), z: -31.4 - i * 5.26, ry: s * Math.PI / 2 }, () => b.quad([-1.4, 0, 0], [1.4, 0, 0], [1.2, 4.2, 0], [-1.2, 4.2, 0])); }
  // portico
  b.mat('stone', C.base); b.box(-PORT, -1, 0, PORT, 7, PORT_Z); b.mat('stone', C.trim); b.box(-PORT - 0.4, 7, 0, PORT + 0.4, 9, PORT_Z2); b.mat('plaster', C.wall); b.box(-PORT + 0.2, 9, 0, PORT - 0.2, 17, 6.7); b.mat('plaster', C.inner).color(C.inner, 0.72); round(2.35, 0.45, 6.3, PORT_Z + 0.03); b.mat('paint', C.door); round(1.05, 0.45, 4.55, PORT_Z + 0.06); b.mat('plaster', C.inner).color(C.inner, 0.72); round(2.65, 9.02, 16.37, 6.74); dark(); round(2.2, 9.22, 16.1, 6.77);
  for (const x of [-5.53, -4.53, 4.53, 5.53]) { b.mat('stone', C.trim); b.lathe([[0.36, 9.5], [0.33, 16], [0.5, 17]], 7, { cx: x, cz: 7.78 }); b.lathe([[0.36, 0], [0.33, 7]], 6, { cx: x, cz: 7.87 }); }
  b.box(-PORT - 0.6, 17, 0, PORT + 0.6, 18.75, PORT_Z2 + 0.2); b.mat('plaster', C.wall); b.box(-5.95, 18.75, -2.5, 5.95, 22, 6.7); b.mat('stone', C.trim); b.box(-6.4, 21.8, -2.6, 6.4, 22.5, 7.2); b.box(-5.3, 22.5, -2, 5.3, 23.4, 6.2); b.box(-3, 23.4, 0.5, 3, 24.88, 6.5);
  b.box(-1.65, 24.83, 0.55, 1.65, 25.95, 3.65); b.mat('granite', C.granite); for (const s of [-1, 1]) b.box(s * 5.1 - 1.3, -0.5, 9.2, s * 5.1 + 1.3, 2.5, 11.1);
  void PROFILES; void column;
}
function ringSign(r: number[]) { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a; }
