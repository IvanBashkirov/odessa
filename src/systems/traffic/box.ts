/** penetration depth of two oriented boxes (≤ 0 = apart) */
export function overlap(a: { x: number; z: number; h: number; len: number; wid: number }, b: typeof a): number {
  let m = 1e9; const dx = b.x - a.x, dz = b.z - a.z; const ax = [Math.sin(a.h), -Math.cos(a.h), Math.cos(a.h), Math.sin(a.h)], bx = [Math.sin(b.h), -Math.cos(b.h), Math.cos(b.h), Math.sin(b.h)];
  for (const [ux, uz] of [[ax[0], ax[1]], [ax[2], ax[3]], [bx[0], bx[1]], [bx[2], bx[3]]]) { const r = (q: number[], o: typeof a) => (o.len / 2) * Math.abs(q[0] * ux + q[1] * uz) + (o.wid / 2) * Math.abs(q[2] * ux + q[3] * uz); m = Math.min(m, r(ax, a) + r(bx, b) - Math.abs(dx * ux + dz * uz)); if (m <= 0) return m; } return m;
}
