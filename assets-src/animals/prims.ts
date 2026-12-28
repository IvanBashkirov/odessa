// A sculpture made of primitives pinned to bones: evaluate it in the bind pose, or in any pose (each primitive rides its bone).
import { clamp, smin, smax, type F } from '../characters/sdf';
import { inv, type M } from '../../src/systems/animals/math';
export interface Prim { b: number; f: F; /** blend radius when joining */ k: number }
export interface Cut { b: number; f: F; k: number }
export interface Form { prims: Prim[]; cuts: Cut[]; parent: number[]; /** weight softness (m) per bone */ soft: (b: number) => number; scale: number }
type Loc = (x: number, y: number, z: number) => number;
export function field(form: Form, pose?: M[]) {
  const I = pose?.map((m) => inv(m)); const nb = form.parent.length; const byBone: Prim[][] = Array.from({ length: nb }, () => []); form.prims.forEach((p) => byBone[p.b].push(p));
  const at = (f: F, b: number): Loc => { if (!I) return f; const m = I[b]; return (x, y, z) => f(m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]); };
  const P = form.prims.map((p) => ({ f: at(p.f, p.b), k: p.k, b: p.b })), C = form.cuts.map((c) => ({ f: at(c.f, c.b), k: c.k }));
  const f: F = (x, y, z) => { let d = 1e9; for (const p of P) { const q = p.f(x, y, z); d = d > 1e8 ? q : smin(d, q, p.k); } for (const c of C) { const q = -c.f(x, y, z); if (q > d - c.k) d = smax(d, q, c.k); } return d; };
  const dist = new Float64Array(nb);
  const near: boolean[][] = Array.from({ length: nb }, (_, a) => Array.from({ length: nb }, (_, b) => a === b || form.parent[a] === b || form.parent[b] === a || (form.parent[a] >= 0 && form.parent[form.parent[a]] === b) || (form.parent[b] >= 0 && form.parent[form.parent[b]] === a)));
  const weights = (x: number, y: number, z: number): [number, number][] => {
    let best = 0; dist.fill(1e9); for (const p of P) { const q = p.f(x, y, z); if (q < dist[p.b]) dist[p.b] = q; } for (let b = 0; b < nb; b++) if (dist[b] < dist[best]) best = b;
    const o: [number, number][] = []; for (let b = 0; b < nb; b++) if (near[best][b] && dist[b] < 1e8) { const w = Math.exp(-Math.pow(Math.max(0, dist[b] - dist[best]) / form.soft(b), 1.35)); if (w > 0.004) o.push([b, w]); } return o;
  };
  return { f, weights };
}
export { clamp };
