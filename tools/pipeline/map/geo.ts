export function simplify(p: number[], tol: number): number[] {
  const n = p.length / 2;
  if (n < 3) return p;
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  const st: [number, number][] = [[0, n - 1]];
  while (st.length) {
    const [a, b] = st.pop()!;
    let mi = -1, md = tol * tol;
    const ax = p[a * 2], az = p[a * 2 + 1], dx = p[b * 2] - ax, dz = p[b * 2 + 1] - az, l2 = dx * dx + dz * dz;
    for (let i = a + 1; i < b; i++) {
      const t = l2 ? Math.max(0, Math.min(1, ((p[i * 2] - ax) * dx + (p[i * 2 + 1] - az) * dz) / l2)) : 0;
      const ex = ax + dx * t - p[i * 2], ez = az + dz * t - p[i * 2 + 1], d = ex * ex + ez * ez;
      if (d > md) { md = d; mi = i; }
    }
    if (mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  const o: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) o.push(p[i * 2], p[i * 2 + 1]);
  return o;
}
export function simplifyRing(r: number[], tol: number): number[] {
  // split at the farthest vertex so a closed ring does not collapse
  const n = r.length / 2; let k = 1, d = 0;
  for (let i = 1; i < n; i++) { const q = (r[i * 2] - r[0]) ** 2 + (r[i * 2 + 1] - r[1]) ** 2; if (q > d) { d = q; k = i; } }
  const a = simplify(r.slice(0, (k + 1) * 2), tol), b = simplify([...r.slice(k * 2), r[0], r[1]], tol);
  return [...a, ...b.slice(2, -2)];
}
/** chain ways [{nodes, pts}] sharing end nodes into long polylines */
export function chain(ws: { nodes: number[]; pts: number[] }[]): number[][] {
  const ends = new Map<number, Set<number>>();
  const add = (n: number, i: number) => { let s = ends.get(n); if (!s) ends.set(n, (s = new Set())); s.add(i); };
  ws.forEach((w, i) => { add(w.nodes[0], i); add(w.nodes[w.nodes.length - 1], i); });
  const used = new Set<number>(), out: number[][] = [];
  const angOut = (p: number[]) => { const n = p.length; return Math.atan2(p[n - 1] - p[n - 3], p[n - 2] - p[n - 4]); };
  for (let i = 0; i < ws.length; i++) {
    if (used.has(i)) continue;
    used.add(i);
    let nodes = [ws[i].nodes[0], ws[i].nodes[ws[i].nodes.length - 1]], pts = ws[i].pts.slice();
    for (let side = 0; side < 2; side++) {
      for (;;) {
        const e = nodes[1], a = angOut(pts);
        let best = -1, bestD = 1.0, rev = false;
        for (const j of ends.get(e) ?? []) if (!used.has(j)) {
          const w = ws[j], r = w.nodes[0] !== e, q = r ? flip(w.pts) : w.pts;
          let d = Math.abs(Math.atan2(q[3] - q[1], q[2] - q[0]) - a); if (d > Math.PI) d = 2 * Math.PI - d;
          if (d < bestD) { bestD = d; best = j; rev = r; }
        }
        if (best < 0) break;
        used.add(best);
        const w = ws[best]; pts = pts.concat((rev ? flip(w.pts) : w.pts).slice(2));
        nodes[1] = rev ? w.nodes[0] : w.nodes[w.nodes.length - 1];
      }
      pts = flip(pts); nodes = [nodes[1], nodes[0]];
    }
    out.push(pts);
  }
  return out;
}
export function flip(p: number[]): number[] { const o: number[] = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; }
