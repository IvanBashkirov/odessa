// Thrift: what the loader does to every landmark after build() so that it is cheap to draw. Nothing changes up close.
//  · everything still that shares a material becomes ONE multi-draw object: welded cells plus repeated parts, each entry culled and given a
//    coarser version with distance (hundreds of meshes → a dozen scene objects)
//  · shadow casters of all materials become one or two invisible low-poly stand-ins with three levels, cut into cells
// Conventions (userData on any mesh or group, inherited): shadow = 'proxy' | 'near' | 'none', moving = true. See docs/contracts/landmarks.md.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { WorkerPool } from '@/core/workers';
import type { Attr, Batch, Cast, JobIn, JobOut, Level, Src } from './thrift.worker';

/** Cascade half-width up to `reach` uses this level; what stands beyond SOFT metres from the eye casts from the next one (the sun's
 *  penumbra there is wider than the difference). Cells are aligned: 16 inside 32 inside 64, so neighbours never overlap or leave gaps. */
const LEVELS: (Level & { reach: number })[] = [
  { size: 0.04, cell: 16, keep: 6, thin: 0.02, reach: 30 },
  { size: 0.15, cell: 32, keep: 9, thin: 0.09, reach: 100 },
  { size: 0.6, cell: 64, keep: 6, thin: 0.35, reach: Infinity },
];
const SOFT = [18, 70];
/** cluster size (m) of the far versions and the distance from which each is used: vertices move by less than a pixel */
const FAR = [0.05, 0.12, 0.3, 0.8], FROM = [18, 42, 95, 280];
/** a repeated part with at least this many triangles stays a part, smaller ones are welded into the cells */
const PART = 150, CELL = 28;

const eye = new THREE.Vector3(); let sharp = 1;
/** eye position; k = pixels per metre at 1 m, relative to a 900 px high, 60° view */
export function look(p: THREE.Vector3, k: number) { eye.copy(p); sharp = k; }
/** distance on the ground from the eye to a lattice cell */
const away = (cx: number, cz: number, s: number) => Math.hypot(Math.max(cx * s - eye.x, 0, eye.x - (cx + 1) * s), Math.max(cz * s - eye.z, 0, eye.z - (cz + 1) * s));

/** collected for screenshots runs too: they print errors only */
const moved = (t: string) => { console.warn(t); if (import.meta.env.DEV) ((globalThis as any).__lmMoves ??= []).push(t); };
// ── to the graphics card in small bites: a landmark is 5 to 40 MB, and one gulp is a visible hitch
let R: THREE.WebGLRenderer | null = null; const queue: { bytes: number; run: () => void }[] = [];
const BITE = 1 << 20;
/** called every frame: sends up to `bytes` of what is waiting */
export function pump(bytes: number) { while (bytes > 0 && queue.length) { const t = queue.shift()!; bytes -= t.bytes; try { t.run(); } catch (e) { console.error('[landmarks] upload', e); } } }
const dead = new WeakSet<WebGLBuffer>(); // thrown away before it was sent
const sent = () => new Promise<void>((ok) => { queue.push({ bytes: 0, run: ok }); });
function buffer(data: Float32Array | Uint32Array | Uint16Array, itemSize: number, index: boolean): THREE.GLBufferAttribute {
  const gl = R!.getContext() as WebGL2RenderingContext, target = index ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER, buf = gl.createBuffer()!;
  // an index buffer binds to the current vertex array object: step out of three's while writing
  const at = (f: () => void) => { const vao = gl.getParameter(gl.VERTEX_ARRAY_BINDING); gl.bindVertexArray(null); gl.bindBuffer(target, buf); f(); gl.bindBuffer(target, null); gl.bindVertexArray(vao); };
  const per = BITE / data.BYTES_PER_ELEMENT;
  for (let o = 0; o < data.length || !o; o += per) { const n = Math.min(per, data.length - o); queue.push({ bytes: n * data.BYTES_PER_ELEMENT, run: () => dead.has(buf) ? undefined : at(() => { if (!o) gl.bufferData(target, data.byteLength, gl.STATIC_DRAW); if (n) gl.bufferSubData(target, o * data.BYTES_PER_ELEMENT, data, o, n); }) }); }
  return new THREE.GLBufferAttribute(buf, data instanceof Float32Array ? gl.FLOAT : data instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, itemSize, data.BYTES_PER_ELEMENT as any, data.length / itemSize);
}
let stash: { scene: THREE.Scene; cam: THREE.Camera; mat: THREE.Material; rt: THREE.WebGLRenderTarget } | null = null;
/** what stayed as the author built it: vertex buffers go up one mesh per frame, before the landmark is first shown */
export async function preload(ctx: GameContext, roots: (THREE.Object3D | undefined)[]): Promise<void> {
  R = ctx.renderer; stash ??= { scene: new THREE.Scene(), cam: new THREE.Camera(), mat: new THREE.MeshBasicMaterial({ visible: false }), rt: new THREE.WebGLRenderTarget(1, 1) };
  const seen = new Set<THREE.BufferGeometry>(), s = stash;
  for (const r of roots) r?.traverse((o: any) => { const g = o.geometry as THREE.BufferGeometry | undefined; if (!o.isMesh || !g || seen.has(g) || o instanceof Multi) return; seen.add(g);
    const bytes = Object.values(g.attributes).reduce((a: number, t: any) => a + t.count * t.itemSize * 4, 0); if (bytes < 60000) return;
    queue.push({ bytes: bytes * 4, run: () => { const m = new THREE.Mesh(g, s.mat); m.frustumCulled = false; s.scene.add(m); const t = R!.getRenderTarget(); R!.setRenderTarget(s.rt); R!.render(s.scene, s.cam); R!.setRenderTarget(t); s.scene.remove(m); } }); });
  // a program that has linked still stalls the frame that first asks for its log and uniforms (up to 70 ms): ask now, one per frame
  for (const p of (R.info.programs ?? []) as any[]) if (!asked.has(p)) { asked.add(p); queue.push({ bytes: 8 * BITE, run: () => { if (p.usedTimes > 0) { p.getUniforms(); p.getAttributes(); } } }); }
  await sent();
}
const asked = new WeakSet<object>();

