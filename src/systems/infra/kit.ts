// Tiny geometry builder: everything ends up in one merged, vertex-coloured, non-indexed-free BufferGeometry.
// Extra attribute aSurf = (glow code, roughness, metalness). Glow codes are read by the shared material (material.ts).
import * as THREE from 'three';

export const GLOW = { NONE: 0, LAMP: 1, RED: 2, AMBER: 3, GREEN: 4, PRED: 5, PGREEN: 6, AIR: 7, BACKLIT: 8 } as const;
type V3 = [number, number, number];
const _c = new THREE.Color();

export class Kit {
  p: number[] = []; n: number[] = []; c: number[] = []; s: number[] = []; ix: number[] = [];
  private col: V3 = [1, 1, 1]; private glow = 0; private rough = 0.8; private metal = 0;
  private stack: THREE.Matrix4[] = []; private m: THREE.Matrix4 | null = null;
  mat(hex: number | string, rough = 0.8, metal = 0, glow = 0) { _c.set(hex); this.col = [_c.r, _c.g, _c.b]; this.rough = rough; this.metal = metal; this.glow = glow; return this; }
  at(x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, fn?: () => void) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
    this.stack.push(this.m ?? new THREE.Matrix4()); this.m = this.m ? this.m.clone().multiply(m) : m; fn?.(); this.m = this.stack.pop()!; return this;
  }
  private v(x: number, y: number, z: number, nx: number, ny: number, nz: number, k = 1) {
    if (this.m) { const e = this.m.elements; const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14]; const A = e[0] * nx + e[4] * ny + e[8] * nz, B = e[1] * nx + e[5] * ny + e[9] * nz, C = e[2] * nx + e[6] * ny + e[10] * nz; x = X; y = Y; z = Z; nx = A; ny = B; nz = C; }
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(this.col[0] * k, this.col[1] * k, this.col[2] * k); this.s.push(this.glow, this.rough, this.metal); return this.p.length / 3 - 1;
  }
  quad(a: V3, b: V3, c: V3, d: V3, k = 1) { // CCW from outside
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i = this.v(...a, nx, ny, nz, k); this.v(...b, nx, ny, nz, k); this.v(...c, nx, ny, nz, k); this.v(...d, nx, ny, nz, k); this.ix.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  box(cx: number, cy: number, cz: number, w: number, h: number, d: number, k = 1) {
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], k); this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], k);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], k); this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], k);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], k); this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], k * 0.8); return this;
  }
  /** surface of revolution about Y; prof = [r, y, shade?][] bottom → top */
  lathe(prof: number[][], seg = 10, cap = true) {
    const n = prof.length, base = this.p.length / 3; const rows: number[] = [];
    for (let i = 0; i < n; i++) { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(n - 1, i + 1)]; let nr = b[1] - a[1], ny = -(b[0] - a[0]); const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l; rows.push(this.p.length / 3); for (let k = 0; k <= seg; k++) { const t = (k / seg) * Math.PI * 2, s = Math.sin(t), c = Math.cos(t); this.v(s * prof[i][0], prof[i][1], c * prof[i][0], s * nr, ny, c * nr, prof[i][2] ?? 1); } }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = rows[i] + k, b = rows[i + 1] + k; this.ix.push(a, a + 1, b + 1, a, b + 1, b); }
    if (cap && prof[n - 1][0] > 1e-3) { const t = this.v(0, prof[n - 1][1], 0, 0, 1, 0); const r0 = this.p.length / 3; for (let k = 0; k <= seg; k++) { const q = (k / seg) * Math.PI * 2; this.v(Math.sin(q) * prof[n - 1][0], prof[n - 1][1], Math.cos(q) * prof[n - 1][0], 0, 1, 0); } for (let k = 0; k < seg; k++) this.ix.push(t, r0 + k, r0 + k + 1); }
    void base; return this;
  }
  /** round bar between points with per-point radius */
  tube(pts: V3[], r: number | number[], seg = 6) {
    const R = (i: number) => (typeof r === 'number' ? r : r[i]); const rows: number[] = []; const T = new THREE.Vector3(), U = new THREE.Vector3(), Q = new THREE.Vector3();
    for (let i = 0; i < pts.length; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); U.set(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0).cross(T).normalize(); Q.crossVectors(T, U); rows.push(this.p.length / 3);
      for (let k = 0; k <= seg; k++) { const t = (k / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), nx = U.x * c + Q.x * s, ny = U.y * c + Q.y * s, nz = U.z * c + Q.z * s; this.v(pts[i][0] + nx * R(i), pts[i][1] + ny * R(i), pts[i][2] + nz * R(i), nx, ny, nz); } }
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < seg; k++) { const a = rows[i] + k, b = rows[i + 1] + k; this.ix.push(a, a + 1, b + 1, a, b + 1, b); } return this;
  }
  bar(a: V3, b: V3, r: number, seg = 4) { return this.tube([a, b], r, seg); }
  sphere(x: number, y: number, z: number, r: number, seg = 10, sy = 1) { const p: number[][] = []; const n = Math.max(3, seg >> 1); for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI; p.push([Math.max(1e-4, Math.sin(t) * r), -Math.cos(t) * r * sy]); } return this.at(x, y, z, 0, 0, 0, () => this.lathe(p, seg, false)); }
  /** open cone (lamp shade) */
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aSurf', new THREE.Float32BufferAttribute(this.s, 3)); g.setIndex(this.ix); return g;
  }
}
