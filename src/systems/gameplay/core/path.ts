// The way through an archway and round the corner of a yard, where the street map ends.
import type { Game } from './game';
type P = { x: number; z: number };
const STEP = 0.8, D = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** can one walk the straight line? */
export function clearLine(g: Game, a: P, b: P, y: number): boolean {
  const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l / 0.5); let h = y;
  for (let i = 1; i < n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n, q = g.ground(x, z, h); if (Math.abs(q - h) > 0.6 || !g.col.isClear(x, z, 0.3, q + 0.42, q + 1.7)) return false; h = q; } return true;
}
/** corners from a to within 2.4 m of b, or null. Grid search over the solid world; for yards, not for streets (≤ 60 m) */
export function yardPath(g: Game, a: P & { y: number }, b: P): P[] | null {
  if (Math.hypot(a.x - b.x, a.z - b.z) > 60) return null; const pad = 16, x0 = Math.min(a.x, b.x) - pad, z0 = Math.min(a.z, b.z) - pad, W = Math.ceil((Math.abs(a.x - b.x) + pad * 2) / STEP), H = Math.ceil((Math.abs(a.z - b.z) + pad * 2) / STEP), from = new Int32Array(W * H).fill(-2), y = new Float32Array(W * H);
  const cell = (p: P) => Math.round((p.x - x0) / STEP) + Math.round((p.z - z0) / STEP) * W, at = (c: number): P => ({ x: x0 + (c % W) * STEP, z: z0 + Math.floor(c / W) * STEP }); const s = cell(a), q = [s]; from[s] = -1; y[s] = a.y; let end = -1;
  for (let k = 0; k < q.length && end < 0; k++) {
    const c = q[k], cx = c % W, cz = Math.floor(c / W); for (const [dx, dz] of D) {
      const nx = cx + dx, nz = cz + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue; const n = nx + nz * W; if (from[n] !== -2) continue; const p = at(n), h = g.ground(p.x, p.z, y[c]); if (Math.abs(h - y[c]) > 0.6) continue;
      if (!g.col.isClear(p.x, p.z, 0.32, h + 0.42, h + 1.7)) { from[n] = -3; continue; } from[n] = c; y[n] = h; if (Math.hypot(p.x - b.x, p.z - b.z) < 2.4) { end = n; break; } q.push(n);
    }
  }
  if (end < 0) return null; const raw: P[] = []; for (let c = end; c >= 0; c = from[c]) raw.push(at(c)); raw.reverse();
  const out: P[] = []; let i = 0, h = a.y; while (i < raw.length - 1) { let j = Math.min(raw.length - 1, i + 40); while (j > i + 1 && !clearLine(g, raw[i], raw[j], h)) j--; h = g.ground(raw[j].x, raw[j].z, h); out.push(raw[j]); i = j; } return out;
}