let pool: WorkerPool<JobIn, JobOut> | null = null;
const vm = new THREE.Matrix4(), vf = new THREE.Frustum();
const boxIn = (p: THREE.Plane[], b: Float32Array, o: number) => { for (let i = 0; i < 6; i++) { const n = p[i].normal; if (n.x * (n.x > 0 ? b[o + 3] : b[o]) + n.y * (n.y > 0 ? b[o + 4] : b[o + 1]) + n.z * (n.z > 0 ? b[o + 5] : b[o + 2]) + p[i].constant < 0) return false; } return true; };

/** A BatchedMesh whose draw list is ours: entries are index ranges of one buffer, chosen by box and distance. */
class Multi extends THREE.BatchedMesh {
  entries: number; boxes: Float32Array;
  constructor(b: Batch | Cast, mat: THREE.Material, mats: Float32Array, tints?: Float32Array) {
    super(Math.max(b.n, mats.length / 16), 3, 3, mat);
    const g = new THREE.BufferGeometry(), put = (k: string, a: Float32Array | undefined, w: number) => { if (a) g.setAttribute(k, buffer(a, w, false) as any); };
    put('position', b.pos, 3); if ('nor' in b) { put('normal', b.nor, 3); put('uv', b.uv, 2); put('color', b.col, 3); }
    const ix = buffer(b.pos.length / 3 < 65536 ? new Uint16Array(b.index) : b.index, 1, true); g.index = ix as any;
    const box = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < b.box.length; i += 3) box.expandByPoint(v.fromArray(b.box, i)); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const T = this as any; this.geometry.dispose(); this.geometry = g; T._geometryInitialized = true; T._multiDrawBytesPerElement = ix.elementSize;
    const M = T._matricesTexture; M.image.data.set(mats); M.needsUpdate = true; T._indirectTexture.needsUpdate = true; // never written = never uploaded = nothing drawn
    if (tints) { T._initColorsTexture(); const d = T._colorsTexture.image.data; for (let i = 0; i < tints.length / 3; i++) { d[i * 4] = tints[i * 3]; d[i * 4 + 1] = tints[i * 3 + 1]; d[i * 4 + 2] = tints[i * 3 + 2]; d[i * 4 + 3] = 1; } T._colorsTexture.needsUpdate = true; }
    this.boundingBox = box; this.boundingSphere = g.boundingSphere; this.entries = b.n; this.boxes = b.box;
  }
  override dispose() { const gl = R!.getContext(), g = this.geometry; for (const a of [...Object.values(g.attributes), g.index] as any[]) { dead.add(a.buffer); gl.deleteBuffer(a.buffer); } return super.dispose(); }
  override raycast() { /* arrays are freed after upload */ }
  override onBeforeRender(..._a: any[]) { /* the list is made by Drawn / Shade */ }
  override onBeforeShadow(..._a: any[]) { /* same */ }
}
class Drawn extends Multi {
  private b: Batch; private lod: Uint8Array;
  constructor(b: Batch, mat: THREE.Material) { super(b, mat, b.mats, b.tints); this.b = b; this.lod = new Uint8Array(b.n); }
  override intersectsFrustum(f: THREE.Frustum): boolean { return f.intersectsBox(this.boundingBox!); }
  override onBeforeRender(..._a: any[]) {
    const cam = _a[2]; if (!cam) return; const T = this as any, { b, lod } = this, S = T._multiDrawStarts as Int32Array, C = T._multiDrawCounts as Int32Array, id = T._indirectTexture.image.data, bytes = T._multiDrawBytesPerElement, B = b.box, Q = b.q;
    vm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); vf.setFromProjectionMatrix(vm, cam.coordinateSystem, cam.reversedDepth); const P = vf.planes, lit = b.lit; let k = 0, dirty = false;
    for (let i = 0; i < b.n; i++) {
      const o = i * 6; if (!boxIn(P, B, o)) continue;
      const d = Math.hypot(Math.max(B[o] - eye.x, 0, eye.x - B[o + 3]), Math.max(B[o + 1] - eye.y, 0, eye.y - B[o + 4]), Math.max(B[o + 2] - eye.z, 0, eye.z - B[o + 5])) / sharp;
      if (!lit && d > b.size[i] * 900) continue; // smaller than a pixel
      let q = 0; while (q < Q - 1 && d > FROM[q] * (q < lod[i] ? 0.95 : 1.05)) q++; lod[i] = q;
      const r = (i * Q + q) * 2, n = b.ranges[r + 1]; if (!n) continue;
      S[k] = b.ranges[r] * bytes; C[k] = n; if (id[k] !== b.mat[i]) { id[k] = b.mat[i]; dirty = true; } k++;
    }
    T._multiDrawCount = k; if (dirty) T._indirectTexture.needsUpdate = true;
  }
}
/** Seen only by an orthographic (sun) frustum: never the main view. */
class Shade extends Multi {
  private c: Cast;
  constructor(c: Cast, mat: THREE.Material) { super(c, mat, IDENTITY); this.c = c; this.castShadow = true; }
  override intersectsFrustum(f: THREE.Frustum): boolean {
    const a = f.planes[0], b = f.planes[1]; if (a.normal.dot(b.normal) > -0.9999 || !f.intersectsBox(this.boundingBox!)) return false;
    const { c } = this, r = (a.constant + b.constant) / 2, base = r <= LEVELS[0].reach ? 0 : r <= LEVELS[1].reach ? 1 : 2, T = this as any, S = T._multiDrawStarts as Int32Array, C = T._multiDrawCounts as Int32Array, bytes = T._multiDrawBytesPerElement; let k = 0;
    for (let i = 0; i < c.n; i++) {
      const L = c.level[i], x = c.at[i * 2], z = c.at[i * 2 + 1]; if (L < base) continue; let want = base;
      if (want === 0 && (L === 2 || away(x >> (1 - L), z >> (1 - L), 32) > SOFT[0])) want = 1;
      if (want === 1 && away(x >> (2 - L), z >> (2 - L), 64) > SOFT[1]) want = 2;
      if (want !== L || !boxIn(f.planes, c.box, i * 6)) continue;
      S[k] = c.ranges[i * 2] * bytes; C[k++] = c.ranges[i * 2 + 1];
    }
    T._multiDrawCount = k; return k > 0;
  }
}
const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
let ghost: THREE.MeshBasicMaterial[] | null = null;

