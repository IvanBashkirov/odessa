import type { GameContext } from '@/core/api';
import type { Aspect, SignalApproach, SignalsApi } from './api';
import { AMBER, chains, plan, tramPairs, type Chain, type Controller, type Timing } from './plan';

interface Raw { junctions: { id: number; cycle: number; offset: number; ped: boolean }[]; approaches: { j: number; node: number; x: number; z: number; hdg: number; axis: number }[] }
const angle = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

export class Signals implements SignalsApi {
  approaches: SignalApproach[] = [];
  private raw: Raw | null = null; private byNode = new Map<number, number[]>();
  private ways: Chain[] = []; private tram: [number, number][] = []; private linked = false;
  constructor(private ctx: GameContext) {}
  async load() {
    const { fetchJson } = await import('@/core/net'); const r = await fetchJson<Raw>('data/infra/signals.json'); if (r) this.accept(r); // lazy: the class also runs in node (checks)
  }
  accept(raw: Raw) {
    this.raw = raw;
    this.approaches = raw.approaches.map((a, id) => ({ id, junction: a.j, node: a.node, x: a.x, z: a.z, heading: a.hdg }));
    this.findCrossing(); this.replan();
    this.approaches.forEach((a) => { const l = this.byNode.get(a.node); if (l) l.push(a.id); else this.byNode.set(a.node, [a.id]); });
  }
  /** once the streets are there: the ways that lead through several lights in a row, and the trams that swing across */
  connect() {
    const roads = this.ctx.use<any>('roads'), g = roads?.graph; if (this.linked || !g?.turns || !g?.edgesIn || !this.raw) return; this.linked = true;
    try { this.ways = chains(g, this.approaches); } catch (e) { this.ways = []; console.warn('[infra] signal ways', e); }
    try { this.tram = tramPairs((roads.routes ?? []).filter((r: any) => r.mode === 'tram' && r.pts).map((r: any) => r.pts), this.approaches); } catch (e) { this.tram = []; console.warn('[infra] signal trams', e); }
    this.replan(); this.linkedCount = new Set(this.ways.flatMap((w) => w.ids)).size;
    console.log(`[infra] ${this.controllers.length} signal controllers, ${Math.max(...this.controllers.map((c) => c.phases.length))} phases at most, ${this.ways.length} ways through several lights`);
  }
  linkedCount = 0;
  controllers: Controller[] = []; private timing: Timing[] = [];
  /** pairs of approaches whose paths cross within 32 m of both stop lines */
  crossing: [number, number, number][] = [];
  private findCrossing() {
    const A = this.approaches, v = A.map((a) => [Math.sin(a.heading * Math.PI / 180), -Math.cos(a.heading * Math.PI / 180)]); this.crossing = [];
    for (let i = 0; i < A.length; i++) for (let k = i + 1; k < A.length; k++) {
      const wx = A[k].x - A[i].x, wz = A[k].z - A[i].z; if (wx * wx + wz * wz > 3600) continue; const q = angle(A[i].heading, A[k].heading); if (q < 40 || q > 140) continue;
      const D = v[i][0] * v[k][1] - v[i][1] * v[k][0], s = (wx * v[k][1] - wz * v[k][0]) / D, t = (wx * v[i][1] - wz * v[i][0]) / D; if (s > 0 && t > 0 && s < 32 && t < 32) this.crossing.push([i, k, Math.abs(D)]);
    }
  }
  private replan() { const r = plan(this.approaches, this.raw!.junctions.map((j) => j.offset), this.crossing, this.tram, this.ways); this.controllers = r.controllers; this.timing = r.timing; }
  controllerOf(id: number) { return this.timing[id].c; }
  cycleOf(id: number) { return this.timing[id].cycle; }
  state(id: number, ahead = 0): Aspect {
    const l = this.timing[id]; if (!l) return 'green'; const C = l.cycle, R = l.runs, p = (((this.ctx.elapsed + ahead + l.offset) % C) + C) % C; let next = C;
    for (let q = 0; q < R.length; q += 2) { const d = (p - R[q] + C) % C, left = R[q + 1] - d; if (left > 3) return 'green'; if (left > 0) return 'greenflash'; if (left > -AMBER) return 'yellow'; if (C - d < next) next = C - d; }
    return next <= 1.6 ? 'redyellow' : 'red';
  }
  walk(id: number) { return this.state(id) === 'red'; }
  walkLeft(id: number) { if (!this.walk(id)) return 0; const l = this.timing[id], C = l.cycle, R = l.runs, p = (this.ctx.elapsed + l.offset) % C; let next = C; for (let q = 0; q < R.length; q += 2) next = Math.min(next, (R[q] - p + C) % C); return next - 1.6; }
  crossingNear(x: number, z: number, r = 10) { let b: SignalApproach | null = null, bd = r; for (const a of this.approaches) { const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; b = a; } } return b; }
  stateAt(node: number, hdg: number) { let b = -1, bd = 50; for (const i of this.byNode.get(node) ?? []) { const d = angle(this.approaches[i].heading, hdg); if (d < bd) { bd = d; b = i; } } return b < 0 ? null : this.state(b); }
  approachNear(x: number, z: number, hdg: number, r = 12) { let b: SignalApproach | null = null, bd = r; for (const a of this.approaches) { const d = Math.hypot(a.x - x, a.z - z); if (d < bd && angle(a.heading, hdg) < 45) { bd = d; b = a; } } return b; }
  /** lamp bitmask for a vehicle head / pedestrian head (see material.ts) */
  headBits(id: number, blink: boolean): number { const s = this.state(id); return s === 'red' ? 1 : s === 'redyellow' ? 3 : s === 'yellow' ? 2 : s === 'green' ? 4 : blink ? 4 : 0; }
  pedBits(id: number): number { return this.walk(id) ? 16 : 8; }
}
