// Loads public/data/vehicles/fleet.{json,bin} and owns the two BatchedMeshes. A VehicleDraw is one visible vehicle.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { fetchBin, fetchJson } from '@/core/net';
import { FleetAtlas, encodePlate } from './atlas';
import { AuxData, LIGHT, makeMaterials } from './material';

export interface WheelMeta { x: number; y: number; z: number; r: number; steer?: boolean; part?: string }
export interface ModelMeta {
  length: number; width: number; height: number; wheels: WheelMeta[]; seats: any[]; doors: any[]; steerTilt: number; eye: number[];
  head: number[][]; tail: number[][]; belt: number; roofY: number; roofZ: number; [k: string]: any;
}
interface PartRec { name: string; lod: number; o: number; g: number; s: number; anchor: THREE.Vector3 }
export interface Model { id: string; meta: ModelMeta; parts: PartRec[][] }

const MAX_INST = 6144;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler(), _m2 = new THREE.Matrix4();

export class Fleet {
  models = new Map<string, Model>();
  atlas = new FleetAtlas();
  auxO = new AuxData(MAX_INST); auxG = new AuxData(MAX_INST);
  opaque!: THREE.BatchedMesh; glass!: THREE.BatchedMesh;
  /** shadow-only proxies: the LOD2 models of everything within ~60 m. Never drawn in the colour pass. */
  shadow!: THREE.BatchedMesh;
  /** last frame: shadow maps that drew vehicles, and the triangles in all of them together */
  shadowPass = { passes: 0, tris: 0 }; private sAcc = { passes: 0, tris: 0 };
  group = new THREE.Group();
  constructor(private ctx: GameContext) { this.group.name = 'vehicles'; ctx.scene.add(this.group); }

