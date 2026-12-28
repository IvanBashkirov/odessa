// Small dependency-free 2D geometry helpers (runtime + pipeline). Rings are flat arrays [x0,z0,x1,z1,...] WITHOUT a repeated closing point.

export type Ring = ArrayLike<number>;

export function ringArea(r: Ring): number {
  let a = 0;
  const n = r.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) a += (r[j] * r[i + 1] - r[i] * r[j + 1]);
  return a / 2; // signed
}

export function ringCentroid(r: Ring): { x: number; z: number } {
  let a = 0, cx = 0, cz = 0;
  const n = r.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const f = r[j] * r[i + 1] - r[i] * r[j + 1];
    a += f; cx += (r[j] + r[i]) * f; cz += (r[j + 1] + r[i + 1]) * f;
  }
  if (Math.abs(a) < 1e-9) {
    let sx = 0, sz = 0;
    for (let i = 0; i < n; i += 2) { sx += r[i]; sz += r[i + 1]; }
    return { x: sx / (n / 2), z: sz / (n / 2) };
  }
  return { x: cx / (3 * a), z: cz / (3 * a) };
}

export function ringBounds(r: Ring) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < r.length; i += 2) {
    if (r[i] < minX) minX = r[i]; if (r[i] > maxX) maxX = r[i];
    if (r[i + 1] < minZ) minZ = r[i + 1]; if (r[i + 1] > maxZ) maxZ = r[i + 1];
  }
  return { minX, minZ, maxX, maxZ };
}

export function pointInRing(x: number, z: number, r: Ring): boolean {
  let inside = false;
  const n = r.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const xi = r[i], zi = r[i + 1], xj = r[j], zj = r[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Squared distance from point to segment, plus the parameter t in [0,1]. */
export function distToSegSq(px: number, pz: number, ax: number, az: number, bx: number, bz: number): { d2: number; t: number } {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = ax + dx * t - px, qz = az + dz * t - pz;
  return { d2: qx * qx + qz * qz, t };
}

export function polylineLength(p: ArrayLike<number>): number {
  let l = 0;
  for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  return l;
}

/** Point + tangent at distance d along a polyline [x,z,...]. */
export function pointAlong(p: ArrayLike<number>, d: number): { x: number; z: number; tx: number; tz: number } {
  for (let i = 2; i < p.length; i += 2) {
    const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1];
    const l = Math.hypot(dx, dz);
    if (d <= l || i === p.length - 2) {
      const t = l > 0 ? Math.min(1, Math.max(0, d / l)) : 0;
      return { x: p[i - 2] + dx * t, z: p[i - 1] + dz * t, tx: l > 0 ? dx / l : 1, tz: l > 0 ? dz / l : 0 };
    }
    d -= l;
  }
  return { x: p[0], z: p[1], tx: 1, tz: 0 };
}

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
