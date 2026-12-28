// Measures a running sim: overlaps, vehicles off their lane, drivers stuck for good. Used by node (data) and ?traffictest=1.
import { segAt, type P } from './lanes';
import type { SimVeh, TrafficSim } from './sim';
const p: P = { x: 0, z: 0, tx: 1, tz: 0 };
export { overlap } from './box';
import { overlap } from './box';
const kind = (c: string) => c.replace(/[:+].*/, '') || 'none';
const WIDE = { x: 0, z: 0, h: 0, len: 0, wid: 0 };
export class Soak {
  /** car-seconds stopped > 40 s by root cause and place (head of the queue decides) */
  why = new Map<string, { sec: number; cars: Set<number>; eg: string }>(); cause40 = new Map<number, string>();
  private root(S: TrafficSim, v: SimVeh): { h: SimVeh; path: string } { let h = v, path = ''; const seen = new Set<number>(); for (let i = 0; i < 30; i++) { seen.add(h.id); let n: SimVeh | null | undefined = null; if (h.cause === 'lead' || h.cause === '') n = h.lead; else { const m = /:(\d+)/.exec(h.cause); if (m) { path += (path ? '>' : '') + kind(h.cause) + (h.seg.conn ? 'J' : ''); n = S.veh.find((q) => q.id === +m[1]); } } if (!n) break; if (seen.has(n.id)) return { h: n, path: path + '>LOOP' }; if (n.v > 1) return { h, path: path + '>moving' }; h = n; } return { h, path: path + '>' + kind(h.cause) }; }
  /** side by side with less than 25 cm of air */ tightPass = new Map<string, string>();
  overlaps = new Map<string, { t: number; d: number; at: string }>(); offLane = 0; offMax = 0; samples = 0; stuck = new Map<number, string>(); maxStill = 0; sumV = 0; moving = 0;
  /** moving bodies that touch a parked one, by pair of car and street */ parked = new Map<number, { d: number; at: string }>(); hit?: (v: SimVeh) => number;
  /** where the time goes: seconds lost against driving at one's own speed, by cause; free = that speed */ lost = new Map<string, number>(); free = 0;
  private lose(S: TrafficSim, v: SimVeh) {
    const v0 = v.seg.vmax * v.v0f; this.free += v0; const l = Math.max(0, 1 - v.v / v0); let k = 'accelerating / following'; if (v.v < 0.5) { const { h, path } = this.root(S, v); k = path.endsWith('LOOP') ? 'locked' : h.red ? 'signal' : kind(h.cause); if (k === 'none' || k === 'lead') k = 'queue starting'; } else if (v.plan[0] && !v.seg.conn && v.a < -0.3) k = 'braking'; else if (v.seg.conn) k = 'turning'; this.lost.set(k, (this.lost.get(k) ?? 0) + l);
  }
  budget() { const n = this.samples || 1; return { freeKmh: +((this.free / n) * 3.6).toFixed(1), lostPct: Object.fromEntries([...this.lost.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, s]) => [k, +((100 * s) / n).toFixed(1)])) }; }
  check(S: TrafficSim) {
    const V = S.veh, g = new Map<number, SimVeh[]>();
    for (const v of V) { const k = Math.floor(v.x / 16) * 65536 + Math.floor(v.z / 16); const l = g.get(k); if (l) l.push(v); else g.set(k, [v]); }
    for (const v of V) {
      this.lose(S, v); if (this.hit && v.v > 0.3) { const d = this.hit(v); if (d > 0.03) { const e = this.parked.get(v.id); if (!e || e.d < d) this.parked.set(v.id, { d, at: `${v.type}#${v.id} ${v.seg.conn ? 'J' : 'L'}${v.seg.edge}.${v.seg.lane} lat${v.lat.toFixed(2)} off${v.seg.off.toFixed(1)} latT${v.latT.toFixed(1)} ${d.toFixed(2)} @${v.x | 0},${v.z | 0}` }); } }
      this.samples++; this.sumV += v.v; if (v.v > 0.5) this.moving++;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of g.get((Math.floor(v.x / 16) + i) * 65536 + Math.floor(v.z / 16) + j) ?? []) { if (o.id <= v.id || S.overhead(v, o)) continue; const d = overlap(v, o); if ((v.v > 1 || o.v > 1) && Math.cos(v.h - o.h) > 0.97) { WIDE.x = v.x; WIDE.z = v.z; WIDE.h = v.h; WIDE.len = v.len - 0.5; WIDE.wid = v.wid + 0.5; if (overlap(WIDE, o) > 0.02) { const k = v.id + '/' + o.id; if (!this.tightPass.has(k)) this.tightPass.set(k, `${v.type}#${v.id} ${v.seg.conn ? 'J' : 'L'}${v.seg.edge}.${v.seg.lane} lat${v.lat.toFixed(1)} v${v.v.toFixed(1)} | ${o.type}#${o.id} ${o.seg.conn ? 'J' : 'L'}${o.seg.edge}.${o.seg.lane} lat${o.lat.toFixed(1)} v${o.v.toFixed(1)} @${v.x | 0},${v.z | 0}`); } } if (d > 0.12) { const k = v.id + '/' + o.id, e = this.overlaps.get(k); if (!e || e.d < d) this.overlaps.set(k, { t: S.time, d, at: `${v.type}(${v.seg.conn ? 'J' : 'L'}${v.seg.id},v${v.v.toFixed(1)},lat${v.lat.toFixed(1)},still${v.still | 0}) × ${o.type}(${o.seg.conn ? 'J' : 'L'}${o.seg.id},v${o.v.toFixed(1)},lat${o.lat.toFixed(1)}) @${v.x | 0},${v.z | 0} same=${v.seg === o.seg}` }); } }
      if (!v.seg.conn) { S.behind(v, 0, p); void segAt; const off = v.old ? Math.min(Math.abs(v.lat), Math.abs(v.lat - v.oldLat)) : Math.abs(v.lat); /* changing lanes: distance to the nearer of the two */ this.offMax = Math.max(this.offMax, off); if (off > 1.9) this.offLane++; }
      if (v.still > 40) { const { h, path } = this.root(S, v), k = `${path} @${Math.round(h.x / 25) * 25},${Math.round(h.z / 25) * 25}`; let e = this.why.get(k); if (!e) this.why.set(k, (e = { sec: 0, cars: new Set(), eg: '' })); e.sec += 1 / 3; e.cars.add(v.id); e.eg = `${h.type}#${h.id} ${h.seg.conn ? 'J' : 'L'}${h.seg.id} e${h.seg.edge} ang${h.seg.conn ? h.seg.angle | 0 : (h.plan[0]?.angle ?? 0) | 0} ${h.cause} still${h.still | 0}`; }
      if (v.still > this.maxStill) this.maxStill = v.still; if (v.still > 100 && !v.stopNow) this.stuck.set(v.id, `${v.type} still ${v.still | 0}s ${v.seg.conn ? 'J' : 'L'} ${v.seg.e.names?.uk ?? v.seg.e.cls} red=${v.red} blocked=${v.blocked} wait=${v.wait | 0} res=${v.res.length} #${v.id} why=${v.why} @${v.x | 0},${v.z | 0}`);
    }
  }
  causes(n = 14) { return [...this.why.entries()].sort((a, b) => b[1].sec - a[1].sec).slice(0, n).map(([k, e]) => `${Math.round(e.sec)}s ${e.cars.size}cars ${k} | ${e.eg}`); }
  report(S: TrafficSim) { return { time: Math.round(S.time), vehicles: S.veh.length, meanSpeedKmh: +((this.sumV / this.samples) * 3.6).toFixed(1), movingShare: +(this.moving / this.samples).toFixed(2), overlaps: this.overlaps.size, worstOverlap: +Math.max(0, ...[...this.overlaps.values()].map((o) => o.d)).toFixed(2), offLane: this.offLane, maxLateral: +this.offMax.toFixed(2), tight: this.tightPass.size, tightEg: [...this.tightPass.values()].slice(0, 5), parkedHits: this.parked.size, parkedWorst: [...this.parked.values()].sort((a, b) => b.d - a.d).slice(0, 6).map((q) => q.at), budget: this.budget(), stuck: this.stuck.size, longestStop: Math.round(this.maxStill), ...S.log }; }
}
