// Trolleybuses and marshrutkas: a cheap clockwork position far away, a driver in real traffic near the player.
import type { GameContext } from '@/core/api';
import type { Names, RoadsApi } from '@/systems/roads/api';
import type { Tag, TrafficCore } from '../traffic/core';
import type { BusRoute, SimVeh } from '../traffic/sim';
import type { RoadLine } from './derive';
import type { Unit } from './unit';

interface Run { L: RoadLine; cum: number[]; length: number; back: Run | null; edges: number[]; stops: RoadLine['stops'] }
class Bus implements Unit {
  sim: SimVeh | null = null; x = 0; z = 0; speed = 0; doorsOpen = false; atStop: Names | null = null; toNext = 0; stopsLeft = 0; terminal = false; pinned = false; express = false; hailT = 0; endT = 0; shown = false; route: BusRoute | null = null;
  constructor(readonly id: number, readonly mode: 'trolleybus' | 'marshrutka', readonly ref: string, public run: Run, public s: number, readonly type: string, readonly seed: number) {}
  get dest() { return this.run.L.dest; } get vehicle() { return (this.sim?.tag as Tag | undefined)?.veh ?? null; } get cars() { const v = this.vehicle; return v ? [v] : []; }
  get next(): Names | null { return this.run.stops[this.route ? Math.min(this.route.next + (this.atStop && this.hailT <= 0 ? 1 : 0), this.run.stops.length - 1) : 0]?.names ?? null; }
  get dwell() { return this.hailT > 0 ? this.hailT : this.route?.dwell ?? 0; } set dwell(v: number) { if (this.hailT > 0) this.hailT = v; else if (this.route && this.route.dwell > 0) this.route.dwell = v; }
  hail() { if (this.sim && this.hailT <= 0) { this.hailT = 9; this.sim.stopNow = true; } }
}
export class Buses {
  list: Bus[] = []; ms = 0; private t = 0; private runs: Run[] = [];
  constructor(readonly ctx: GameContext, readonly R: RoadsApi, readonly core: TrafficCore, road: RoadLine[]) {
    const G = R.graph; const ends = (c: number) => { const e = G.edge(Math.abs(c) - 1); return c > 0 ? [e.a, e.b] : [e.b, e.a]; };
    for (const L of road) { // the longest unbroken piece
      let a = 0, best: [number, number] = [0, 0]; for (let i = 1; i <= L.edges.length; i++) { const ok = i < L.edges.length && ends(L.edges[i - 1])[1] === ends(L.edges[i])[0] && core.net.laneCount(Math.abs(L.edges[i]) - 1, L.edges[i] > 0 ? 1 : -1) > 0; if (!ok) { if (i - a > best[1] - best[0]) best = [a, i]; a = i; } }
      const edges = L.edges.slice(...best), stops = L.stops.filter((s) => s.i >= best[0] && s.i < best[1]).map((s) => ({ ...s, i: s.i - best[0] })); if (edges.length < 25 || stops.length < 4) continue; const cum = [0]; for (const c of edges) cum.push(cum[cum.length - 1] + G.edge(Math.abs(c) - 1).length); this.runs.push({ L, cum, length: cum[cum.length - 1], back: null, edges, stops });
    }
    let id = 500; for (const r of this.runs) { r.back = this.runs.find((q) => q !== r && q.L.ref === r.L.ref && q.L.mode === r.L.mode) ?? r; const tr = r.L.mode === 'trolleybus', n = Math.max(1, Math.round(r.length / (tr ? 2300 : 1900))); for (let i = 0; i < n; i++) { const k = (id * 7 + i * 3) % 10; const b = new Bus(id, tr ? 'trolleybus' : 'marshrutka', r.L.ref, r, (r.length * (i + 0.4)) / n, tr ? 'trolleybus' : k < 6 ? 'marshrutka' : k < 9 ? 'minibus' : 'citybus', id * 977); id++; this.list.push(b); } }
  }
  private pos(b: Bus) { const c = b.run.cum; let i = 0; while (i < b.run.edges.length - 1 && c[i + 1] <= b.s) i++; const e = b.run.edges[i], E = this.R.graph.edge(Math.abs(e) - 1), d = Math.max(0, b.s - c[i]), q = this.R.graph.sample(E.id, e > 0 ? d : E.length - d); b.x = q.x; b.z = q.z; return { i, d }; }
  /** where a bus that is not in traffic would be */
  where(b: Bus) { this.pos(b); return b; }
  /** a bus nobody sees starts here at once */
  bring(b: Bus, run: Bus['run'], s: number) { const r0 = b.run, s0 = b.s; b.run = run; b.s = s; const { i, d } = this.pos(b); if (this.take(b, i, d)) return true; b.run = r0; b.s = s0; return false; }
  private take(b: Bus, i: number, d: number) {
    const self = this; const stops = b.run.stops; let next = stops.findIndex((s) => s.i > i || (s.i === i && s.s > d + 14)); if (next < 0) next = stops.length; const type = b.type;
    const route: BusRoute = { edges: b.run.edges, i, stops, next, dwell: 0, dwellFor: b.mode === 'trolleybus' ? 13 : 7, onStop(_, k) { b.atStop = stops[k]?.names ?? null; b.terminal = k === stops.length - 1; /* by the station they stand until they are full */ if (b.mode === 'marshrutka' && /вокзал/i.test(b.atStop?.uk ?? '')) route.dwell = 26 + (b.id % 4) * 3; }, onGo() { b.atStop = null; }, onEnd: undefined }; void self;
    const v = this.core.addBus(type, route, d, { route: { number: b.ref, destination: b.dest.uk ?? '' }, bus: true }, b.seed); if (!v) return false; b.sim = v; b.route = route; b.shown = false; b.endT = 0; return true;
  }
  update(dt: number, warp: number) {
    const t0 = performance.now(), f = this.ctx.focus; this.t -= dt; const scan = this.t <= 0; if (scan) this.t = 0.3; const night = this.ctx.time.hours < 5.3 || this.ctx.time.hours > 23.4;
    for (const b of this.list) {
      const v = b.sim;
      if (!v) { b.s += 5.2 * dt * warp; if (b.s > b.run.length) { b.run = b.run.back!; b.s = 0; } if (!scan) continue; const { i, d } = this.pos(b); const D = Math.hypot(b.x - f.x, b.z - f.z); if (D > 560 || night && b.id % 4) continue; if (!this.core.seen(b.x, b.z) || this.ctx.elapsed < 12) this.take(b, i, d); continue; }
      if (v.dead) { b.sim = null; b.route = null; b.doorsOpen = false; continue; }
      b.x = v.x; b.z = v.z; b.speed = v.v; const r = b.route!; b.s = b.run.cum[Math.min(r.i, b.run.edges.length - 1)] + (v.seg.conn ? 0 : v.s);
      if (b.pinned && b.dwell > 0 && b.dwell < 2.5 && b.speed < 0.2) b.dwell = 2.5;
      if (b.hailT > 0) { if (v.v < 0.2) b.hailT -= dt * warp; if (b.hailT <= 0) v.stopNow = false; }
      if (r.dwell > 3 && r.dwell < 22 && b.mode === 'marshrutka' && !b.pinned && b.hailT <= 0 && this.core.sim.veh.some((o) => o.lead === v && o.still > 6)) r.dwell = 3; // somebody hoots behind: off we go
      const open = v.v < 0.15 && (b.hailT > 1 || r.dwell > 1); if (open !== b.doorsOpen) { b.doorsOpen = open; b.vehicle?.setDoors(open ? 1 : 0); } if (b.vehicle) b.vehicle.lights.interior = this.ctx.time.night > 0.25;
      const st = b.run.stops[r.next + (r.dwell > 0 ? 1 : 0)]; b.toNext = st ? Math.max(0, b.run.cum[st.i] + st.s - b.s) : 0; b.stopsLeft = Math.max(0, b.run.stops.length - r.next);
      if (r.next >= b.run.stops.length || r.i >= b.run.edges.length - 1) { b.endT += dt; if (b.endT > 14 && !b.pinned) { v.route = null; const T = v.tag as Tag; T.bus = false; T.keep = false; v.stopNow = false; this.core.sim.replan(v); b.sim = null; b.route = null; b.doorsOpen = false; b.run = b.run.back!; b.s = 0; continue; } }
      if (scan && !b.pinned) { const D = Math.hypot(b.x - f.x, b.z - f.z); if (D > 700 || (v.still > 80 && !this.core.seen(b.x, b.z))) { this.core.drop(v); b.sim = null; b.route = null; b.doorsOpen = false; } }
    }
    this.ms += (performance.now() - t0 - this.ms) * 0.05;
  }
}
