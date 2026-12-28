// Elevated ribbons: bridges, viaducts and the ramps that lead up to them.
import * as THREE from 'three';
import type { GameContext, StaticShape, SurfacePatch } from '@/core/api';
import { fetchJson } from '@/core/net';
import { ChunkStreamer, type ChunkHandle } from '@/core/streamer';
import { offsetPolyline } from './graph';
import { addFlat, Buf, MEAN_KERB, MEAN_STONE } from './mesh';
import { MATS } from './format';
import { toGeometry, type RoadLayer } from './layer';
import type { RoadsApi } from './api';

interface Deck { id: number; kind: 'car' | 'foot' | 'rail' | 'steps'; cls: string; bridge: boolean; layer: number; width: number; lanes: number; oneway: boolean; mat: string; name: string | null; pts: number[]; ys: (number | null)[]; /** OSM says embankment: solid earth ramp */ bank?: boolean; /** track laid flush in a street deck */ emb?: boolean; box?: number[]; half?: number }
const CELL = 512, DET = 128;
/** textured decks up to NEAR m, sleepers and iron railings up to FINE m, one flat mesh beyond */
const NEAR = 320, FINE = 170;
interface Lod { full: THREE.Object3D[]; flat: THREE.Object3D[]; box: number[]; fine: { o: THREE.Object3D[]; x: number; z: number }[] }

export class Decks {
  private streamer: ChunkStreamer | null = null; private cells = new Map<string, Deck[]>(); private all: Deck[] = [];
  private ctx: GameContext; private layer: RoadLayer;
  constructor(ctx: GameContext, layer: RoadLayer) { this.ctx = ctx; this.layer = layer; }
  async load() {
    const j = await fetchJson<{ decks: Deck[] }>('data/roads/decks.json'); if (!j) return;
    for (const d of j.decks) {
      d.half = d.width / 2 + (d.kind === 'car' && d.bridge ? (d.cls === 'service' ? 0.3 : 1.6) : d.kind === 'rail' ? 0.9 : 0.1);
      let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (let i = 0; i < d.pts.length; i += 2) { a = Math.min(a, d.pts[i]); c = Math.max(c, d.pts[i]); b = Math.min(b, d.pts[i + 1]); e = Math.max(e, d.pts[i + 1]); } d.box = [a - 15, b - 15, c + 15, e + 15];
      const k = Math.floor(d.pts[0] / CELL) + '_' + Math.floor(d.pts[1] / CELL); (this.cells.get(k) ?? this.cells.set(k, []).get(k)!).push(d); this.all.push(d);
    }
    this.streamer = new ChunkStreamer(this.layer.feed.ctx, { name: 'roads-decks', chunkSize: CELL, lods: [3500], maxConcurrent: 1, load: (x, z, _l, s) => this.build(x, z, s) });
  }
  private lods = new Set<Lod>(); private lx = 1e9; private lz = 1e9;
  update() {
    this.streamer?.update(); const f = this.ctx.focus; if (Math.hypot(f.x - this.lx, f.z - this.lz) < 6) return; this.lx = f.x; this.lz = f.z;
    for (const l of this.lods) this.pick(l);
  }
  private pick(l: Lod) {
    const f = this.ctx.focus, b = l.box, near = Math.hypot(Math.max(b[0] - f.x, 0, f.x - b[2]), Math.max(b[1] - f.z, 0, f.z - b[3])) < NEAR;
    for (const o of l.full) o.visible = near; for (const o of l.flat) o.visible = !near;
    for (const c of l.fine) { const on = Math.hypot(Math.max(c.x - f.x, 0, f.x - c.x - DET), Math.max(c.z - f.z, 0, f.z - c.z - DET)) < FINE; for (const o of c.o) o.visible = on; }
  }
  reset() { this.streamer?.reset(); }

