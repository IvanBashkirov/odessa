// LOD1 (mid) and LOD2 (far) meshes: extruded walls with real roofs; windows, frames, curtains and night lights come from
// the facade shader (materials.ts). One vertex format for both.
//   uv   bays / storeys on window walls, metres on plain surfaces
//   fac  window style, window width, height, sill (fractions of the cell)
//   dim  bay width ×20, storey height ×20, wall seed, texture layer
import type { Bldg } from './bldg';
import { bayX, COL, GND, isEnd, planOf, type Plan, type WallPlan } from './plan';
import { styleOf, storeys, WIN, type Style } from './style';
import { LY, mixc, mul, type Mat, type RGB, type V3, type Frame } from './kit/buf';
import { buildRoof, flatCap } from './kit/roof';
import { massOf, WHOLE } from './mass';
import { decayOf, plasterOf, yardSkin } from './skin';

export class FacBuf {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; fac: number[] = []; dim: number[] = []; idx: number[] = []; chunk: number[] = []; ck = 0; nv = 0;
  v(p: V3, nx: number, ny: number, nz: number, u: number, v: number, c: RGB, ao: number, f: readonly number[], d: readonly number[]) {
    this.pos.push(p[0], p[1], p[2]); this.nor.push(nx * 127, ny * 127, nz * 127, 0); this.uv.push(u, v); this.col.push(c[0] * 255, c[1] * 255, c[2] * 255, ao * 255); this.fac.push(f[0], f[1], f[2], f[3]); this.dim.push(d[0], d[1], d[2], d[3]); this.chunk.push(this.ck); return this.nv++;
  }
  wall(f: Frame, x0: number, x1: number, y0: number, y1: number, z: number, uv: [number, number, number, number], c: RGB, fac: readonly number[], dim: readonly number[], ao0 = 1, ao1 = 1) {
    if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return; const A: V3 = [f.X(x0, z), y0, f.Z(x0, z)], B: V3 = [f.X(x1, z), y0, f.Z(x1, z)];
    const i = this.v(A, f.nx, 0, f.nz, uv[0], uv[1], c, ao0, fac, dim); this.v(B, f.nx, 0, f.nz, uv[2], uv[1], c, ao0, fac, dim); this.v([B[0], y1, B[2]], f.nx, 0, f.nz, uv[2], uv[3], c, ao1, fac, dim); this.v([A[0], y1, A[2]], f.nx, 0, f.nz, uv[0], uv[3], c, ao1, fac, dim);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  plain(f: Frame, x0: number, x1: number, y0: number, y1: number, z: number, m: Mat, yv: number, ao0 = 1, ao1 = 1) { this.wall(f, x0, x1, y0, y1, z, [x0, y0 - yv, x1, y1 - yv], m.c, F0, [20, 20, 0, m.l], ao0, ao1); }
  tri(a: V3, b: V3, c: V3, m: Mat, uv: [number, number, number, number, number, number]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2]; let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz); if (l < 1e-6) return; nx /= l; ny /= l; nz /= l; const d = [20, 20, 0, m.l];
    const i = this.v(a, nx, ny, nz, uv[0], uv[1], m.c, 1, F0, d); this.v(b, nx, ny, nz, uv[2], uv[3], m.c, 1, F0, d); this.v(c, nx, ny, nz, uv[4], uv[5], m.c, 1, F0, d); this.idx.push(i, i + 1, i + 2);
  }
  /** wall-local box, 3 visible sides + optional top */
  box(f: Frame, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: Mat, fac: readonly number[] = F0, dim?: readonly number[], uvf?: [number, number, number, number], top = true) {
    const d = dim ?? [20, 20, 0, m.l]; this.wall(f, x0, x1, y0, y1, z1, uvf ?? [x0, y0, x1, y1], m.c, fac, d);
    const P = (x: number, y: number, z: number): V3 => [f.X(x, z), y, f.Z(x, z)]; const D = [20, 20, 0, m.l];
    const q = (a: V3, b: V3, c: V3, e: V3, nx: number, ny: number, nz: number, ao: number) => { const i = this.v(a, nx, ny, nz, 0, 0, m.c, ao, F0, D); this.v(b, nx, ny, nz, 1, 0, m.c, ao, F0, D); this.v(c, nx, ny, nz, 1, 3, m.c, ao, F0, D); this.v(e, nx, ny, nz, 0, 3, m.c, ao, F0, D); this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
    q(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), -f.rx, 0, -f.rz, 0.9); q(P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), f.rx, 0, f.rz, 0.9);
    if (top) q(P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0), 0, 1, 0, 1);
    q(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), 0, -1, 0, 0.55);
  }
}
const F0 = [0, 0, 0, 0] as const;
const u8 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
export const facOf = (style: number, w: number, h: number, sill: number, bw: number, hs: number) => [style, u8((w / bw) * 255), u8((h / hs) * 255), u8((sill / hs) * 255)];

