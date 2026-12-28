// The tram is this city's nervous system: whoever stands on a tram street for a minute must see one.
// Near the player the spacing of the timetable is shortened. A tram (trolleybus, marshrutka) of the same line that is far away and unseen takes its next
// turn just beyond view on the approach, one per direction of every street with track; from there it drives like all others.
import type { GameContext } from '@/core/api';
import type { TrafficCore } from '../traffic/core';
import type { Buses } from './buses';
import type { Line, Trams } from './trams';
interface Track<T> { of: T; step: number; x: Float32Array; z: Float32Array; length: number }
/** one passage of a line by the player: closest point and which way it runs there */
interface Pass<T> { t: Track<T>; s: number; d: number; h: number }
const STEP = 25;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export class Presence {
  private rails: Track<Line>[] = []; private roads: Track<Buses['list'][number]['run']>[] = []; private t = 0; private fx = 1e9; private fz = 1e9; private fresh = 0; private rp: Pass<Line>[][] = []; private bp: Pass<Buses['list'][number]['run']>[][] = [];
  private ends: { l: Line; i: number; x: number; z: number }[] = [];
  readonly log = { trams: 0, buses: 0, ends: 0 };
  constructor(readonly ctx: GameContext, readonly core: TrafficCore, readonly trams: Trams, readonly buses: Buses) {
    const p = { x: 0, z: 0, tx: 0, tz: 0 }; for (const l of trams.lines) { const n = Math.ceil(l.length / STEP), x = new Float32Array(n), z = new Float32Array(n); for (let i = 0; i < n; i++) { l.at(i * STEP, p); x[i] = p.x; z[i] = p.z; } this.rails.push({ of: l, step: STEP, x, z, length: l.length }); l.stops.forEach((q, i) => { if (trams.isEnd(l, i)) this.ends.push({ l, i, x: q.px, z: q.pz }); }); }
    const G = core.R.graph; for (const r of new Set(buses.list.map((b) => b.run))) { const n = Math.ceil(r.length / STEP), x = new Float32Array(n), z = new Float32Array(n); let e = 0; for (let i = 0; i < n; i++) { const s = i * STEP; while (e < r.edges.length - 1 && r.cum[e + 1] <= s) e++; const c = r.edges[e], E = Math.abs(c) - 1, q = G.sample(E, c > 0 ? s - r.cum[e] : G.edge(E).length - (s - r.cum[e])); x[i] = q.x; z[i] = q.z; } this.roads.push({ of: r, step: STEP, x, z, length: r.length }); }
  }
  /** passes near (x, z), grouped by street direction, nearest first in each group */
  private passes<T>(T: Track<T>[], x: number, z: number, R: number): Pass<T>[][] {
    const a: Pass<T>[] = []; for (const t of T) { let b: Pass<T> | null = null; const n = t.x.length; for (let i = 0; i < n; i++) { const d = Math.hypot(t.x[i] - x, t.z[i] - z); if (d > R) { if (b) a.push(b); b = null; continue; } if (!b || d < b.d) { const u = Math.max(0, i - 1), v = Math.min(n - 1, i + 1); b = { t, s: i * t.step, d, h: Math.atan2(t.x[v] - t.x[u], t.z[u] - t.z[v]) }; } } if (b) a.push(b); }
    a.sort((p, q) => p.d - q.d); const g: Pass<T>[][] = []; for (const p of a) { const k = g.find((q) => Math.abs(wrap(q[0].h - p.h)) < 0.9); if (k) k.push(p); else if (g.length < 4) g.push([p]); } return g;
  }
  private hidden(x: number, z: number) { return this.fresh > 0 || !this.core.seen(x, z); }
  update(dt: number) {
    this.fresh -= dt; this.t -= dt; if (this.t > 0) return; this.t = 1.2; const h = this.ctx.time.hours; if (h < 5.2 || h > 23.6) return;
    const f = this.ctx.focus, m = Math.hypot(f.x - this.fx, f.z - this.fz); if (m > 300) this.fresh = 2; // just arrived here (loading, teleport): nothing has been seen yet
    if (m > 40) { this.fx = f.x; this.fz = f.z; this.rp = this.passes(this.rails, f.x, f.z, 220); this.bp = this.passes(this.roads, f.x, f.z, 130); }
    for (const e of this.ends) if (Math.abs(e.x - f.x) < 240 && Math.abs(e.z - f.z) < 240) this.terminus(e);
    for (const g of this.rp) this.tram(g); for (const mode of ['trolleybus', 'marshrutka'] as const) this.bus(mode);
  }
  /** no car where the tram would stand (its front at s, len metres back) nor just before it */
  private clear(l: Line, s: number, len: number) { const p = { x: 0, z: 0, tx: 0, tz: 0 }; for (let d = -9; d < len + 3; d += 3) { l.at(l.norm(s - d), p); if (this.core.sim.veh.some((v) => Math.hypot(v.x - p.x, v.z - p.z) < v.len / 2 + 1.9)) return false; } return true; }
  /** At the end of a line somebody is always having a cigarette by an open tram. Only put there while nobody is looking. */
  private terminus(e: { l: Line; i: number; x: number; z: number }) {
    const T = this.trams.list; if (!this.hidden(e.x, e.z) || T.some((o) => Math.hypot(o.x - e.x, o.z - e.z) < 60)) return; const p = { x: 0, z: 0, tx: 0, tz: 0 };
    const t = T.filter((o) => o.line === e.l && !o.cars.length && !o.pinned && Math.hypot(o.x - this.fx, o.z - this.fz) > 560)[0]; if (!t) return; const s = e.l.norm(t.stopS(e.i) - 0.15);
    for (let d = 0; d < t.total + 4; d += 6) { e.l.at(s - d, p); if (T.some((o) => o !== t && Math.hypot(o.x - p.x, o.z - p.z) < 24)) return; } if (!this.clear(e.l, s, t.total)) return;
    this.trams.bring(t, s); t.speed = 0.4; t.si = e.i; this.log.ends++;
  }
  private tram(g: Pass<Line>[]) {
    for (const q of g) for (const t of this.trams.list) { if (t.line !== q.t.of || (t.terminal && t.atStop && Math.hypot(t.x - this.fx, t.z - this.fz) > 60)) continue; /* one having its break at the end of the line is not on its way */ const d = t.line.norm(q.s - t.s); if (d < (this.fresh > 0 ? 200 : 330) || (this.fresh <= 0 && t.line.length - d < 50)) return; }
    for (const back of this.fresh > 0 ? [90, 130, 170, 210] : [170, 200, 230, 260, 290, 320, 350, 380, 430, 480]) for (const q of g) {
      const l = q.t.of, s = l.norm(q.s - back), i = Math.floor(s / STEP) % q.t.x.length, x = q.t.x[i], z = q.t.z[i]; if (!this.hidden(x, z) || l.single.some(([a, b]) => s > a - 45 && s < b + 45)) continue;
      if (this.trams.list.some((o) => Math.hypot(o.x - x, o.z - z) < 75) || !this.clear(l, s, 30)) continue;
      const t = this.trams.list.filter((o) => o.line === l && !o.cars.length && !o.pinned && Math.hypot(o.x - this.fx, o.z - this.fz) > 560).sort((a, b) => a.line.norm(s - a.s) - b.line.norm(s - b.s))[0]; if (!t) continue; this.trams.bring(t, s); this.log.trams++; return;
    }
  }
  private bus(mode: 'trolleybus' | 'marshrutka') {
    const P = this.bp.flat().filter((q) => q.t.of.L.mode === (mode === 'trolleybus' ? 'trolleybus' : 'bus')); if (!P.length) return;
    for (const q of P) for (const b of this.buses.list) if (b.sim && b.run === q.t.of && b.s > q.s - 170 && b.s < q.s + 70) return;
    for (const back of this.fresh > 0 ? [60, 90, 130] : [110, 150, 200, 260]) for (const q of P) {
      const s = q.s - back; if (s < 5) continue; const i = Math.floor(s / STEP), x = q.t.x[i], z = q.t.z[i]; if (!this.hidden(x, z) || this.core.sim.veh.some((v) => Math.hypot(v.x - x, v.z - z) < 16)) continue;
      const b = this.buses.list.find((o) => o.run === q.t.of && !o.sim && !o.pinned) ?? this.buses.list.find((o) => o.run.L.ref === q.t.of.L.ref && o.mode === mode && !o.sim && !o.pinned); if (!b) continue; if (this.buses.bring(b, q.t.of, s)) { this.log.buses++; return; }
    }
  }
}
