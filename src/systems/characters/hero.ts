// Hero tier: individually animated people. Full pose blending on the CPU, skinning on the GPU from a shared bone atlas.
import * as THREE from 'three';
import type { AttachSlot, Character, CharacterSpec, ClipName, PlayOpts } from './api';
import { carrying, CLIP_INFO, rigStride, samplePose } from './clips';
import type { LookMesh } from './look.worker';
import { type Looks, paint, rigOf, scaleOf } from './looks';
import type { MatSet, Palette } from './material';
import { blendPose, POSE_LEN, Skinner } from './pose';
import { B, NB, type Rig } from './rig';
import { touch, whole } from './rows';

/** one row of bone matrices per hero, re-uploaded once a frame */
export class HeroBones {
  rows = 64; data = new Float32Array(NB * 12 * this.rows); tex = this.make(); uniform = { value: this.tex as THREE.Texture }; private free: number[] = []; private next = 0;
  private make() { return whole(new THREE.DataTexture(this.data, NB * 3, this.rows, THREE.RGBAFormat, THREE.FloatType)); }
  /** new bodies go to the GPU one per frame */
  private line: (() => void)[] = []; turn<T>(v: T): Promise<T> { return new Promise((r) => this.line.push(() => r(v))); }
  next1() { for (let n = this.line.length > 12 ? 3 : 1; n > 0 && this.line.length; n--) this.line.shift()!(); }
  alloc() { const r = this.free.pop() ?? this.next++; if (r >= this.rows) { const d = new Float32Array(this.data.length * 2); d.set(this.data); this.data = d; this.rows *= 2; this.tex.dispose(); this.uniform.value = this.tex = this.make(); } return r; }
  release(r: number) { this.free.push(r); }
}
export function toGeometry(m: LookMesh): THREE.BufferGeometry {
  const g = new THREE.InstancedBufferGeometry(); g.instanceCount = 1; fill(g, m); if (m.pos.length / 4 < 65536) g.setIndex(new THREE.BufferAttribute((m.short ??= Uint16Array.from(m.idx)), 1)); return g;
}
export function fill(g: THREE.BufferGeometry, m: LookMesh) {
  const A = (n: string, a: THREE.TypedArray, k: number, norm = false) => g.setAttribute(n, new THREE.BufferAttribute(a, k, norm));
  A('position', m.pos, 4); A('normal', m.nor, 4, true); A('aUv', m.uv, 4); A('aSi', m.si, 4); A('aSw', m.sw, 4); A('aCol', m.col, 4); A('aFl', m.fl, 4); g.setIndex(new THREE.BufferAttribute(m.idx, 1));
}
const UPPER = new Float32Array(NB); for (let i = B.spine1; i < B.thighL; i++) UPPER[i] = 1; UPPER[B.spine1] = 0.3; UPPER[B.spine2] = 0.55; UPPER[B.spine3] = 0.85; UPPER[B.prop] = 1; for (const h of [B.shoulderHL, B.shoulderHR, B.elbowHL, B.elbowHR]) UPPER[h] = 1;
const SLOT_BONE: Record<AttachSlot, number> = { handL: B.handL, handR: B.handR, head: B.head, chest: B.spine3, back: B.spine3, hips: B.hips, footL: B.footL, footR: B.footR, ground: -1 };
const SLOT_OFF: Record<AttachSlot, [number, number, number]> = { handL: [-0.028, -0.083, 0.004], handR: [0.028, -0.083, 0.004], head: [0, 0.1, 0], chest: [0, 0, 0.12], back: [0, 0, -0.13], hips: [0, 0, 0], footL: [0, 0, 0], footR: [0, 0, 0], ground: [0, 0, 0] };

interface Layer { clip: ClipName; ph: number; speed: number; loop: boolean; w: number; rate: number; onEnd?: () => void; done: boolean }
const tmpA = new Float32Array(POSE_LEN), tmpB = new Float32Array(POSE_LEN), P = new THREE.Vector3(), Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);

