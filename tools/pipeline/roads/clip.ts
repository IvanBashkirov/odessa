// clipper2-js occasionally never terminates on valid input. We load a copy whose loops count iterations and throw
// past a budget, and retry the operation on a slightly different integer grid.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pc from 'polygon-clipping';
import type * as C2 from 'clipper2-js';
import type { Paths64 } from 'clipper2-js';

const src = path.resolve('node_modules/clipper2-js/fesm2020/clipper2-js.mjs');
const dst = path.resolve('data/work/roads/clipper-guarded.mjs');
function instrument(code: string) {
  let out = 'const __B={n:0,max:4e7};export const __budget=__B;function __g(){if(++__B.n>__B.max)throw new Error("clipper budget");return true}\n', i = 0;
  const re = /while \(/g;
  for (let m = re.exec(code); m; m = re.exec(code)) {
    let d = 1, j = m.index + m[0].length; while (d) { const c = code[j++]; if (c === '(') d++; else if (c === ')') d--; }
    const cond = code.slice(m.index + m[0].length, j - 1);
    out += code.slice(i, m.index) + `while (__g() && (${cond}))`; i = j; re.lastIndex = j;
  }
  return out + code.slice(i);
}
fs.mkdirSync(path.dirname(dst), { recursive: true });
fs.writeFileSync(dst + '.' + process.pid, instrument(fs.readFileSync(src, 'utf8'))); fs.renameSync(dst + '.' + process.pid, dst);
const mod = (await import(pathToFileURL(dst).href)) as typeof C2 & { __budget: { n: number; max: number } };
export const { Clipper, Path64, Paths64: Paths, Point64, FillRule } = mod;

export const stats = { retries: 0, failures: 0, wrong: 0, unresolved: 0, worst: 0, second: 0, secondFail: 0 };
const clone = (a: Paths64, k: number, f: number): Paths64 => { const o = new Paths(); for (const p of a) { const q = new Path64(); let lx = NaN, ly = NaN; for (const v of p) { const x = Math.round((v.x + f) / k) * k, y = Math.round((v.y + f * 0.7) / k) * k; if (x === lx && y === ly) continue; q.push(new Point64(x, y)); lx = x; ly = y; } if (q.length > 2) o.push(q); } return o; };
/** clipper2-js shares point objects between inputs and outputs and edits them in place: always hand it copies */
const copy = (a: Paths64) => clone(a, 1, 0);
/** iterations a sane operation needs: grows with input size */
const budget = (a: Paths64, b?: Paths64) => { let n = 0; for (const p of a) n += p.length; if (b) for (const p of b) n += p.length; return 2e5 + n * 6000; };
// clipper2-js also returns wrong regions now and then (a lost hole = a city block paved over), silently. Every result is
// checked on scanlines against the winding numbers of its inputs.
export type Op = 'union' | 'diff' | 'inter';
const LINES = 96, SC = 0.37;
/** metres of scanline (summed) on which the result disagrees with the exact answer, ignoring slivers under 0.6 m */
function mismatch(kind: Op, a: Paths64, b: Paths64, r: Paths64): number {
  let y0 = Infinity, y1 = -Infinity; for (const p of a) for (const v of p) { if (v.y < y0) y0 = v.y; if (v.y > y1) y1 = v.y; }
  if (!(y1 > y0)) return 0; const st = (y1 - y0) / LINES;
  const L: number[][] = Array.from({ length: LINES }, () => []);
  const add = (P: Paths64, src: number) => { for (const p of P) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const A = p[j], B = p[i]; if (A.y === B.y) continue; const lo = Math.min(A.y, B.y), hi = Math.max(A.y, B.y);
    for (let k = Math.max(0, Math.ceil((lo - y0) / st - 0.5)); k < LINES; k++) { const y = Math.floor(y0 + (k + 0.5) * st) + SC; if (y > hi) break; if (y < lo) continue; L[k].push(A.x + ((B.x - A.x) * (y - A.y)) / (B.y - A.y), src, B.y > A.y ? 1 : -1); }
  } };
  add(a, 0); add(b, 1); add(r, 2); let bad = 0;
  for (const l of L) {
    const n = l.length / 3; if (!n) continue; const o = Array.from({ length: n }, (_, i) => i).sort((p, q) => l[p * 3] - l[q * 3]); const w = [0, 0, 0]; let px = 0, open = false, s = 0;
    for (const i of o) { const x = l[i * 3]; if (open) { s += x - px; } w[l[i * 3 + 1]] += l[i * 3 + 2]; const A = w[0] !== 0, B = w[1] !== 0, want = kind === 'inter' ? A && B : kind === 'diff' ? A && !B : A || B; const now = want !== (w[2] !== 0); if (open && !now) { if (s > 600) bad += s / 1000; s = 0; } open = now; px = x; }
  }
  return bad;
}
/** second engine for the few operations clipper2-js gets wrong on every grid */
function second(kind: Op, a: Paths64, b: Paths64): Paths64 {
  const area = (p: any) => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j].x * p[i].y - p[i].x * p[j].y; return s / 2; };
  const pip = (x: number, y: number, r: [number, number][]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  const polys = (P: Paths64) => {
    const out: { r: [number, number][]; a: number; h: [number, number][][] }[] = [], neg: { r: [number, number][]; a: number }[] = [];
    for (const p of P) { if (p.length < 3) continue; const A = area(p), r = Array.from(p as any, (v: any) => [v.x, v.y] as [number, number]); if (A > 0) out.push({ r, a: A, h: [] }); else if (A < 0) neg.push({ r, a: -A }); }
    for (const h of neg) { let best: any = null, bs = 0.6; for (const o of out) { if (o.a <= h.a) continue; let c = 0; h.r.forEach((v, i) => { const w = h.r[(i + 1) % h.r.length]; if (pip((v[0] + w[0]) / 2, (v[1] + w[1]) / 2 + 0.01, o.r)) c++; }); const f = c / h.r.length; if (f > bs || (f === bs && best && o.a < best.a)) { bs = f; best = o; } } if (best) best.h.push(h.r); }
    return out.map((o) => [o.r, ...o.h]);
  };
  const uni = (l: any[]): any => { while (l.length > 1) { const n: any[] = []; for (let i = 0; i < l.length; i += 8) n.push(pc.union(l[i], ...l.slice(i + 1, i + 8))); l = n; } return l[0] ?? []; };
  const A = uni(polys(a).map((p) => [p])), B = uni(polys(b).map((p) => [p]));
  const R = kind === 'union' ? (b.length ? pc.union(A, B) : A) : !A.length ? [] : kind === 'diff' ? (B.length ? pc.difference(A, B) : A) : B.length ? pc.intersection(A, B) : [];
  const o = new Paths();
  for (const poly of R) poly.forEach((ring: [number, number][], i: number) => { const q = new Path64(); let lx = NaN, ly = NaN; for (const [x, y] of ring.slice(0, -1)) { const X = Math.round(x), Y = Math.round(y); if (X !== lx || Y !== ly) q.push(new Point64(X, Y)); lx = X; ly = Y; } if (q.length < 3) return; if (area(q) > 0 !== (i === 0)) q.reverse(); o.push(q); });
  return o;
}
export function safe(kind: Op, op: (a: Paths64, b: Paths64) => Paths64, a: Paths64, b: Paths64): Paths64 {
  let best: Paths64 | null = null, bm = Infinity;
  for (let t = 0; t < 5; t++) {
    try {
      mod.__budget.n = 0; mod.__budget.max = budget(a, b); const g = [1, 2, 3, 5, 7, 10, 20, 13, 31][t];
      const r = copy(op(clone(a, g, t), clone(b, g, t))); const m = mismatch(kind, a, b, r);
      if (m < bm) { bm = m; best = r; } if (m < 1) break; stats.wrong++;
    } catch { stats.retries++; }
  }
  if (bm >= 1) { try { const r = second(kind, a, b), m = mismatch(kind, a, b, r); stats.second++; if (m < bm) { bm = m; best = r; } } catch { stats.secondFail++; } }
  if (!best) { stats.failures++; return a; }
  if (bm >= 4) { stats.unresolved++; stats.worst = Math.max(stats.worst, bm); }
  return best;
}
