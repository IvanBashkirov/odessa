// Hand-held and ground props, polygon-modelled, already weighted to one bone (or two for the accordion bellows).
// Hand frame (neutral pose, left hand): palm faces -X (toward the thigh), fingers point -Y, thumb +Z. A gripped rod runs along Z.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { B, rigFor, type BoneName } from '../../src/systems/characters/rig';
import { SLOT } from './garments';
import type { Baked } from './bake';

type Col = number | { slot: number; t?: number };
interface Piece { g: THREE.BufferGeometry; c: Col; bone: BoneName; blend?: (x: number, y: number, z: number) => [BoneName, number] }
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const tube = (pts: number[][], r: number, seg = 12, rs = 6, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2])), closed, 'catmullrom', 0.3), seg, r, rs, closed);
const rod = (a: number[], b: number[], r0: number, r1 = r0, rs = 8) => { const A = V(a[0], a[1], a[2]), Bv = V(b[0], b[1], b[2]), d = Bv.clone().sub(A); const g = new THREE.CylinderGeometry(r1, r0, d.length(), rs, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); g.translate((A.x + Bv.x) / 2, (A.y + Bv.y) / 2, (A.z + Bv.z) / 2); return g; };
const lathe = (pts: number[][], seg = 14) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg);
/** box with bevelled edges */
function rbox(w: number, h: number, d: number, r = 0.01, seg = 1): THREE.BufferGeometry {
  const s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r;
  s.moveTo(-x, -y - r); s.lineTo(x, -y - r); s.quadraticCurveTo(x + r, -y - r, x + r, -y); s.lineTo(x + r, y); s.quadraticCurveTo(x + r, y + r, x, y + r); s.lineTo(-x, y + r); s.quadraticCurveTo(-x - r, y + r, -x - r, y); s.lineTo(-x - r, -y); s.quadraticCurveTo(-x - r, -y - r, -x, -y - r);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(d - 2 * r * 0.7, 0.0005), bevelEnabled: true, bevelThickness: r * 0.7, bevelSize: r * 0.5, bevelOffset: -r * 0.5, bevelSegments: seg, curveSegments: 2 });
  g.translate(0, 0, -Math.max(d - 2 * r * 0.7, 0.0005) / 2); return g;
}
const sph = (r: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, w = 12, h = 8) => { const g = new THREE.SphereGeometry(r, w, h); g.scale(sx, sy, sz); g.translate(x, y, z); return g; };
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => { g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };

export const PROPS: Record<string, { pieces: () => Piece[]; layer?: number }> = {};
const def = (name: string, pieces: () => Piece[]) => { PROPS[name] = { pieces }; };
const A = SLOT.accA, C2 = SLOT.accB;

// grip centre in the hand frame, right hand mirrored automatically (pieces for the right hand are modelled as left and mirrored)
const G = [-0.028, -0.083, 0.004];
const wheel = (r: number, w: number) => { const g = new THREE.TorusGeometry(r - w / 2, w / 2, 6, 18); g.rotateY(Math.PI / 2); return g; };

