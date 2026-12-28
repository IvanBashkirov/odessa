// Shared builders of the centre landmarks: paving that follows the ground, lawn kerbs, shadow proxies, small furniture.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GameContext, StaticShape, SurfacePatch } from '@/core/api';
import type { LightsApi, Lamp } from '@/systems/atmosphere/api';
import { Mason, Frame, landmarkMaterial, type V3 } from '@/systems/landmarks/kit';
import type { Spot } from './layout';

/** our paving lies this much above the terrain (roads' footpaths are at 0.065, their plazas at 0.19) */
export const LIFT = 0.085;
export interface Ground { v: number[]; i: number[]; region: number[]; lawns: { id: string; ring: number[] }[] }
export const terr = (ctx: GameContext) => (x: number, z: number) => ctx.terrain.heightAt(x, z);
export const frameAt = (ctx: GameContext, s: Spot, dy = LIFT) => new Frame(s.x, ctx.terrain.heightAt(s.x, s.z) + dy, s.z, s.heading);

/** one mesh; `tint(x,z)` returns the paver colour */
export function paving(ctx: GameContext, g: Ground, tint: (x: number, z: number, out: THREE.Color) => void, name: string): THREE.Mesh {
  const { mat, repeat } = landmarkMaterial(ctx, 'tiles'), n = g.v.length / 2, P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), U = new Float32Array(n * 2), c = new THREE.Color(), nn = new THREE.Vector3();
  for (let k = 0; k < n; k++) { const x = g.v[k * 2], z = g.v[k * 2 + 1]; P.set([x, ctx.terrain.heightAt(x, z) + LIFT, z], k * 3); ctx.terrain.normalAt(x, z, nn); N.set([nn.x, nn.y, nn.z], k * 3); tint(x, z, c); C.set([c.r, c.g, c.b], k * 3); U.set([x / repeat, z / repeat], k * 2); }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(P, 3)); b.setAttribute('normal', new THREE.BufferAttribute(N, 3)); b.setAttribute('color', new THREE.BufferAttribute(C, 3)); b.setAttribute('uv', new THREE.BufferAttribute(U, 2)); b.setIndex(g.i); b.computeBoundingSphere();
  const m = new THREE.Mesh(b, mat); m.name = name + ':paving'; m.receiveShadow = true; return m;
}
export function groundPatch(ctx: GameContext, g: Ground): SurfacePatch { return { ring: g.region, heightAt: (x, z) => ctx.terrain.heightAt(x, z) + LIFT, thickness: 0.4, tag: 'tiles' }; }
/** low stone kerb round every lawn (world space mason) */
export function kerbs(b: Mason, g: Ground, H: (x: number, z: number) => number, skip?: (id: string) => boolean) {
  b.mat('granite', 0xa9a49b);
  for (const l of g.lawns) { if (skip?.(l.id)) continue; const r = l.ring, n = r.length / 2;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, L = Math.hypot(r[j * 2] - r[i * 2], r[j * 2 + 1] - r[i * 2 + 1]), k = Math.max(1, Math.round(L / 8)); if (L < 0.05) continue;
      const nx = (r[j * 2 + 1] - r[i * 2 + 1]) / L, nz = -(r[j * 2] - r[i * 2]) / L;
      for (let q = 0; q < k; q++) { const at = (t: number, o: number, y: number): V3 => { const x = r[i * 2] + (r[j * 2] - r[i * 2]) * t, z = r[i * 2 + 1] + (r[j * 2 + 1] - r[i * 2 + 1]) * t; return [x + nx * o, H(x, z) + y, z + nz * o]; }; const a = q / k, c = (q + 1) / k;
        b.quad(at(c, 0.07, -0.1), at(a, 0.07, -0.1), at(a, 0.07, 0.2), at(c, 0.07, 0.2), 0.85); b.quad(at(c, 0.07, 0.2), at(a, 0.07, 0.2), at(a, -0.08, 0.2), at(c, -0.08, 0.2)); b.quad(at(a, -0.08, -0.1), at(c, -0.08, -0.1), at(c, -0.08, 0.2), at(a, -0.08, 0.2), 0.7); } } }
}
let ghost: THREE.MeshBasicMaterial | null = null;
/** Visible meshes stop casting; a cheap stand-in casts instead and is itself invisible. */
export function castBy(ctx: GameContext, visible: THREE.Object3D, proxy: THREE.Object3D): THREE.Object3D {
  visible.traverse((o: any) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  if (!ghost) { ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); ghost.name = 'centre:shadow-proxy'; ctx.gfx.prepMaterial(ghost); }
  proxy.traverse((o: any) => { if (o.isMesh) { o.material = ghost; o.castShadow = true; o.receiveShadow = false; } });
  proxy.name = 'shadow-proxy'; return proxy;
}
export const noCast = (o: THREE.Object3D) => { o.traverse((m: any) => { if (m.isMesh) m.castShadow = false; }); return o; };
/** merged proxy of plain boxes / prisms */
export function proxyOf(ctx: GameContext, frame: Frame | undefined, fn: (b: Mason) => void) { const b = new Mason('plaster'); fn(b); return b.build(ctx, { frame, name: 'proxy' }); }

