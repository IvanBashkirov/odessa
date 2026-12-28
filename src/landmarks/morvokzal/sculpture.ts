// «Золоте дитя» after Ernst Neizvestny: a golden infant rising out of a split sphere on a round pedestal.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { Mason, S, sculpt, head, smax, type Sdf, type V3 } from '@/systems/landmarks/kit';

export function goldenChild(ctx: GameContext, x: number, y: number, z: number, low: boolean): THREE.Group {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = -Math.PI / 2; g.name = 'golden-child';
  const b = new Mason('polished', 0x6f5f5b);
  b.lathe([[1.75, 0], [1.75, 0.45], [1.5, 0.55], [1.2, 0.75], [1.08, 1.0], [1.02, 3.3], [1.15, 3.5], [1.45, 3.62], [1.45, 3.8], [0.9, 3.85], [0, 3.85]], low ? 16 : 40);
  if (!low) { b.mat('bronze', 0x7a6238); b.box(-0.5, 1.7, 0.98, 0.5, 2.3, 1.08); }
  g.add(b.build(ctx, { name: 'child-base', shadow: !low }));
  const cy = 5.2, R = 1.5;
  // broken shell: hollow sphere cut by a jagged surface, two leaning halves
  const shell = (keep: (x: number, y: number, z: number) => number): Sdf => (px, py, pz) => { const d = Math.hypot(px, py - cy, pz), hollow = Math.abs(d - R) - 0.085; return smax(hollow, keep(px, py, pz), 0.03); };
  const jag = (px: number, pz: number) => 0.16 * Math.sin(Math.atan2(pz, px) * 5 + 0.6) + 0.1 * Math.sin(Math.atan2(pz, px) * 11);
  const cup = shell((px, py, pz) => py - cy + 0.18 + jag(px, pz) + pz * 0.32), back = shell((px, py, pz) => pz + 0.55 + 0.14 * Math.sin(py * 5) + 0.08 * Math.sin(px * 9 + py * 3) - (py - cy) * 0.12);
  const skin: Sdf = S.union(0.16,
    S.loft([{ y: cy - 0.9, rx: 0.5, rz: 0.46, z: -0.02 }, { y: cy - 0.35, rx: 0.64, rz: 0.56, z: 0.06 }, { y: cy + 0.15, rx: 0.56, rz: 0.46, z: 0.02 }, { y: cy + 0.5, rx: 0.5, rz: 0.36, z: -0.02 }, { y: cy + 0.72, rx: 0.2, rz: 0.2, z: 0 }]),
    S.limb([-0.5, cy + 0.46, 0], [-1.0, cy + 0.78, 0.2], 0.19, 0.17), S.limb([0.5, cy + 0.46, 0], [1.0, cy + 0.78, 0.2], 0.19, 0.17),
    S.limb([-1.0, cy + 0.78, 0.2], [-1.16, cy + 1.36, 0.36], 0.17, 0.12), S.limb([1.0, cy + 0.78, 0.2], [1.16, cy + 1.36, 0.36], 0.17, 0.12));
  const hand = (s: number): Sdf => S.union(0.05, S.sphere([s * 1.18, cy + 1.5, 0.4], 0.13), ...[-1, 0, 1, 2].map((k) => S.limb([s * 1.18 + (k - 0.5) * 0.07, cy + 1.56, 0.42], [s * 1.2 + (k - 0.5) * 0.13, cy + 1.78, 0.46], 0.04, 0.035)));
  const face: Sdf = head([0, cy + 1.32, 0.06], 5.6, { hair: 'none', turn: 0.06 }), cheeks = S.mirrorX(S.sphere([0.26, cy + 1.08, 0.36], 0.24)), skull = S.ellipsoid([0, cy + 1.52, -0.02], [0.55, 0.52, 0.58]), knees = S.mirrorX(S.sphere([0.42, cy - 0.35, 0.52], 0.3));
  const child = S.union(0.1, skin, S.union(0.12, face, cheeks, skull), hand(-1), hand(1), knees);
  const m = new Mason('gold', 0xf2bd4c), f: Sdf = (a, c, d) => Math.min(child(a, c, d), cup(a, c, d), back(a, c, d));
  sculpt(m, f, { min: [-1.7, 3.6, -1.7] as V3, max: [1.7, 7.4, 1.7] as V3 }, low ? 0.14 : 0.045);
  g.add(m.build(ctx, { name: 'child-gold', shadow: false }));
  if (!low) { const p = new Mason('gold', 0xf2bd4c); sculpt(p, f, { min: [-1.7, 3.6, -1.7] as V3, max: [1.7, 7.4, 1.7] as V3 }, 0.15); const q = p.build(ctx, { name: 'child-shade', shadow: true }); q.userData.shadow = 'proxy'; g.add(q); }
  return g;
}
/** «Дружині моряка»: a young woman with a child on her arm, looking out to sea. Height ≈ 2.4 m, faces local +z */
export function sailorsWife(ctx: GameContext, low: boolean): THREE.Group {
  const g = new THREE.Group(), p = new Mason('polished', 0x5d5553); p.block(0, 0, 0, 2.6, 0.25, 2.2); p.block(0, 0.25, 0, 1.7, 1.15, 1.4, 0.05); p.mat('bronze', 0x86693c); p.box(-0.55, 0.65, 0.7, 0.55, 1.05, 0.74); g.add(p.build(ctx, { name: 'wife-base', shadow: !low }));
  const k = 1.38, L = (y: number, rx: number, rz: number, x = 0, z = 0) => ({ y, rx, rz, x, z });
  const dress = S.relief(S.loft([L(0.02, 0.3, 0.27, -0.04, -0.05), L(0.35, 0.235, 0.21, -0.02, -0.03), L(0.75, 0.185, 0.16), L(0.98, 0.18, 0.145), L(1.14, 0.128, 0.105), L(1.32, 0.155, 0.12), L(1.44, 0.15, 0.09), L(1.5, 0.07, 0.065)]), (x, y, z) => (y < 1.05 ? 0.014 * Math.sin(Math.atan2(x, z) * 9 + y * 2.5) * (1.1 - y) : 0));
  const wind = S.loft([L(0.05, 0.12, 0.2, -0.22, -0.28), L(0.5, 0.07, 0.12, -0.14, -0.18), L(0.9, 0.03, 0.05, -0.06, -0.1)]); // skirt blown back by the sea wind
  const right = S.union(0.04, S.limb([-0.16, 1.4, 0], [-0.3, 1.18, 0.1], 0.05, 0.042), S.limb([-0.3, 1.18, 0.1], [-0.12, 1.12, 0.26], 0.042, 0.032)), left = S.union(0.04, S.limb([0.16, 1.4, 0], [0.27, 1.14, 0.06], 0.05, 0.045), S.limb([0.27, 1.14, 0.06], [0.08, 1.08, 0.24], 0.045, 0.034));
  const child = S.union(0.05, S.loft([L(1.02, 0.1, 0.1, 0.2, 0.16), L(1.2, 0.1, 0.09, 0.2, 0.15), L(1.36, 0.08, 0.07, 0.19, 0.14), L(1.42, 0.035, 0.035, 0.19, 0.14)]), S.limb([0.2, 1.05, 0.2], [0.14, 0.84, 0.3], 0.05, 0.035), S.limb([0.13, 1.34, 0.18], [0.02, 1.38, 0.36], 0.032, 0.024)), childHead = head([0.19, 1.52, 0.15], 0.82, { hair: 'curly', turn: 0.15 });
  const f: Sdf = S.union(0.02, S.union(0.05, dress, wind), right, left, child, childHead, S.limb([0, 1.46, 0], [0, 1.58, 0.015], 0.047, 0.044), head([-0.01, 1.68, 0.03], 0.95, { hair: 'long', turn: -0.1 }));
  const m = new Mason('bronze', 0x8a6a40); sculpt(m, S.move(f, [0, 1.4, 0], 0, k), { min: [-0.75, 1.36, -0.85] as V3, max: [0.7, 4.05, 0.7] as V3 }, low ? 0.09 : 0.026); g.add(m.build(ctx, { name: 'wife', shadow: !low }));
  return g;
}