export interface Thrift { dispose(): void; info: { castBefore: number; entries: number; objects: [before: number, after: number] } }

const inherited = (o: THREE.Object3D | null, key: string): any => { for (; o; o = o.parent) if (o.userData[key] !== undefined) return o.userData[key]; };
function attr(a: any): Attr | undefined {
  if (!a) return undefined; const arr = a.isInterleavedBufferAttribute ? a.data.array : a.array; if (!arr) return undefined;
  const k = !a.normalized ? 1 : arr instanceof Int8Array ? 1 / 127 : arr instanceof Uint8Array ? 1 / 255 : arr instanceof Int16Array ? 1 / 32767 : arr instanceof Uint16Array ? 1 / 65535 : 1;
  return { a: arr, stride: a.isInterleavedBufferAttribute ? a.data.stride : a.itemSize, off: a.isInterleavedBufferAttribute ? a.offset : 0, k };
}
const count = (o: THREE.Object3D) => { let n = 0; o.traverse(() => n++); return n; };

/** dev check: NaN / Infinity in positions or normals (read through the attribute: interleaved buffers also hold packed colours) */
export function scanNaN(id: string, root: THREE.Object3D): number {
  let bad = 0; const seen = new Set<THREE.BufferGeometry>();
  try { root.traverse((o: any) => {
    const g = o.geometry as THREE.BufferGeometry | undefined; if (!g || seen.has(g)) return; seen.add(g); let n = 0;
    for (const name of ['position', 'normal']) { const t = attr(g.attributes[name]); if (!t) continue; const c = g.attributes[name].count, w = g.attributes[name].itemSize; for (let i = 0; i < c; i++) for (let j = 0; j < w; j++) if (!Number.isFinite(t.a[t.off + i * t.stride + j])) n++; }
    if (o.isInstancedMesh) for (const v of o.instanceMatrix.array) if (!Number.isFinite(v)) n++;
    if (n) { bad++; console.error(`[landmarks] NaN in ${id}:${o.name || o.type} (${n} values)`); }
  }); } catch { /* a check must never break the landmark */ }
  return bad;
}
/** Can this material be drawn from welded geometry? The author's shader hook is run once on a scratch shader: a hook that touches only the
 *  fragment shader can; one that edits the vertex shader (instance colour, own attributes, object-space animation) cannot, because welding moves
 *  the vertices into world space and there are no instances any more, unless it handles USE_BATCHING itself. */