/** window opening inside a cell for a given wall (metres) — used by the near LOD too so windows never jump */
export function winSize(p: WallPlan, s: Style, hs: number) { return { w: Math.min(s.winW, p.bw - 0.45), h: Math.min(s.winH, hs - 0.5), sill: s.sill }; }

export function buildMid(b: Bldg, out: FacBuf, ox: number, oz: number) {
  const s = styleOf(b); const P = planOf(b, s, ox, oz); /* layer byte: texture + 32 x decay (0..7) */ const L_ = (l: number, d: number) => l + 32 * Math.min(7, Math.round(d * 7)); const wm0: Mat = { l: L_(LY[plasterOf(s.wallTex)], decayOf(b, s, s.wallTex)), c: s.wall }, gm0: Mat = { l: L_(LY[plasterOf(s.groundTex)], decayOf(b, s, s.groundTex)), c: s.wall }; let wm = wm0, gm = gm0; const pm: Mat = { l: LY[s.plinthTex], c: s.plinthC };
  if (b.fam === 'roof') return canopyMid(b, s, out); massOf(b, s, out, 1); if (WHOLE.has(b.fam)) return;
  const raised = b.yMin != null; const yTop = b.top; const yf1 = P.fy(1);
  P.walls.forEach((p, i) => {
    const w = p.w, f = w.f, len = f.len; const sk = yardSkin(b, s, i, w); wm = sk ? { l: L_(sk.l, sk.d!), c: sk.c } : wm0; gm = sk ? wm : gm0;
    const bot = raised ? b.yMin! : Math.min(w.g0, w.g1) - 0.6;
    if (w.nh >= 0) { out.plain(f, 0, len, bot, yTop, 0, wm, P.yF); return; }
    if (!raised && P.yF > bot) out.plain(f, 0, len, bot, P.yF, 0.04, pm, P.yF, 0.72, 0.9);
    const dimW = [u8(p.bw * 20), u8(s.hs * 20), p.seed, wm.l], dimG = [u8(p.bw * 20), u8(s.h0 * 20), p.seed, gm.l];
    const ws = winSize(p, s, s.hs), wg = winSize(p, s, s.h0); const xa = (c: number) => (c === 0 ? 0 : bayX(p, c)), xb = (c: number) => (c === p.n - 1 ? len : bayX(p, c + 1)); const ua = (c: number) => (c === 0 ? -p.m : c), ub = (c: number) => (c === p.n - 1 ? p.n + p.m : c + 1);
    // ground storey
    runs(p.gnd, (k, c0, c1) => {
      const x0 = xa(c0), x1 = xb(c1); let fac: readonly number[] = F0, dim: readonly number[] = dimG; let c = gm.c;
      if (k === GND.WIN) fac = facOf(s.win, wg.w, wg.h, wg.sill, p.bw, s.h0);
      else if (k === GND.SHOP || k === GND.SHOPDOOR) fac = facOf(WIN.shop, p.bw * 0.86, Math.min(2.9, s.h0 * 0.72), 0.25, p.bw, s.h0);
      else if (k === GND.DOOR) fac = facOf(WIN.door, 1.3, 2.4, 0, p.bw, s.h0);
      else if (k === GND.GARAGE) { out.wall(f, x0, x1, P.yF, yf1, 0, [ua(c0), 0, ub(c1), 1], mixc(c, s.door, 0.75), F0, [20, 20, p.seed, LY.metal_painted], 0.8, 1); return; }
      if (fac === F0) out.plain(f, x0, x1, P.yF, yf1, 0, gm, P.yF, 0.88, 1); else out.wall(f, x0, x1, P.yF, yf1, 0, [ua(c0), 0, ub(c1), 1], c, fac, dim, 0.88, 1);
    });
    for (const a of p.arches) out.wall(f, a.x0, a.x1, bot + 0.5, b.base + a.h, 0.06, [0, 0, 1, 1], [0.07, 0.065, 0.06], F0, [20, 20, 0, LY.concrete]);
    for (const q of p.shops) if (q.name) out.wall(f, q.x0 + 0.1, q.x1 - 0.1, P.yF + Math.min(3.1, s.h0 * 0.78), P.yF + Math.min(3.7, s.h0 * 0.93), 0.1, [0, 0, 1, 1], signTint(q.name), F0, [20, 20, 0, LY.metal_painted]);
    // upper storeys
    if (P.L > 1) runs(p.col, (k, c0, c1) => {
      const x0 = xa(c0), x1 = xb(c1); const y1 = P.yAttic; const u0 = ua(c0), u1 = ub(c1);
      if (k === COL.BLANK) out.plain(f, x0, x1, yf1, y1, 0, wm, P.yF);
      else if (k === COL.STAIR) out.wall(f, x0, x1, yf1, y1, 0, [u0, 0.5, u1, P.L - 0.5], wm.c, facOf(WIN.stair, Math.min(1.5, p.bw * 0.6), s.hs * 0.55, s.hs * 0.2, p.bw, s.hs), dimW);
      else {
        out.wall(f, x0, x1, yf1, y1, 0, [u0, 1, u1, P.L], wm.c, facOf(s.win === WIN.shop ? WIN.modern : s.win, ws.w, ws.h, ws.sill, p.bw, s.hs), dimW);
        if (k === COL.LOGGIA || (k === COL.BALC && (b.fam === 'khrushchyovka' || b.fam === 'brick_block' || b.fam === 'sanatorium'))) for (let c = c0; c <= c1; c++) out.box(f, bayX(p, c) + 0.1, bayX(p, c + 1) - 0.1, yf1 - 0.1, y1 - 0.25, 0, k === COL.LOGGIA ? 0.75 : 0.85, { l: LY.panel_gravel, c: mixc(s.wall, s.wall2, 0.4) }, facOf(WIN.glazing, p.bw * 0.96, s.hs * 0.52, s.hs * 0.42, p.bw, s.hs), [u8(p.bw * 20), u8(s.hs * 20), p.seed, LY.panel_gravel], [c, 1, c + 1, P.L]);
        else if (k === COL.BALC) for (let c = c0; c <= c1; c++) for (let l = 1; l < P.L; l++) if (balconyAt(b, p, c, l)) out.box(f, bayX(p, c) + p.bw * 0.14, bayX(p, c + 1) - p.bw * 0.14, P.fy(l) - 0.12, P.fy(l) + 0.02, 0, 0.8, { l: LY.stucco_white, c: s.trim });
      }
    });
    out.plain(f, 0, len, P.yAttic, yTop, 0, wm, P.yF);
    if (['historic', 'stalinka', 'moldavanka'].includes(b.fam) && w.cls !== 'P') { const h = b.fam === 'moldavanka' ? 0.25 : 0.5, d = b.fam === 'moldavanka' ? 0.16 : 0.4; out.box(f, 0, len, yTop - h, yTop, 0, d, { l: LY.stucco_white, c: w.cls === 'S' ? s.trim : mixc(s.wall, s.trim, 0.4) }); }
    void i;
  });
  const cor = b.fam === 'historic' || b.fam === 'stalinka' ? 0.42 : b.roof === 'flat' ? 0 : s.eave;
  buildRoof(b, s, out, cor);
  roofBitsMid(b, s, P, out);
}
/** does storey l of balcony column c really carry a balcony? (historic facades mix) */
export function balconyAt(b: Bldg, p: WallPlan, c: number, l: number): boolean {
  if (b.fam === 'historic') { const h = ((b.seed >> 3) + c * 7 + l * 13 + p.seed) % 10; return l === 1 ? h < 8 : h < 5; }
  if (b.fam === 'stalinka') return l > 0 && (c + l + (b.seed & 1)) % 2 === 0 || l === 1;
  return true;
}
export function signTint(n: string): RGB { const c: RGB[] = [[0.72, 0.2, 0.16], [0.13, 0.32, 0.55], [0.15, 0.42, 0.28], [0.9, 0.88, 0.82], [0.2, 0.2, 0.22], [0.85, 0.62, 0.2], [0.42, 0.2, 0.42]]; let h = 7; for (let i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0; return c[h % c.length]; }
export function runs(a: Uint8Array, fn: (k: number, c0: number, c1: number) => void) { let s = 0; for (let i = 1; i <= a.length; i++) if (i === a.length || a[i] !== a[s]) { fn(a[s], s, i - 1); s = i; } }

function canopyMid(b: Bldg, s: Style, out: FacBuf) { const y = b.top; const m: Mat = { l: LY[s.roofTex], c: s.roof }; for (const w of b.walls) out.plain(w.f, 0, w.f.len, y - 0.3, y, 0, { l: LY.metal_painted, c: s.wall }, 0); buildRoof(b, s, out, 0); flatUnder(b, y - 0.3, m, out); }
function flatUnder(b: Bldg, y: number, m: Mat, out: FacBuf) { flatCap(b, y, m, { tri: (a, c, d, mm, uv) => out.tri(a, d, c, { ...mm, c: mul(mm.c, 0.6) }, [uv[0], uv[1], uv[4], uv[5], uv[2], uv[3]]) }); }
/** lift machine rooms etc. — silhouettes that matter at a distance */
export function machineRooms(b: Bldg, P: Plan): { x: number; z: number; w: number; d: number; h: number; dx: number; dz: number }[] {
  if (!(b.L >= 8 && ['panel9', 'panel16', 'brick_block', 'modern_tower'].includes(b.fam))) return [];
  const out: ReturnType<typeof machineRooms> = []; const p = P.walls.find((q) => q.col.includes(COL.STAIR)); if (!p) return out; const f = p.w.f;
  // depth of the block behind this wall
  let dep = 30; for (const q of b.walls) if (q !== p.w && q.f.nx * f.nx + q.f.nz * f.nz < -0.9) { const mx = q.f.X(q.f.len / 2, 0) - f.X(f.len / 2, 0), mz = q.f.Z(q.f.len / 2, 0) - f.Z(f.len / 2, 0); const d = -(mx * f.nx + mz * f.nz); if (d > 5) dep = Math.min(dep, d); }
  p.col.forEach((k, c) => { if (k !== COL.STAIR) return; const x = bayX(p, c + 0.5); const w = Math.min(5.5, f.len * 0.5), d = Math.min(5.5, dep * 0.5); out.push({ x: f.X(x, -dep / 2), z: f.Z(x, -dep / 2), w, d, h: b.L > 12 ? 4 : 2.9, dx: f.rx, dz: f.rz }); });
  return out;
}
function roofBitsMid(b: Bldg, s: Style, P: Plan, out: FacBuf) {
  for (const r of machineRooms(b, P)) worldBox(out, r, b.top - 0.3, b.top + r.h, { l: LY[s.wallTex], c: s.wall }, { l: LY.roof_bitumen, c: s.roof });
}
function worldBox(out: FacBuf, r: { x: number; z: number; w: number; d: number; dx: number; dz: number }, y0: number, y1: number, m: Mat, t: Mat) {
  const px = -r.dz, pz = r.dx; const c = (a: number, e: number): [number, number] => [r.x + r.dx * a * r.w / 2 + px * e * r.d / 2, r.z + r.dz * a * r.w / 2 + pz * e * r.d / 2]; const q = [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)];
  let ar = 0; q.forEach((a, i) => { const e = q[(i + 1) % 4]; ar += a[0] * e[1] - e[0] * a[1]; }); if (ar < 0) q.reverse();
  q.forEach((a, i) => { const e = q[(i + 1) % 4]; const A: V3 = [a[0], y0, a[1]], B: V3 = [e[0], y0, e[1]], C: V3 = [e[0], y1, e[1]], D: V3 = [a[0], y1, a[1]]; out.tri(B, A, D, m, [0, 0, 3, 0, 3, 3]); out.tri(B, D, C, m, [0, 0, 3, 3, 0, 3]); });
  const T = q.map((a) => [a[0], y1, a[1]] as V3); out.tri(T[0], T[2], T[1], t, [0, 0, 1, 1, 1, 0]); out.tri(T[0], T[3], T[2], t, [0, 0, 0, 1, 1, 1]);
}

