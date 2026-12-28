// Walkable networks. The street network is roads.walk; markets and promenades get a MiniNet made of poly-lines.
// EdgeField = what is in the way along an edge: per metre, which lanes are free and how high the ground is.
import type { GameContext, StaticShape } from '@/core/api';
import type { WalkEdge } from '@/systems/roads/api';
import { along, polyLen, type Pt } from './geo';
import type { Bake, Range } from './bake';
import { distSeg, inRing } from './util';

export interface Net { edge(i: number): WalkEdge; edgesAt(n: number): ArrayLike<number>; readonly street: boolean }
export { along, polyLen, type Pt };

export class MiniNet implements Net {
  readonly street = false; readonly edges: WalkEdge[] = []; private at = new Map<number, number[]>(); private nodes: number[] = [];
  /** lines that cross or end within `snap` metres of one another are joined */
  constructor(lines: { width: number; pts: ArrayLike<number> }[], snap = 3.2) {
    const L = lines.map((l) => ({ w: l.width, p: l.pts, len: polyLen(l.pts), cuts: [0, polyLen(l.pts)] as number[] })), q: Pt = { x: 0, z: 0, tx: 1, tz: 0 };
    const near = (p: ArrayLike<number>, x: number, z: number) => { let best = Infinity, s = 0, acc = 0; for (let i = 2; i < p.length; i += 2) { const ax = p[i - 2], az = p[i - 1], dx = p[i] - ax, dz = p[i + 1] - az, l = Math.hypot(dx, dz) || 1e-6, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) { best = d; s = acc + t * l; } acc += l; } return { d: best, s }; };
    for (let a = 0; a < L.length; a++) for (let b = 0; b < L.length; b++) if (a !== b) {
      for (const s of [0, L[a].len]) { along(L[a].p, s, q); const m = near(L[b].p, q.x, q.z); if (m.d < snap) L[b].cuts.push(m.s); }
      if (a < b) for (let s = 0; s <= L[a].len; s += 1) { along(L[a].p, s, q); const m = near(L[b].p, q.x, q.z); if (m.d < 0.55) { L[a].cuts.push(s); L[b].cuts.push(m.s); } }
    }
    for (const l of L) {
      const c = l.cuts.sort((x, y) => x - y).filter((v, i, r) => i === 0 || v - r[i - 1] > 1.5 || i === r.length - 1);
      for (let i = 1; i < c.length; i++) {
        const pts: number[] = [], n = Math.max(1, Math.ceil((c[i] - c[i - 1]) / 6)); for (let k = 0; k <= n; k++) { along(l.p, c[i - 1] + ((c[i] - c[i - 1]) * k) / n, q); pts.push(q.x, q.z); }
        const id = this.edges.length, a = this.node(pts[0], pts[1], snap), b = this.node(pts[pts.length - 2], pts[pts.length - 1], snap); if (a === b) continue;
        this.edges.push({ id, a, b, kind: 'plaza', width: l.w, length: polyLen(pts), pts: Float32Array.from(pts), ys: null, road: -1, junction: -1 });
        this.link(a, id); this.link(b, id);
      }
    }
  }
  private node(x: number, z: number, snap: number) { for (let i = 0; i < this.nodes.length; i += 2) if (Math.hypot(this.nodes[i] - x, this.nodes[i + 1] - z) < snap) return i / 2; this.nodes.push(x, z); return this.nodes.length / 2 - 1; }
  private link(n: number, e: number) { const l = this.at.get(n); if (l) l.push(e); else this.at.set(n, [e]); }
  edge(i: number) { return this.edges[i]; }
  edgesAt(n: number) { return this.at.get(n) ?? []; }
}

const GAP = 0.64;
export interface EdgeField { /** metres between lanes */ gap: number; L: number; /** offset of the middle lane from the edge */ c: number; n: number; mask: Uint32Array; y: Float32Array; /** a wall across the whole width */ blocked: boolean; time: number; solid: number }
export const laneOff = (f: EdgeField, k: number) => f.c + (k - (f.L - 1) / 2) * f.gap;
export const laneOf = (f: EdgeField, off: number) => Math.max(0, Math.min(f.L - 1, Math.round((off - f.c) / f.gap + (f.L - 1) / 2)));

