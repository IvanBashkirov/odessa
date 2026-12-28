// Finds the enclosed yards. Per 512 m block a 0.5 m raster: 1 building · 2 street. A free cell belongs to a yard when most
// directions around it end at a house wall before they reach a street; connected cells form one yard.
import { hgrid, kindAt, segs, type House } from './world.ts';
import { ringArea } from '../../../src/shared/geom.ts';

export const C = 0.5; const B = 512, M = 72, N = (B + 2 * M) / C;
export interface Cells { x0: number; z0: number; w: number; h: number; d: Uint8Array }
export interface Yard { id: string; kind: string; area: number; ring: number[]; cells: Cells; bb: [number, number, number, number]; cx: number; cz: number }
const OLD = new Set(['historic_center', 'moldavanka', 'old_suburb']), TALL = new Set(['stalinist']);
const DIR = Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)]);

export const inYard = (y: { cells: Cells }, x: number, z: number) => { const c = Math.floor((x - y.cells.x0) / C), r = Math.floor((z - y.cells.z0) / C); return c >= 0 && r >= 0 && c < y.cells.w && r < y.cells.h && y.cells.d[r * y.cells.w + c] > 0; };

function fill(d: Uint8Array, x0: number, z0: number, rings: number[][], v: number) {
  let mn = Infinity, mx = -Infinity; const o = rings[0]; for (let i = 1; i < o.length; i += 2) { mn = Math.min(mn, o[i]); mx = Math.max(mx, o[i]); }
  for (let r = Math.max(0, Math.floor((mn - z0) / C)); r <= Math.min(N - 1, Math.floor((mx - z0) / C)); r++) { const z = z0 + (r + 0.5) * C, xs: number[] = []; for (const g of rings) for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) if ((g[i + 1] > z) !== (g[j + 1] > z)) xs.push(((g[j] - g[i]) * (z - g[i + 1])) / (g[j + 1] - g[i + 1]) + g[i]); xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) { const a = Math.max(0, Math.round((xs[k] - x0) / C)), b = Math.min(N - 1, Math.round((xs[k + 1] - x0) / C) - 1); for (let c = a; c <= b; c++) d[r * N + c] = v; } }
}
/** families whose walls make a yard; kiosks, sheds and garages only stand in it */
const WALLF = new Set(['historic', 'moldavanka', 'stalinka', 'khrushchyovka', 'brick_block', 'public_soviet', 'office', 'industrial', 'warehouse', 'modern_tower', 'private_house', 'church', 'panel9', 'retail_box', 'sanatorium', 'ruin']);

