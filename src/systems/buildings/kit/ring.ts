/** Remove the collinear points the pipeline inserted (roofs want the plain outline). `src[i]` = original edge index each kept edge starts with. */
export function dropCollinear(r: ArrayLike<number>, eps = 0.03): { ring: number[]; src: number[] } {
  const n = r.length / 2; let keep: number[] = [];
  for (let i = 0; i < n; i++) keep.push(i);
  for (let pass = 0; pass < 2; pass++) {
    const out: number[] = []; const m = keep.length; if (m <= 4) break;
    for (let k = 0; k < m; k++) {
      const a = keep[(k - 1 + m) % m], i = keep[k], b = keep[(k + 1) % m];
      const ux = r[i * 2] - r[a * 2], uz = r[i * 2 + 1] - r[a * 2 + 1], vx = r[b * 2] - r[i * 2], vz = r[b * 2 + 1] - r[i * 2 + 1];
      const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz), cr = Math.abs(ux * vz - uz * vx), dt = ux * vx + uz * vz;
      if (cr < eps * Math.max(0.5, Math.min(lu, lv)) && dt > 0) continue;
      out.push(i);
    }
    if (out.length === keep.length || out.length < 3) break; keep = out;
  }
  const ring: number[] = []; for (const i of keep) ring.push(r[i * 2], r[i * 2 + 1]);
  return { ring, src: keep };
}