  /** built deck by deck and sent to the GPU mesh by mesh, within the frame budget */
  private async build(cx: number, cz: number, signal: AbortSignal): Promise<ChunkHandle | null> {
    const list = this.cells.get(cx + '_' + cz); if (!list) return null;
    const ctx = this.ctx, T = ctx.terrain, lm = ctx.use<any>('landmarks'), roads = ctx.use<RoadsApi>('roads'); const X0 = cx * CELL, Z0 = cz * CELL;
    const top = new Map<string, Buf>(), stone = new Buf(), steel = new Buf(), kerb = new Buf(), lines = new Buf(); const patches: SurfacePatch[] = [], statics: StaticShape[] = [];
    const fine = new Map<string, { stone: Buf; steel: Buf }>(); const ft = (x: number, z: number) => { const k = Math.floor(x / DET) + '_' + Math.floor(z / DET); return fine.get(k) ?? fine.set(k, { stone: new Buf(), steel: new Buf() }).get(k)!; };
    const tb = (m: string) => top.get(m) ?? top.set(m, new Buf()).get(m)!;
    const feed = this.layer.feed, XC = X0 + CELL / 2, ZC = Z0 + CELL / 2;
    for (const d of list) if (!(await feed.step(XC, ZC, () => {
      if (lm?.suppressed?.has('w' + d.id) || lm?.cleared?.('roads', d.pts[0], d.pts[1])) return;
      const n = d.pts.length / 2, H = d.half!, P = d.pts; const ys = d.ys.map((y, i) => (y ?? T.heightAt(P[i * 2], P[i * 2 + 1])) + 0.055);
      if (d.emb) { // flush grooved rails, the street deck carries them
        for (const s of [-1, 1]) { const a = offsetPolyline(P, s * 0.762 - 0.035), b = offsetPolyline(P, s * 0.762 + 0.035); let p = -1; for (let i = 0; i < n; i++) { const q = steel.v(a[i * 2] - X0, ys[i] + 0.012, a[i * 2 + 1] - Z0, 0, 1, 0, 0, 0, 0.3, 0.3, 0.31); steel.v(b[i * 2] - X0, ys[i] + 0.012, b[i * 2 + 1] - Z0, 0, 1, 0, 0, 0, 0.3, 0.3, 0.31); if (i) steel.i.push(p, q, q + 1, p, q + 1, p + 1); p = q; } }
        return;
      }
      const R = offsetPolyline(P, H), L = offsetPolyline(P, -H); const D = [0]; for (let i = 1; i < n; i++) D.push(D[i - 1] + Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]));
      const thick = d.kind === 'car' ? 0.85 : d.kind === 'rail' ? 1.3 : 0.38;
      const gR = ys.map((_, i) => T.heightAt(R[i * 2], R[i * 2 + 1])), gL = ys.map((_, i) => T.heightAt(L[i * 2], L[i * 2 + 1]));
      const strip = (b: Buf, A: number[], ya: number[], B: number[], yb: number[], nx: (i: number) => number[], u0: number, u1: number, rep: number, s0 = 1, s1 = s0, keep?: (i: number) => boolean, tint = [1, 1, 1]) => {
        let p = -1; for (let i = 0; i < n; i++) { const N = nx(i), v = D[i] / rep; const q = b.v(A[i * 2] - X0, ya[i], A[i * 2 + 1] - Z0, N[0], N[1], N[2], u0 / rep, v, s0 * tint[0], s0 * tint[1], s0 * tint[2]); b.v(B[i * 2] - X0, yb[i], B[i * 2 + 1] - Z0, N[0], N[1], N[2], u1 / rep, v, s1 * tint[0], s1 * tint[1], s1 * tint[2]); if (i && (!keep || keep(i - 1))) b.i.push(p, q, q + 1, p, q + 1, p + 1); p = q; }
      };
      const out = (i: number, s: number) => { const dx = R[i * 2] - L[i * 2], dz = R[i * 2 + 1] - L[i * 2 + 1], l = Math.hypot(dx, dz) || 1; return [(dx / l) * s, 0, (dz / l) * s]; };
      const up = () => [0, 1, 0], add = (a: number[], k: number) => a.map((v) => v + k);
      const rep = d.mat === 'asphalt' ? 4 : d.mat === 'asphalt_patched' ? 8 : 2.6;
      // surface (carriageway + raised footways on road bridges)
      const cw = d.kind === 'car' ? d.width / 2 : H, cR = offsetPolyline(P, cw), cL = offsetPolyline(P, -cw);
      strip(tb(d.mat), cL, ys, cR, ys, up, -cw, cw, rep);
      if (H > cw + 0.05) for (const s of [1, -1]) { const e = s > 0 ? cR : cL, o = s > 0 ? R : L, hi = add(ys, 0.15); if (s > 0) { strip(tb('asphalt_patched'), e, hi, o, hi, up, 0, H - cw, 8); strip(kerb, cR, hi, cR, add(ys, -0.02), (i) => out(i, -1), 0.2, 0, 2); } else { strip(tb('asphalt_patched'), o, hi, e, hi, up, 0, H - cw, 8); strip(kerb, cL, add(ys, -0.02), cL, hi, (i) => out(i, 1), 0, 0.2, 2); } }
      const bridge = d.bridge;
      // a slab on piers wherever it stands clear of the ground; solid only where the ramp lands, or where OSM maps an embankment
      const clear = ys.map((y, i) => bridge || (!d.bank && d.kind !== 'rail' && y - Math.max(gR[i], gL[i], T.heightAt(P[i * 2], P[i * 2 + 1])) > 2.2));
      const open = (i: number) => clear[i] && clear[i + 1], shut = (i: number) => !open(i);
      const runs: { a: number; b: number; open: boolean }[] = []; for (let i = 0; i + 1 < n; i++) { const o = open(i), l = runs[runs.length - 1]; if (l && l.open === o) l.b = i + 1; else runs.push({ a: i, b: i + 1, open: o }); }
      // sides: fascia for bridges, retaining wall to the ground for ramps
      const slab = add(ys, -thick), loR = ys.map((y, i) => Math.min(y - 0.02, gR[i] - 0.4)), loL = ys.map((y, i) => Math.min(y - 0.02, gL[i] - 0.4)), edge = add(ys, H > cw + 0.05 ? 0.15 : 0);
      for (const [lr, ll, k] of [[slab, slab, open], [loR, loL, shut]] as const) {
        if (d.kind === 'rail' && k === shut) continue; strip(stone, R, edge, R, lr, (i) => out(i, 1), 0, 1, 6, 1.0, 0.72, k); strip(stone, L, ll, L, edge, (i) => out(i, -1), 1, 0, 6, 0.72, 1.0, k); }
      if (d.kind === 'rail') { // railway embankment: grassy earth slopes
        for (const s of [1, -1]) { const E = s > 0 ? R : L, F: number[] = [], fy: number[] = []; for (let i = 0; i < n; i++) { const N = out(i, s), h = Math.max(0.3, ys[i] - (s > 0 ? gR : gL)[i]); const x = E[i * 2] + N[0] * h * 1.35, z = E[i * 2 + 1] + N[2] * h * 1.35; F.push(x, z); fy.push(Math.min(ys[i] - 0.1, T.heightAt(x, z) - 0.15)); } strip(tb('grass'), E, ys, F, fy, (i) => { const N = out(i, s * 0.6); return [N[0], 0.8, N[2]]; }, 0, 6, 4, 1, 0.9, shut, [1, 0.74, 0.9]); }
      }
      // abutments: close the ends of the solid runs
      for (const r of runs) if (!r.open) for (const [i, s] of [[r.a, -1], [r.b, 1]] as const) { if (ys[i] - Math.min(gR[i], gL[i]) < 0.5) continue; const j = s < 0 ? i + 1 : i - 1, tx = P[i * 2] - P[j * 2], tz = P[i * 2 + 1] - P[j * 2 + 1], l = Math.hypot(tx, tz) || 1; const q = stone.v(L[i * 2] - X0, loL[i], L[i * 2 + 1] - Z0, tx / l, 0, tz / l, 0, 0, 0.7); stone.v(R[i * 2] - X0, loR[i], R[i * 2 + 1] - Z0, tx / l, 0, tz / l, H / 3, 0, 0.7); stone.v(R[i * 2] - X0, ys[i] - 0.03, R[i * 2 + 1] - Z0, tx / l, 0, tz / l, H / 3, 1, 0.9); stone.v(L[i * 2] - X0, ys[i] - 0.03, L[i * 2 + 1] - Z0, tx / l, 0, tz / l, 0, 1, 0.9); stone.i.push(q, q + 1, q + 2, q, q + 2, q + 3); }
      strip(stone, R, slab, L, slab, () => [0, -1, 0], 0, 2 * H, 6, 0.55, 0.55, open);
      // parapets where nothing joins from the side
      const others = this.all.filter((o) => o !== d && !o.emb && o.box![0] < d.box![2] && o.box![2] > d.box![0] && o.box![1] < d.box![3] && o.box![3] > d.box![1] && Math.abs(o.layer - d.layer) < 2);
      // how another deck lies at a point: 2 = the point is well on it, 1 = on its very edge, 0 = clear of it
      const lies = (x: number, z: number, y: number, grow: number, id: number) => { let best = 0; for (const o of others) for (let i = 0; i + 3 < o.pts.length; i += 2) { const ax = o.pts[i], az = o.pts[i + 1], dx = o.pts[i + 2] - ax, dz = o.pts[i + 3] - az, l2 = dx * dx + dz * dz || 1, u = ((x - ax) * dx + (z - az) * dz) / l2, t = Math.max(0, Math.min(1, u)), q = Math.hypot(ax + dx * t - x, az + dz * t - z) - o.half! - grow; if (q > 0.3 || (i === 0 && u * u * l2 > 0.6 && u < 0) || (i + 4 === o.pts.length && u > 1 && (u - 1) ** 2 * l2 > 0.6)) continue; const y0 = o.ys[i / 2] ?? T.heightAt(ax, az), y1 = o.ys[i / 2 + 1] ?? T.heightAt(o.pts[i + 2], o.pts[i + 3]); if (Math.abs(y0 + (y1 - y0) * t + 0.055 - y) > 1) continue; if (q < -0.3) return 2; if (u >= 0 && u <= 1 && o.id < id && o.kind !== 'rail') best = 1; } return best; };
      for (const s of [1, -1]) {
        const E = s > 0 ? R : L, I = offsetPolyline(P, s * (H - 0.18)); const ph = d.kind === 'car' && d.cls !== 'service' ? 0.95 : 1.05, solid = d.kind === 'car';
        if (d.kind === 'rail' && !bridge) continue;
        // metre by metre: rail it where one step sideways is a fall and no other deck carries on; where two decks share an edge one of them rails it
        const runs2: { p: [number, number][]; }[] = []; let cur: [number, number][] | null = null; const at = (a: number[], i: number, t: number, k: number) => a[i * 2 + k] + (a[i * 2 + 2 + k] - a[i * 2 + k]) * t, yt = (i: number, t: number) => ys[i] + (ys[i + 1] - ys[i]) * t;
        for (let i = 0; i + 1 < n; i++) {
          const ex = E[i * 2 + 2] - E[i * 2], ez = E[i * 2 + 3] - E[i * 2 + 1], l = Math.hypot(ex, ez); if (l < 0.02) continue; const nx = (-ez / l) * s, nz = (ex / l) * s, k = Math.max(1, Math.ceil(l));
          for (let j = 0; j < k; j++) { const t = (j + 0.5) / k, x = at(E, i, t, 0), z = at(E, i, t, 1), y = yt(i, t); const low = Math.min(T.heightAt(x, z), T.heightAt(x + nx * 0.45, z + nz * 0.45), T.heightAt(x + nx * 0.9, z + nz * 0.9));
            const on = (bridge || y - low > 1.15) && !lies(x, z, y, 0, d.id) && lies(x + nx * 0.5, z + nz * 0.5, y, 0.3, -1) < 2 && lies(x + nx * 0.9, z + nz * 0.9, y, 0.3, -1) < 2;
            if (on) { cur ??= [[i, j / k]]; if (j + 1 === k) cur.push([i + 1, 0]); else cur.push([i, (j + 1) / k]); } else if (cur) { runs2.push({ p: cur }); cur = null; } } }
        if (cur) runs2.push({ p: cur });
        // a gap or a rail shorter than a step is noise
        for (let r = 1; r < runs2.length; ) { const a = runs2[r - 1].p, b = runs2[r].p, A = a[a.length - 1], B = b[0]; if (A[0] === B[0] && (B[1] - A[1]) * (D[A[0] + 1] - D[A[0]]) < 1.1) { a.push(...b); runs2.splice(r, 1); } else r++; }
        for (const { p } of runs2) {
          const q = p.filter((v, i) => i === 0 || i === p.length - 1 || v[1] === 0).map(([i, t]) => (i + 1 < n ? [i, t] : [n - 2, 1])); const c = (a: number[]) => q.flatMap(([i, t]) => [at(a, i, t, 0), at(a, i, t, 1)]), e = c(E), w = c(I), h = q.map(([i, t]) => yt(i, t)), m = q.length; let len = 0; const S = [0]; for (let i = 1; i < m; i++) S.push((len += Math.hypot(e[i * 2] - e[i * 2 - 2], e[i * 2 + 1] - e[i * 2 - 1]))); if (len < 0.7) continue;
          const N = (i: number, k: number) => { const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1), dx = e[b * 2] - e[a * 2], dz = e[b * 2 + 1] - e[a * 2 + 1], l = Math.hypot(dx, dz) || 1; return [(-dz / l) * s * k, 0, (dx / l) * s * k]; };
          if (solid) {
            const face = (A: number[], ya: number, B: number[], yb: number, nr: (i: number) => number[], u1: number, s0: number, s1: number) => { let o = -1; for (let i = 0; i < m; i++) { const g = nr(i), v = S[i] / 6, b = stone.v(A[i * 2] - X0, h[i] + ya, A[i * 2 + 1] - Z0, g[0], g[1], g[2], 0, v, s0, s0, s0); stone.v(B[i * 2] - X0, h[i] + yb, B[i * 2 + 1] - Z0, g[0], g[1], g[2], u1, v, s1, s1, s1); if (i) stone.i.push(o, b, b + 1, o, b + 1, o + 1); o = b; } };
            face(w, ph, e, ph, up, 0.03, 1.12, 1.12); face(w, 0.1, w, ph, (i) => N(i, -1), 1 / 6, 0.85, 1.05); face(e, ph, e, bridge ? 0.1 : -0.05, (i) => N(i, 1), 1 / 6, 1.05, 0.95);
          } else for (let i = 0; i + 1 < m; i++) { // iron railing
            const ax = e[i * 2], az = e[i * 2 + 1], bx = e[i * 2 + 2], bz = e[i * 2 + 3], l = Math.hypot(bx - ax, bz - az); if (l < 0.05) continue; const iron = ft((ax + bx) / 2, (az + bz) / 2).steel;
            for (const k of [0.55, ph]) box(iron, ax - X0, h[i] + k, az - Z0, bx - X0, h[i + 1] + k, bz - Z0, k === ph ? 0.035 : 0.02);
            const k = Math.max(1, Math.round(l / 0.9)); for (let j = 0; j < k; j++) { const t = j / k, x = ax + (bx - ax) * t - X0, z = az + (bz - az) * t - Z0, y = h[i] + (h[i + 1] - h[i]) * t; box(iron, x, y, z, x + 0.001, y + ph, z, 0.022); }
          }
          // end piers close every run
          for (const [i, g] of [[0, 1], [m - 1, -1]]) { const j = i ? m - 2 : 0, dx = e[j * 2 + 2] - e[j * 2], dz = e[j * 2 + 3] - e[j * 2 + 1], l = Math.hypot(dx, dz) || 1, r = solid ? 0.2 : 0.09, M = N(i, -1), x = e[i * 2] + M[0] * r + (dx / l) * g * r - X0, z = e[i * 2 + 1] + M[2] * r + (dz / l) * g * r - Z0; post(stone, x, h[i] - 0.1, h[i] + ph + (solid ? 0.18 : 0.12), z, r, dx / l, dz / l); }
          for (let i = 0; i + 1 < m; i++) statics.push({ kind: 'segment', ax: e[i * 2], az: e[i * 2 + 1], bx: e[i * 2 + 2], bz: e[i * 2 + 3], thickness: 0.25, y0: Math.min(h[i], h[i + 1]) - 0.2, y1: Math.max(h[i], h[i + 1]) + ph, tag: 'parapet' });
        }
      }
      // piers
      for (const run of runs) if (run.open && D[run.b] - D[run.a] > 12) {
        const span = d.kind === 'foot' ? 15 : 22, s0 = D[run.a], len = D[run.b] - s0, k = Math.max(1, Math.round(len / span)), ends = !bridge;
        for (let j = ends ? 0 : 1; j < k; j++) for (const shift of [0, 3, -3, 6, -6, 9, -9]) {
          const s = s0 + (len * (ends ? j + 0.5 : j)) / k + shift; if (s < s0 + 1 || s > s0 + len - 1) continue; let i = 0; while (i + 2 < n && D[i + 1] < s) i++; const t = (s - D[i]) / (D[i + 1] - D[i] || 1), x = P[i * 2] + (P[i * 2 + 2] - P[i * 2]) * t, z = P[i * 2 + 1] + (P[i * 2 + 3] - P[i * 2 + 1]) * t, y = ys[i] + (ys[i + 1] - ys[i]) * t - thick, g = T.heightAt(x, z); if (y - g < 1.2) break;
          if (roads && blocked(roads, x, z, d.layer, H)) continue;
          const tx = (P[i * 2 + 2] - P[i * 2]) / (D[i + 1] - D[i] || 1), tz = (P[i * 2 + 3] - P[i * 2 + 1]) / (D[i + 1] - D[i] || 1); const cols = H > 5 ? 3 : H > 2.4 ? 2 : 1, r = d.kind === 'foot' ? 0.28 : 0.5;
          for (let c = 0; c < cols; c++) { const o = cols === 1 ? 0 : -H * 0.7 + (1.4 * H * c) / (cols - 1), px = x - tz * o, pz = z + tx * o; column(stone, px - X0, g - 0.8, y - 0.55, pz - Z0, r); statics.push({ kind: 'circle', x: px, z: pz, r, y0: g - 1, y1: y, tag: 'pier' }); }
          box(stone, x - tz * -H * 0.92 - X0, y - 0.3, z + tx * -H * 0.92 - Z0, x - tz * H * 0.92 - X0, y - 0.3, z + tx * H * 0.92 - Z0, 0.45, 0.32); break;
        }
      }
      // lane lines
      if (d.kind === 'car' && d.lanes >= 2 && d.cls !== 'service') {
        const line = (off: number, s0: number, s1: number) => { const at = (s: number) => { let i = 0; while (i + 2 < n && D[i + 1] < s) i++; const t = (s - D[i]) / (D[i + 1] - D[i] || 1), dx = (P[i * 2 + 2] - P[i * 2]) / (D[i + 1] - D[i] || 1), dz = (P[i * 2 + 3] - P[i * 2 + 1]) / (D[i + 1] - D[i] || 1); return [P[i * 2] + (P[i * 2 + 2] - P[i * 2]) * t - dz * off - X0, ys[i] + (ys[i + 1] - ys[i]) * t + 0.015, P[i * 2 + 1] + (P[i * 2 + 3] - P[i * 2 + 1]) * t + dx * off - Z0, dx, dz]; }; const a = at(s0), b = at(s1), w = 0.06; const q = lines.v(a[0] + a[4] * w, a[1], a[2] - a[3] * w, 0, 1, 0, 0, 0, 0.62); lines.v(a[0] - a[4] * w, a[1], a[2] + a[3] * w, 0, 1, 0, 0, 0, 0.62); lines.v(b[0] - b[4] * w, b[1], b[2] + b[3] * w, 0, 1, 0, 0, 0, 0.62); lines.v(b[0] + b[4] * w, b[1], b[2] - b[3] * w, 0, 1, 0, 0, 0, 0.62); lines.i.push(q, q + 3, q + 2, q, q + 2, q + 1); };
        for (let l = 1; l < d.lanes; l++) { const off = -d.width / 2 + (d.width * l) / d.lanes, mid = !d.oneway && l * 2 === d.lanes; for (let s = 1; s + 3 < D[n - 1]; s += mid ? 3 : 9) line(off, s, s + 3); }
      }
      if (d.kind === 'rail') { // sleepers, as on the ground tracks
        const wood = d.cls === 'tram', step = wood ? 0.65 : 0.58, c = wood ? [0.42, 0.33, 0.26] : [0.86, 0.85, 0.82]; let i = 0;
        for (let q = step / 2; q < D[n - 1]; q += step) { while (i + 2 < n && D[i + 1] < q) i++; const l = D[i + 1] - D[i] || 1, t = (q - D[i]) / l, tx = (P[i * 2 + 2] - P[i * 2]) / l, tz = (P[i * 2 + 3] - P[i * 2 + 1]) / l, x = P[i * 2] + tx * l * t - X0, z = P[i * 2 + 1] + tz * l * t - Z0, y = ys[i] + (ys[i + 1] - ys[i]) * t;
          const stone = ft(x + X0, z + Z0).stone;
          const at = (a: number, w: number, h: number, nx: number, ny: number, nz: number) => stone.v(x + tx * a - tz * w, y + h, z + tz * a + tx * w, nx, ny, nz, w / 6, a / 6, c[0], c[1], c[2]);
          const A = at(-0.12, -1.3, 0.07, 0, 1, 0), B = at(-0.12, 1.3, 0.07, 0, 1, 0), C = at(0.12, 1.3, 0.07, 0, 1, 0), E = at(0.12, -1.3, 0.07, 0, 1, 0); stone.quad(A, B, C, E);
          for (const k of [-1, 1]) { const a = at(k * 0.12, -1.3, 0.07, tx * k, 0, tz * k), b = at(k * 0.12, 1.3, 0.07, tx * k, 0, tz * k), e = at(k * 0.12, 1.3, -0.05, tx * k, 0, tz * k), f = at(k * 0.12, -1.3, -0.05, tx * k, 0, tz * k); stone.quad(a, b, e, f); } }
      }
      if (d.kind === 'rail') for (const s of [-1, 1]) { const o = offsetPolyline(P, s * 0.8); for (let i = 0; i + 1 < n; i++) box(steel, o[i * 2] - X0, ys[i] + 0.09, o[i * 2 + 1] - Z0, o[i * 2 + 2] - X0, ys[i + 1] + 0.09, o[i * 2 + 3] - Z0, 0.036, 0.09); }
      const hAt = along(P, ys, D, H > cw + 0.05 ? cw : 1e9);
      for (const r of runs) { const ring = R.slice(r.a * 2, r.b * 2 + 2); for (let i = r.b * 2; i >= r.a * 2; i -= 2) ring.push(L[i], L[i + 1]);
      patches.push({ ring, thickness: r.open ? thick : 30, tag: bridge ? 'bridge' : 'ramp', heightAt: hAt }); }
    }, signal))) return null;
    const g = new THREE.Group(), geos: THREE.BufferGeometry[] = [];
    const lod: Lod = { full: [], flat: [], fine: [], box: [1e9, 1e9, -1e9, -1e9] }; for (const d of list) { lod.box = [Math.min(lod.box[0], d.box![0]), Math.min(lod.box[1], d.box![1]), Math.max(lod.box[2], d.box![2]), Math.max(lod.box[3], d.box![3])]; }
    // the flat stand-in: everything but rails, railings, sleepers and paint
    const flat = new Buf(), mean = this.layer.mean, cook: [Buf, number][] = [...[...top].map(([m, b]) => [b, Math.max(0, (MATS as readonly string[]).indexOf(m))] as [Buf, number]), [stone, MEAN_STONE], [kerb, MEAN_KERB]];
    for (const [b, k] of cook) if (!(await feed.step(XC, ZC, () => addFlat(flat, b, mean, k), signal))) return null;
    g.position.set(X0, 0, Z0); g.matrixAutoUpdate = false; g.updateMatrix(); g.updateMatrixWorld(true); g.name = `roads-decks:${cx}_${cz}`; const key = 'roads-decks:' + cx + '_' + cz; ctx.scene.add(g); const jobs: Promise<unknown>[] = [];
    const push = (b: Buf, m: THREE.Material, cast = false, to = lod.full) => { if (!b.i.length) return; jobs.push(feed.mesh(XC, ZC, b.count * 26 + b.i.length * 2, b.i.length / 3, () => { const q = b.done()!; orient(q); const geo = toGeometry(q); geos.push(geo); const o = new THREE.Mesh(geo, m); o.receiveShadow = true; o.castShadow = cast; o.matrixAutoUpdate = false; o.visible = false; g.add(o); o.updateMatrixWorld(true); to.push(o); return o; }, signal)); };
    for (const [m, b] of top) push(b, this.layer.mat(m)); push(stone, this.layer.stoneMat, true); push(kerb, this.layer.kerbMat); push(steel, this.layer.steelMat); push(lines, this.layer.paintMat); push(flat, this.layer.liteMat, false, lod.flat);
    for (const [k, b] of fine) { const i = k.indexOf('_'), c = { o: [] as THREE.Object3D[], x: +k.slice(0, i) * DET, z: +k.slice(i + 1) * DET }; push(b.stone, this.layer.stoneMat, false, c.o); push(b.steel, this.layer.steelMat, false, c.o); lod.fine.push(c); }
    const drop = () => { g.removeFromParent(); for (const q of geos) q.dispose(); };
    try { await Promise.all(jobs); if (geos.length) await feed.step(XC, ZC, () => { if (signal.aborted) return; ctx.collision.addSurfaces(key, patches); ctx.collision.addStatic(key, statics); }, signal); } catch (e) { drop(); ctx.collision.removeGroup(key); throw e; }
    if (signal.aborted || !geos.length) { drop(); ctx.collision.removeGroup(key); return null; }
    this.lods.add(lod); this.pick(lod);
    return { object: g, dispose: () => { this.lods.delete(lod); for (const q of geos) q.dispose(); ctx.collision.removeGroup(key); } };
  }
}
/** make every triangle face the way its vertex normals point */
function orient(q: { pos: Float32Array; nor: ArrayLike<number>; idx: Uint32Array | Uint16Array }) {
  const P = q.pos, N = q.nor, I = q.idx;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    if ((uy * vz - uz * vy) * (N[a] + N[b] + N[c]) + (uz * vx - ux * vz) * (N[a + 1] + N[b + 1] + N[c + 1]) + (ux * vy - uy * vx) * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
  }
}
/** a pier here would stand on a street or a track below */
function blocked(r: RoadsApi, x: number, z: number, layer: number, H: number) {
  for (const i of r.graph.edgesIn(x, z, 14)) { const e = r.graph.edge(i); if (e.layer >= layer && e.bridge) continue; for (let k = 0; k + 3 < e.pts.length; k += 2) { const ax = e.pts[k], az = e.pts[k + 1], dx = e.pts[k + 2] - ax, dz = e.pts[k + 3] - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); if (Math.hypot(ax + dx * t - x, az + dz * t - z) < e.width / 2 + Math.min(H, 3) + 0.4) return true; } }
  for (const e of r.tracks.edges) { if (e.bridge) continue; const p = e.pts; if (Math.abs(p[0] - x) > e.length + 10 || Math.abs(p[1] - z) > e.length + 10) continue; for (let k = 0; k + 3 < p.length; k += 2) { const ax = p[k], az = p[k + 1], dx = p[k + 2] - ax, dz = p[k + 3] - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 2.4) return true; } }
  return false;
}
function along(P: number[], ys: number[], D: number[], cw: number) {
  return (x: number, z: number) => { let b = 1e18, y = ys[0]; for (let i = 0; i + 1 < ys.length; i++) { const ax = P[i * 2], az = P[i * 2 + 1], dx = P[i * 2 + 2] - ax, dz = P[i * 2 + 3] - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2; if (d < b) { b = d; y = ys[i] + (ys[i + 1] - ys[i]) * t + (d > cw * cw ? 0.15 : 0); } } return y; };
}
/** square stone post with a flat cap, turned along (ux, uz) */
function post(b: Buf, x: number, y0: number, y1: number, z: number, r: number, ux: number, uz: number) {
  const c = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([p, q]) => [x + ux * p - uz * q, z + uz * p + ux * q]);
  for (let i = 0; i < 4; i++) { const A = c[i], B = c[(i + 1) % 4], nx = (A[0] + B[0]) / 2 - x, nz = (A[1] + B[1]) / 2 - z, u = r / 3, h = (y1 - y0) / 6; b.quad(b.v(A[0], y0, A[1], nx / r, 0, nz / r, 0, 0, 0.8), b.v(B[0], y0, B[1], nx / r, 0, nz / r, u, 0, 0.8), b.v(B[0], y1, B[1], nx / r, 0, nz / r, u, h, 1.05), b.v(A[0], y1, A[1], nx / r, 0, nz / r, 0, h, 1.05)); }
  const q = c.map((p, i) => b.v(p[0], y1, p[1], 0, 1, 0, (i === 1 || i === 2 ? r : 0) / 3, (i > 1 ? r : 0) / 3, 1.12)); b.quad(q[0], q[1], q[2], q[3]);
}
/** square bar from a to b */
function box(b: Buf, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, rv = r, s = b.c.length ? 1 : 1) {
  let dx = bx - ax, dz = bz - az; const l = Math.hypot(dx, dz); if (l < 0.01) { // vertical
    const q = b.count; for (const [x, z, nx, nz] of [[-r, -r, 0, -1], [r, -r, 0, -1], [r, -r, 1, 0], [r, r, 1, 0], [r, r, 0, 1], [-r, r, 0, 1], [-r, r, -1, 0], [-r, -r, -1, 0]]) { b.v(ax + x, ay, az + z, nx, 0, nz, 0, 0, 0.16, 0.2, 0.18); b.v(ax + x, by, az + z, nx, 0, nz, 0, 0, 0.16, 0.2, 0.18); } for (let i = 0; i < 4; i++) { const k = q + i * 4; b.i.push(k, k + 1, k + 3, k, k + 3, k + 2); } return; }
  dx /= l; dz /= l; const nx = -dz, nz = dx, dark = r < 0.05 && rv === r; const c: [number, number, number] = dark ? [0.16, 0.2, 0.18] : r < 0.05 ? [0.3, 0.3, 0.31] : [s, s, s];
  const cor = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; const nor = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  for (let f = 0; f < 4; f++) { const A = cor[f], B = cor[(f + 1) % 4], N = nor[f]; const q = b.count; for (const [X, Y, Z, u] of [[ax, ay, az, 0], [bx, by, bz, l / 6]] as const) for (const C of [A, B]) b.v(X + nx * C[0] * r, Y + C[1] * rv, Z + nz * C[0] * r, nx * N[0], N[1], nz * N[0], u, (C[0] + C[1]) * 0.05, c[0], c[1], c[2]); b.i.push(q, q + 1, q + 3, q, q + 3, q + 2); }
}
function column(b: Buf, x: number, y0: number, y1: number, z: number, r: number) { const n = 10, q = b.count; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); b.v(x + c * r, y0, z + s * r, c, 0, s, (i / n) * 0.5, y0 / 6, 0.75); b.v(x + c * r, y1, z + s * r, c, 0, s, (i / n) * 0.5, y1 / 6, 1); if (i) { const k = q + i * 2; b.i.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); } } }
