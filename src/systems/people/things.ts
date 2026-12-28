// The small things people bring: bottles, husks, chess sets, violin cases, handcarts, cardboard signs. One multi-draw batch.
import { wide } from './shade';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GameContext } from '@/core/api';
import { mulberry32 } from '@/shared/rng';

type G = THREE.BufferGeometry;
const paint = (g: G, hex: number, k = 1): G => { g = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(hex), n = g.getAttribute('position').count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, ry = 0, rx = 0, rz = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z), c);
const cyl = (r0: number, r1: number, h: number, x: number, y: number, z: number, c: number, n = 10, rx = 0, rz = 0) => paint(new THREE.CylinderGeometry(r0, r1, h, n).rotateX(rx).rotateZ(rz).translate(x, y, z), c);
const ball = (r: number, x: number, y: number, z: number, c: number, s = 8) => paint(new THREE.SphereGeometry(r, s, Math.max(4, s - 2)).translate(x, y, z), c);
const legs = (w: number, d: number, h: number, c: number) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => box(0.03, h, 0.03, a * w, h / 2, b * d, c));

const MAKE: Record<string, () => G[]> = {
  husks: () => { const r = mulberry32(7), o: G[] = []; for (let i = 0; i < 90; i++) { const a = r() * 6.28, d = 0.08 + 0.5 * Math.sqrt(r()); o.push(box(0.013, 0.004, 0.007, Math.cos(a) * d, 0.006, Math.sin(a) * d, r() < 0.6 ? 0x2b2622 : 0xb9ad97, r() * 6)); } return o; },
  bottle: () => [cyl(0.032, 0.032, 0.17, 0, 0.085, 0, 0x5b3a1c), cyl(0.013, 0.03, 0.05, 0, 0.195, 0, 0x5b3a1c), cyl(0.013, 0.013, 0.05, 0, 0.24, 0, 0x5b3a1c), cyl(0.0325, 0.0325, 0.07, 0, 0.09, 0, 0xd9c88e)],
  cup: () => [cyl(0.038, 0.028, 0.1, 0, 0.05, 0, 0xe9e2d2)],
  chess: () => { const o: G[] = [box(0.62, 0.03, 0.5, 0, 0.70, 0, 0x8a6a45), ...legs(0.26, 0.2, 0.7, 0x5a4632)]; for (let i = 0; i < 64; i++) o.push(box(0.05, 0.006, 0.05, ((i % 8) - 3.5) * 0.05, 0.718, (Math.floor(i / 8) - 3.5) * 0.05, ((i % 8) + Math.floor(i / 8)) % 2 ? 0x3d2b20 : 0xd9c39a)); const r = mulberry32(3); for (let i = 0; i < 20; i++) { const w = i < 10, x = Math.floor(r() * 8), z = Math.floor(r() * 5) + (w ? 0 : 3), h = 0.045 + 0.035 * r(); o.push(cyl(0.008, 0.017, h, (x - 3.5) * 0.05, 0.722 + h / 2, (z - 3.5) * 0.05, w ? 0xe6d9ba : 0x2d221c, 7)); } o.push(box(0.09, 0.09, 0.14, 0.25, 0.76, 0, 0x7a4a2c)); return o; },
  dominoes: () => { const r = mulberry32(5), o: G[] = []; let x = -0.32, z = 0; for (let i = 0; i < 13; i++) { const t = r() < 0.25; o.push(box(t ? 0.026 : 0.05, 0.008, t ? 0.05 : 0.026, x, 0.004, z, 0xe9e2d0), box(0.002, 0.009, 0.02, x, 0.0045, z, 0x3a3430)); x += t ? 0.04 : 0.053; if (i === 7) { z = 0.08; x -= 0.1; } } o.push(cyl(0.03, 0.025, 0.09, 0.4, 0.045, 0.18, 0xd9d3c4), cyl(0.03, 0.03, 0.17, -0.42, 0.085, -0.2, 0x5b3a1c)); return o; },
  stool: () => [box(0.36, 0.03, 0.3, 0, 0.435, 0, 0x6f7f5a), ...legs(0.15, 0.12, 0.42, 0x4a4a48)],
  crate: () => { const o: G[] = []; for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { o.push(box(0.5, 0.075, 0.015, 0, 0.06 + i * 0.105, s * 0.17, 0xb99a68), box(0.015, 0.075, 0.34, s * 0.25, 0.06 + i * 0.105, 0, 0xad8d5c)); } for (let i = 0; i < 4; i++) o.push(box(0.5, 0.015, 0.075, 0, 0.435, -0.13 + i * 0.088, 0xc2a474)); return o; },
  case: () => [box(0.82, 0.07, 0.3, 0, 0.035, 0, 0x2a2220), box(0.76, 0.02, 0.25, 0, 0.066, 0, 0x7a2430), box(0.82, 0.28, 0.05, 0, 0.18, -0.2, 0x2f2623, 0, -0.35), ...[[-0.2, 0.04], [0.1, -0.05], [0.22, 0.06], [0.02, 0.08], [-0.1, -0.04]].map(([x, z], i) => i < 3 ? cyl(0.013, 0.013, 0.004, x, 0.079, z, 0xd9b45a, 8) : box(0.12, 0.003, 0.055, x, 0.079, z, i === 3 ? 0x8fae7e : 0xb99ac0, i)), ...[[-0.05, 0.02], [0.28, -0.03], [-0.27, -0.06]].map(([x, z]) => cyl(0.012, 0.012, 0.004, x, 0.08, z, 0xc9c5ba, 8))],
  easel: () => [box(0.035, 1.55, 0.03, -0.26, 0.76, 0.02, 0x9a7446, 0, 0.12, 0.1), box(0.035, 1.55, 0.03, 0.26, 0.76, 0.02, 0x9a7446, 0, 0.12, -0.1), box(0.035, 1.45, 0.03, 0, 0.7, -0.24, 0x8a6538, 0, -0.32), box(0.6, 0.03, 0.05, 0, 0.72, 0.05, 0x9a7446), box(0.52, 0.68, 0.012, 0, 1.09, 0.07, 0xf0eadb, 0, 0.12), cyl(0.13, 0.1, 0.008, 0, 1.12, 0.083, 0xd8a988, 14, Math.PI / 2 - 0.12), box(0.24, 0.1, 0.01, 0, 1.24, 0.102, 0x4a3426, 0, 0.12), box(0.26, 0.13, 0.01, 0, 0.93, 0.062, 0x4f8291, 0, 0.12)],
  portraits: () => { const o: G[] = [box(1.5, 1.7, 0.04, 0, 0.9, 0, 0x5d4a36, 0, -0.12)]; const r = mulberry32(9); for (let i = 0; i < 9; i++) { const x = ((i % 3) - 1) * 0.47, y = 0.42 + Math.floor(i / 3) * 0.52, z = 0.03 + (0.9 - y) * 0.12; o.push(box(0.38, 0.46, 0.012, x, y, z, 0xefe8d8, 0, -0.12), cyl(0.09, 0.075, 0.012, x, y + 0.04, z + 0.008, [0xd8a988, 0xc99476, 0xe0b597][i % 3], 12, Math.PI / 2 - 0.12), box(0.19, 0.08, 0.012, x, y + 0.13, z - 0.002, [0x3a2a20, 0x8a5a30, 0x1f1a18][Math.floor(r() * 3)], 0, -0.12), box(0.2, 0.09, 0.012, x, y - 0.14, z + 0.012, [0x4f8291, 0xa93a34, 0x77794f][Math.floor(r() * 3)], 0, -0.12)); } return o; },
  souvenirs: () => { const r = mulberry32(11), o: G[] = [box(1.8, 0.04, 0.8, 0, 0.74, 0, 0x27446a), box(1.8, 0.62, 0.02, 0, 0.42, 0.4, 0x2d4c74), ...legs(0.85, 0.35, 0.72, 0x5a4632)]; for (let i = 0; i < 46; i++) { const x = (r() - 0.5) * 1.65, z = (r() - 0.5) * 0.66, k = i % 5; if (k === 0) o.push(cyl(0.026, 0.038, 0.12, x, 0.82, z, 0x5f7f6a, 8), ball(0.022, x, 0.9, z, 0x5f7f6a, 6)); else if (k === 1) o.push(box(0.11, 0.16, 0.012, x, 0.84, z, [0x4f8291, 0xe0b070, 0xb7626b][i % 3], r() - 0.5, -0.25)); else if (k === 2) o.push(cyl(0.035, 0.035, 0.085, x, 0.8, z, [0xf0eadb, 0x3d5c92, 0xb8322a][i % 3], 10)); else if (k === 3) o.push(ball(0.035, x, 0.79, z, 0xc9a26b, 7), cyl(0.012, 0.03, 0.05, x, 0.775, z, 0xc9a26b, 7)); else o.push(box(0.1, 0.02, 0.07, x, 0.77, z, [0xd9b45a, 0x9a4a3a, 0xe9e2d2][i % 3], r() * 3)); } return o; },
  bucket: () => [cyl(0.15, 0.115, 0.27, 0, 0.135, 0, 0x4d6ea6, 14), cyl(0.135, 0.135, 0.01, 0, 0.2, 0, 0x7f9aa0, 12)],
  cooler: () => [box(0.46, 0.3, 0.3, 0, 0.2, 0, 0x3d6ea8), box(0.48, 0.05, 0.32, 0, 0.375, 0, 0xf0ece0)],
  handcart: () => [box(0.72, 0.05, 1.15, 0, 0.32, 0, 0x7a6248), box(0.04, 0.72, 0.04, -0.33, 0.68, -0.58, 0x4d6a72), box(0.04, 0.72, 0.04, 0.33, 0.68, -0.58, 0x4d6a72), box(0.7, 0.045, 0.045, 0, 1.03, -0.6, 0x4d6a72), ...[[-0.36, 0.38], [0.36, 0.38], [-0.36, -0.38], [0.36, -0.38]].map(([x, z]) => cyl(0.15, 0.15, 0.05, x, 0.15, z, 0x2a2826, 14, 0, Math.PI / 2)), box(0.55, 0.26, 0.38, -0.02, 0.48, 0.32, 0xb99a68), box(0.55, 0.26, 0.38, 0.02, 0.48, -0.12, 0xa98a58), box(0.52, 0.24, 0.36, 0, 0.74, 0.12, 0xc2a474), ...Array.from({ length: 14 }, (_, i) => ball(0.05, -0.2 + (i % 5) * 0.1, 0.88, 0 + Math.floor(i / 5) * 0.11, i % 3 ? 0xc0402f : 0xd9772f, 6))],
  ball: () => [ball(0.105, 0, 0, 0, 0xf1ead8, 12), cyl(0.107, 0.107, 0.03, 0, 0, 0, 0x3d6ea8, 14)],
  football: () => [ball(0.11, 0, 0.11, 0, 0xe9e4d8, 10)],
  flowers: () => { const r = mulberry32(2), o: G[] = []; for (let i = 0; i < 12; i++) o.push(ball(0.035, (r() - 0.5) * 0.16, 0.3 + r() * 0.08, (r() - 0.5) * 0.16, [0xf0eadb, 0xc98a8c, 0xb8674a][i % 3], 6)); o.push(cyl(0.07, 0.02, 0.26, 0, 0.14, 0, 0x6f8f58, 8)); return o; },
  bulb: () => [ball(0.045, 0, 0.06, 0, 0xfff0cf, 8), cyl(0.02, 0.02, 0.06, 0, 0.13, 0, 0x2a2826, 7), cyl(0.005, 0.005, 0.5, 0, 0.4, 0, 0x2a2826, 4)],
  ...Object.fromEntries([[0x3d5c92, 0xece7dc], [0xb8674a, 0xe4d8bf], [0x3f7a78, 0xe3cf83], [0xa93a34, 0xece7dc]].map(([a, b], i) => ['towel' + i, () => { const o: G[] = []; for (let k = 0; k < 9; k++) o.push(box(0.92, 0.012, 1.86 / 9 + 0.001, 0, 0.012 + 0.004 * Math.sin(k * 2.3), -0.93 + (1.86 * (k + 0.5)) / 9, k % 2 ? b : a)); o.push(box(0.34, 0.2, 0.2, 0.7, 0.1, -0.6, i % 2 ? 0x9a5a3a : 0x4d6ea6, 0.4), box(0.09, 0.03, 0.26, 0.66, 0.02, 0.1, b, 0.3), box(0.09, 0.03, 0.26, 0.8, 0.02, 0.16, b, 0.1)); return o; }])),
  shoes: () => [box(0.07, 0.05, 0.2, -0.05, 0.03, 0, 0xf0eadb), box(0.07, 0.05, 0.2, 0.05, 0.03, 0.03, 0xf0eadb)],
  umbrella: () => [cyl(0.008, 0.008, 0.8, 0, 0, 0, 0x4a3426, 6), paint(new THREE.ConeGeometry(0.45, 0.2, 10, 1, true).translate(0, 0.42, 0), 0xc9382f)],
};
export type ThingKind = keyof typeof MAKE | string;
export interface Thing { set(x: number, y: number, z: number, yaw: number): void; remove(): void }

