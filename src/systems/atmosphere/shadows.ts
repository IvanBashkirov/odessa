// Stable cascaded sun shadows. Each cascade is an ordinary DirectionalLight; the patched shader shades only once and
// chooses the cascade by shadow-space position, so far cascades can be refreshed every few frames.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { atmoData, setAtmo, SHADOW_SCALE } from './chunks';

export interface Cfg { size: number; radii: number[]; every: number[]; /** 0 one tap, 1 four, 2 nine (all bilinear) */ taps: number }
const CFG: Record<string, Cfg> = {
  low: { size: 1024, radii: [45], every: [2], taps: 0 },
  medium: { size: 1024, radii: [22, 130], every: [1, 6], taps: 1 },
  high: { size: 2048, radii: [20, 95, 420], every: [1, 3, 32], taps: 1 },
  ultra: { size: 3072, radii: [20, 75, 260, 900], every: [1, 2, 8, 16], taps: 2 },
};
// `every` = refresh interval in frames, PHASE staggers them; update() also refuses two heavy refreshes in one frame.
// c0 and c1 stay fast because people and cars move in them: a stale map would leave their shadows trailing.
const PHASE = [0, 1, 2, 4];
const BACK = 1400;   // the most a caster may be away toward the sun
const TALL = 110;    // nothing stands higher than this above what it shades (tower + the drop from the bluff to the port)

export class SunCascades {
  lights: THREE.DirectionalLight[] = [];
  cfg!: Cfg;
  private key = '';
  private dir = new THREE.Vector3(0, 1, 0);
  private lastPos: THREE.Vector3[] = [];
  private lastDir: THREE.Vector3[] = [];
  /** a point of each cascade's texel lattice, near the camera: see update() */
  private anchor: THREE.Vector3[] = [];
  /** switches for measurements (?trace=1) */
  readonly test = { soft: true, anchor: true, shift: new THREE.Vector3() };
  refreshAll() { this.wait = this.lights.map(() => true); for (let i = 0; i < this.lights.length; i++) this.update(); }
  private wait: boolean[] = [];
  readonly group = new THREE.Group();
  private ctx: GameContext;

  constructor(ctx: GameContext) { this.ctx = ctx; this.group.name = 'sun'; ctx.scene.add(this.group); this.rebuild(); }

  /** measurements only: replace the preset at runtime */
  force(cfg: Partial<Cfg> | null) { this.forced = cfg; this.key = ''; this.rebuild(); }
  private forced: Partial<Cfg> | null = null;

  rebuild() {
    const q = this.ctx.settings.quality, on = this.ctx.settings.shadows || q === 'low'; // the low preset switches `shadows` off for everyone else; one small cascade keeps the evening light
    const key = q + on;
    if (key === this.key) return;
    this.key = key;
    for (const l of this.lights) { l.shadow.dispose(); l.dispose(); l.target.removeFromParent(); l.removeFromParent(); }
    this.cfg = { ...CFG[q], ...this.forced }; setAtmo(17, this.cfg.taps, this.dir.x, this.dir.y, this.dir.z);
    this.lights = this.cfg.radii.map((r, i) => {
      const l = new THREE.DirectionalLight(0xffffff, 1);
      l.name = 'sun-cascade-' + i;
      l.castShadow = on;
      const s = l.shadow, c = s.camera;
      s.mapSize.set(this.cfg.size, this.cfg.size);
      c.left = c.bottom = -r; c.right = c.top = r; c.near = 0;
      const texel = (2 * r) / this.cfg.size;
      // constant ~9 cm penumbra near, never less than a texel
      s.radius = Math.max(1.25, Math.min(2.5, 0.07 / texel));
      // how far (m) the outermost tap looks from the point: tap offset + half a texel of bilinear + half of rasterising, towards the diagonal.
      // The vertex chunk multiplies it by sin(angle between normal and light): see atmoShadowPush in chunks.ts
      s.normalBias = texel * ([0, 0.62, 1][this.cfg.taps] * s.radius + 1) * 1.3 + 0.01;
      s.autoUpdate = false; s.needsUpdate = true;
      this.group.add(l, l.target);
      return l;
    });
    this.lastPos = this.lights.map(() => new THREE.Vector3(1e9, 0, 0));
    this.lastDir = this.lights.map(() => new THREE.Vector3()); this.anchor = this.lights.map(() => new THREE.Vector3());
  }