const able = new WeakMap<THREE.Material, boolean>();
function weldable(mat: THREE.Material, ctx: GameContext): boolean {
  if (mat.transparent) return false; // sorted per object: stays as built
  let ok = able.get(mat); if (ok !== undefined) return ok; ok = true;
  if (mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) {
    const lib = THREE.ShaderLib[(mat as any).isMeshBasicMaterial ? 'basic' : (mat as any).isMeshLambertMaterial ? 'lambert' : (mat as any).isMeshPhongMaterial ? 'phong' : 'physical'], sh: any = { vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, uniforms: THREE.UniformsUtils.clone(lib.uniforms), defines: {} };
    // the shared world-space patch of the textures system is batch-aware
    const tidy = (t: string) => t.replace('varying vec3 vPntW;', '').replace(/\{ vec4 pw=[\s\S]*?vPntW=[^}]*\}/, '').replace(/\s+/g, ' ');
    try { mat.onBeforeCompile(sh, ctx.renderer); const t = tidy(sh.vertexShader); ok = t === tidy(lib.vertexShader) || t.includes('USE_BATCHING'); } catch { ok = false; }
  }
  able.set(mat, ok); return ok;
}
/** matrix of a mesh and its parents below root, visibility and buffer versions: changes only if somebody still animates it */
const state = (o: any, root: THREE.Object3D) => { let s = (o.instanceMatrix?.version ?? 0) + ':' + (o.geometry.attributes.position?.version ?? 0) + ':'; for (let p = o; p && p !== root; p = p.parent) s += p.visible + p.position.toArray().join() + p.quaternion.toArray().join() + p.scale.toArray().join() + (p.matrixAutoUpdate ? '' : p.matrix.elements.join()); return s; };