  async load(): Promise<boolean> {
    const [j, b] = await Promise.all([fetchJson<any>('data/vehicles/fleet.json'), fetchBin('data/vehicles/fleet.bin')]);
    if (!j || !b) { console.warn('[vehicles] fleet data missing'); return false; }
    let ov = 0, oi = 0, gv = 0, gi = 0, sv = 0, si = 0;
    for (const t of Object.values<any>(j.types)) for (const p of t.parts) { if (p.lod === 2 && p.grp !== 'g') { sv += p.n; si += p.tris * 3; } if (p.grp === 'g') { gv += p.n; gi += p.tris * 3; } else { ov += p.n; oi += p.tris * 3; } }
    const { opaque, glass } = makeMaterials(this.ctx, this.atlas, this.auxO, this.auxG);
    this.opaque = new THREE.BatchedMesh(MAX_INST, ov, oi, opaque); this.glass = new THREE.BatchedMesh(MAX_INST, gv, gi, glass);
    this.shadow = new THREE.BatchedMesh(2048, sv, si, new THREE.MeshStandardMaterial());
    // BatchedMesh fills its multi-draw list in onBeforeRender / onBeforeShadow: keep the first empty, the second normal
    const S = this.shadow as any; S.onBeforeRender = () => { this.shadowPass = this.sAcc; this.sAcc = { passes: 0, tris: 0 }; S._multiDrawCount = 0; };
    S.onBeforeShadow = (r: any, _o: any, _c: any, sc: any, g: any, dm: any) => { if (sc.isOrthographicCamera && (sc.right - sc.left) / 2 > 100) { S._multiDrawCount = 0; return; } /* near cascades only */ THREE.BatchedMesh.prototype.onBeforeRender.call(S, r, null as any, sc, g, dm, null as any); this.sAcc.passes++; for (let i = 0; i < S._multiDrawCount; i++) this.sAcc.tris += S._multiDrawCounts[i] / 3; };
    for (const m of [this.opaque, this.glass, this.shadow]) { m.frustumCulled = false; m.perObjectFrustumCulled = true; m.matrixAutoUpdate = false; }
    this.opaque.sortObjects = false; this.glass.sortObjects = true; this.glass.renderOrder = 2;
    this.opaque.receiveShadow = true; this.opaque.castShadow = false; this.shadow.castShadow = true; this.shadow.name = 'vehicles-shadow'; this.glass.receiveShadow = false;
    this.opaque.name = 'vehicles-opaque'; this.glass.name = 'vehicles-glass';
    for (const [id, t] of Object.entries<any>(j.types)) {
      const parts: PartRec[][] = [[], [], []];
      const seen = new Map<string, PartRec>();
      for (const p of t.parts) {
        const g = new THREE.BufferGeometry(); const n = p.n; let o = p.off;
        const pi = new Int16Array(b, o, n * 4); o += n * 8;
        const pos = new Float32Array(n * 3), nor = new Int8Array(n * 3);
        for (let i = 0; i < n; i++) { pos[i * 3] = pi[i * 4] / 2000; pos[i * 3 + 1] = pi[i * 4 + 1] / 2000; pos[i * 3 + 2] = pi[i * 4 + 2] / 2000; }
        const ni = new Int8Array(b, o, n * 4); o += n * 4;
        for (let i = 0; i < n; i++) { nor[i * 3] = ni[i * 4]; nor[i * 3 + 1] = ni[i * 4 + 1]; nor[i * 3 + 2] = ni[i * 4 + 2]; }
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true));
        g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(b, o, n * 4), 4, true)); o += n * 4;
        g.setAttribute('aX', new THREE.BufferAttribute(new Uint8Array(b, o, n * 4), 4, true)); o += n * 4;
        g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(b, o, n * 2), 2, true)); o += n * 4;
        g.setIndex(new THREE.BufferAttribute(p.i32 ? new Uint32Array(b, o, p.tris * 3) : new Uint16Array(b, o, p.tris * 3), 1));
        const gid = (p.grp === 'g' ? this.glass : this.opaque).addGeometry(g);
        const key = p.lod + p.name; let r = seen.get(key);
        if (!r) { r = { name: p.name, lod: p.lod, o: -1, g: -1, s: -1, anchor: new THREE.Vector3(...p.anchor) }; seen.set(key, r); parts[p.lod].push(r); }
        if (p.grp === 'g') r.g = gid; else { r.o = gid; if (p.lod === 2) r.s = this.shadow.addGeometry(g); }
      }
      this.models.set(id, { id, meta: t.meta, parts });
    }
    this.group.add(this.opaque, this.glass, this.shadow);
    return true;
  }
  draw(type: string): VehicleDraw { return new VehicleDraw(this, this.models.get(type)!); }
  get instanceCount() { return this.opaque ? (this.opaque as any).instanceCount : 0; }
}

export interface PartInst { o: number; g: number; rec: PartRec; wheel: number }

