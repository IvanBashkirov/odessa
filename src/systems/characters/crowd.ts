// Crowd tier: everybody else. Two multi-draw batches (near = shadows, far = cheap), animation from baked bone-matrix frames.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { rngFor } from '@/shared/rng';
import type { CharacterSpec, ClipName, CrowdApi, CrowdHandle } from './api';
import { type Baked, ClipBank } from './bank';
import { carrying, CLIP_INFO } from './clips';
import { fill } from './hero';
import type { LookMesh, LookRes } from './look.worker';
import { type Looks, paint, requestOf, rigOf, scaleOf } from './looks';
import type { MatSet, Palette } from './material';
import { type Rig, rigFor } from './rig';
import { touch, whole } from './rows';
import { ARCHETYPES, randomSpec } from './wardrobe';

interface Fine { id: number; look: LookSlot | null; used: number }
interface LookSlot { /** finest body: kept here, and where it lies in the batch */ fine: LookMesh | null; at: Fine | null; geo: number[]; /** copies of LOD 2, 3 and 4: they cast the shadows of LOD 0 and 1 */ shade: number[]; /** the same in the order of upload */ ids: number[]; key: string; refs: number; last: number; tris: number[]; state: 'loading' | 'ready'; res?: LookRes }
/** level-of-detail distances (m at a 60 degree lens): 2500 / 430 / 120 / 47 / 22 triangles */
const LOD = [9, 18, 54, 92, 420]; // under pressure the third and fourth come in to 25 and 43 m
/** Whatever the crowd and the settings: this close to the camera (m) people have the finest body, and at least the second. The player haggles at arm's length. */
const SURE = [9, 18];
/** crowd figures cast shadows only this close to the camera, and only into cascades narrower than this */
const SHADOW_DIST = 25, SHADOW_CASCADE = 200;
/** looks kept in the batches; beyond that the ones nobody wears make room */
const RANGE = {}, MAX_LOOKS = 620, STEP_V = [512, 64, 32, 16, 8], STEP_I = [2048, 192, 64, 32, 24];
/** the finest crowd body is only resident for those standing close: so many places of a fixed size in the near batch */
const FINE = 64, FINE_V = 3000, FINE_I = 9300;
/** triangles the main view may spend on the crowd; when more people are about, those beyond SURE[1] change to the coarser bodies sooner (never below CROWDED of the usual distance) */
const BUDGET = 90000, CROWDED = 0.55;
/** people further than this are left out while a building stands before them: rays looked at per frame, and how many times running all must be blocked */
const HIDE_FROM = 18, RAYS = 24, SURELY = 2;
const BALL = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5), BOX = new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1));
const NOTHING = () => { const g = new THREE.BufferGeometry(); fill(g, { pos: new Int16Array(12), nor: new Int8Array(12), uv: new Int16Array(12), si: new Uint8Array(12), sw: new Uint8Array(12), col: new Uint8Array(12), fl: new Uint8Array(12), idx: new Uint32Array(3) }); g.boundingSphere = BALL; g.boundingBox = BOX; return g; };
const M = new THREE.Matrix4(), S = new THREE.Sphere(), FR = new THREE.Frustum(), PM = new THREE.Matrix4();