export function detect(bx: number, bz: number): Yard[] {
  const x0 = bx * B - M, z0 = bz * B - M, near = hgrid.near(x0, z0, x0 + N * C, z0 + N * C) as House[]; if (!near.some((h) => WALLF.has(h.fam) && (OLD.has(kindAt(h.b.cx, h.b.cz)) || TALL.has(kindAt(h.b.cx, h.b.cz))))) return [];
  const d = new Uint8Array(N * N); // 1 house, 2 street, 3 small outbuilding
  for (const s of segs.near(x0, z0, x0 + N * C, z0 + N * C)) { if (s.svc) continue; const l = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1e-6, nx = (-(s.bz - s.az) / l) * s.hw, nz = ((s.bx - s.ax) / l) * s.hw; fill(d, x0, z0, [[s.ax + nx, s.az + nz, s.bx + nx, s.bz + nz, s.bx - nx, s.bz - nz, s.ax - nx, s.az - nz]], 2); }
  for (const h of near) if (!(h.b.yMin !== null && h.b.rec.m! > 25)) fill(d, x0, z0, [h.b.outer, ...h.b.holes], WALLF.has(h.fam) && (h.b.area > 30 || h.b.H > 3) ? 1 : 3);
  const kc = new Map<number, string>(), kAt = (x: number, z: number) => { const k = Math.floor(x / 16) * 4099 + Math.floor(z / 16); let v = kc.get(k); if (v === undefined) kc.set(k, (v = kindAt(x, z))); return v; };
  const ok = new Uint8Array(N * N);
  for (let r = 0; r < N; r += 2) for (let c = 0; c < N; c += 2) { if (d[r * N + c]) continue; const x = x0 + c * C, z = z0 + r * C, k = kAt(x, z), old = OLD.has(k); if (!old && !TALL.has(k)) continue; const reach = (old ? 27 : 44) / C; let hit = 0, run = 0, worst = 0;
    for (let a = 0; a < 16; a++) { let h = 0; for (let t = 2; t < reach; t += 2) { const cc = Math.floor(c + DIR[a][0] * t), rr = Math.floor(r + DIR[a][1] * t); if (cc < 0 || rr < 0 || cc >= N || rr >= N) break; const v = d[rr * N + cc]; if (v === 2) break; if (v === 1) { h = 1; break; } } hit += h; run = h ? 0 : run + 1; worst = Math.max(worst, run); }
    if (hit >= (old ? 13 : 12) && worst <= 3) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (!d[(r + b) * N + c + a]) ok[(r + b) * N + c + a] = 1; }
  // opening by ≈ 1.2 m: light wells and slots between houses go
  const er = new Uint8Array(N * N), R = 2; for (let r = R; r < N - R; r++) for (let c = R; c < N - R; c++) { if (!ok[r * N + c]) continue; let g = 1; for (let b = -R; b <= R && g; b++) for (let a = -R; a <= R; a++) if (a * a + b * b <= R * R + 1 && !ok[(r + b) * N + c + a]) { g = 0; break; } er[r * N + c] = g; }
  const lab = new Int32Array(N * N), out: Yard[] = []; let nl = 0; const st: number[] = [];
  for (let i = 0; i < N * N; i++) { if (!er[i] || lab[i]) continue; nl++; const cells: number[] = []; st.push(i); lab[i] = nl; while (st.length) { const q = st.pop()!; cells.push(q); const c = q % N; for (const n of [c > 0 ? q - 1 : -1, c < N - 1 ? q + 1 : -1, q - N, q + N]) if (n >= 0 && n < N * N && er[n] && !lab[n]) { lab[n] = nl; st.push(n); } }
    if (cells.length < 40) continue; let c0 = N, c1 = 0, r0 = N, r1 = 0, sx = 0, sz = 0; for (const q of cells) { const c = q % N, r = (q / N) | 0; if (c < c0) c0 = c; if (c > c1) c1 = c; if (r < r0) r0 = r; if (r > r1) r1 = r; sx += c; sz += r; }
    const mx = x0 + (sx / cells.length) * C, mz = z0 + (sz / cells.length) * C; if (Math.floor(mx / B) !== bx || Math.floor(mz / B) !== bz) continue;
    const pad = 4; c0 -= pad; r0 -= pad; c1 += pad; r1 += pad; const w = c1 - c0 + 1, hh = r1 - r0 + 1, m = new Uint8Array(w * hh);
    for (const q of cells) { const c = (q % N) - c0, r = ((q / N) | 0) - r0; for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) if (a * a + b * b <= R * R + 1 && c + a >= 0 && r + b >= 0 && c + a < w && r + b < hh) { const g = (r + b + r0) * N + c + a + c0; if (g >= 0 && g < N * N && !d[g]) m[(r + b) * w + c + a] = 1; } }
    let area = 0; for (const v of m) area += v; area *= C * C; if (area < 38) continue;
    const cs: Cells = { x0: x0 + c0 * C, z0: z0 + r0 * C, w, h: hh, d: m }; const ring = outline(cs); if (ring.length < 8) continue;
    // anchor: the most open cell near the middle
    const df = dist(cs); let best = -1, bi = 0; for (let k = 0; k < df.length; k++) { const x = cs.x0 + ((k % w) + 0.5) * C, z = cs.z0 + (((k / w) | 0) + 0.5) * C, s = Math.min(df[k], 6) - Math.hypot(x - mx, z - mz) * 0.06; if (m[k] && s > best) { best = s; bi = k; } }
    const cx = cs.x0 + ((bi % w) + 0.5) * C, cz = cs.z0 + (((bi / w) | 0) + 0.5) * C, k = kindAt(cx, cz); const kind = TALL.has(k) ? 'stalin' : k === 'moldavanka' || k === 'old_suburb' ? 'moldavanka' : area < 210 ? 'well' : 'old';
    out.push({ id: '', kind, area, ring, cells: cs, bb: [cs.x0, cs.z0, cs.x0 + w * C, cs.z0 + hh * C], cx, cz }); }
  out.sort((a, b) => a.cz - b.cz || a.cx - b.cx); out.forEach((y, i) => (y.id = `y${bx}_${bz}_${i}`)); return out;
}
/** distance (m) of every yard cell to the edge of the yard */
export function dist(c: Cells): Float32Array { const { w, h, d } = c, o = new Float32Array(w * h).fill(1e6); for (let i = 0; i < w * h; i++) if (!d[i]) o[i] = 0; const S = Math.SQRT2;
  for (let r = 0; r < h; r++) for (let q = 0; q < w; q++) { const i = r * w + q; if (q) o[i] = Math.min(o[i], o[i - 1] + 1); if (r) { o[i] = Math.min(o[i], o[i - w] + 1); if (q) o[i] = Math.min(o[i], o[i - w - 1] + S); if (q < w - 1) o[i] = Math.min(o[i], o[i - w + 1] + S); } }
  for (let r = h - 1; r >= 0; r--) for (let q = w - 1; q >= 0; q--) { const i = r * w + q; if (q < w - 1) o[i] = Math.min(o[i], o[i + 1] + 1); if (r < h - 1) { o[i] = Math.min(o[i], o[i + w] + 1); if (q) o[i] = Math.min(o[i], o[i + w - 1] + S); if (q < w - 1) o[i] = Math.min(o[i], o[i + w + 1] + S); } }
  for (let i = 0; i < o.length; i++) o[i] *= C; return o; }