export function defineProps() {
  // ── sticks and tools: "R" props sit in the right hand; +Z of the hand is up when the thumb is up
  def('stick', () => [ // bamboo-brown walking stick, crook handle; the clip keeps the shaft vertical
    { g: rod([G[0], G[1], G[2] - 0.80], [G[0], G[1], G[2] + 0.0], 0.0085, 0.0105), c: { slot: A }, bone: 'handR' },
    { g: tube([[G[0], G[1], G[2] - 0.01], [G[0], G[1] + 0.0, G[2] + 0.020], [G[0], G[1] - 0.022, G[2] + 0.034], [G[0], G[1] - 0.060, G[2] + 0.030], [G[0], G[1] - 0.078, G[2] + 0.010]].map((p) => p), 0.0105, 12, 8), c: { slot: A }, bone: 'handR' },
    { g: rod([G[0], G[1], G[2] - 0.82], [G[0], G[1], G[2] - 0.79], 0.013, 0.011), c: 0x1a1a1a, bone: 'handR' }]);
  def('broom', () => [ // дворницкая метла: shaft and a bundle of twigs, on the prop bone (origin = twig tip, +Y along the shaft)
    { g: rod([0, 0.42, 0], [0, 1.62, 0], 0.0135, 0.0125), c: 0x9a7a4e, bone: 'prop' },
    { g: lathe([[0.012, 0.52], [0.036, 0.48], [0.050, 0.36], [0.075, 0.20], [0.115, 0.03], [0.100, 0.0], [0, 0.01]], 14), c: 0x6b4f2c, bone: 'prop' },
    { g: lathe([[0.040, 0.47], [0.043, 0.455], [0.045, 0.43], [0.045, 0.425]], 12), c: 0x35506b, bone: 'prop' }, { g: lathe([[0.052, 0.36], [0.055, 0.345], [0.057, 0.33]], 12), c: 0x35506b, bone: 'prop' }]);
  def('rod', () => [
    { g: rod([G[0], G[1], G[2] - 0.32], [G[0], G[1], G[2] + 0.10], 0.0125, 0.0115), c: 0x2a2522, bone: 'handR' }, { g: rod([G[0], G[1], G[2] + 0.10], [G[0], G[1], G[2] + 1.35], 0.0085, 0.005), c: 0x4b2f22, bone: 'handR' },
    { g: rod([G[0], G[1], G[2] + 1.35], [G[0], G[1] - 0.10, G[2] + 2.75], 0.005, 0.0018, 5), c: 0x59392a, bone: 'handR' },
    { g: at(new THREE.CylinderGeometry(0.026, 0.026, 0.030, 12), G[0], G[1] - 0.052, G[2] + 0.02, 0, 0, 0), c: 0x8d9296, bone: 'handR' },
    { g: rod([G[0], G[1] - 0.10, G[2] + 2.75], [G[0], G[1] - 2.6, G[2] + 3.4], 0.0011, 0.0011, 3), c: 0xd8dde0, bone: 'handR' }]);
  def('bucket', () => [{ g: at(lathe([[0, 0.004], [0.095, 0.0], [0.100, 0.01], [0.130, 0.24], [0.136, 0.25], [0.128, 0.245], [0.096, 0.02], [0, 0.015]], 16), -0.42, 0, 0.18), c: { slot: C2 }, bone: 'prop' }, { g: at(tube([[-0.13, 0.24, 0], [-0.10, 0.30, 0.06], [0, 0.33, 0.09], [0.10, 0.30, 0.06], [0.13, 0.24, 0]], 0.0035, 12, 5), -0.42, 0, 0.18), c: 0x8d9296, bone: 'prop' }]);
  def('cigarette', () => [{ g: rod([-0.012, -0.150, 0.012], [-0.050, -0.158, 0.014], 0.0040, 0.0040, 6), c: 0xf0ece0, bone: 'index2R' }, { g: rod([-0.012, -0.150, 0.012], [0.012, -0.145, 0.011], 0.0042, 0.0042, 6), c: 0xc98a4b, bone: 'index2R' }, { g: sph(0.0043, -0.052, -0.1585, 0.014, 1, 1, 1, 6, 5), c: 0xe2542a, bone: 'index2R' }]);
  def('seeds', () => [{ g: at(new THREE.CylinderGeometry(0.044, 0.004, 0.125, 12, 1, true), G[0] - 0.012, G[1], G[2] + 0.035, Math.PI / 2, 0, 0), c: 0xe4ddca, bone: 'handL' }, { g: sph(0.041, G[0] - 0.012, G[1], G[2] + 0.092, 1, 1, 0.45, 10, 6), c: 0x2c2a2a, bone: 'handL' }]);
  def('phone', () => [{ g: at(rbox(0.071, 0.146, 0.0085, 0.008), G[0] + 0.004, G[1] - 0.012, G[2] + 0.052, Math.PI / 2, 0, Math.PI / 2), c: 0x15171b, bone: 'handR' }]);
  def('phone_talk', () => [{ g: at(rbox(0.071, 0.146, 0.0085, 0.008), G[0] + 0.004, G[1] - 0.012, G[2] + 0.03, 0, Math.PI / 2, 0), c: 0x15171b, bone: 'handR' }]);
  const upright = (g: THREE.BufferGeometry, dz = 0) => { g.rotateX(Math.PI / 2); g.translate(G[0] - 0.012, G[1], G[2] + dz); return g; };
  def('beer', () => [{ g: upright(lathe([[0, -0.115], [0.030, -0.115], [0.0315, -0.108], [0.0315, 0.03], [0.026, 0.060], [0.0145, 0.090], [0.0130, 0.120], [0.0150, 0.122], [0.0145, 0.130], [0.010, 0.131], [0, 0.130]], 14), 0.03), c: 0x4a2a10, bone: 'handR' }, { g: upright(lathe([[0.0320, -0.075], [0.0323, -0.07], [0.0323, 0.0], [0.0320, 0.005]], 14), 0.03), c: 0xe8dcae, bone: 'handR' }]);
  def('coffee', () => [{ g: upright(lathe([[0, -0.055], [0.026, -0.055], [0.0365, 0.048], [0.038, 0.050]], 14), 0.012), c: { slot: C2 }, bone: 'handR' }, { g: upright(lathe([[0.0385, 0.046], [0.0390, 0.054], [0.034, 0.060], [0, 0.061]], 14), 0.012), c: 0x2a2624, bone: 'handR' }, { g: upright(lathe([[0.0305, -0.025], [0.0325, -0.022], [0.0365, 0.022], [0.0350, 0.026]], 14), 0.012), c: 0x9c7a52, bone: 'handR' }]);
  def('icecream', () => [{ g: upright(lathe([[0.003, -0.075], [0.0235, 0.035], [0.0255, 0.036], [0.0255, 0.046], [0, 0.046]], 10), 0.028), c: 0xd8a75c, bone: 'handR' }, { g: upright(lathe([[0.0255, 0.044], [0.031, 0.058], [0.029, 0.074], [0.021, 0.090], [0.012, 0.103], [0.0, 0.112]], 10), 0.028), c: { slot: C2 }, bone: 'handR' }]);
  def('newspaper', () => { // open broadsheet on the prop bone: origin between the hands, faces the reader (reader at -z)
    const mk = (s: number) => { const g = new THREE.PlaneGeometry(0.29, 0.42, 4, 3); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 0.145; p.setZ(i, -0.10 * Math.sin(x * 4.2) * 0.9 + 0.02 * Math.sin(p.getY(i) * 7 + x * 9)); p.setX(i, x * s); } if (s < 0) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } } g.computeVertexNormals(); return g; };
    const cols: Piece[] = [];
    for (const s of [1, -1]) { cols.push({ g: mk(s), c: 0xdcd6c6, bone: 'prop' });
      for (const [x0, x1, y0, y1] of [[0.03, 0.13, 0.13, 0.17], [0.03, 0.09, -0.16, 0.11], [0.10, 0.17, -0.16, 0.05], [0.18, 0.26, -0.16, 0.15]]) { const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0, 2, 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + (x0 + x1) / 2, y = p.getY(i) + (y0 + y1) / 2; p.setXYZ(i, x * s, y, -0.10 * Math.sin(x * 4.2) * 0.9 + 0.02 * Math.sin(y * 7 + x * 9) + 0.0025); } if (s < 0) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } } g.computeVertexNormals(); cols.push({ g, c: y1 < 0.16 ? 0x9f9a8e : 0x5a5852, bone: 'prop' }); } }
    return cols;
  });
  // ── bags
  const strapLoop = (w: number, h: number, y: number) => tube([[0, y, -w], [0, y + h * 0.8, -w * 0.75], [0, y + h, 0], [0, y + h * 0.8, w * 0.75], [0, y, w]], 0.0055, 14, 5);
  def('handbag', () => { const y = -0.30; return [{ g: at(rbox(0.27, 0.20, 0.10, 0.03, 2), G[0], y - 0.06, G[2], 0, Math.PI / 2, 0), c: { slot: A }, bone: 'handL' }, { g: at(strapLoop(0.095, 0.165, 0), G[0], y + 0.035, G[2]), c: { slot: A, t: 0.8 }, bone: 'handL' }, { g: at(rbox(0.035, 0.018, 0.01, 0.003), G[0] + 0.052, y + 0.0, G[2], 0, Math.PI / 2, 0), c: { slot: SLOT.metal }, bone: 'handL' }]; });
  def('shoulderbag', () => [{ g: at(rbox(0.26, 0.21, 0.085, 0.03, 2), 0.235, 0.93, -0.02, 0, Math.PI / 2, -0.06), c: { slot: A }, bone: 'hips' }, { g: tube([[0.215, 1.02, 0.06], [0.17, 1.22, 0.105], [0.125, 1.40, 0.075], [0.115, 1.478, -0.015], [0.13, 1.40, -0.115], [0.18, 1.2, -0.125], [0.215, 1.02, -0.09]], 0.008, 20, 5), c: { slot: A, t: 0.8 }, bone: 'spine2', blend: (_x, y) => (y > 1.25 ? ['spine3', 1] : y > 1.08 ? ['spine2', 1] : ['hips', 1]) }]);
  def('backpack', () => [{ g: at(rbox(0.30, 0.42, 0.15, 0.05, 2), 0, 1.24, -0.205, 0.06), c: { slot: A }, bone: 'spine3' }, { g: at(rbox(0.23, 0.20, 0.06, 0.03, 2), 0, 1.13, -0.295, 0.06), c: { slot: A, t: 0.82 }, bone: 'spine3' },
    ...[1, -1].map((s): Piece => ({ g: tube([[s * 0.09, 1.42, -0.15], [s * 0.105, 1.492, -0.04], [s * 0.115, 1.43, 0.095], [s * 0.125, 1.28, 0.125], [s * 0.165, 1.13, 0.03], [s * 0.13, 1.08, -0.14]], 0.0125, 16, 6), c: { slot: A, t: 0.7 }, bone: 'spine3' })), { g: tube([[-0.03, 1.44, -0.19], [0, 1.475, -0.185], [0.03, 1.44, -0.19]], 0.006, 6, 5), c: { slot: A, t: 0.7 }, bone: 'spine3' }]);
  def('briefcase', () => { const y = -0.27; return [{ g: at(rbox(0.41, 0.29, 0.095, 0.014, 1), G[0], y - 0.03, G[2], 0, Math.PI / 2, 0), c: { slot: A }, bone: 'handR' }, { g: at(strapLoop(0.055, 0.045, 0), G[0], y + 0.115 + 0.03, G[2]), c: { slot: A, t: 0.6 }, bone: 'handR' }, ...[0.11, -0.11].map((z): Piece => ({ g: at(rbox(0.03, 0.022, 0.008, 0.003), G[0] + 0.05, y + 0.07, G[2] + z, 0, Math.PI / 2, 0), c: { slot: SLOT.metal }, bone: 'handR' }))]; });
  // the great checked bags of Привоз / 7-й километр
  const marketBag = (bone: BoneName): Piece[] => { const y = -0.12, w = 0.44, h = 0.36, d = 0.22, ps: Piece[] = []; ps.push({ g: at(rbox(w, h, d, 0.035, 1), G[0], y - 0.035 - h / 2, G[2], 0, Math.PI / 2, 0), c: { slot: C2 }, bone }); ps.push({ g: at(strapLoop(0.10, 0.05, 0), G[0] + 0.04, y - 0.045, G[2]), c: { slot: C2, t: 0.6 }, bone }, { g: at(strapLoop(0.10, 0.05, 0), G[0] - 0.04, y - 0.045, G[2]), c: { slot: C2, t: 0.6 }, bone }); return ps; };
  def('marketbags', () => [...marketBag('handL'), ...marketBag('handR')]);
  def('marketbag', () => marketBag('handL'));
  def('avoska', () => { // string bag with a watermelon
    const y = -0.36, r = 0.125, ps: Piece[] = [{ g: (() => { const g = new THREE.SphereGeometry(r, 20, 12); g.scale(1, 0.94, 1); g.rotateX(0.5); g.translate(G[0], y, G[2]); return g; })(), c: 0x2f5a2a, bone: 'handL' }];
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; for (const tw of [0.9, -0.9]) { const pts: number[][] = []; for (let k = 0; k <= 7; k++) { const u = k / 7, ph = u * Math.PI * 0.78, rr = k === 7 ? 0.022 : (r + 0.004) * Math.sin(Math.max(ph, 0.02)), yy = k === 7 ? y + 0.20 : y - (r * 0.95 + 0.004) * Math.cos(ph); pts.push([G[0] + rr * Math.cos(a + tw * u), yy, G[2] + rr * Math.sin(a + tw * u)]); } ps.push({ g: tube(pts, 0.0019, 9, 3), c: 0xc8b48a, bone: 'handL' }); } }
    ps.push({ g: tube([[G[0], y + 0.19, G[2] - 0.015], [G[0], y + 0.277, G[2] - 0.03], [G[0], y + 0.287, G[2]], [G[0], y + 0.277, G[2] + 0.03], [G[0], y + 0.19, G[2] + 0.015]], 0.004, 12, 5), c: 0xc8b48a, bone: 'handL' }); return ps; });
  def('bouquet', () => { const ps: Piece[] = []; for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.018 * Math.sqrt(i); ps.push({ g: sph(0.021, G[0] - 0.03 + r * Math.cos(a), G[1] + r * Math.sin(a), G[2] + 0.12 - r * 0.45, 1, 1, 0.9, 7, 5), c: i % 3 === 0 ? 0xf3ece2 : i % 3 === 1 ? 0xe3a7a4 : 0xc9566a, bone: 'handR' }); } for (let i = 0; i < 6; i++) ps.push({ g: sph(0.03, G[0] - 0.03 + 0.07 * Math.cos(i), G[1] + 0.07 * Math.sin(i), G[2] + 0.075, 1, 0.5, 0.5, 6, 4), c: 0x5c7a45, bone: 'handR' }); ps.push({ g: rod([G[0], G[1], G[2] - 0.09], [G[0] - 0.02, G[1], G[2] + 0.09], 0.013, 0.025, 8), c: 0xf0ebdf, bone: 'handR' }); return ps; });
  // ── what is carried in the hand, for the coarser bodies: `_lo1` a box and a three-sided handle that the simplifier never sees;
  // `_lo2` the bag alone, moved up to the fingers, for figures so small that no handle would be a pixel wide
  const box = (w: number, h: number, d: number, y: number) => at(new THREE.BoxGeometry(w, h, d), G[0], y, G[2], 0, Math.PI / 2, 0), loop = (w: number, h: number, y: number, r = 0.007) => at(tube([[0, y, -w], [0, y + h * 0.8, -w * 0.75], [0, y + h, 0], [0, y + h * 0.8, w * 0.75], [0, y, w]], r, 5, 3), G[0], 0, G[2]);
  const lo = (name: string, one: (b: BoneName) => Piece[], two: (b: BoneName) => Piece[], bones: BoneName[]) => { def(name + '_lo1', () => bones.flatMap(one)); def(name + '_lo2', () => bones.flatMap(two)); };
  lo('handbag', (bone) => [{ g: box(0.265, 0.195, 0.095, -0.36), c: { slot: A }, bone }, { g: loop(0.095, 0.185, -0.27), c: { slot: A, t: 0.8 }, bone }], (bone) => [{ g: box(0.265, 0.195, 0.095, -0.20), c: { slot: A }, bone }], ['handL']);
  lo('briefcase', (bone) => [{ g: box(0.41, 0.29, 0.09, -0.30), c: { slot: A }, bone }, { g: loop(0.055, 0.06, -0.155), c: { slot: A, t: 0.6 }, bone }], (bone) => [{ g: box(0.41, 0.29, 0.09, -0.25), c: { slot: A }, bone }], ['handR']);
  const mb = (y: number) => (bone: BoneName): Piece[] => [{ g: box(0.44, 0.36, 0.21, y), c: { slot: C2 }, bone }];
  lo('marketbag', (bone) => [...mb(-0.335)(bone), { g: loop(0.10, 0.065, -0.165, 0.009), c: { slot: C2, t: 0.6 }, bone }], mb(-0.29), ['handL']); lo('marketbags', (bone) => [...mb(-0.335)(bone), { g: loop(0.10, 0.065, -0.165, 0.009), c: { slot: C2, t: 0.6 }, bone }], mb(-0.29), ['handL', 'handR']);
  const melon = (y: number, w: number, h: number) => { const g = new THREE.SphereGeometry(0.127, w, h); g.translate(G[0], y, G[2]); return g; };
  lo('avoska', (bone) => [{ g: melon(-0.36, 9, 6), c: 0x2f5a2a, bone }, ...[0, 1, 2, 3].map((i): Piece => { const a = i * Math.PI / 2 + 0.6, c = Math.cos(a), s = Math.sin(a); return { g: tube([[G[0] + 0.128 * c, -0.36, G[2] + 0.128 * s], [G[0] + 0.085 * c, -0.255, G[2] + 0.085 * s], [G[0] + 0.012 * c, -0.09, G[2] + 0.012 * s]], 0.005, 3, 3), c: 0xc8b48a, bone }; })], (bone) => [{ g: melon(-0.24, 6, 4), c: 0x2f5a2a, bone }], ['handL']);
  // ── wheeled things on the prop bone (origin on the ground under the axle)
  def('trolley', () => { // кравчучка
    const ps: Piece[] = [], m = 0x9aa0a4;
    for (const s of [1, -1]) { ps.push({ g: at(wheel(0.085, 0.022), s * 0.20, 0.085, 0), c: 0x232323, bone: 'prop' }, { g: at(new THREE.CylinderGeometry(0.066, 0.066, 0.008, 12), s * 0.20, 0.085, 0, 0, 0, Math.PI / 2), c: 0xb8bcc0, bone: 'prop' }, { g: rod([s * 0.13, 0.10, 0.02], [s * 0.115, 0.98, 0.02], 0.0085, 0.0085, 6), c: m, bone: 'prop' }); }
    ps.push({ g: rod([-0.2, 0.085, 0], [0.2, 0.085, 0], 0.007, 0.007, 6), c: m, bone: 'prop' }, { g: tube([[-0.115, 0.97, 0.02], [-0.11, 1.03, 0.02], [0, 1.045, 0.02], [0.11, 1.03, 0.02], [0.115, 0.97, 0.02]], 0.011, 12, 6), c: 0x2a2a2a, bone: 'prop' });
    for (const y of [0.35, 0.62, 0.85]) ps.push({ g: rod([-0.12, y, 0.02], [0.12, y, 0.02], 0.006, 0.006, 5), c: m, bone: 'prop' });
    ps.push({ g: at(rbox(0.26, 0.012, 0.19, 0.004), 0, 0.125, 0.12), c: m, bone: 'prop' }, { g: at(rbox(0.33, 0.52, 0.23, 0.05, 2), 0, 0.41, 0.155), c: { slot: C2 }, bone: 'prop' }, { g: at(rbox(0.30, 0.07, 0.20, 0.03, 1), 0, 0.69, 0.15), c: { slot: C2, t: 0.75 }, bone: 'prop' }); return ps;
  });
  def('stroller', () => { // pushed: the baby is in front, handle toward the parent (−z)
    const ps: Piece[] = [], m = 0x8f959a;
    for (const s of [1, -1]) for (const [z, r] of [[-0.30, 0.13], [0.34, 0.10]]) ps.push({ g: at(wheel(r, 0.032), s * 0.27, r, z), c: 0x2a2a2c, bone: 'prop' }, { g: at(new THREE.CylinderGeometry(r * 0.6, r * 0.6, 0.012, 10), s * 0.27, r, z, 0, 0, Math.PI / 2), c: m, bone: 'prop' });
    for (const s of [1, -1]) ps.push({ g: rod([s * 0.25, 0.13, -0.30], [s * 0.24, 0.62, 0.20], 0.011, 0.011, 6), c: m, bone: 'prop' }, { g: rod([s * 0.25, 0.10, 0.34], [s * 0.24, 0.98, -0.52], 0.011, 0.011, 6), c: m, bone: 'prop' });
    ps.push({ g: tube([[-0.24, 0.96, -0.50], [-0.235, 1.01, -0.55], [0, 1.025, -0.56], [0.235, 1.01, -0.55], [0.24, 0.96, -0.50]], 0.016, 12, 7), c: 0x222222, bone: 'prop' });
    ps.push({ g: at(rbox(0.40, 0.24, 0.80, 0.07, 2), 0, 0.60, 0.05), c: { slot: C2 }, bone: 'prop' });
    { const g = new THREE.SphereGeometry(0.235, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5); g.scale(0.92, 1.25, 1.12); g.rotateX(-0.35); g.translate(0, 0.70, -0.13); ps.push({ g, c: { slot: C2, t: 0.85 }, bone: 'prop' }); }
    ps.push({ g: at(rbox(0.34, 0.09, 0.42, 0.04, 2), 0, 0.735, 0.20), c: 0xe9dfcb, bone: 'prop' }, { g: at(rbox(0.38, 0.12, 0.40, 0.03), 0, 0.24, 0.0), c: 0x3a3d42, bone: 'prop' }); return ps;
  });
  def('bicycle', () => { const ps: Piece[] = [], f: Col = { slot: A }, R = 0.335, zr = -0.50, zf = 0.55; // origin under the bottom bracket
    for (const z of [zr, zf]) { ps.push({ g: at((() => { const g = new THREE.TorusGeometry(R - 0.015, 0.016, 6, 28); g.rotateY(Math.PI / 2); return g; })(), 0, R, z), c: 0x1f1f20, bone: 'prop' }, { g: at((() => { const g = new THREE.TorusGeometry(R - 0.036, 0.007, 4, 28); g.rotateY(Math.PI / 2); return g; })(), 0, R, z), c: 0xb4b8bb, bone: 'prop' }, { g: at(new THREE.CylinderGeometry(0.02, 0.02, 0.08, 8), 0, R, z, 0, 0, Math.PI / 2), c: 0x8f959a, bone: 'prop' }); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; ps.push({ g: rod([0, R, z], [0, R + Math.cos(a) * (R - 0.03), z + Math.sin(a) * (R - 0.03)], 0.0012, 0.0012, 3), c: 0xb4b8bb, bone: 'prop' }); } }
    const bb = [0, 0.29, 0], st = [0, 0.80, -0.17], hd = [0, 0.82, 0.38], hl = [0, 0.68, 0.43];
    for (const [a, b, r] of [[bb, st, 0.016], [bb, hl, 0.018], [st, hd, 0.016], [hd, hl, 0.02]] as [number[], number[], number][]) ps.push({ g: rod(a, b, r, r, 7), c: f, bone: 'prop' });
    for (const s of [1, -1]) ps.push({ g: rod([s * 0.02, 0.29, 0], [s * 0.055, R, zr], 0.009, 0.007, 5), c: f, bone: 'prop' }, { g: rod([s * 0.02, 0.76, -0.16], [s * 0.055, R, zr], 0.008, 0.007, 5), c: f, bone: 'prop' }, { g: tube([[s * 0.04, 0.68, 0.43], [s * 0.05, 0.5, 0.48], [s * 0.05, R, zf]], 0.010, 6, 5), c: f, bone: 'prop' });
    ps.push({ g: rod(st, [0, 0.94, -0.215], 0.0125, 0.0125, 6), c: 0xa4a9ad, bone: 'prop' }, { g: sph(0.12, 0, 0.965, -0.23, 0.75, 0.28, 1.15, 12, 7), c: 0x211d1b, bone: 'prop' }, { g: rod(hd, [0, 1.0, 0.33], 0.013, 0.013, 6), c: 0xa4a9ad, bone: 'prop' });
    ps.push({ g: tube([[-0.29, 1.02, 0.20], [-0.24, 1.035, 0.27], [-0.08, 1.02, 0.34], [0.08, 1.02, 0.34], [0.24, 1.035, 0.27], [0.29, 1.02, 0.20]], 0.0115, 18, 6), c: 0xa4a9ad, bone: 'prop' });
    ps.push({ g: at((() => { const g = new THREE.TorusGeometry(0.085, 0.006, 4, 18); g.rotateY(Math.PI / 2); return g; })(), 0.035, 0.29, 0), c: 0x8f959a, bone: 'prop' }); return ps; });
  // ── musical instruments
  const guitarBody = () => { const s = new THREE.Shape(); s.moveTo(0, -0.24); s.bezierCurveTo(0.24, -0.25, 0.235, -0.02, 0.135, 0.02); s.bezierCurveTo(0.115, 0.06, 0.17, 0.10, 0.145, 0.17); s.bezierCurveTo(0.12, 0.235, 0.04, 0.235, 0, 0.225); s.bezierCurveTo(-0.04, 0.235, -0.12, 0.235, -0.145, 0.17); s.bezierCurveTo(-0.17, 0.10, -0.115, 0.06, -0.135, 0.02); s.bezierCurveTo(-0.235, -0.02, -0.24, -0.25, 0, -0.24); return new THREE.ExtrudeGeometry(s, { depth: 0.085, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1, curveSegments: 7 }); };
  def('guitar', () => { // chest frame, neck toward the left hand
    const M = (g: THREE.BufferGeometry) => { g.rotateZ(-Math.PI / 2 + 0.42); g.rotateY(0.12); g.translate(-0.06, 1.06, 0.135); return g; };
    return [{ g: M(guitarBody()), c: 0xb9783c, bone: 'spine2' }, { g: M(at(new THREE.CylinderGeometry(0.046, 0.046, 0.003, 14), 0, 0.055, 0.091, Math.PI / 2)), c: 0x1f1510, bone: 'spine2' }, { g: M(at(rbox(0.05, 0.50, 0.022, 0.006), 0, 0.42, 0.088)), c: 0x4a2f1c, bone: 'spine2' }, { g: M(at(rbox(0.066, 0.15, 0.018, 0.006), 0, 0.735, 0.080, -0.18)), c: 0x5a3a22, bone: 'spine2' }, { g: M(at(rbox(0.12, 0.022, 0.012, 0.004), 0, -0.115, 0.093)), c: 0x2e1d13, bone: 'spine2' }, { g: M(at(rbox(0.036, 0.78, 0.0015, 0.0005), 0, 0.28, 0.102)), c: 0xcfc8b8, bone: 'spine2' },
      { g: tube([[0.10, 1.22, 0.17], [0.11, 1.42, 0.075], [0.10, 1.482, -0.02], [0.02, 1.38, -0.135], [-0.12, 1.15, -0.13], [-0.19, 1.0, 0.02], [-0.19, 0.96, 0.13]], 0.009, 20, 5), c: 0x2a2019, bone: 'spine3' }]; });
  def('accordion', () => { // right-hand box on the chest, left-hand box on the prop bone, bellows stretched between
    const y = 1.20, z = 0.235, ps: Piece[] = [];
    ps.push({ g: at(rbox(0.095, 0.42, 0.19, 0.018, 1), -0.155, y, z), c: { slot: A }, bone: 'spine3' }, { g: at(rbox(0.05, 0.40, 0.055, 0.006, 1), -0.225, y, z + 0.055), c: 0xefeadb, bone: 'spine3' });
    for (let i = 0; i < 14; i++) if (![2, 6, 9, 13].includes(i)) ps.push({ g: at(rbox(0.030, 0.015, 0.010, 0.002), -0.222, y - 0.18 + i * 0.027, z + 0.086), c: 0x1b1a1a, bone: 'spine3' });
    ps.push({ g: at(rbox(0.012, 0.38, 0.15, 0.004), -0.120, y, z + 0.0), c: { slot: SLOT.metal }, bone: 'spine3' });
    const N = 11; for (let i = 0; i < N; i++) { const u = (i + 0.5) / N, x = -0.105 + u * 0.19; ps.push({ g: at(rbox(0.0085, 0.385 - (i % 2) * 0.03, 0.165 - (i % 2) * 0.03, 0.003), x, y, z), c: i % 2 ? 0x2a1010 : { slot: A, t: 0.8 }, bone: 'spine3', blend: () => ['prop', u] }); }
    ps.push({ g: at(rbox(0.085, 0.41, 0.185, 0.018, 1), 0.130, y, z), c: { slot: A }, bone: 'prop' }); for (let r = 0; r < 4; r++) for (let k = 0; k < 9; k++) ps.push({ g: at(new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 5), 0.175, y - 0.15 + k * 0.036 + r * 0.006, z - 0.05 + r * 0.028, 0, 0, Math.PI / 2), c: 0xf0ece0, bone: 'prop' });
    for (const s of [1, -1]) ps.push({ g: tube([[s * 0.10, y + 0.17, 0.15], [s * 0.115, 1.42, 0.09], [s * 0.11, 1.487, -0.02], [s * 0.11, 1.38, -0.135], [s * 0.12, 1.15, -0.135], [s * 0.15, y - 0.14, 0.10]], 0.011, 16, 5), c: 0x2a1c16, bone: 'spine3' }); return ps; });
  def('violin', () => { // under the chin on the left collarbone, bow in the right hand
    const b = (g: THREE.BufferGeometry) => { g.scale(0.52, 0.62, 0.42); return g; }, X = (g: THREE.BufferGeometry) => { g.rotateX(Math.PI / 2 - 0.10); g.rotateY(0.62); g.translate(0.135, 1.500, 0.165); return g; };
    return [{ g: X((() => { const g = b(guitarBody()); g.rotateY(Math.PI); g.translate(0, 0, 0.02); return g; })()), c: 0x8a3e1b, bone: 'spine3' }, { g: X(at(rbox(0.026, 0.27, 0.014, 0.004), 0, 0.255, -0.030)), c: 0x201612, bone: 'spine3' }, { g: X(at(sph(0.017, 0, 0.40, -0.02, 0.8, 1.1, 1, 8, 6), 0, 0, 0)), c: 0x6b3216, bone: 'spine3' }, { g: X(at(rbox(0.05, 0.004, 0.03, 0.001), 0, 0.02, -0.035)), c: 0xcaa671, bone: 'spine3' },
      { g: rod([G[0], G[1] - 0.02, G[2] - 0.08], [G[0], G[1] - 0.02, G[2] + 0.62], 0.0042, 0.003, 6), c: 0x5a2a16, bone: 'handR' }, { g: rod([G[0], G[1] - 0.042, G[2] - 0.05], [G[0], G[1] - 0.032, G[2] + 0.61], 0.0025, 0.0025, 4), c: 0xe9e4d6, bone: 'handR' }, { g: at(rbox(0.012, 0.024, 0.045, 0.003), G[0], G[1] - 0.032, G[2] - 0.045), c: 0x1c1512, bone: 'handR' }]; });
  // ── misc
  // eyewear follows the curve of the face: lens centres at ±0.0315, 1.664, temples run back over the ears
  const zF = (x: number) => 0.1135 - x * x * 4.2;
  const lens = (s: number, w: number, h: number, dark: boolean): Piece[] => {
    const N = 16, rim: number[][] = [], C0 = [s * 0.0325, 1.662];
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), q = 0.72; const x = C0[0] + w * Math.sign(c) * Math.abs(c) ** q, y = C0[1] + h * Math.sign(d) * Math.abs(d) ** q - (c * s > 0 ? 0 : 0) + 0.0015 * c * s; rim.push([x, y, zF(x)]); }
    const out: Piece[] = [{ g: tube(rim, dark ? 0.0016 : 0.0013, 20, 5, true), c: { slot: A }, bone: 'head' }];
    if (dark) { const g = new THREE.BufferGeometry(), p: number[] = [C0[0], C0[1], zF(C0[0]) + 0.0015], ix: number[] = []; for (const r of rim) p.push(...r); for (let i = 0; i < N; i++) s > 0 || s < 0 ? ix.push(0, 1 + i, 1 + ((i + 1) % N)) : 0; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); out.push({ g, c: 0x15161a, bone: 'head' }); }
    return out; };
  const temples = (): Piece[] => [...[1, -1].map((s): Piece => ({ g: tube([[s * 0.056, 1.668, zF(0.056)], [s * 0.074, 1.668, 0.078], [s * 0.0845, 1.667, 0.030], [s * 0.0855, 1.664, -0.004], [s * 0.084, 1.652, -0.018]], 0.0015, 10, 4), c: { slot: A }, bone: 'head' })), { g: tube([[-0.0085, 1.666, zF(0.0085) + 0.0005], [0, 1.669, zF(0) + 0.002], [0.0085, 1.666, zF(0.0085) + 0.0005]], 0.0016, 6, 5), c: { slot: A }, bone: 'head' }];
  def('sunglasses', () => [...lens(1, 0.0245, 0.0185, true), ...lens(-1, 0.0245, 0.0185, true), ...temples()]);
  def('glasses', () => [...lens(1, 0.0215, 0.0165, false), ...lens(-1, 0.0215, 0.0165, false), ...temples()]);
  def('chessboard', () => { const ps: Piece[] = [{ g: at(rbox(0.42, 0.028, 0.42, 0.004), 0, 0.735, 0.52), c: 0x6e4526, bone: 'prop' }]; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) ps.push({ g: at(new THREE.PlaneGeometry(0.046, 0.046), (i - 3.5) * 0.046, 0.7505, 0.52 + (j - 3.5) * 0.046, -Math.PI / 2), c: 0xe2c596, bone: 'prop' });
    const men = [[0, 0], [1, 1], [2, 0], [3, 2], [4, 1], [5, 1], [6, 0], [7, 1], [4, 3], [2, 5], [3, 6], [5, 6], [6, 7], [0, 6], [1, 7], [7, 6], [4, 7]]; men.forEach(([i, j], n) => ps.push({ g: at(lathe([[0.014, 0], [0.013, 0.006], [0.006, 0.016], [0.005, 0.026 + (n % 4) * 0.007], [0.0085, 0.030 + (n % 4) * 0.007], [0.0075, 0.040 + (n % 4) * 0.007], [0, 0.044 + (n % 4) * 0.007]], 7), (i - 3.5) * 0.046, 0.7505, 0.52 + (j - 3.5) * 0.046), c: j < 4 ? 0xe8d9b4 : 0x2b1c14, bone: 'prop' })); return ps; });
  def('towel', () => { const g = new THREE.PlaneGeometry(0.17, 0.92, 4, 26), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i) + 0.46, th = (v - 0.46) / 0.075, c = Math.abs(th) < 1.45; const zz = c ? Math.sin(th) * 0.098 : Math.sign(th) * (0.105 + 0.012 * Math.sin(u * 40 + v * 3)), yy = c ? 1.445 + 0.055 * Math.cos(th) : 1.445 - (Math.abs(th) - 1.45) * 0.075; p.setXYZ(i, 0.118 + u * (1 - 0.15 * Math.sin(v * 9)) , yy + (0.05 - Math.abs(u)) * 0.08, zz * (1 + (yy < 1.36 ? 0.35 : 0.1)) - 0.012); } g.computeVertexNormals(); return [{ g, c: { slot: C2 }, bone: 'spine3' }]; });
  def('ring', () => [{ g: at((() => { const g = new THREE.TorusGeometry(0.31, 0.10, 12, 28); g.rotateY(Math.PI / 2); return g; })(), 0.10, -0.24, 0), c: { slot: C2 }, bone: 'handL' }]);
  def('lead', () => [{ g: tube([[G[0], G[1], G[2]], [G[0] - 0.05, G[1] - 0.25, 0.25], [G[0] - 0.02, G[1] - 0.42, 0.75], [G[0] + 0.05, G[1] - 0.40, 1.25]], 0.0045, 16, 4), c: 0x7a2f22, bone: 'handL' }, { g: tube([[G[0], G[1], G[2] - 0.05], [G[0] + 0.02, G[1] + 0.03, 0], [G[0], G[1], 0.055], [G[0] - 0.02, G[1] - 0.02, 0]], 0.0055, 10, 4, true), c: 0x7a2f22, bone: 'handL' }]);
  def('tray', () => [{ g: at(lathe([[0, 0], [0.165, 0], [0.178, 0.014], [0.182, 0.014], [0.168, -0.004], [0, -0.004]], 20), G[0] - 0.045, G[1] - 0.02, G[2], 0, 0, Math.PI / 2), c: 0xa9adb0, bone: 'handL' }, { g: at(lathe([[0.02, 0], [0.026, 0.07], [0.0, 0.07]], 10), G[0] - 0.045, G[1] + 0.04, G[2] + 0.05, 0, 0, Math.PI / 2), c: 0xf0ece2, bone: 'handL' }, { g: at(lathe([[0.022, 0], [0.024, 0.10], [0.0, 0.10]], 10), G[0] - 0.045, G[1] - 0.09, G[2] - 0.03, 0, 0, Math.PI / 2), c: 0xd8a03c, bone: 'handL' }]);
  def('fish', () => [{ g: (() => { const g = sph(0.05, 0, 0, 0, 0.42, 1, 3.6, 12, 10); g.translate(G[0] - 0.01, G[1], G[2] + 0.12); return g; })(), c: 0x8f9ba3, bone: 'handR' }, { g: at(new THREE.ConeGeometry(0.055, 0.09, 6), G[0] - 0.01, G[1], G[2] - 0.085, Math.PI / 2, 0, 0).scale(1, 1, 1), c: 0x6d7a83, bone: 'handR' }]);
  def('cane_white', () => []); delete PROPS.cane_white;
}