class Person implements CrowdHandle {
  id = -1; off = false; dist = 0; x = 0; y = 0; z = 0; yaw = 0; dirty = true; visible = true; shown = -1; gid = -1; k: number; rig: Rig; pal: number; look!: LookSlot;
  clip: ClipName; a: Baked | null = null; pa = 0; ra = 1; b: Baked | null = null; pb = 0; rb = 1; fade = 0; fadeRate = 0; want: { clip: ClipName; fade: number; speed: number; phase: number } | null = null; seat = 0; dead = false; /** times running a building was found in the way; frame last in view */ behind = 0; seen = -99;
  constructor(readonly spec: CharacterSpec, private c: Crowd) { this.rig = rigOf(spec); this.k = scaleOf(spec); this.pal = c.palette.alloc(); paint(c.palette, this.pal, spec); this.clip = spec.style.idle; }
  setTransform(x: number, y: number, z: number, yaw: number) { if (x === this.x && y === this.y && z === this.z && yaw === this.yaw) return; this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.dirty = true; }
  play(clip: ClipName, o: { fade?: number; speed?: number; phase?: number } = {}) { if (!CLIP_INFO[clip]) { console.warn('[characters] no clip', clip); clip = 'idle'; } this.clip = clip; this.want = { clip, fade: o.fade ?? 0.3, speed: o.speed ?? 1, phase: o.phase ?? 0 }; this.apply(); }
  apply() { const w = this.want; if (!w) return; const b = this.c.bank.get(this.rig, carrying(this.spec.props, w.clip), !this.a) ?? (this.a ? null : this.c.bank.instead(this.rig)); if (!b) return; if (b.key === this.rig.id + ':' + carrying(this.spec.props, w.clip)) this.want = null; else if (b === this.a) return;
    if (this.a && w.fade > 0) { this.b = this.a; this.pb = this.pa; this.rb = this.ra; this.fade = 1; this.fadeRate = 1 / w.fade; } else { this.fade = 0; this.b = null; }
    this.a = b; this.pa = w.phase; this.ra = w.speed; const s = CLIP_INFO[w.clip].seatHeight; this.seat = s ? s * (1 - this.k) : 0; this.dirty = true; }
  setSpeed(r: number) { this.ra = r; if (this.want) this.want.speed = r; }
  phase() { return this.want ? this.want.phase : this.pa; }
  setVisible(v: boolean) { this.visible = v; }
  remove() { if (!this.dead) this.c.drop(this); }
}

const RO = new THREE.Vector3(), RD = new THREE.Vector3(), SOLID = { terrain: false, surfaces: false, skip: (s: { tag?: string }) => s.tag !== 'building' }; // trees, posts and fences can be seen past
interface Rays { raycastEx?(o: THREE.Vector3, d: THREE.Vector3, max: number, opts: typeof SOLID): unknown }