const ghosts = (ctx: GameContext) => (ghost ??= [THREE.FrontSide, THREE.DoubleSide].map((side) => { const m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side }); m.name = 'landmark:shadow'; return ctx.gfx.prepMaterial(m) as THREE.MeshBasicMaterial; }));
/** userData.shadow = 'proxy' meshes never show, from the first frame on: they cast and nothing else */
export function hideProxies(ctx: GameContext, root: THREE.Object3D) {
  root.traverse((o: any) => { if (o.isMesh && !Array.isArray(o.material) && inherited(o, 'shadow') === 'proxy' && o.material.colorWrite !== false) { o.material = ghosts(ctx)[o.material.side === THREE.DoubleSide ? 1 : 0]; o.castShadow = true; } });
}
const pose = (o: any) => [o.visible, ...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray(), o.matrixAutoUpdate ? '' : o.matrix.elements.join(), o.instanceMatrix?.version ?? 0, o.instanceColor?.version ?? 0, o.count ?? 0, o.geometry?.attributes.position?.version ?? 0].join();
/** Remembers every node at load; the returned check, called after the landmark's own update has run for a while, marks what moved (seats, hands,
 *  cranes, visible or not) as userData.moving so it and everything below stays exactly as the author built it. */
export function watch(id: string, roots: (THREE.Object3D | undefined)[]): () => string[] {
  const was = new Map<THREE.Object3D, string>(); for (const r of roots) r?.traverse((o) => { if (o !== r) was.set(o, pose(o)); });
  return () => { const found: string[] = []; for (const [o, p] of was) if (pose(o) !== p && !inherited(o, 'moving') && !inherited(o, 'dynamic')) { o.userData.moving = true; found.push(o.name || o.type); moved(`[landmarks] ${id}:${o.name || o.type} moves by itself: left as built (mark it userData.moving)`); } return found; };
}

