// Воронцовський маяк — white iron tower with a red lantern at the tip of the Raid mole. Skipped when a `lighthouse` landmark exists.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { MB, type V3 } from './mesh';
import { disposeTree, type CoastMaterials } from './materials';

export class Lighthouse {
  readonly group = new THREE.Group(); private beam: THREE.Mesh; private uni = { uOn: { value: 0 } }; readonly top: THREE.Vector3; private ctx: GameContext;
  constructor(ctx: GameContext, mats: CoastMaterials, x: number, z: number, y: number) {
    this.ctx = ctx; const m = new MB('concrete'), W = 0xf3f1ea, R = 0xb5322a;
    m.mat('concrete', 0xb9b3a4).cyl(0, -y - 1, 0, 6.2, 5.8, y + 2.2, 24, { ao: 0.6 }); m.mat('concrete', 0xd8d2c4).cyl(0, 1.2, 0, 4.2, 4, 1.2, 20, { ao: 0.8 });
    m.mat('paint', W).lathe(0, 0, [[2.9, 2.4], [2.72, 3.4], [2.5, 7], [2.25, 12], [2.06, 17], [1.98, 20.2], [2.3, 20.9], [3.0, 21.3], [3.0, 21.55], [0, 21.55]], 24);
    for (const h of [6.2, 10.4, 14.6, 18.6]) { m.color(0xdedbd0).lathe(0, 0, [[2.62 - h * 0.034, h], [2.72 - h * 0.034, h + 0.06], [2.72 - h * 0.034, h + 0.2], [2.6 - h * 0.034, h + 0.26]], 24); }
    for (let k = 0; k < 4; k++) { const a = k * 1.7 + 0.4, h = 5 + k * 4; m.mat('win', 0xffd9a8, 0.3); m.push(Math.sin(a) * (2.62 - h * 0.033), h, Math.cos(a) * (2.62 - h * 0.033), a, Math.PI / 2).cyl(0, -0.02, 0, 0.32, 0.32, 0.1, 12); m.pop(); }
    m.mat('paint', 0x3b5a52).box(0, 2.4, 2.86, 0.95, 2.1, 0.24); // door
    // gallery rail, lantern room, dome
    const ring: V3[] = []; for (let i = 0; i <= 20; i++) ring.push([Math.cos(i * 0.31416) * 2.85, 0, Math.sin(i * 0.31416) * 2.85]);
    m.mat('paint', R); for (const h of [22.0, 22.35, 22.65]) m.tube(ring.map((p) => [p[0], h, p[2]] as V3), 0.03, 4); for (let i = 0; i < 20; i++) m.beam([ring[i][0], 21.5, ring[i][2]], [ring[i][0], 22.65, ring[i][2]], 0.05);
    m.cyl(0, 21.55, 0, 1.55, 1.55, 0.9, 16); m.mat('win', 0xff5a3a, 0.9).cyl(0, 22.45, 0, 1.45, 1.45, 1.9, 12, { top: false });
    m.mat('paint', R); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; m.beam([Math.cos(a) * 1.5, 22.4, Math.sin(a) * 1.5], [Math.cos(a) * 1.5, 24.4, Math.sin(a) * 1.5], 0.08); }
    m.lathe(0, 0, [[1.95, 24.3], [1.9, 24.5], [1.55, 25.1], [0.95, 25.6], [0.35, 25.9], [0.3, 26.3], [0.12, 26.5], [0.05, 27.8], [0, 27.8]], 18);
    m.mat('glow', 0xff4a30).sphere(0, 23.4, 0, 0.5, 10, 8);
    this.group = mats.bake(m, 0, 0, { name: 'lighthouse' }); this.group.position.set(x, y, z); this.top = new THREE.Vector3(x, y + 23.4, z);
    // two sweeping beams
    const L = 900, g = new THREE.CylinderGeometry(0.7, 26, L, 20, 1, true); g.translate(0, -L / 2, 0); g.rotateZ(Math.PI / 2); const g2 = g.clone().rotateY(Math.PI); // points along ±x
    const pos = [...(g.toNonIndexed().attributes.position.array as any), ...(g2.toNonIndexed().attributes.position.array as any)], nor = [...(g.toNonIndexed().attributes.normal.array as any), ...(g2.toNonIndexed().attributes.normal.array as any)];
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    this.beam = new THREE.Mesh(bg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: this.uni,
      vertexShader: 'varying float d; varying float e; void main(){ d = abs(position.x) / 900.; vec4 mv = modelViewMatrix * vec4(position, 1.); vec3 n = normalize(normalMatrix * normal); e = abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float d; varying float e; uniform float uOn; void main(){ float a = uOn * pow(1. - d, 2.) * e * e * .16; gl_FragColor = vec4(vec3(1., .42, .28) * a, a); }',
    })); this.beam.position.y = 23.4; this.beam.renderOrder = 20; this.group.add(this.beam);
  }
  /** three flashes every 12 s, as on the chart; the beam turns slowly */
  update(t: number) {
    const n = this.ctx.time.night, p = t % 12, f = p < 6 ? Math.max(0, Math.cos(((p % 2) / 2 - 0.25) * Math.PI * 2)) : 0;
    this.uni.uOn.value = n * (0.35 + 0.65 * f); this.beam.visible = n > 0.02; this.beam.rotation.y = (t / 12) * Math.PI * 2; this.beam.updateMatrixWorld(); return n * (0.15 + 0.85 * f);
  }
  dispose() { this.group.removeFromParent(); disposeTree(this.group); }
}
