// Signal controllers: which lights form one crossing, which movements exist there, and a phase plan that gives every
// movement its time. Pure TypeScript (browser + node checks); runs once when the roads graph arrives (a few ms).
import type { SignalApproach } from './api';

/** green (with the 3 s flash) of a phase, amber, all-red, the whole cycle: seconds */
export const GREEN = 14, AMBER = 3, CLEAR = 2, CYCLE_MIN = 60, CYCLE_MAX = 110;
/** a way through several lights that follow each other too closely to wait between them */
export interface Chain { ids: number[]; /** s from the first light to each of them at 6 m/s */ dt: number[] }
export interface Controller { ids: number[]; cycle: number; offset: number; phases: { on: number[]; green: number }[] }
/** per approach: the controller and its green spells [start, length, …] within the cycle */
export interface Timing { c: number; cycle: number; offset: number; runs: Float32Array }

const D2R = Math.PI / 180;
const angle = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** the lanes that obey a light, and the ways on through further lights before there is room to stop (< 22 m of lane) */
export function chains(G: any, A: SignalApproach[]): Chain[] {
  const grid = new Map<number, SignalApproach[]>(); for (const a of A) { const k = Math.floor(a.x / 64) * 65536 + Math.floor(a.z / 64), l = grid.get(k); if (l) l.push(a); else grid.set(k, [a]); }
  const ok = (e: any) => !e.restricted && !e.passage && e.cls !== 'pedestrian' && e.cls !== 'track' && e.cls !== 'service';
  interface Lane { len: number; sig: number }
  const memo = new Map<number, Lane>(); const near = new Set<number>();
  const lane = (i: number, dir: number, k: number): Lane => {
    const key = (i * 2 + (dir > 0 ? 1 : 0)) * 16 + k; const m = memo.get(key); if (m) return m; const e = G.edge(i), n = dir > 0 ? e.lanesF : e.lanesB, idx = dir > 0 ? k : e.lanesF + k;
    const o0 = G.laneOffset(i, idx) * dir, off = e.lanesF && e.lanesB ? Math.max(1.35 + 2.7 * (n - 1 - k), o0) : o0, L = e.length, ta = Math.min(G.trim(i, 'a'), L * 0.42), tb = Math.min(G.trim(i, 'b'), L * 0.42), p = e.pts, N = p.length / 2;
    let sig = -1, bd = 9 + e.width / 2, s = 0; near.clear(); for (let q = 0; q < N; q++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) near.add((Math.floor(p[q * 2] / 64) + a) * 65536 + Math.floor(p[q * 2 + 1] / 64) + b);
    for (let q = 1; q < N; q++) {
      const x0 = p[q * 2 - 2], z0 = p[q * 2 - 1], dx = p[q * 2] - x0, dz = p[q * 2 + 1] - z0, l = Math.hypot(dx, dz) || 1e-3, h = Math.atan2(dx * dir, -dz * dir) / D2R + 360;
      // the lane is the edge without its kerb trims; it holds 1 m before its first point and 7 m past its last
      const lo = Math.max(0, ta - s), hi = Math.min(l, L - tb - s), first = s <= ta, last = s + l >= L - tb;
      if (hi > lo) for (const c of near) for (const a of grid.get(c) ?? []) {
        if (angle(a.heading, h) > 38) continue; const t = ((a.x - x0) * dx + (a.z - z0) * dz) / l; if (t < lo - (first ? (dir > 0 ? 1 : 7) : 0) || t > hi + (last ? (dir > 0 ? 7 : 1) : 0)) continue;
        const la = Math.abs(((-(a.x - x0) * dz + (a.z - z0) * dx) / l) * dir - off); if (la < bd) { bd = la; sig = a.id; }
      }
      s += l;
    }
    const r = { len: L - ta - tb, sig }; memo.set(key, r); return r;
  };
  const out = new Map<string, Chain>(), done = new Set<number>(), edges = new Set<number>(); for (const a of A) for (const i of G.edgesIn(a.x, a.z, 24)) edges.add(i);
  const walk = (i: number, dir: 1 | -1, k: number, ids: number[], dt: number[], t: number, depth: number) => {
    for (const u of G.turns(i, dir)) {
      if (u.edge === i || Math.abs(u.angle) > 150) continue; const e = G.edge(u.edge); if (!ok(e)) continue; const f = G.edge(i), n = dir > 0 ? f.lanesF : f.lanesB, m = u.dir > 0 ? e.lanesF : e.lanesB, tl = u.angle < -35 ? m - 1 - Math.min(n - 1 - k, m - 1) : Math.min(k, m - 1), to = lane(u.edge, u.dir, tl);
      const gap = (Math.min(G.trim(i, dir > 0 ? 'b' : 'a'), f.length * 0.42) + Math.min(G.trim(u.edge, u.dir > 0 ? 'a' : 'b'), e.length * 0.42)) / 6, tt = t + gap;
      if (to.len >= 22 || depth > 5) { if (ids.length > 1) { const key = ids.join(), c = out.get(key); if (!c) out.set(key, { ids, dt }); else c.dt = c.dt.map((v, q) => Math.max(v, dt[q])); } }
      else walk(u.edge, u.dir, tl, to.sig >= 0 && to.sig !== ids[ids.length - 1] ? [...ids, to.sig] : ids, to.sig >= 0 && to.sig !== ids[ids.length - 1] ? [...dt, tt] : dt, tt + to.len / 6, depth + 1);
    }
  };
  for (const i of edges) { const e = G.edge(i); if (done.has(i) || !ok(e)) continue; done.add(i); for (const d of [1, -1] as const) { const n = d > 0 ? e.lanesF : e.lanesB; for (let k = 0; k < n; k++) { const g = lane(i, d, k); if (g.len >= 22 && g.sig >= 0) walk(i, d, k, [g.sig], [0], 0, 0); } } }
  return [...out.values()];
}

