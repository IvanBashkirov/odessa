// The renderer: bakes every clip into one float texture, keeps one instanced mesh per (species, sculpt, LOD), rebuilt from the visible list each frame.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { fetchBin, fetchJson } from '@/core/net';
import { COLS, makeMaterials, SLOT, TEX_W, type AnimalMats } from './material';
import type { ClipDef } from './quadclips';
import { SPECIES } from './species';

export interface Clip extends ClipDef { row: number; /** frames, negative = one-shot */ fr: number; index: number }
/** what is drawn: written by behaviours, read by the renderer */
export interface Body {
  sp: string; x: number; y: number; z: number; yaw: number; pitch: number; roll: number; scale: number; coat: number; big: number; blink: number; look: number; nod: number;
  clip: Clip; ph: number; rate: number; prev: Clip | null; pph: number; /** 1 → 0 while cross-fading */ fade: number; fadeT: number; /** metres: beyond this it is not drawn */ far: number; cast: boolean; r: number;
}
interface Slot { mesh: THREE.InstancedMesh | THREE.Mesh; arr: Float32Array; buf: THREE.InstancedInterleavedBuffer; n: number; cap: number; tris: number; geo: THREE.InstancedBufferGeometry; cast: boolean }
const STR = 20, yawSign = 1;