export class Things {
  private mesh: THREE.BatchedMesh; private ids = new Map<string, number>(); private m = new THREE.Matrix4(); private signs: { mat: THREE.MeshStandardMaterial; geo: THREE.PlaneGeometry[] } | null = null;
  count = 0;
  constructor(private ctx: GameContext) {
    const geos: [string, G][] = Object.entries(MAKE).map(([k, f]) => { const l = f(); const g = mergeGeometries(l)!; l.forEach((q) => q.dispose()); g.setIndex([...Array(g.getAttribute('position').count).keys()]); return [k, g]; });
    let v = 0; for (const [, g] of geos) v += g.getAttribute('position').count;
    const mat = ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide }));
    this.mesh = new THREE.BatchedMesh(384, v, v, mat); this.mesh.name = 'people-things'; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.sortObjects = false; this.mesh.raycast = () => {}; for (const [k, g] of geos) { this.ids.set(k, this.mesh.addGeometry(g)); g.dispose(); } this.mesh.userData.system = 'people'; const M = this.mesh as unknown as { _multiDrawCount: number }, proto = THREE.BatchedMesh.prototype.onBeforeShadow; this.mesh.onBeforeShadow = (...a) => { proto.apply(this.mesh, a); if (wide(a[3]) > 200) M._multiDrawCount = 0; }; ctx.scene.add(this.mesh); this.mesh.visible = false;
  }
  add(kind: ThingKind, x: number, y: number, z: number, yaw: number): Thing {
    const g = this.ids.get(kind); if (g === undefined) return { set() {}, remove() {} }; if (this.mesh.instanceCount >= this.mesh.maxInstanceCount) this.mesh.setInstanceCount(this.mesh.maxInstanceCount * 2);
    const id = this.mesh.addInstance(g); let dead = false; this.count++; this.mesh.visible = true;
    const t: Thing = { set: (a, b, c, w) => { if (!dead) this.mesh.setMatrixAt(id, this.m.makeRotationY(w).setPosition(a, b, c)); }, remove: () => { if (dead) return; dead = true; this.mesh.deleteInstance(id); this.mesh.visible = --this.count > 0; } }; t.set(x, y, z, yaw); return t;
  }
  /** hand-lettered cardboard, hung on the chest */
  sign(i: number): THREE.Mesh {
    if (!this.signs) {
      const T = [['Сдам комнату', 'у моря'], ['КВАРТИРА', 'посуточно', 'центр'], ['ЖИЛЬЁ', 'Ланжерон', '5 мин.'], ['Здам кімнату', 'біля моря']], c = document.createElement('canvas'); c.width = 512; c.height = 384; const g = c.getContext('2d')!;
      T.forEach((l, k) => { const x = (k % 2) * 256, y = Math.floor(k / 2) * 192; g.fillStyle = ['#b9986a', '#c4a678', '#ad8c5e', '#bfa071'][k]; g.fillRect(x, y, 256, 192); g.strokeStyle = 'rgba(80,55,30,.25)'; for (let q = 0; q < 24; q++) { g.beginPath(); g.moveTo(x, y + q * 8); g.lineTo(x + 256, y + q * 8 + 1); g.stroke(); } g.fillStyle = k === 1 ? '#8c2a22' : '#1f2f5a'; g.textAlign = 'center'; g.font = `600 ${l.length > 2 ? 44 : 38}px "Caveat", "PT Sans", sans-serif`; l.forEach((t, n) => g.fillText(t, x + 128, y + 192 * ((n + 0.85) / (l.length + 0.35)), 236)); });
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const mat = this.ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide }));
      const geo = T.map((_, k) => { const p = new THREE.PlaneGeometry(0.42, 0.31), u = p.getAttribute('uv') as THREE.BufferAttribute, cx = (k % 2) * 0.5, cy = k < 2 ? 0.5 : 0; for (let q = 0; q < 4; q++) u.setXY(q, cx + u.getX(q) * 0.5, cy + u.getY(q) * 0.5); return p; }); this.signs = { mat, geo };
    }
    const m = new THREE.Mesh(this.signs.geo[i % 4], this.signs.mat); m.userData.system = 'people'; m.raycast = () => {}; return m;
  }
}