/** a tram that goes by light `o` and swings across the path of light `a` cannot share its phase: pairs [o, a] */
export function tramPairs(lines: ArrayLike<number>[], A: SignalApproach[]): [number, number][] {
  const grid = new Map<number, SignalApproach[]>(); for (const a of A) { const k = Math.floor(a.x / 32) * 65536 + Math.floor(a.z / 32), l = grid.get(k); if (l) l.push(a); else grid.set(k, [a]); }
  const out = new Map<number, [number, number]>();
  for (const p of lines) { let own = -1, since = 1e9;
    for (let q = 0; q + 3 < p.length; q += 2) { const x0 = p[q], z0 = p[q + 1], ex = p[q + 2] - x0, ez = p[q + 3] - z0, l = Math.hypot(ex, ez); if (l < 1e-3) continue; const tx = ex / l, tz = ez / l;
      for (let s = 0; s < l; s += 2) { const x = x0 + tx * s, z = z0 + tz * s; since += 2; const cx = Math.floor(x / 32), cz = Math.floor(z / 32);
        for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const a of grid.get((cx + i) * 65536 + cz + k) ?? []) { const wx = a.x - x, wz = a.z - z, al = wx * tx + wz * tz; if (al >= 0 && al < 2 && Math.abs(-wx * tz + wz * tx) < 10 && Math.sin(a.heading * D2R) * tx - Math.cos(a.heading * D2R) * tz > 0.866) { own = a.id; since = 0; } }
        if (since > 60) continue;
        for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const a of grid.get((cx + i) * 65536 + cz + k) ?? []) { if (a.id === own) continue; const vx = Math.sin(a.heading * D2R), vz = -Math.cos(a.heading * D2R), wx = x - a.x, wz = z - a.z, f = wx * vx + wz * vz; if (f > 0 && f < 28 && Math.abs(wx * vz - wz * vx) < 1.5 && Math.abs(vx * tx + vz * tz) < 0.7) out.set(own * 4096 + a.id, [own, a.id]); }
      } } }
  return [...out.values()];
}