export class Hero implements Character {
  readonly object = new THREE.Group(); ready = false; readonly whenReady: Promise<void>;
  private rig: Rig; private sk: Skinner; private row: number; private pal: number; private mesh: THREE.Mesh | null = null; private inner = new THREE.Group();
  private stack: Layer[] = []; private upper: Layer[] = []; private upperOn = false;
  private loco = false; private speed = 0; private turn = 0; private lean = 0; private locoPh = 0; private shown = 0; private look: THREE.Vector3 | null = null; private ly = 0; private lp = 0; private lw = 0;
  private slots = new Map<AttachSlot, THREE.Group>(); private pose = new Float32Array(POSE_LEN); private dead = false; private k: number;

  constructor(readonly spec: CharacterSpec, looks: Looks, private bones: HeroBones, private palette: Palette, mats: MatSet, busy: <T>(p: Promise<T>) => Promise<T>) {
    this.rig = rigOf(spec); this.sk = new Skinner(this.rig); this.row = bones.alloc(); this.pal = palette.alloc(); paint(palette, this.pal, spec); this.k = scaleOf(spec);
    this.object.name = 'character:' + spec.archetype; this.inner.scale.setScalar(this.k); this.object.add(this.inner);
    this.play(spec.style.idle, { fade: 0 }); this.update(0);
    this.whenReady = busy(looks.get(spec, false).then((l) => bones.turn(l))).then((l) => {
      if (this.dead) return;
      const g = toGeometry(l.hero); g.setAttribute('aHero', new THREE.InstancedBufferAttribute(new Float32Array([this.row, this.pal, 0, 0]), 4));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.9); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1.2, -0.6, -1.2), new THREE.Vector3(1.2, 2.2, 1.2));
      const m = (this.mesh = new THREE.Mesh(g, mats.hero)); m.customDepthMaterial = mats.heroDepth; m.castShadow = m.receiveShadow = true; m.raycast = () => {}; this.inner.add(m); this.ready = true;
    });
  }
  private held(c: ClipName) { return carrying(this.spec.props, c); }
  get triangles() { return this.mesh ? this.mesh.geometry.index!.count / 3 : 0; }
  get clip(): ClipName { return this.loco && this.speed > 0.05 ? this.gait().name : this.stack[this.stack.length - 1]?.clip ?? 'idle'; }

  play(clip: ClipName, o: PlayOpts = {}) {
    const info = CLIP_INFO[clip]; if (!info) { console.warn('[characters] no clip', clip); clip = 'idle'; }
    const c = CLIP_INFO[clip], l: Layer = { clip, ph: o.phase ?? 0, speed: o.speed ?? 1, loop: o.loop ?? c.loop, w: 0, rate: 1 / Math.max(1e-3, o.fade ?? 0.25), onEnd: o.onEnd, done: false };
    if (o.layer === 'upper') { this.upper = this.upper.slice(-1); this.upper.push(l); this.upperOn = true; if (!this.upperW) l.w = 1; return; }
    if (this.loco) { this.loco = false; }
    if (o.fade === 0 || !this.stack.length) { l.w = 1; this.stack.length = 0; if (o.fade === 0) this.shown = 0; } this.stack.push(l); if (this.stack.length > 4) this.stack.shift();
  }
  private upperW = 0; private upperRate = 4;
  stopUpper(fade = 0.25) { this.upperOn = false; this.upperRate = 1 / Math.max(1e-3, fade); }
  setLocomotion(speed: number, turn = 0) {
    this.speed = Math.max(0, speed); this.turn = turn;
    if (!this.loco) { const t = this.stack[this.stack.length - 1]; if (t && !t.loop && !t.done && speed < 0.05) return; this.loco = true; if (t?.clip !== this.spec.style.idle) this.stack.push({ clip: this.spec.style.idle, ph: 0, speed: 1, loop: true, w: this.stack.length ? 0 : 1, rate: 4, done: false }); }
  }
  /** which gaits blend at the present speed */
  private gait(): { name: ClipName; a: ClipName; b: ClipName; t: number } {
    const s = this.spec.style, v = this.speed / this.k, w = CLIP_INFO[s.walk].stride ? s.walk : 'walk', sp = (c: ClipName) => (rigStride(this.rig, c) / CLIP_INFO[c].duration), sw = sp(w), sj = sp('jog'), sr = sp('run');
    const a0 = sw * 1.25, a1 = Math.min(sj * 0.9, a0 + 0.9);
    if (v <= a0) return { name: w, a: w, b: w, t: 0 };
    if (v < a1) { const t = (v - a0) / (a1 - a0); return { name: t < 0.5 ? w : 'jog', a: w, b: 'jog', t }; }
    if (v < sj * 1.1) return { name: 'jog', a: 'jog', b: 'jog', t: 0 };
    const t = Math.min(1, (v - sj * 1.1) / (sr * 0.95 - sj * 1.1)); return { name: t < 0.5 ? 'jog' : 'run', a: 'jog', b: 'run', t };
  }
  lookAt(p: THREE.Vector3 | null) { this.look = p ? (this.look ?? new THREE.Vector3()).copy(p) : null; }

  update(dt: number) {
    const rig = this.rig, pose = this.pose;
    // base stack
    const adv = (l: Layer) => { const c = CLIP_INFO[l.clip]; l.ph += (dt * l.speed) / c.duration; if (l.loop) l.ph -= Math.floor(l.ph); else if (l.ph >= 1) { l.ph = 1; if (!l.done) { l.done = true; l.onEnd?.(); } } l.w = Math.min(1, l.w + dt * l.rate); };
    for (const l of [...this.stack]) adv(l);
    for (let i = this.stack.length - 1; i > 0; i--) if (this.stack[i].w >= 1) { this.stack.splice(0, i); break; }
    this.stack.forEach((l, i) => { samplePose(rig, this.held(l.clip), l.ph, tmpA); if (i === 0) pose.set(tmpA); else blendPose(pose, tmpA, smooth(l.w)); });
    // locomotion over it
    const moving = this.loco && this.speed > 0.05, tgt = moving ? 1 : 0; this.shown += Math.sign(tgt - this.shown) * Math.min(Math.abs(tgt - this.shown), dt * 6);
    if (this.shown > 0) {
      const g = this.gait(), sa = rigStride(rig, g.a), sb = rigStride(rig, g.b), stride = (sa + (sb - sa) * g.t) * this.k; if (moving) this.locoPh += (this.speed * dt) / stride; this.locoPh -= Math.floor(this.locoPh);
      samplePose(rig, this.held(g.a), this.locoPh, tmpA); if (g.t > 0) { samplePose(rig, this.held(g.b), this.locoPh, tmpB); blendPose(tmpA, tmpB, g.t); }
      blendPose(pose, tmpA, smooth(this.shown));
      this.lean += ((moving ? THREE.MathUtils.clamp(this.turn * this.speed * 0.045, -0.22, 0.22) : 0) - this.lean) * Math.min(1, dt * 6);
      if (Math.abs(this.lean) > 1e-3) rot(pose, B.spine1, 0, 0, this.lean * 0.5), rot(pose, B.neck, 0, this.lean * 0.6, -this.lean * 0.3);
    }
    // gestures on top
    this.upperW += Math.sign((this.upperOn ? 1 : 0) - this.upperW) * Math.min(Math.abs((this.upperOn ? 1 : 0) - this.upperW), dt * (this.upperOn ? this.upper[this.upper.length - 1]?.rate ?? 4 : this.upperRate));
    if (this.upperW > 0 && this.upper.length) {
      for (const l of [...this.upper]) { adv(l); if (l.done && l === this.upper[this.upper.length - 1]) this.stopUpper(); }
      if (this.upper.length > 1 && this.upper[1].w >= 1) this.upper.shift();
      samplePose(rig, this.held(this.upper[0].clip), this.upper[0].ph, tmpA); if (this.upper[1]) { samplePose(rig, this.held(this.upper[1].clip), this.upper[1].ph, tmpB); blendPose(tmpA, tmpB, smooth(this.upper[1].w)); }
      blendPose(pose, tmpA, smooth(this.upperW), UPPER);
    } else if (!this.upperOn) this.upper.length = 0;
    // gaze
    let ty = 0, tp = 0, tw = 0;
    if (this.look) { P.copy(this.look); this.object.updateWorldMatrix(true, false); this.object.worldToLocal(P); const h = rig.shoulderY * this.k + 0.2, yaw = Math.atan2(P.x, P.z), d = Math.hypot(P.x, P.z); if (Math.abs(yaw) < 2.1) { ty = THREE.MathUtils.clamp(yaw, -1.15, 1.15); tp = THREE.MathUtils.clamp(-Math.atan2(P.y - h, d), -0.5, 0.6); tw = 1; } }
    const e = Math.min(1, dt * 7); this.ly += (ty - this.ly) * e; this.lp += (tp - this.lp) * e; this.lw += (tw - this.lw) * e;
    if (this.lw > 0.01) { rot(pose, B.spine3, 0, this.ly * 0.15, 0); rot(pose, B.neck, this.lp * 0.35, this.ly * 0.35, 0); rot(pose, B.head, this.lp * 0.65, this.ly * 0.45, 0); }
    // seats keep their real height whatever the body scale
    const c = CLIP_INFO[this.stack[this.stack.length - 1]?.clip]; this.inner.position.y = c?.seatHeight ? c.seatHeight * (1 - this.k) * (1 - this.shown) : 0;
    this.sk.matrices(pose, this.bones.data, this.row * NB * 12); touch(this.bones.tex, this.row);
    for (const [s, g] of this.slots) this.place(s, g);
  }
  private place(s: AttachSlot, g: THREE.Group) { const b = SLOT_BONE[s], o = SLOT_OFF[s]; if (b < 0) return; const { wq, wp } = this.sk; Q.set(wq[b * 4], wq[b * 4 + 1], wq[b * 4 + 2], wq[b * 4 + 3]); P.set(o[0], o[1], o[2]).applyQuaternion(Q); P.x += wp[b * 3]; P.y += wp[b * 3 + 1]; P.z += wp[b * 3 + 2]; g.matrix.compose(P, Q, ONE); g.matrixWorldNeedsUpdate = true; }
  private slot(s: AttachSlot) { let g = this.slots.get(s); if (!g) { g = new THREE.Group(); g.matrixAutoUpdate = false; this.inner.add(g); this.slots.set(s, g); this.place(s, g); } return g; }
  attach(s: AttachSlot, o: THREE.Object3D) { const g = this.slot(s); g.add(o); return () => { g.remove(o); }; }
  slotPosition(s: AttachSlot, out: THREE.Vector3) { const g = this.slot(s); g.updateWorldMatrix(true, false); return out.setFromMatrixPosition(g.matrixWorld); }
  dispose() { if (this.dead) return; this.dead = true; this.object.removeFromParent(); this.mesh?.geometry.dispose(); this.bones.release(this.row); this.palette.release(this.pal); void M4; }
}
const smooth = (t: number) => t * t * (3 - 2 * t);
const E = new THREE.Euler(0, 0, 0, 'YXZ'), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
/** rotate a bone in its parent's frame */
function rot(p: Float32Array, b: number, x: number, y: number, z: number) { Q1.setFromEuler(E.set(x, y, z, 'YXZ')); Q2.set(p[b * 4], p[b * 4 + 1], p[b * 4 + 2], p[b * 4 + 3]); Q1.multiply(Q2); p[b * 4] = Q1.x; p[b * 4 + 1] = Q1.y; p[b * 4 + 2] = Q1.z; p[b * 4 + 3] = Q1.w; }