// ───────────────────────────────────────────────────────────── far
export function buildFar(b: Bldg, out: FacBuf, clsHidden: (e: number) => boolean) {
  const s = styleOf(b); const L = storeys(b); const y0 = b.yMin ?? b.base; const yF = y0 + s.plinth; const top = b.top; const hsA = (s.h0 + (L - 1) * s.hs) / L;
  const bot = b.yMin ?? b.gMin - 0.8; const lay = LY[s.wallTex];
  if (b.fam === 'roof') { for (const w of b.walls) out.plain(w.f, 0, w.f.len, top - 0.4, top, 0, { l: LY.metal_painted, c: s.wall }, 0); buildRoof(b, s, out, 0); return; }
  massOf(b, s, out, 2); if (WHOLE.has(b.fam)) return;
  b.walls.forEach((w, i) => {
    if (w.ring === 0 && w.cls === 'P' && clsHidden(w.e)) return; const len = w.f.len; if (len < 0.2) return;
    const blank = s.win === 0 || len < 1.8 || w.cls === 'P' || (isEnd(b, i) && ['khrushchyovka', 'panel9', 'panel16'].includes(b.fam)) || b.fam === 'retail_box' && w.cls !== 'S';
    if (blank) { out.plain(w.f, 0, len, bot, top, 0, { l: lay, c: s.wall }, yF); return; }
    const n = Math.max(1, Math.round((len - 0.3 * s.bay) / s.bay)), bw = len / (n + 0.3); const tall = b.L >= 5 && ['khrushchyovka', 'panel9', 'panel16', 'brick_block', 'modern_tower'].includes(b.fam);
    out.wall(w.f, 0, len, bot, top, 0, [-0.15, (bot - yF) / hsA, n + 0.15, (top - yF) / hsA], tall ? mixc(s.wall, s.wall2, 0.12) : s.wall, facOf(s.win, Math.min(s.winW, bw - 0.45), s.winH, s.sill, bw, hsA), [u8(bw * 20), u8(hsA * 20), (b.seed + i * 37) & 255, lay]);
  });
  buildRoof(b, s, out, 0);
}