export async function thrift(ctx: GameContext, id: string, root: THREE.Object3D, far: boolean, alive: () => boolean): Promise<Thrift | null> {
  R = ctx.renderer;
  if ((root as THREE.Mesh).isMesh) { root.updateMatrix(); root.matrixAutoUpdate = false; return null; } // a single mesh as the whole landmark: nothing to weld
  root.updateMatrixWorld(true); const objects = count(root);
  const list: THREE.Mesh[] = [], src: Src[] = [], groups: { of: THREE.Mesh; tris: number; lod: boolean }[] = [], byKey = new Map<string, number>(); let casting = false;
  root.traverse((o: any) => {
    if (!o.isMesh || o.isBatchedMesh || o.isSkinnedMesh || o.geometry.isInstancedBufferGeometry || Array.isArray(o.material) || o.morphTargetInfluences?.length || o.children.length) return;
    if (o.castShadow) casting = true;
    if (!o.frustumCulled || inherited(o, 'moving') || inherited(o, 'dynamic') || o.customDepthMaterial || o.instanceMatrix?.usage === THREE.DynamicDrawUsage) return;
    for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return;
    const at = o.geometry.attributes, tris = (o.geometry.index?.count ?? at.position?.count ?? 0) / 3, n = o.isInstancedMesh ? o.count : 1, mat = o.material as THREE.Material & { alphaTest: number };
    if (!tris || !n || o.geometry.groups.length || o.geometry.drawRange.count !== Infinity || !attr(at.position)) return;
    const flag = inherited(o, 'shadow'), proxy = flag === 'proxy' || mat.colorWrite === false, cut = mat.alphaTest > 0;
    if (cut && o.castShadow && flag !== 'none') return; // its shadow needs the texture
    const names = Object.keys(at).sort().join(), plain = !Object.keys(at).some((k) => !['position', 'normal', 'uv', 'color'].includes(k)) && at.position.itemSize === 3 && (!at.color || at.color.itemSize === 3) && (!at.uv || at.uv.itemSize === 2);
    const drawable = !proxy && plain && weldable(mat, ctx) && o.onBeforeRender === THREE.Object3D.prototype.onBeforeRender && !(mat as any).isShaderMaterial, casts = (o.castShadow || proxy) && flag !== 'none';
    if (!drawable && !(proxy && casts)) { if (flag === 'none') o.castShadow = false; return; }
    const M = new Float32Array(16 * n), t = new THREE.Matrix4(); let s = 1e-3, big = 0; if (o.isInstancedMesh) for (let i = 0; i < n; i++) { o.getMatrixAt(i, t); t.premultiply(o.matrixWorld).toArray(M, i * 16); } else o.matrixWorld.toArray(M);
    for (let i = 0; i < n; i++) s = Math.max(s, Math.hypot(M[i * 16], M[i * 16 + 1], M[i * 16 + 2])); if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); big = o.geometry.boundingSphere.radius;
    const e: Src = { pos: attr(at.position)!, index: o.geometry.index?.array ?? null, count: at.position.count, m: M, group: -1, item: false, sizes: [] };
    if (casts) e.cast = { levels: (inherited(o, 'shadowLevels') ?? (flag === 'near' ? 3 : 7)) & (far ? 6 : 7), two: mat.side === THREE.DoubleSide };
    if (drawable) {
      /* low versions are lean already, and thin offsets (glass on a wall) would close up */ const lod = !far && !cut && !mat.transparent, key = [mat.uuid, o.receiveShadow, o.renderOrder, o.layers.mask, names].join('|'); let g = byKey.get(key); if (g === undefined) { byKey.set(key, (g = groups.length)); groups.push({ of: o, tris: 0, lod }); }
      groups[g].tris += tris * n; e.group = g; e.nor = attr(at.normal); e.uv = attr(at.uv); e.col = attr(at.color); e.item = n > 2 && tris >= PART && !(o.instanceColor && !at.color && n > 4000);
      if (o.instanceColor) { if (!at.color) e.item = true; e.tint = Float32Array.from(o.instanceColor.array.subarray(0, n * 3)); }
      e.sizes = lod ? FAR.map((x, q) => Math.min(x / s, (big / 4) * (q > 1 ? 1.6 : 1))) : []; // a bulb stays a bulb
    }
    list.push(o); src.push(e);
  });
  if (!far && !casting && !src.some((s) => s.cast)) console.warn(`[landmarks] "${id}" casts no shadow: mark what should cast (castShadow or userData.shadow)`);
  if (!list.length) return null;
  pool ??= new WorkerPool<JobIn, JobOut>(() => new Worker(new URL('./thrift.worker.ts', import.meta.url), { type: 'module' }), 1);
  const was = list.map((o) => state(o, root));
  const r = await pool.run({ src, groups: groups.map((g) => ({ cell: far ? 240 : g.tris > 4000 ? CELL : 0, sizes: g.lod ? FAR : [] })), levels: LEVELS.map(({ size, cell, keep, thin }) => ({ size, cell, keep, thin })) });
  if (!alive()) return null;
  list.forEach((o, i) => { if (state(o, root) !== was[i]) moved(`[landmarks] ${id}:${o.name} moves: mark it userData.moving`); });

  // ── swap: in one go, so no frame shows both or neither
  const home = new THREE.Group(), mine: Multi[] = []; home.name = 'thrift'; home.matrixAutoUpdate = false; home.matrix.copy(root.matrixWorld).invert();
  r.groups.forEach((b, i) => { if (!b) return; const of = groups[i].of; b.lit = /glow|lamp|lit/.test(of.name + (of.material as THREE.Material).name); const m = new Drawn(b, of.material as THREE.Material); m.name = of.name || (of.material as THREE.Material).name; m.receiveShadow = of.receiveShadow; m.renderOrder = of.renderOrder; m.layers.mask = of.layers.mask; mine.push(m as any); });
  const gh = ghosts(ctx);
  for (const c of r.cast) { const m = new Shade(c, gh[c.two ? 1 : 0]); m.name = 'shade'; mine.push(m as any); }
  for (const m of mine) { m.matrixAutoUpdate = false; home.add(m); }
  const gone: [THREE.Mesh, string][] = [];
  for (const o of list) { if (import.meta.env.DEV) gone.push([o, '']); o.removeFromParent(); o.geometry.dispose(); (o as any).isInstancedMesh && (o as any).dispose(); }
  root.add(home); root.updateMatrixWorld(true);
  if (import.meta.env.DEV) { // somebody still animating a mesh that is no longer drawn?
    for (const g of gone) g[1] = state(g[0], root); let n = 0; const t = setInterval(() => { if (!alive() || ++n > 6) return clearInterval(t); for (const g of gone) if (g[1] && state(g[0], root) !== g[1]) { g[1] = ''; moved(`[landmarks] ${id}:${g[0].name} moves: mark it userData.moving`); } }, 2500);
  }
  return { info: { castBefore: r.before, entries: mine.reduce((a, m) => a + ((m as any) instanceof Drawn ? m.entries : 0), 0), objects: [objects, count(root)] }, dispose() { for (const m of mine) m.dispose(); home.removeFromParent(); } };
}