export class Herd {
  clips: Record<string, Record<string, Clip>> = {}; group = new THREE.Group(); ready = false; private slots = new Map<string, Slot[]>(); private mats!: AnimalMats; stat = { drawn: 0, tris: 0, calls: 0 };
  private fr = new THREE.Frustum(); private pm = new THREE.Matrix4(); private sph = new THREE.Sphere(); private ox = 0; private oz = 0; private blob!: THREE.InstancedMesh; private bn = 0; private bm = new THREE.Matrix4();
  constructor(private ctx: GameContext) { this.group.name = 'animals'; }
  async load() {
    const [meta, bin] = await Promise.all([fetchJson<any>('assets/models/animals/animals.json'), fetchBin('assets/models/animals/animals.bin')]); if (!meta || !bin) throw new Error('animals.bin missing: pnpm exec tsx assets-src/animals/build.ts');
    let total = 0; for (const s of Object.values(SPECIES)) for (const c of s.clips) total += c.n; const H = Math.ceil(total / COLS), px = new Float32Array(TEX_W * H * 4); let f = 0, t0 = performance.now();
    for (const s of Object.values(SPECIES)) { const by: Record<string, Clip> = (this.clips[s.name] = {}); let idx = 0; for (const c of s.clips) {
      by[c.name] = { ...c, row: f, fr: c.loop ? c.n : -c.n, index: idx++ };
      for (let i = 0; i < c.n; i++, f++) { const { m, pivot } = s.solve(c.name, c.loop ? i / c.n : i / (c.n - 1)), o = (Math.floor(f / COLS) * TEX_W + (f % COLS) * SLOT) * 4; m.forEach((q, b) => px.set(q, o + b * 12)); px.set(pivot, o + 96 * 4); }
      if (performance.now() - t0 > 9) { await new Promise((r) => setTimeout(r)); t0 = performance.now(); } } }
    const tex = new THREE.DataTexture(px, TEX_W, H, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true; this.mats = makeMaterials(this.ctx, tex, 1);
    for (const g of meta.geos) { const geo = new THREE.InstancedBufferGeometry(), n = g.n, pi = new Int16Array(bin, g.pos, n * 4), p = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = pi[i * 4 + k] * g.q;
      geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, g.nor, n * 4), 4, true)); const u = (k: string, nm: string) => geo.setAttribute(nm, new THREE.BufferAttribute(new Uint8Array(bin, g[k], n * 4), 4)); u('col', 'aCol'); const sw = new Uint8Array(bin, g.sw, n * 4); geo.setAttribute('aSw', new THREE.BufferAttribute(sw, 4, true)); u('si', 'aSi'); u('misc', 'aMisc');
      geo.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, g.idx, g.tris * 3), 1)); const cast = (g.species === 'cat' || g.species === 'dog' || g.species === 'swan') && g.lod === 1;
      const key = g.species + '/' + g.name; let l = this.slots.get(key); if (!l) this.slots.set(key, (l = [])); l[g.lod] = this.slot(geo, g.tris, key + g.lod, cast); }
    { const bg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(18,16,20,.62)'); gr.addColorStop(0.45, 'rgba(18,16,20,.40)'); gr.addColorStop(1, 'rgba(18,16,20,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const m = this.ctx.gfx.prepMaterial(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); this.blob = new THREE.InstancedMesh(bg, m, 160); this.blob.frustumCulled = false; this.blob.count = 0; this.blob.visible = false; this.blob.name = 'animals-contact'; this.blob.renderOrder = 2; this.group.add(this.blob); }
    this.ctx.scene.add(this.group); this.ready = true;
  }
  private slot(geo: THREE.InstancedBufferGeometry, tris: number, name: string, cast: boolean): Slot {
    const s = { n: 0, cap: 0, tris, geo, cast } as Slot; const mesh = new THREE.Mesh(geo, this.mats.colour); mesh.customDepthMaterial = this.mats.depth; mesh.frustumCulled = false; mesh.visible = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.name = 'animals-' + name; s.mesh = mesh; this.grow(s, 8); this.group.add(mesh); return s;
  }
  private grow(s: Slot, cap: number) { const a = new Float32Array(cap * STR); if (s.arr) a.set(s.arr); s.arr = a; s.cap = cap; s.buf = new THREE.InstancedInterleavedBuffer(a, STR, 1); s.buf.setUsage(THREE.DynamicDrawUsage); if (s.geo.getAttribute('i0')) s.geo.dispose(); for (let i = 0; i < 5; i++) s.geo.setAttribute('i' + i, new THREE.InterleavedBufferAttribute(s.buf, 4, i * 4)); }
  clip(sp: string, name: string): Clip { const c = this.clips[sp]; return c[name] ?? c.stand ?? Object.values(c)[0]; }
  make(sp: string, clip: string, o: Partial<Body> = {}): Body { return { sp, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, scale: 1, coat: 0, big: 1, blink: 0, look: 0, nod: 0, clip: this.clip(sp, clip), ph: 0, rate: 1, prev: null, pph: 0, fade: 0, fadeT: 0.3, far: 160, cast: false, r: 0.4, ...o }; }
  /** switch clip with a cross-fade */
  play(b: Body, name: string, fade = 0.35, ph = 0) { const c = this.clip(b.sp, name); if (c === b.clip) return; b.prev = b.clip; b.pph = b.ph; b.clip = c; b.ph = ph; b.fade = fade > 0 ? 1 : 0; b.fadeT = Math.max(fade, 0.01); }
  advance(b: Body, dt: number) { const c = b.clip; b.ph += (dt * b.rate) / c.dur; if (c.loop) b.ph -= Math.floor(b.ph); else if (b.ph > 1) b.ph = 1; if (b.fade > 0) { b.fade -= dt / b.fadeT; if (b.fade <= 0) { b.fade = 0; b.prev = null; } } }
  begin() {
    const c = this.ctx.camera; c.updateMatrixWorld(); this.pm.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm, (c as any).coordinateSystem ?? THREE.WebGLCoordinateSystem, (c as any).reversedDepth ?? false); this.ox = Math.round(c.position.x); this.oz = Math.round(c.position.z); this.group.position.set(this.ox, 0, this.oz); for (const l of this.slots.values()) for (const s of l) if (s) s.n = 0; this.stat.drawn = this.stat.tris = this.stat.calls = 0; this.bn = 0;
  }
  draw(b: Body) {
    const c = this.ctx.camera.position, dx = b.x - c.x, dy = b.y - c.y, dz = b.z - c.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), vs = this.ctx.settings.viewScale; if (d > b.far * vs) return;
    this.sph.center.set(b.x, b.y, b.z); this.sph.radius = b.r * b.scale + (b.cast ? 1.2 : 0.2); if (d > 3 && !this.fr.intersectsSphere(this.sph)) return;
    const geoN = b.fade <= 0 && b.clip.geo ? b.clip.geo : b.prev?.geo && b.fade > 0.98 ? b.prev.geo : null; const l = (geoN && this.slots.get(b.sp + '/' + geoN)) || this.slots.get(b.sp + '/stand') || this.slots.get(b.sp + '/main'); if (!l) return;
    const px = d / (b.r * 2 * b.scale) / vs; let lod = b.sp === 'cat' ? (d < 5.5 * vs ? 0 : d < 21 * vs ? 1 : 2) : b.sp === 'dog' ? (d < 8 * vs ? 0 : d < 34 * vs ? 1 : 2) : px < 15 ? 0 : 1; while (lod > 0 && !l[lod]) lod--; const s = l[lod]; if (s.n >= s.cap) this.grow(s, s.cap * 2);
    const a = s.arr, o = s.n++ * STR; a[o] = b.x - this.ox; a[o + 1] = b.y; a[o + 2] = b.z - this.oz; a[o + 3] = b.scale * (b.far > 200 && b.sp !== 'dolphin' && d > (b.sp === 'swift_f' ? 14 : 60) ? 1 + Math.min(b.sp === 'swift_f' ? 2.4 : 0.9, b.sp === 'swift_f' ? (d - 14) / 32 : (d - 60) / 240) : 1); // far birds are drawn a little larger, or they drop under a pixel
    const cy = Math.cos(b.yaw / 2), sy = Math.sin(b.yaw / 2) * yawSign, cp = Math.cos(-b.pitch / 2), sp = Math.sin(-b.pitch / 2), cr = Math.cos(b.roll / 2), sr = Math.sin(b.roll / 2); // yaw · pitch · roll
    const qx = cy * sp, qy = sy * cp, qz = -sy * sp, qw = cy * cp; a[o + 4] = qx * cr + qy * sr; a[o + 5] = qy * cr - qx * sr; a[o + 6] = qz * cr + qw * sr; a[o + 7] = qw * cr - qz * sr;
    const f = b.fade * b.fade * (3 - 2 * b.fade); a[o + 8] = b.clip.row; a[o + 9] = b.clip.fr; a[o + 10] = b.ph; a[o + 11] = b.prev ? f : 0; if (b.prev) { a[o + 12] = b.prev.row; a[o + 13] = b.prev.fr; a[o + 14] = b.pph; } a[o + 15] = b.blink; const lk = b.clip.look; a[o + 16] = b.look * lk; a[o + 17] = b.nod * lk; a[o + 18] = b.coat; a[o + 19] = b.big; this.stat.drawn++; this.stat.tris += s.tris;
    if (b.cast && d < 26 && this.bn < 160) { const w = b.sp === 'dog' ? 0.62 : b.sp === 'cat' ? 0.36 : b.r * 1.1, lie = b.clip.geo && b.clip.geo !== 'sit' ? 1.2 : 1, e = this.bm.elements, cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), W = w * b.scale * lie, L = W * 1.5; e.fill(0); e[0] = cs * W; e[2] = -sn * W; e[5] = 1; e[8] = sn * L; e[10] = cs * L; e[12] = b.x - this.ox; e[13] = b.y + 0.012; e[14] = b.z - this.oz; e[15] = 1; if (b.clip.name === 'side') { e[12] += cs * 0.2 * b.scale; e[14] -= sn * 0.2 * b.scale; } this.blob.setMatrixAt(this.bn++, this.bm); }
  }
  end() { for (const l of this.slots.values()) for (const s of l) { if (!s) continue; s.mesh.visible = s.n > 0; s.geo.instanceCount = s.n; if (s.n) { s.buf.clearUpdateRanges(); s.buf.addUpdateRange(0, s.n * STR); s.buf.needsUpdate = true; this.stat.calls++; } s.mesh.castShadow = s.n > 0 && /cat|dog|swan/.test(s.mesh.name) && !s.mesh.name.endsWith('2'); }
    this.blob.count = this.bn; this.blob.visible = this.bn > 0; if (this.bn) { this.blob.instanceMatrix.needsUpdate = true; this.stat.calls++; this.stat.tris += this.bn * 2; } }
}