const shapes: StaticShape[] = [], q: Pt = { x: 0, z: 0, tx: 1, tz: 0 };
/** measure an edge against the collision world */
const R0: Range = { lo: 0, hi: 0, road: false, shut: false };
export function measure(ctx: GameContext, e: WalkEdge, time: number, bake: Bake | null): EdgeField {
  const sp = bake?.span(e) ?? null, W = sp ? sp[1] - sp[0] : Math.max(0, e.width - 0.75), mid = sp ? (sp[0] + sp[1]) / 2 : 0, gap = Math.max(GAP, W / 23), L = Math.max(1, Math.min(24, 1 + Math.floor(W / gap + 0.001))), n = Math.max(1, Math.ceil(e.length)) + 1, mask = new Uint32Array(n), y = new Float32Array(n), full = (1 << L) - 1, half = ((L - 1) / 2) * gap;
  const c = ctx.collision; let blocked = false, solid = 0, py = NaN;
  for (let i = 0; i < n; i++) {
    const s = Math.min(e.length, i); along(e.pts, s, q);
    // stay on the level we came from: bridges have their own heights, everything else starts from the terrain
    const deck = e.ys ? interp(e, s) : NaN, ref = !Number.isNaN(deck) ? deck + 0.7 : Number.isNaN(py) ? ctx.terrain.heightAt(q.x, q.z) + 1.2 : Math.max(py + 0.9, ctx.terrain.heightAt(q.x, q.z) + 0.3);
    const g = c.groundAt(q.x, q.z, ref, 0.4); y[i] = g; py = g;
    shapes.length = 0; c.query(q.x - q.tz * mid, q.z + q.tx * mid, half + 0.45, (o) => { if ('kind' in o && o.y1 > g + 0.5 && o.y0 < g + 1.7) shapes.push(o as StaticShape); });
    let m = full; solid += shapes.length; const rg = sp ? bake!.at(e, s, R0) : null;
    for (let k = 0; k < L; k++) {
      const o = mid + (k - (L - 1) / 2) * gap; if (rg && (rg.shut || o < rg.lo - gap * 0.6 || o > rg.hi + gap * 0.6)) { m &= ~(1 << k); continue; } if (!shapes.length) continue; const x = q.x - q.tz * o, z = q.z + q.tx * o, R = 0.27;
      for (const h of shapes) {
        let hit = false;
        if (h.kind === 'circle') hit = Math.hypot(x - h.x, z - h.z) < h.r + R;
        else if (h.kind === 'segment') hit = distSeg(x, z, h.ax, h.az, h.bx, h.bz) < h.thickness / 2 + R;
        else { const r = h.ring, holes = (h as { holes?: ArrayLike<number>[] }).holes; if (inRing(x, z, r) && !holes?.some((w) => inRing(x, z, w))) hit = true; else for (let a = 0, b = r.length - 2; a < r.length && !hit; b = a, a += 2) hit = distSeg(x, z, r[b], r[b + 1], r[a], r[a + 1]) < R; }
        if (hit) { m &= ~(1 << k); break; }
      }
    }
    if (!m) { if (s > 0.9 && s < e.length - 0.9) blocked = true; else m = 0; }
    mask[i] = m;
  }
  return { gap, L, c: mid, n, mask, y, blocked, time, solid: solid || (sp ? 1 : 0) };
}
/** the published height of a way at (x, z) = s; a way may publish it for some of its points only (NaN elsewhere): then the known end counts as far as its floor reaches */
export function levelOf(e: WalkEdge, s: number, x: number, z: number, top: (x: number, z: number) => number) {
  if (!e.ys) return NaN; const v = interp(e, s); if (!Number.isNaN(v)) return v; const p = e.pts; let k = NaN; for (let i = 2; i < p.length; i += 2) { const l = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); if (s <= l || i === p.length - 2) { const a = e.ys[i / 2 - 1], b = e.ys[i / 2]; k = Number.isNaN(a) ? b : a; break; } s -= l; }
  if (Number.isNaN(k)) for (const v2 of e.ys) if (!Number.isNaN(v2)) { k = v2; break; }
  return !Number.isNaN(k) && Math.abs(top(x, z) - k) < 1 ? k : NaN;
}
/** the published height of a way at s */
export function interp(e: WalkEdge, s: number) { const p = e.pts, ys = e.ys!; for (let i = 2; i < p.length; i += 2) { const l = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); if (s <= l || i === p.length - 2) { const k = l > 0 ? Math.min(1, s / l) : 0; return ys[i / 2 - 1] + (ys[i / 2] - ys[i / 2 - 1]) * k; } s -= l; } return ys[0]; }

/** Cache of fields with a time budget. Fields measured before the neighbourhood had loaded are measured again. */
export class Fields {
  private map = new Map<Net, Map<number, EdgeField>>(); private queue: { net: Net; id: number; d: number }[] = []; private asked = new Set<string>();
  measured = 0; bake: Bake | null = null;
  constructor(private ctx: GameContext) {}
  get(net: Net, id: number): EdgeField | undefined { return this.map.get(net)?.get(id); }
  /** measure now */
  now(net: Net, id: number): EdgeField { let m = this.map.get(net); if (!m) this.map.set(net, (m = new Map())); const f = measure(this.ctx, net.edge(id), this.ctx.elapsed, net.street ? this.bake : null); m.set(id, f); this.measured++; return f; }
  want(net: Net, id: number, dist: number, maxAge: number) {
    const f = this.get(net, id); if (f && this.ctx.elapsed - f.time < maxAge) return; const k = (net.street ? 's' : 'm') + id; if (this.asked.has(k) || this.queue.length > 400) return; this.asked.add(k); this.queue.push({ net, id, d: f ? dist + 40 : dist });
  }
  work(ms: number) {
    if (!this.queue.length) return; const t0 = performance.now(); if (this.queue.length > 1) this.queue.sort((a, b) => b.d - a.d);
    while (this.queue.length && performance.now() - t0 < ms) { const j = this.queue.pop()!; this.asked.delete((j.net.street ? 's' : 'm') + j.id); this.now(j.net, j.id); }
    const m = this.map.values().next().value; if (m && m.size > 5000) { this.map.clear(); this.queue.length = 0; this.asked.clear(); }
  }
  get pending() { return this.queue.length; }
}
