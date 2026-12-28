// Polyline helpers, free of three.js: shared with tools/pipeline/people.
export interface Pt { x: number; z: number; tx: number; tz: number }

/** point and tangent at distance s along a polyline */
export function along(p: ArrayLike<number>, s: number, o: Pt): Pt {
  const n = p.length; let i = 2;
  for (; ; i += 2) {
    const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], l = Math.sqrt(dx * dx + dz * dz);
    if (s <= l || i >= n - 2) { const k = l > 1e-6 ? s / l : 0; o.x = p[i - 2] + dx * k; o.z = p[i - 1] + dz * k; if (l > 1e-6) { o.tx = dx / l; o.tz = dz / l; } return o; }
    s -= l;
  }
}
export const polyLen = (p: ArrayLike<number>) => { let l = 0; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return l; };
