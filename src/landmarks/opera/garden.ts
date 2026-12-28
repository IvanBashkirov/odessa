// Park pieces shared by Palais-Royal and Theatre Square: benches, low hoop fences, hedges, flower carpets.
import * as THREE from 'three';
import { Mason, placement, type Frame } from '@/systems/landmarks/kit';
import type { GameContext } from '@/core/api';
import type { Rng } from '@/shared/rng';
import { pointInRing, ringBounds } from '@/shared/geom';

export function bench(b: Mason) { // cast-iron legs, wooden slats, 1.9 m
  b.mat('iron', 0x22302b); for (const x of [-0.8, 0, 0.8]) b.at({ x }, () => { b.tube([[0, 0, 0.26], [0, 0.22, 0.2], [0, 0.4, 0.24], [0, 0.42, -0.12], [0, 0.62, -0.26], [0, 0.88, -0.36]], 0.024, 6); b.tube([[0, 0, -0.3], [0, 0.2, -0.2], [0, 0.42, -0.14]], 0.024, 6); if (x) b.tube([[0, 0.42, 0.22], [0, 0.63, 0.24], [0, 0.64, 0.0], [0, 0.6, -0.24]], 0.02, 6); });
  b.mat('wood', 0x8a5a34); for (let i = 0; i < 5; i++) b.block(0, 0.43, 0.2 - i * 0.085, 1.9, 0.035, 0.07, 0.008, true); for (let i = 0; i < 4; i++) b.at({ y: 0.55 + i * 0.1, z: -0.225 - i * 0.043, rx: -0.4 }, () => b.block(0, 0, 0, 1.9, 0.075, 0.03, 0.008, true));
}
/** one hoop of the knee-high park fence, 0.5 m wide */
export function hoop(b: Mason) { b.mat('iron', 0x22302b); const p: [number, number, number][] = []; for (let i = 0; i <= 6; i++) { const a = Math.PI * (1 - i / 6); p.push([Math.cos(a) * 0.25, 0.2 + Math.sin(a) * 0.2, 0]); } b.tube([[-0.25, -0.15, 0], ...p, [0.25, -0.15, 0]], 0.012, 3, false); b.tube([[-0.25, 0.09, 0], [0.25, 0.09, 0]], 0.01, 3, false); }
export function along(r: number[], gap: number, closed = true): { x: number; z: number; ry: number }[] { const o = []; const n = r.length / 2; for (let i = 0; i < (closed ? n : n - 1); i++) { const j = (i + 1) % n, dx = r[j * 2] - r[i * 2], dz = r[j * 2 + 1] - r[i * 2 + 1], l = Math.hypot(dx, dz), c = Math.max(1, Math.round(l / gap)); for (let k = 0; k < c; k++) { const t = (k + 0.5) / c; o.push({ x: r[i * 2] + dx * t, z: r[i * 2 + 1] + dz * t, ry: Math.atan2(-dz, dx) }); } } return o; }
/** clipped box hedge following a ring; drawn in WORLD x,z with a height function */
export function hedge(b: Mason, ring: number[], h: number, w: number, y: (x: number, z: number) => number, closed = true) {
  const n = ring.length / 2; b.mat('hedge', 0x4d6b38);
  for (let i = 0; i < (closed ? n : n - 1); i++) { const j = (i + 1) % n, ax = ring[i * 2], az = ring[i * 2 + 1], bx = ring[j * 2], bz = ring[j * 2 + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.05) continue; const ry = Math.atan2(-(bz - az), bx - ax), ya = y(ax, az), yb = y(bx, bz);
    b.at({ x: ax, y: ya, z: az, ry, rz: Math.atan2(yb - ya, l) }, () => { b.color(0x4d6b38, 0.9 + 0.15 * ((i * 7) % 5) / 5); const e = w * 0.25; b.quad([-e, -0.1, w / 2], [l + e, -0.1, w / 2], [l + e, h * 0.8, w / 2], [-e, h * 0.8, w / 2], [0.5, 0.5, 1, 1]); b.quad([l + e, -0.1, -w / 2], [-e, -0.1, -w / 2], [-e, h * 0.8, -w / 2], [l + e, h * 0.8, -w / 2], [0.5, 0.5, 1, 1]); b.quad([-e, h * 0.8, w / 2], [l + e, h * 0.8, w / 2], [l + e, h, w * 0.3], [-e, h, w * 0.3], 1.08); b.quad([l + e, h * 0.8, -w / 2], [-e, h * 0.8, -w / 2], [-e, h, -w * 0.3], [l + e, h, -w * 0.3], 1.08); b.quad([-e, h, w * 0.3], [l + e, h, w * 0.3], [l + e, h, -w * 0.3], [-e, h, -w * 0.3], 1.15); }); }
}
const _p = new THREE.Vector3();
/** metres from the camera to the edge of an instanced mesh */
export function away(im: THREE.InstancedMesh, cam: THREE.Camera) { const b = im.boundingSphere!; _p.copy(b.center).applyMatrix4(im.matrixWorld); return Math.max(0, Math.hypot(_p.x - cam.matrixWorld.elements[12], _p.y - cam.matrixWorld.elements[13], _p.z - cam.matrixWorld.elements[14]) - b.radius); }
/** Flowers inside a ring as one InstancedMesh; colour chosen by a pattern function. Call mesh.userData.thin(camera) in update(). */
export function flowers(ctx: GameContext, rings: number[][], dens: number, rng: Rng, y: (x: number, z: number) => number, colorAt: (x: number, z: number, k: number, edge: number) => number | null, off: Frame | null = null): THREE.InstancedMesh {
  void off; const g = new THREE.BufferGeometry(), p: number[] = [], nn: number[] = [], c: number[] = [], ix: number[] = [];
  const blade = (a: number, r: number, h: number, w: number, col: [number, number, number], tilt: number) => { const s = Math.sin(a), q = Math.cos(a), b0 = p.length / 3; p.push(0, 0.02, 0, s * r + q * w, h, q * r - s * w, s * r * 1.35, h * tilt, q * r * 1.35, s * r - q * w, h, q * r + s * w); for (let i = 0; i < 4; i++) { nn.push(s * 0.35, 0.94, q * 0.35); c.push(...(i === 0 ? col.map((v) => v * 0.45) : col)); } ix.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); };
  for (let i = 0; i < 5; i++) blade(i * 1.257, 0.085, 0.12, 0.035, [0.1, 0.2, 0.06], 0.8);
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.4, b0 = p.length / 3, s = Math.sin(a), q = Math.cos(a), cx = i ? s * 0.035 : 0; const hh = 0.17; p.push(cx, hh, 0, cx + s * 0.075 + q * 0.045, hh + 0.022, q * 0.075 - s * 0.045, cx + s * 0.12, hh + 0.004, q * 0.12, cx + s * 0.075 - q * 0.045, hh + 0.022, q * 0.075 + s * 0.045); for (let k = 0; k < 4; k++) { nn.push(s * 0.2, 0.98, q * 0.2); c.push(2, 2, 2); } ix.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix);
  const ms: THREE.Matrix4[] = [], cs: THREE.Color[] = []; let k = 0;
  for (const r of rings) { const bb = ringBounds(r), st = 1 / Math.sqrt(dens); for (let x = bb.minX; x < bb.maxX; x += st) for (let z = bb.minZ; z < bb.maxZ; z += st) { const px = x + (rng() - 0.5) * st * 0.7, pz = z + (rng() - 0.5) * st * 0.7; if (!pointInRing(px, pz, r)) continue; let e = 1e9; const n = r.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = r[j * 2] - r[i * 2], dz = r[j * 2 + 1] - r[i * 2 + 1], t = Math.max(0, Math.min(1, ((px - r[i * 2]) * dx + (pz - r[i * 2 + 1]) * dz) / (dx * dx + dz * dz || 1))); e = Math.min(e, Math.hypot(px - r[i * 2] - dx * t, pz - r[i * 2 + 1] - dz * t)); } const col = colorAt(px, pz, k++, e); if (col === null) continue; ms.push(placement({ x: px, y: y(px, pz), z: pz, ry: rng() * 6.28, s: 1.1 + rng() * 0.5 })); cs.push(new THREE.Color(col).multiplyScalar(0.85 + rng() * 0.25)); } }
  // leaves keep their green: petals carry vertex colour 2, leaves < 1; the shader mixes the instance colour only into petals
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
  const grow = { value: 1 }; // fewer flowers far away, each a little larger: the carpet keeps its colour
  m.onBeforeCompile = (sh) => { sh.uniforms.uGrow = grow; sh.vertexShader = 'uniform float uGrow;\n' + sh.vertexShader.replace('#include <color_vertex>', 'vColor = vec4(color.r > 1.5 ? instanceColor : color, 1.0);').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz *= uGrow;'); };
  m.customProgramCacheKey = () => 'opera-flowers'; ctx.gfx.prepMaterial(m);
  for (let i = ms.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [ms[i], ms[j]] = [ms[j], ms[i]]; [cs[i], cs[j]] = [cs[j], cs[i]]; } // any first part of the list covers the beds evenly
  const im = new THREE.InstancedMesh(g, m, ms.length); ms.forEach((q, i) => { im.setMatrixAt(i, q); im.setColorAt(i, cs[i]); }); im.receiveShadow = true; im.computeBoundingSphere(); im.name = 'flowers';
  im.userData.moving = true; /* its count changes with distance and its shader reads instanceColor: the loader must leave it alone */ im.userData.thin = (cam: THREE.Camera) => { const d = away(im, cam), k = d < 14 ? 1 : Math.max(0.16, 14 / d); im.count = Math.max(1, Math.round(ms.length * k)); im.visible = d < 260; grow.value = Math.min(2, 1 / Math.sqrt(k)); }; return im;
}