const lin = (h: number) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export function bakeProp(name: string, sex: 'm' | 'f'): Baked | null {
  const pcs = PROPS[name].pieces(); if (!pcs.length) return null;
  const rig = rigFor(sex, 'adult'), hk = sex === 'm' ? 1 : 0.95 * 0.98, bs = sex === 'm' ? 1 : 0.933;
  const P: number[] = [], N: number[] = [], U: number[] = [], SI: number[] = [], SW: number[] = [], C: number[] = [], Ms: number[] = [], I: number[] = [];
  for (const pc of pcs) {
    let g = pc.g; if (!g.getAttribute('normal')) g.computeVertexNormals();
    g.deleteAttribute('uv'); g = mergeVertices(g, 1e-5);
    const right = pc.bone.endsWith('R'), hand = /^(hand|index|thumb|fing)/.test(pc.bone), hb = right ? B.handR : B.handL, base = P.length / 3;
    const p = g.attributes.position, n = g.attributes.normal, ix = g.index!;
    const slot = typeof pc.c === 'number' ? SLOT.direct : pc.c.slot, t = typeof pc.c === 'number' ? lin(pc.c) : [pc.c.t ?? 1, pc.c.t ?? 1, pc.c.t ?? 1];
    const a = rig.bindRot[hb], ca = Math.cos(a), sa = Math.sin(a), J = rig.joint;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      const lx = x, ly = y, lz = z;
      if (hand) { if (right) { x = -x; nx = -nx; } x *= hk; y *= hk; z *= hk; const qx = ca * x - sa * y, qy = sa * x + ca * y; x = qx + J[hb * 3]; y = qy + J[hb * 3 + 1]; z += J[hb * 3 + 2]; const mx = ca * nx - sa * ny; ny = sa * nx + ca * ny; nx = mx; }
      else if (pc.bone !== 'prop' || name === 'accordion') { x *= bs; y *= bs; z *= bs; }
      P.push(x, y, z); N.push(nx, ny, nz); U.push(lx + lz, ly);
      const bl = pc.blend?.(lx, ly, lz);
      if (bl && bl[1] < 1) { SI.push(B[pc.bone], B[bl[0]], 0, 0); const q = Math.round(bl[1] * 255); SW.push(255 - q, q, 0, 0); }
      else { SI.push(B[bl ? bl[0] : pc.bone], 0, 0, 0); SW.push(255, 0, 0, 0); }
      const st = name.startsWith('avoska') && slot === SLOT.direct && t[1] > t[0] ? 0.55 + 0.75 * Math.max(0, Math.sin(Math.atan2(lz - G[2], lx - G[0]) * 9 + Math.sin(ly * 60) * 0.5)) : 1; // watermelon stripes
      C.push(...t.map((q) => Math.min(255, Math.round(q * st * 64))), 235); Ms.push(slot, 0, 0, 0);
    }
    for (let i = 0; i < ix.count; i += 3) { const q = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (hand && right) q.reverse(); I.push(q[0] + base, q[1] + base, q[2] + base); }
  }
  const n = P.length / 3;
  return { name, sex, layer: 9, slot: A, feature: 0, n, tris: I.length / 3, pos: Float32Array.from(P), nor: Float32Array.from(N), uv: Float32Array.from(U), si: Uint8Array.from(SI), sw: Uint8Array.from(SW), col: Uint8Array.from(C), misc: Uint8Array.from(Ms), idx: Uint32Array.from(I), cover: new Uint8Array(0), coverBytes: 0 };
}