/** one controller per crossing */
export function plan(A: SignalApproach[], offsets: number[], crossing: ArrayLike<number>[], tram: ArrayLike<number>[], ways: Chain[]): { controllers: Controller[]; timing: Timing[]; /** chains no phase can serve in one go */ split: number } {
  const n = A.length, up = A.map((_, i) => i), find = (i: number): number => (up[i] === i ? i : (up[i] = find(up[i]))), join = (a: number, b: number) => { a = find(a); b = find(b); if (a < b) up[b] = a; else up[a] = b; };
  const first = new Map<number, number>(); A.forEach((a, i) => { const f = first.get(a.junction); if (f === undefined) first.set(a.junction, i); else join(i, f); });
  const foe: Set<number>[] = A.map(() => new Set<number>()); for (const L of [crossing, tram]) for (const c of L) { foe[c[0]].add(c[1]); foe[c[1]].add(c[0]); join(c[0], c[1]); }
  for (const w of ways) for (const i of w.ids) join(i, w.ids[0]);
  const groups = new Map<number, number[]>(); for (let i = 0; i < n; i++) { const r = find(i), g = groups.get(r); if (g) g.push(i); else groups.set(r, [i]); }
  const waysOf = new Map<number, Chain[]>(); let split = 0;
  for (const w of ways) { const r = find(w.ids[0]), l = waysOf.get(r) ?? []; waysOf.set(r, l); // a way that crosses itself has to stop inside
    let ids: number[] = [], dt: number[] = []; w.ids.forEach((i, q) => { if (ids.some((k) => foe[k].has(i))) { split++; l.push({ ids, dt }); ids = []; dt = []; } ids.push(i); dt.push(w.dt[q]); }); l.push({ ids, dt }); }
  const controllers: Controller[] = [], timing: Timing[] = new Array(n);
  for (const [r, ids] of groups) {
    // what needs to be open together
    let need = [...(waysOf.get(r) ?? []).map((w) => [...new Set(w.ids)]), ...ids.map((i) => [i])]; need.sort((a, b) => b.length - a.length); const sets: number[][] = []; for (const s of need) if (!sets.some((t) => s.every((i) => t.includes(i)))) sets.push(s); need = sets;
    const clash = (a: number[], b: number[]) => a.some((i) => b.some((k) => foe[i].has(k))), nb = need.map((a, i) => need.flatMap((b, k) => (k !== i && clash(a, b) ? [k] : [])));
    // fewest phases: colour the most contested first
    const col = need.map(() => -1); let P = 0; for (let it = 0; it < need.length; it++) { let b = -1, bs = -1; need.forEach((_, i) => { if (col[i] >= 0) return; const s = new Set(nb[i].map((k) => col[k]).filter((c) => c >= 0)).size * 1000 + nb[i].length; if (s > bs) { bs = s; b = i; } }); let c = 0; while (nb[b].some((k) => col[k] === c)) c++; col[b] = c; P = Math.max(P, c + 1); }
    const on: Set<number>[] = Array.from({ length: P }, () => new Set<number>()); need.forEach((s, i) => { for (const k of s) on[col[i]].add(k); });
    // a phase for people on foot where nobody crosses, or where every way leads on past the same light
    if (P === 1 || ids.some((i) => on.every((p) => p.has(i)))) on.push(new Set());
    // whoever is in nobody's way may go in further phases, as long as one is left in which people can cross in front of him
    if (P > 1) for (const s of need) for (const p of on) { if (s.every((i) => p.has(i)) || clash(s, [...p])) continue; if (s.some((i) => !p.has(i) && on.filter((q) => !q.has(i)).length < 2)) continue; for (const i of s) p.add(i); }
    // time: every way through several lights must find them open one after the other for GREEN + 3 seconds (the slowest car, and what traffic needs to trust the second light)
    const Q = on.length, G = on.map((p) => (p.size ? GREEN : GREEN - 2)), gap = AMBER + CLEAR; if (Q * (GREEN + gap) > CYCLE_MAX) G.fill(Math.max(12, Math.floor(CYCLE_MAX / Q) - gap));
    const room = () => CYCLE_MAX - Q * gap - G.reduce((a, b) => a + b, 0);
    for (const w of waysOf.get(r) ?? []) { const lag = Math.max(...w.dt) - w.dt[0]; let bp = -1, bw = 1e9; on.forEach((p, q) => { if (!w.ids.every((i) => p.has(i))) return; let have = G[q]; for (let z = 1; z < Q; z++) { const nx = (q + z) % Q; if (!w.ids.slice(1).every((i) => on[nx].has(i))) break; have += gap + G[nx]; } const lack = Math.max(GREEN + 3 - G[q], GREEN + 3 + lag - have); if (lack < bw) { bw = lack; bp = q; } }); if (bp >= 0 && bw > 0) G[bp] += Math.min(Math.ceil(bw), Math.max(0, room())); }
    const want = Math.min(CYCLE_MAX, CYCLE_MIN + 6 * (Q - 2) + (r % 5) * 2); let spare = want - Q * gap - G.reduce((a, b) => a + b, 0); // the rest goes to the phases with traffic in them
    for (let q = 0; spare > 0; q = (q + 1) % Q) if (on[q].size) { G[q]++; spare--; }
    const cycle = Q * gap + G.reduce((a, b) => a + b, 0), offset = (offsets[A[ids[0]].junction] ?? 0) % cycle, at = G.map((_, q) => q * gap + G.slice(0, q).reduce((a, b) => a + b, 0)), c = controllers.length;
    controllers.push({ ids, cycle, offset, phases: on.map((p, q) => ({ on: [...p].sort((a, b) => a - b), green: G[q] })) });
    for (const i of ids) { const runs: number[] = []; for (let q = 0; q < Q; q++) { if (!on[q].has(i) || on[(q + Q - 1) % Q].has(i)) continue; let len = G[q]; for (let z = 1; z < Q && on[(q + z) % Q].has(i); z++) len += gap + G[(q + z) % Q]; runs.push(at[q], len); } timing[i] = { c, cycle, offset, runs: Float32Array.from(runs) }; }
  }
  return { controllers, timing, split };
}