export class Crowd implements CrowdApi {
  readonly bank: ClipBank; readonly stats = { drawn: 0, lod: [0, 0, 0, 0, 0], hidden: 0, ms: 0, looks: 0, tris: 0, detail: 1 };
  private cap = 256; inst = new Float32Array(1024 * Math.ceil(this.cap / 256) * 4); instTex = this.mk(); instU = { value: this.instTex as THREE.Texture };
  private near!: THREE.BatchedMesh; private far!: THREE.BatchedMesh; private people: Person[] = []; private slots = new Map<string, LookSlot>(); private ready: LookSlot[] = []; private kept: LookSlot[] = [];
  private mk() { return whole(new THREE.DataTexture(this.inst, 1024, this.inst.length / 4096, THREE.RGBAFormat, THREE.FloatType)); }
  constructor(private ctx: GameContext, private looks: Looks, readonly palette: Palette) { this.bank = new ClipBank(ctx); }
  init(mats: MatSet) {
    const mk = (m: THREE.Material, v: number, i: number, sh: boolean) => { const b = new THREE.BatchedMesh(this.cap, v, i, m); b.frustumCulled = false; b.perObjectFrustumCulled = false; b.sortObjects = false; b.castShadow = sh; b.receiveShadow = true; b.raycast = () => {}; b.name = 'characters:crowd-' + (sh ? 'near' : 'far'); b.matrixAutoUpdate = false; b.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return b; };
    this.near = mk(mats.near, 620 * 790 + FINE * FINE_V, 620 * 2580 + FINE * FINE_I, true); this.near.customDepthMaterial = mats.nearDepth; this.far = mk(mats.far, 620 * 290, 620 * 810, false); this.ctx.scene.add(this.near, this.far); this.lighten(this.near); for (let i = 0; i < FINE; i++) this.fine.push({ id: this.near.addGeometry(NOTHING(), FINE_V, FINE_I), look: null, used: -9 }); this.prebake();
  }
  /** what everybody does all day is baked while the city loads */
  private prebake() {
    for (const a of ARCHETYPES) for (let v = 0; v < 3; v++) { const s = randomSpec(a, rngFor('prebake', a, v)), rig = rigOf(s); for (const c of [s.style.walk, s.style.idle]) this.bank.get(rig, carrying(s.props, c)); }
    for (const id of ['m_adult', 'f_adult', 'm_adultH', 'f_adultH', 'm_elder', 'f_elder']) for (const c of ['idle', 'idleLook', 'walk', 'talk', 'talkCalm', 'listen', 'sit', 'sitTalk', 'sell', 'jog']) if (CLIP_INFO[c]) this.bank.get(rigFor(id[0] as 'm' | 'f', id.slice(2)), c);
    this.ctx.busy.track(this.bank.settled(), 'crowd clips');
  }
  private fine: Fine[] = []; private fresh = 0; private detail = 1;
  /** the finest body of a look, or its next one while it is on its way (one a frame) */
  private finest(s: LookSlot): number {
    if (s.at) { s.at.used = this.frame; return s.at.id; } if (!s.fine || this.fresh > 0) return s.geo[1];
    let f: Fine | null = null; for (const q of this.fine) if (q.used < this.frame - 2 && (!f || q.used < f.used)) f = q; if (!f || s.fine.pos.length / 4 > FINE_V || s.fine.idx.length > FINE_I) return s.geo[1];
    if (f.look) f.look.at = null; const g = new THREE.BufferGeometry(); fill(g, s.fine); g.boundingSphere = BALL; g.boundingBox = BOX; this.near.setGeometryAt(f.id, g); f.look = s; f.used = this.frame; s.at = f; this.fresh++; return f.id;
  }
  private byId: Person[] = []; private frame = 0; private rows = new Uint8Array(1);
  /** main pass: skip those only kept for their shadow; shadow passes: coarser bodies, and only the ones each cascade can see */
  private lighten(b: THREE.BatchedMesh) {
    const q = b as any, proto = THREE.BatchedMesh.prototype as any; let main: { s: Int32Array; c: Int32Array; n: number } | null = null, own = { s: new Int32Array(0), c: new Int32Array(0) }, stamp = -1; const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), inner = { half: 1e9, frame: -9, m: new THREE.Matrix4() };
    const fresh = () => { if (main && q._multiDrawStarts === own.s) { q._multiDrawStarts = main.s; q._multiDrawCounts = main.c; } if (main) { q._multiDrawCount = main.n; main = null; } };
    const fill = (test: (p: Person) => boolean, geo: (p: Person) => number) => { main = { s: q._multiDrawStarts, c: q._multiDrawCounts, n: q._multiDrawCount }; if (own.s.length !== main.s.length) own = { s: new Int32Array(main.s.length), c: new Int32Array(main.c.length) }; const ids = q._indirectTexture.image.data as Uint32Array, bytes = b.geometry.index!.array.BYTES_PER_ELEMENT;
      for (let i = 0; i < q._multiDrawCount; i++) { const p = this.byId[ids[i]], g = p && test(p) ? q._geometryInfo[geo(p)] : null; own.s[i] = g ? g.start * bytes : 0; own.c[i] = g ? g.count : 0; } q._multiDrawStarts = own.s; q._multiDrawCounts = own.c; };
    b.onBeforeRender = (...a: unknown[]) => { fresh(); proto.onBeforeRender.apply(b, a); stamp = this.frame; void stamp; fill((p) => !p.off, (p) => p.gid); };
    const nobody = () => { main = { s: q._multiDrawStarts, c: q._multiDrawCounts, n: q._multiDrawCount }; q._multiDrawCount = 0; };
    b.onBeforeShadow = (...a: unknown[]) => { fresh(); proto.onBeforeShadow.apply(b, a); const c = a[3] as THREE.OrthographicCamera;
      const half = (c.right - c.left) / 2; if (half * 2 > SHADOW_CASCADE) return nobody(); // a person is about a texel in the far cascades
            pm.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); fr.setFromProjectionMatrix(pm, c.coordinateSystem, c.reversedDepth);
      const finest = half <= inner.half || this.frame - inner.frame > 4; if (finest) { inner.half = half; inner.frame = this.frame; inner.m.copy(pm); }
      const e = inner.m.elements, lim = 1 - 3.2 / inner.half; // a shadow falls along the light: whoever stands well inside the finest cascade casts nothing outside it
      fill((p) => { if (p.dist > SHADOW_DIST || (!finest && Math.abs(e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12]) < lim && Math.abs(e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]) < lim)) return false; S.center.set(p.x, p.y + 0.9, p.z); S.radius = 1.4; return fr.intersectsSphere(S); }, (p) => p.look.shade[finest && p.dist < 5 ? 0 : p.dist < 10 ? 1 : 2]); };
  }
  get count() { return this.people.length; }
  add(spec: CharacterSpec, t: { x: number; y: number; z: number; yaw: number }, clip?: ClipName, phase = 0): CrowdHandle {
    const p = new Person(spec, this), { key } = requestOf(spec); let s = this.slots.get(key);
    if (!s) { this.slots.set(key, (s = { fine: null, at: null, geo: [], shade: [], ids: [], key, refs: 0, last: 0, tris: [], state: 'loading' })); const sl = s; this.ctx.busy.track(this.looks.get(spec, true), 'crowd look').then((r) => { sl.res = r; this.ready.push(sl); }).catch((e) => console.error('[characters] look', e)); }
    p.look = s; s.refs++; p.setTransform(t.x, t.y, t.z, t.yaw); p.play(clip ?? spec.style.idle, { fade: 0, phase }); this.people.push(p); return p;
  }
  drop(p: Person) { if (p.dead) return; p.dead = true; p.look.refs--; p.look.last = this.frame; const i = this.people.indexOf(p); if (i >= 0) { this.people[i] = this.people[this.people.length - 1]; this.people.pop(); } if (p.id >= 0) { this.near.deleteInstance(p.id); this.far.deleteInstance(p.id); } this.palette.release(p.pal); }
  /** upload a finished look into both batches, over one that nobody wears any more when there are many */
  private upload(s: LookSlot) {
    const r = s.res!; s.res = undefined; s.fine = r.lods[0]; s.geo[0] = -1; s.tris[0] = s.fine.idx.length / 3; let old: LookSlot | null = null;
    // LODs 0-1 are drawn by the near batch, 2-3 by the far one; copies of 2-3 in the near batch cast the shadows
    const puts = r.lods.flatMap((m, i) => (i < 1 ? [] : i < 2 ? [{ b: this.near, m, i }] : [{ b: this.far, m, i }, { b: this.near, m, i }]));
    if (this.kept.length >= MAX_LOOKS) { for (const k of this.kept) if (!k.refs && (!old || k.last < old.last) && puts.every(({ b, m, i }, q) => { const g = b.getGeometryRangeAt(k.ids[q], RANGE as any) as any; return g && m.pos.length / 4 <= g.reservedVertexCount && m.idx.length <= g.reservedIndexCount && i >= 0; })) old = k; }
    puts.forEach(({ b, m, i }, q) => {
      const g = new THREE.BufferGeometry(); fill(g, m); g.boundingSphere = BALL; g.boundingBox = BOX;
      const nv = Math.ceil(m.pos.length / 4 / STEP_V[i]) * STEP_V[i], ni = Math.ceil(m.idx.length / STEP_I[i]) * STEP_I[i]; let id: number;
      if (old) id = b.setGeometryAt(old.ids[q], g); else { if (b.unusedVertexCount < nv || b.unusedIndexCount < ni) { const a = b as any; b.setGeometrySize(Math.ceil(a._maxVertexCount * 1.25 + nv), Math.ceil(a._maxIndexCount * 1.25 + ni)); } id = b.addGeometry(g, nv, ni); }
      s.ids.push(id); if (i < 2 || b === this.far) { s.geo.push(id); s.tris.push(m.idx.length / 3); } else s.shade.push(id);
    });
    if (old) { if (old.at) { old.at.look = null; old.at.used = -9; old.at = null; } old.fine = null; this.slots.delete(old.key); this.kept.splice(this.kept.indexOf(old), 1); } this.kept.push(s); s.state = 'ready';
  }
  private turn = 0; private eye = new THREE.Vector3(1e9, 0, 0);
  /** a few people a frame: is there a building between them and the camera (both shoulders and the waist)? */
  private look(cam: THREE.Vector3) {
    const W = this.ctx.collision as unknown as Rays, n = this.people.length; if (!W.raycastEx || !n) return; if (cam.distanceToSquared(this.eye) > 9) for (const p of this.people) p.behind = 0; this.eye.copy(cam);
    for (let k = 0, left = RAYS; k < n && left > 0 && k < 400; k++) { this.turn = (this.turn + 1) % n; const p = this.people[this.turn]; if (p.dist < HIDE_FROM || p.seen !== this.frame) continue; let all = true;
      for (let j = 0; j < 3 && all; j++) { const s = j === 0 ? 0.45 : j === 1 ? -0.45 : 0; RD.set(p.x + ((p.z - cam.z) / p.dist) * s, p.y + (j < 2 ? 1.85 : 1), p.z - ((p.x - cam.x) / p.dist) * s).sub(cam); const d = RD.length(); RD.divideScalar(d); left--; if (!W.raycastEx(RO.copy(cam), RD, d - 0.7, SOLID)) all = false; }
      p.behind = all ? p.behind + 1 : 0; }
  }
  update(dt: number) {
    const t0 = performance.now(), st = this.stats, cam = this.ctx.camera; this.bank.work();
    for (let n = this.ready.length > 16 ? 4 : 1; n > 0 && this.ready.length; n--) this.upload(this.ready.shift()!);
    st.lod.fill(0); st.drawn = 0;
    PM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); FR.setFromProjectionMatrix(PM, cam.coordinateSystem, cam.reversedDepth);
    const vs = this.ctx.settings.viewScale * Math.min(2.2, 0.9 / Math.tan((cam.fov * Math.PI) / 360) * 0.52), cx = cam.position.x, cy = cam.position.y, cz = cam.position.z; this.look(cam.position); this.frame++; st.hidden = 0; this.fresh = 0; this.rows.fill(0); const q = this.detail; let spent = 0;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      // animation clocks run for everybody, seen or not
      if (p.want) p.apply(); if (!p.a) continue; p.a.used = this.bank.now; if (p.b) p.b.used = this.bank.now;
      p.pa += (dt * p.ra) / p.a.dur; if (p.a.loop) p.pa -= Math.floor(p.pa); else if (p.pa > 1) p.pa = 1;
      if (p.b) { p.pb += (dt * p.rb) / p.b.dur; if (p.b.loop) p.pb -= Math.floor(p.pb); else if (p.pb > 1) p.pb = 1; p.fade -= dt * p.fadeRate; if (p.fade <= 0) { p.b = null; p.fade = 0; } }
      if (p.look.state !== 'ready') continue;
      if (p.id < 0) this.enter(p);
      const dx = p.x - cx, dy = p.y + 0.9 - cy, dz = p.z - cz, d = (p.dist = Math.sqrt(dx * dx + dy * dy + dz * dz)) / vs;
      let lod = d < LOD[0] || p.dist < SURE[0] ? 0 : d < LOD[1] || p.dist < SURE[1] ? 1 : d < LOD[2] * q ? 2 : d < LOD[3] * q ? 3 : d < LOD[4] ? 4 : -1;
      if (!p.visible) lod = -1; else if (lod >= 0) { S.center.set(p.x, p.y + 0.9, p.z); S.radius = lod < 2 ? 7 : 1.15; if (!FR.intersectsSphere(S)) lod = -1; else if (lod < 2) { S.radius = 1.15; p.off = !FR.intersectsSphere(S); } if (lod >= 0) { if (p.seen < this.frame - 60) p.behind = 0; p.seen = this.frame; if (p.behind >= SURELY && p.dist > HIDE_FROM) { lod = -1; st.hidden++; } } } // near ones keep casting shadows into view
      if (lod !== p.shown) { const nw = lod >= 0 && lod < 2, fw = lod >= 2, a = p.shown >= 0 && p.shown < 2, b = p.shown >= 2; if (nw !== a) this.near.setVisibleAt(p.id, nw); if (fw !== b) this.far.setVisibleAt(p.id, fw); if (nw !== a || fw !== b) p.dirty = true; p.shown = lod; p.gid = -1; }
      if (lod < 0) continue; if (lod >= 2 || !p.off) { st.lod[lod]++; st.drawn++; spent += p.look.tris[lod]; }
      const gid = lod === 0 ? (p.off ? p.look.geo[1] : this.finest(p.look)) : p.look.geo[lod]; if (gid !== p.gid) { (lod < 2 ? this.near : this.far).setGeometryIdAt(p.id, gid); p.gid = gid; }
      if (p.dirty) { const c = Math.cos(p.yaw) * p.k, s = Math.sin(p.yaw) * p.k; M.set(c, 0, s, p.x, 0, p.k, 0, p.y + p.seat, -s, 0, c, p.z, 0, 0, 0, 1); (lod < 2 ? this.near : this.far).setMatrixAt(p.id, M); p.dirty = false; }
      const o = p.id * 16, f = this.inst; f[o] = p.a.row; f[o + 1] = p.a.loop ? p.a.n : -p.a.n; f[o + 2] = p.pa; if (p.b) { f[o + 4] = p.b.row; f[o + 5] = p.b.loop ? p.b.n : -p.b.n; f[o + 6] = p.pb; } f[o + 8] = p.fade * p.fade * (3 - 2 * p.fade); f[o + 9] = p.pal; this.rows[p.id >> 8] = 1;
    }
    for (let y = 0; y < this.rows.length; y++) if (this.rows[y]) touch(this.instTex, y); this.near.visible = st.lod[0] + st.lod[1] > 0; this.far.visible = st.lod[2] + st.lod[3] + st.lod[4] > 0;
    st.tris = spent; st.detail = this.detail; if (spent > BUDGET) this.detail = Math.max(CROWDED, q * 0.985); else if (spent < BUDGET * 0.8 && q < 1) this.detail = Math.min(1, q * 1.004);
    st.looks = this.slots.size; st.ms = st.ms * 0.9 + (performance.now() - t0) * 0.1;
  }
  private enter(p: Person) {
    if (this.near.instanceCount >= this.cap) { this.cap *= 2; this.near.setInstanceCount(this.cap); this.far.setInstanceCount(this.cap); const d = new Float32Array(4096 * Math.ceil(this.cap / 256)); d.set(this.inst); this.inst = d; this.instTex.dispose(); this.instU.value = this.instTex = this.mk(); this.rows = new Uint8Array(Math.ceil(this.cap / 256)); }
    const a = this.near.addInstance(p.look.geo[1]), b = this.far.addInstance(p.look.geo[2]); if (a !== b) console.error('[characters] batch ids diverged', a, b); p.id = a; this.byId[a] = p; this.near.setVisibleAt(a, false); this.far.setVisibleAt(a, false); p.shown = -1; p.gid = -1; p.dirty = true;
  }
}
