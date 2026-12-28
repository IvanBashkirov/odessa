// Road connectivity helpers shared by signals / signs / lamps.
import { roads, MAJOR, type Road } from './world.ts';
export const nodeWays = new Map<number, { r: Road; i: number }[]>();
for (const r of roads) r.nodes.forEach((n, i) => { const a = nodeWays.get(n); if (a) a.push({ r, i }); else nodeWays.set(n, [{ r, i }]); });
export interface Arm { r: Road; i: number; step: 1 | -1 } // leaving the node along way r from index i in direction step
export function arms(n: number): Arm[] {
  const o: Arm[] = []; for (const { r, i } of nodeWays.get(n) ?? []) { if (i > 0) o.push({ r, i, step: -1 }); if (i < r.nodes.length - 1) o.push({ r, i, step: 1 }); } return o;
}
/** can a car travel along the arm TOWARD the node? */
export const inbound = (a: Arm) => a.r.oneway === 0 || a.r.oneway === -a.step;
/** point `d` metres out along an arm (continuing over way ends), with the unit direction pointing back TOWARD the node */
export function out(a: Arm, d: number): { x: number; z: number; tx: number; tz: number; r: Road; nodes: number[] } {
  let { r, i, step } = a; let x = r.pts[i * 2], z = r.pts[i * 2 + 1], tx = 0, tz = 0; const nodes = [r.nodes[i]];
  for (let g = 0; g < 200; g++) {
    const j = i + step;
    if (j < 0 || j >= r.nodes.length) {
      const nx = arms(r.nodes[i]).filter((q) => q.r !== r && q.r.cls !== 'service').map((q) => { const k = q.i + q.step, dx = q.r.pts[k * 2] - x, dz = q.r.pts[k * 2 + 1] - z, l = Math.hypot(dx, dz) || 1; return { q, c: -(dx / l) * tx - (dz / l) * tz }; }).sort((p, q) => q.c - p.c)[0];
      if (!nx || nx.c < 0.8) break; ({ r, i, step } = nx.q); continue;
    }
    const dx = r.pts[j * 2] - x, dz = r.pts[j * 2 + 1] - z, l = Math.hypot(dx, dz);
    if (l > 0) { tx = -dx / l; tz = -dz / l; }
    if (l >= d) return { x: x + dx / l * d, z: z + dz / l * d, tx, tz, r, nodes };
    d -= l; x += dx; z += dz; i = j; nodes.push(r.nodes[i]);
  }
  return { x, z, tx, tz, r, nodes };
}
export interface Chain { pts: number[]; name?: string; cls: string; hw: number; oneway: boolean; lit?: string; lanes: number; len: number; ids: number[]; tags: any }
/** merge ways that continue each other with the same name/class/one-way state */
export function buildChains(list: Road[]): Chain[] {
  const ends = new Map<number, Road[]>(); const same = (a: Road, b: Road) => a.name === b.name && a.cls === b.cls && !!a.oneway === !!b.oneway;
  for (const r of list) for (const n of [r.nodes[0], r.nodes[r.nodes.length - 1]]) { const a = ends.get(n); if (a) a.push(r); else ends.set(n, [r]); }
  const done = new Set<Road>(), res: Chain[] = [];
  for (const r0 of [...list].sort((a, b) => a.id - b.id)) {
    if (done.has(r0)) continue; done.add(r0);
    const fwd = (r: Road, rv: boolean) => { const p: number[] = []; const n = r.pts.length / 2; for (let k = 0; k < n; k++) { const i = rv ? n - 1 - k : k; p.push(r.pts[i * 2], r.pts[i * 2 + 1]); } return p; };
    let pts = fwd(r0, r0.oneway === -1); const ids = [r0.id]; let hw = r0.hw * r0.len, tot = r0.len;
    for (const tail of [true, false]) {
      let cur = r0, n = tail !== (r0.oneway === -1) ? r0.nodes[r0.nodes.length - 1] : r0.nodes[0];
      for (let g = 0; g < 400; g++) {
        const c = (ends.get(n) ?? []).filter((q) => !done.has(q) && same(q, cur)); if (!c.length) break;
        const ex = tail ? pts.slice(-4) : [pts[2], pts[3], pts[0], pts[1]]; const dx = ex[2] - ex[0], dz = ex[3] - ex[1], dl = Math.hypot(dx, dz) || 1;
        let best: { q: Road; rv: boolean; c: number } | null = null;
        for (const q of c) { const st = q.nodes[0] === n; const p = fwd(q, !st); const ax = p[2] - p[0], az = p[3] - p[1], al = Math.hypot(ax, az) || 1, k = (ax * dx + az * dz) / al / dl; if (q.oneway && (tail ? (q.oneway === 1) !== st : (q.oneway === 1) === st)) continue; if (k > 0.5 && (!best || k > best.c)) best = { q, rv: !st, c: k }; }
        if (!best) break; const p = fwd(best.q, best.rv); done.add(best.q); ids.push(best.q.id); hw += best.q.hw * best.q.len; tot += best.q.len;
        if (tail) pts = pts.concat(p.slice(2)); else { const rp: number[] = []; for (let i = p.length - 2; i >= 2; i -= 2) rp.push(p[i], p[i + 1]); pts = rp.concat(pts); }
        n = best.rv ? best.q.nodes[0] : best.q.nodes[best.q.nodes.length - 1]; cur = best.q;
      }
    }
    res.push({ pts, name: r0.name, cls: r0.cls, hw: hw / tot, oneway: !!r0.oneway, lit: r0.tags.lit, lanes: r0.lanes, len: tot, ids, tags: r0.tags });
  }
  return res;
}
export { MAJOR };