export class VehicleDraw {
  lod = -1; insts: PartInst[] = []; private shad: { id: number; rec: PartRec; wheel: number }[] = []; private casts = false;
  readonly matrix = new THREE.Matrix4();
  /** visual state */
  spin = 0; steer = 0; steerWheel = 0; susp = [0, 0, 0, 0, 0, 0, 0, 0]; doorL = 0; doorR = 0; doorsP = 0; aux = new Float32Array(16);
  wheelMatrix: THREE.Matrix4 | null = null;
  partHook?: (name: string, m: THREE.Matrix4, anchor: THREE.Vector3) => boolean;
  constructor(readonly fleet: Fleet, readonly model: Model) { this.aux[12] = -1; this.aux[13] = -1; this.aux[0] = this.aux[1] = this.aux[2] = 0.6; }
  setPaint(c: THREE.Color, c2?: THREE.Color) { this.aux[0] = c.r; this.aux[1] = c.g; this.aux[2] = c.b; const d = c2 ?? c; this.aux[4] = d.r; this.aux[5] = d.g; this.aux[6] = d.b; }
  setPlate(p: string, style = 0) { const [a, b] = encodePlate(p); this.aux[9] = a; this.aux[10] = b; this.aux[11] = style; }
  setBits(b: number) { if (this.aux[8] !== b) { this.aux[8] = b; this.pushAux(); } }
  get bits() { return this.aux[8]; }
  pushAux() { for (const i of this.insts) { if (i.o >= 0) this.fleet.auxO.set(i.o, this.aux); if (i.g >= 0) this.fleet.auxG.set(i.g, this.aux); } }
  setLod(l: number, cast = l >= 0 && l < 2) {
    if (l === this.lod && cast === this.casts) return; this.clear(); this.lod = l; if (l < 0) return; this.casts = cast;
    const F = this.fleet;
    const add = (rec: PartRec, wheel: number) => { const p: PartInst = { rec, wheel, o: rec.o >= 0 ? F.opaque.addInstance(rec.o) : -1, g: rec.g >= 0 ? F.glass.addInstance(rec.g) : -1 }; this.insts.push(p); };
    for (const rec of this.model.parts[l]) {
      if (rec.name.startsWith('wheel')) { this.model.meta.wheels.forEach((w, i) => { if ((w.part ?? 'wheel') === rec.name) add(rec, i); }); } else add(rec, -1);
    }
    if (cast) for (const rec of this.model.parts[2]) if (rec.s >= 0) this.shad.push({ id: F.shadow.addInstance(rec.s), rec, wheel: -1 });
    this.pushAux(); this.update();
  }
  /** world matrix of a part into _m2 */
  private part(rec: PartRec, wheel: number) {
    const n = rec.name;
    if (wheel >= 0) {
      const w = this.model.meta.wheels[wheel]; const left = w.x < 0;
      _e.set(0, (w.steer ? -this.steer : 0) + (left ? Math.PI : 0), 0, 'YXZ'); _q.setFromEuler(_e); _q.multiply(_q2.setFromAxisAngle(_x, (left ? 1 : -1) * this.spin / w.r));
      _m.compose(_v.set(w.x, w.y + (this.susp[wheel] || 0), w.z), _q, _s); _m2.multiplyMatrices(this.wheelMatrix ?? this.matrix, _m);
    } else if (n === 'body') _m2.copy(this.matrix);
    else {
      const a = rec.anchor; _q.identity();
      if (n === 'doorL') _q.setFromAxisAngle(_y, -this.doorL * 1.15); else if (n === 'doorR') _q.setFromAxisAngle(_y, this.doorR * 1.15);
      else if (n === 'steer') { const t = (this.model.meta.steerTilt * Math.PI) / 180; _q.setFromAxisAngle(_v.set(0, Math.sin(t), Math.cos(t)), -this.steerWheel); }
      _m.compose(a, _q, _s); this.partHook?.(n, _m, a); _m2.multiplyMatrices(this.matrix, _m);
    }
  }
  /** write matrices from this.matrix + visual state */
  update() {
    const F = this.fleet;
    for (const p of this.insts) { this.part(p.rec, p.wheel); if (p.o >= 0) F.opaque.setMatrixAt(p.o, _m2); if (p.g >= 0) F.glass.setMatrixAt(p.g, _m2); }
    for (const p of this.shad) { this.part(p.rec, p.wheel); F.shadow.setMatrixAt(p.id, _m2); }
  }
  clear() { for (const p of this.insts) { if (p.o >= 0) this.fleet.opaque.deleteInstance(p.o); if (p.g >= 0) this.fleet.glass.deleteInstance(p.g); } for (const p of this.shad) this.fleet.shadow.deleteInstance(p.id); this.insts.length = this.shad.length = 0; this.lod = -1; this.casts = false; }
}
const _q2 = new THREE.Quaternion(), _x = new THREE.Vector3(1, 0, 0), _y = new THREE.Vector3(0, 1, 0);
export { LIGHT };