  setLight(dir: THREE.Vector3, color: THREE.Color) {
    this.dir.copy(dir); setAtmo(17, this.cfg.taps, dir.x, dir.y, dir.z);
    for (const l of this.lights) { l.color.copy(color); l.intensity = 1; }
  }

  private m = new THREE.Matrix4(); private inv = new THREE.Matrix4();
  update() {
    const cam = this.ctx.camera, frame = this.ctx.frame;
    cam.updateMatrixWorld();
    const fwd = _v.set(0, 0, -1).transformDirection(cam.matrixWorld);
    this.m.lookAt(this.dir, _zero, Math.abs(this.dir.y) > 0.98 ? _z : _up);
    this.inv.copy(this.m).invert();
    let heavy = false;   // one of the big cascades per frame, whatever the camera does; the others wait their turn
    const night = this.lights[0].color.r + this.lights[0].color.g < 1e-4;
    this.lights.forEach((l, i) => {
      const r = this.cfg.radii[i], texel = (2 * r) / this.cfg.size;
      // sphere ahead of the camera; far cascades keep more behind (they also serve turning around)
      const ahead = r * (i === 0 ? 0.72 : i === this.lights.length - 1 ? 0.55 : 0.66);
      const c = _c.copy(cam.position).addScaledVector(fwd, ahead).add(this.test.shift);
      const back = Math.min(BACK, TALL / Math.max(0.05, this.dir.y) + r);
      const moved = this.lastPos[i].distanceTo(c) > r * 0.3;
      const turned = this.lastDir[i].dot(this.dir) < 0.9999995;
      // phases 0, 1, 3 → at most one of the expensive cascades per frame
      const due = frame % this.cfg.every[i] === PHASE[i];
      if (!l.castShadow || night) { if (i === 0 || turned) this.place(l, c, back); return; }
      if (!this.wait[i]) this.wait[i] = due || moved;
      if (!this.wait[i]) return;
      if (i > 0) { if (heavy) return; heavy = true; }
      this.wait[i] = false;
      this.lastPos[i].copy(c); this.lastDir[i].copy(this.dir);
      // Move in whole texels, counted from a lattice point near the camera. Counting from the world origin, a kilometre away, let the lattice slide by
      // centimetres under every surface each time the sun moved a hundredth of a degree: shadow edges crawled.
      const o = this.anchor[i]; if (!this.test.anchor) o.set(0, 0, 0);
      c.sub(o).applyMatrix4(this.inv);
      c.x = Math.round(c.x / texel) * texel; c.y = Math.round(c.y / texel) * texel;
      c.applyMatrix4(this.m).add(o);
      // next time count from the lattice point nearest the camera, so what turning light does to the lattice stays under a pixel at any distance
      _a.copy(cam.position).sub(c).applyMatrix4(this.inv); _a.set(Math.round(_a.x / texel) * texel, Math.round(_a.y / texel) * texel, 0);
      if (Math.abs(_a.x) < r * 4 && Math.abs(_a.y) < r * 4) o.copy(c).add(_a.applyMatrix4(this.m)); else o.copy(c);
      this.place(l, c, back);
      const cam2 = l.shadow.camera; cam2.far = back + Math.min(r / Math.max(0.05, this.dir.y), r * 2 + 300) + 20; // the ground inside a slanted box reaches r / sin(elevation) past its middle
      cam2.updateProjectionMatrix();
      l.shadow.bias = -(texel * 0.4 + 0.01) / cam2.far;   // the slope part is in the vertex chunk; depth is 32-bit float over ≤ 3 km (0.2 mm steps)
      const S = SHADOW_SCALE * 4 + i;
      atmoData[S] = this.test.soft && this.cfg.taps > 0 && texel < 0.12 ? 1 / (2 * r) : 0;
      atmoData[S + 4] = (this.ctx.renderer.capabilities.reversedDepthBuffer ? 1 : -1) / cam2.far;
      l.shadow.needsUpdate = true;
    });
  }
  private place(l: THREE.DirectionalLight, c: THREE.Vector3, back: number) {
    l.target.position.copy(c);
    l.position.copy(c).addScaledVector(this.dir, back);
    // the shading direction comes from position − target, so it is right even when the map is a few frames old
  }
}
const _a = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Vector3(), _zero = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(0, 0, 1);