/** outer outline of the cell mask, simplified */
function outline(c: Cells): number[] { const { w, h, d } = c, at = (x: number, z: number) => x >= 0 && z >= 0 && x < w && z < h && d[z * w + x] > 0; const next = new Map<number, number[]>(), K = (x: number, z: number) => z * (w + 1) + x; const e = (x0: number, z0: number, x1: number, z1: number) => { const k = K(x0, z0), l = next.get(k); if (l) l.push(K(x1, z1)); else next.set(k, [K(x1, z1)]); };
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) { if (!at(x, z)) continue; if (!at(x, z - 1)) e(x, z, x + 1, z); if (!at(x + 1, z)) e(x + 1, z, x + 1, z + 1); if (!at(x, z + 1)) e(x + 1, z + 1, x, z + 1); if (!at(x - 1, z)) e(x, z + 1, x, z); }
  let best: number[] = [], ba = 0; while (next.size) { const s = next.keys().next().value!; const o: number[] = []; let k = s; for (;;) { const l = next.get(k); if (!l) break; const n = l.pop()!; if (!l.length) next.delete(k); o.push(c.x0 + (k % (w + 1)) * C, c.z0 + Math.floor(k / (w + 1)) * C); k = n; if (k === s) break; } const a = Math.abs(ringArea(o)); if (a > ba) { ba = a; best = o; } }
  return simplify(best, 0.55); }
function simplify(r: number[], tol: number): number[] { const n = r.length / 2; if (n < 8) return r; let a = 0, b = 0, m = 0; for (let i = 1; i < n; i++) { const q = Math.hypot(r[i * 2] - r[0], r[i * 2 + 1] - r[1]); if (q > m) { m = q; b = i; } } const keep = new Uint8Array(n); keep[a] = keep[b] = 1; const go = (s: number, e: number) => { let mm = 0, mi = -1; const x0 = r[s * 2], z0 = r[s * 2 + 1], ee = e % n, dx = r[ee * 2] - x0, dz = r[ee * 2 + 1] - z0, l = Math.hypot(dx, dz) || 1e-6; for (let i = s + 1; i < e; i++) { const q = Math.abs((r[i * 2] - x0) * dz - (r[i * 2 + 1] - z0) * dx) / l; if (q > mm) { mm = q; mi = i; } } if (mm > tol) { keep[mi] = 1; go(s, mi); go(mi, e); } }; go(a, b); go(b, n); const o: number[] = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(+r[i * 2].toFixed(2), +r[i * 2 + 1].toFixed(2)); return o; }
