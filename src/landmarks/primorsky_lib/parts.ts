// Small shared builders: text plaques, chains, benches, balustrade runs with instancing, lamp registration.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { Mason, type Frame, type V3, baluster } from '@/systems/landmarks/kit';

/** World text from the shared atlas, placed in frame-local space facing +z (rotated by ry). */
export function plaque(ctx: GameContext, parent: THREE.Object3D, frame: Frame, text: string, x: number, y: number, z: number, h: number, ry = 0, w?: number, style = 'plaque') {
  const t = ctx.use<any>('textures');
  if (!t?.text) return;
  try {
    const s = t.text(text, style), g = t.signGeometry(s, h, w) as THREE.BufferGeometry;
    const m = new THREE.Mesh(g, t.signMaterial(s));
    m.applyMatrix4(frame.matrix.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)));
    m.receiveShadow = true;
    parent.add(m);
  } catch (e) { console.warn('[primorsky] plaque', e); }
}
/** sagging chain between two points (links as alternating flat bars) */
export function chain(b: Mason, a: V3, c: V3, sag: number, link = 0.11, w = 0.026) {
  const L = Math.hypot(c[0] - a[0], c[2] - a[2]), n = Math.max(4, Math.round((L * 1.03) / link));
  const p = (t: number): V3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t];
  for (let i = 0; i < n; i++) { const q = p(i / n), r = p((i + 1.12) / n); if (i % 2) b.bar(q, r, w * 1.9, w * 0.5); else b.bar(q, r, w * 0.5, w * 1.9); }
}
/** Long green boulevard bench with cast-iron legs; length along x, seat facing +z. */
export function bench(b: Mason, L = 2.6, wood = 0x4d6a4a) {
  b.mat('iron', 0x1f2a27);
  for (const x of [-L / 2 + 0.25, L / 2 - 0.25, ...(L > 3 ? [0] : [])]) {
    b.tube([[x, 0, 0.27], [x, 0.2, 0.2], [x, 0.4, 0.24], [x, 0.43, 0.0], [x, 0.4, -0.2], [x, 0.62, -0.27], [x, 0.9, -0.36]], 0.024, 5);
    b.tube([[x, 0, -0.32], [x, 0.22, -0.22], [x, 0.41, -0.2]], 0.024, 5);
    b.tube([[x, 0.62, -0.27], [x, 0.66, 0.05], [x, 0.6, 0.22], [x, 0.43, 0.24]], 0.018, 5);
  }
  b.mat('wood', wood);
  for (let i = 0; i < 5; i++) b.box(-L / 2, 0.435, 0.21 - i * 0.092, L / 2, 0.47, 0.285 - i * 0.092, '');
  for (let i = 0; i < 4; i++) { const y = 0.55 + i * 0.1, z = -0.235 - i * 0.034; b.at({ y, z, rx: -0.33 }, () => { b.box(-L / 2, 0, -0.015, L / 2, 0.078, 0.02, ''); }); }
}
/** One InstancedMesh for all balusters of a landmark. */
export function balusters(ctx: GameContext, frame: Frame, m: THREE.Matrix4[], color: number, name: string) {
  const b = new Mason('stone', color); baluster(b, 0.7, 7);
  return b.buildInstanced(ctx, m, { frame, name });
}
export interface LampDef { x: number; y: number; z: number; color?: number; range?: number; intensity?: number; kind?: string }
/** Registers lamps with the lights service whenever it exists; returns an undo function. */
export function registerLamps(ctx: GameContext, group: string, lamps: LampDef[]): () => void {
  let dead = false, api: any = null;
  void ctx.when<any>('lights').then((l) => { if (dead) return; api = l; try { l.addGroup(group, lamps); } catch (e) { console.warn('[primorsky] lights', e); } });
  return () => { dead = true; try { api?.removeGroup(group); } catch { /* gone */ } };
}