/** world text from the shared atlas on its own quad */
export function text(ctx: GameContext, parent: THREE.Object3D, f: Frame, s: string, style: string, x: number, y: number, z: number, h: number, o: { ry?: number; rx?: number; w?: number } = {}) {
  const t = ctx.use<any>('textures'); if (!t?.text) return;
  try { const q = t.text(s, style), m = new THREE.Mesh(t.signGeometry(q, h, o.w) as THREE.BufferGeometry, t.signMaterial(q)); m.applyMatrix4(f.matrix.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, 0, 'YXZ')).setPosition(x, y, z))); parent.add(m); } catch (e) { console.warn('[centre] text', e); }
}
export function lampGroup(ctx: GameContext, id: string, lamps: Lamp[]): () => void {
  let dead = false, api: LightsApi | null = null; void ctx.when<LightsApi>('lights').then((l) => { if (dead) return; api = l; l.addGroup(id, lamps); }).catch(() => {});
  return () => { dead = true; api?.removeGroup(id); };
}
export const benchStatic = (ctx: GameContext, s: Spot): StaticShape => { const f = frameAt(ctx, s); return { ...f.rect(-1.1, -0.35, 1.1, 0.3, -0.3, 0.46, 'bench'), ref: { heading: s.heading, seatY: f.y + 0.46 } }; };
/** 12-hour dial facing +z, radius r: enamel, minute marks, rim */
export function dial(b: Mason, r: number, face = 0xf3eee2, ink = 0x22252a, rim = 0xb8923e) {
  b.mat('paint', face); b.at({ rx: Math.PI / 2 }, () => { b.lathe([[r, 0], [r, 0.03], [0, 0.03]], 32); });
  b.color(ink); for (let i = 0; i < 12; i++) b.at({ rz: (-i / 12) * Math.PI * 2, z: 0.032 }, () => { const w = r * (i % 3 ? 0.035 : 0.06); b.box(-w, r * 0.72, 0, w, r * 0.92, 0.012, 'bn'); });
  b.mat('gold', rim); b.at({ rx: Math.PI / 2 }, () => { b.lathe([[r * 1.09, 0], [r * 1.09, 0.06], [r * 1.02, 0.08], [r * 0.98, 0.03]], 32); });
}
/** instanced hands for a set of dials; matrices = dial centres facing +z in world space. Returns the object and a setter. */
export function hands(ctx: GameContext, dials: { m: THREE.Matrix4; r: number }[]) {
  const mk = (len: number, w: number) => { const b = new Mason('iron', 0x15171a); b.box(-w, -len * 0.18, 0, w, len, 0.015, 'n'); return b.build(ctx, { name: 'clock-hand' }).children[0] as THREE.Mesh; };
  const h = mk(0.52, 0.045), mi = mk(0.8, 0.03), H = new THREE.InstancedMesh(h.geometry, h.material, dials.length), M = new THREE.InstancedMesh(mi.geometry, mi.material, dials.length), grp = new THREE.Group(); grp.add(H, M); grp.userData.moving = true; let last = -1; const t = new THREE.Matrix4(), q = new THREE.Matrix4();
  const set = (hours: number) => { const mm = Math.floor(hours * 60); if (mm === last) return; last = mm; dials.forEach((d, i) => { const put = (I: THREE.InstancedMesh, a: number, z: number) => I.setMatrixAt(i, t.copy(d.m).multiply(q.makeRotationZ(-a).setPosition(0, 0, z)).scale(new THREE.Vector3(d.r, d.r, 1))); put(H, ((mm / 60) % 12) / 12 * Math.PI * 2, 0.05); put(M, ((mm % 60) / 60) * Math.PI * 2, 0.066); }); H.instanceMatrix.needsUpdate = M.instanceMatrix.needsUpdate = true; if (H.boundingSphere === null) { H.computeBoundingSphere(); M.computeBoundingSphere(); } };
  set(12); return { object: grp, set };
}
/** Bake all plain meshes that share material and shadow flags into one draw call each. Call once, last. */
export function condense(root: THREE.Object3D) {
  root.updateMatrixWorld(true); const sets = new Map<string, THREE.Mesh[]>();
  root.traverse((o: any) => { if (!o.isMesh || o.isInstancedMesh || o.geometry.isInstancedBufferGeometry || !o.geometry.index || o.renderOrder || !o.visible) return; const k = [o.material.uuid, o.castShadow, o.receiveShadow, Object.keys(o.geometry.attributes).sort().join()].join('|'); (sets.get(k) ?? sets.set(k, []).get(k)!).push(o); });
  for (const ms of sets.values()) { if (ms.length < 2) continue;
    const gs = ms.map((m) => { const g = m.geometry.clone().applyMatrix4(m.matrixWorld); g.setIndex(new THREE.BufferAttribute(new Uint32Array(g.index!.array), 1)); return g; }), g = mergeGeometries(gs); if (!g) { gs.forEach((q) => q.dispose()); continue; }
    g.computeBoundingSphere(); const m = new THREE.Mesh(g, ms[0].material); m.castShadow = ms[0].castShadow; m.receiveShadow = ms[0].receiveShadow; m.name = 'merged:' + ms[0].name; gs.forEach((q) => q.dispose()); for (const o of ms) { o.removeFromParent(); o.geometry.dispose(); } root.add(m); }
}
