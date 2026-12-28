// The first minute: whoever steps out of the station finds a marshrutka at the stop with its barker (the trams on the loop: presence.ts).
// Nothing is invented: buses that already run these lines are brought near while nobody sees it, then drive as usual.
import type { GameContext } from '@/core/api';
import type { TrafficCore } from '../traffic/core';
import type { Buses } from './buses';
const SQ = { x: -10, z: 2220 }, STOP = { x: 42, z: 2257 };
const CALLS: [string, string][] = [
  ['Садимся, не стесняемся! Ещё два места — и летим!', 'Get in, don’t be shy! Two more seats and we fly!'],
  ['Кому в город? Кому домой? Всем домой! Заходим!', 'Who’s for the centre? Who’s for home? Everyone’s for home! In you get!'],
  ['Женщина, с сумками вперёд, сумки поедут как люди!', 'Madam, bags to the front, the bags will travel like people!'],
  ['Отправляемся! Уже почти отправляемся! Сейчас точно отправляемся!', 'We’re leaving! Almost leaving! Now we’re definitely leaving!'],
];
export class Station {
  private t = 0; private man: any = null; private say = 4; private k = 0;
  constructor(readonly ctx: GameContext, readonly core: TrafficCore, readonly buses: Buses) {}
  update(dt: number) {
    const f = this.ctx.focus, D = Math.hypot(f.x - SQ.x, f.z - SQ.z); if (this.man && (D > 320 || !this.open())) { this.man.remove?.(); this.man = null; } if (D > 280 || !this.open()) return;
    this.talk(dt); this.t -= dt; if (this.t > 0) return; this.t = 1.5; this.feedBus();
  }
  private open() { const h = this.ctx.time.hours; return h > 5.5 && h < 22.8; }
  private hidden(x: number, z: number) { return !this.core.seen(x, z) || this.ctx.elapsed < 12; }
  private feedBus() {
    const c: { b: Buses['list'][number]; at: number }[] = [];
    for (const b of this.buses.list) { if (b.mode !== 'marshrutka' || b.pinned) continue; const st = b.run.stops.find((s) => Math.hypot(s.px - STOP.x, s.pz - STOP.z) < 12); if (!st) continue; const at = b.run.cum[st.i] + st.s, d = at - b.s; if (b.sim && d > -6 && d < 260) return; if (!b.sim) c.push({ b, at }); }
    for (const back of [12, 60, 110, 160, 220]) for (const { b, at } of c) { const s = at - back; if (s < 5) continue; const old = b.s; b.s = s; const q = this.buses.where(b); if (this.hidden(q.x, q.z) && !this.core.sim.veh.some((v) => Math.hypot(v.x - q.x, v.z - q.z) < 14)) return; b.s = old; }
  }
  private talk(dt: number) {
    if (!this.man) { const P = this.ctx.use<any>('people'); if (!P?.spawn) return; this.man = P.spawn('taxi_driver', { x: STOP.x - 1.2, z: STOP.z + 3, heading: 290, name: 'Зазывала', clips: ['beckon', 'idleAkimbo', 'talk'], seed: 2257 }) ?? null; return; }
    this.say -= dt; if (this.say > 0) return; this.say = 3; const p = this.ctx.player?.position; if (!p || Math.hypot(p.x - STOP.x, p.z - STOP.z) > 32) return;
    const b = this.buses.list.find((b) => b.sim && b.mode === 'marshrutka' && Math.hypot(b.x - STOP.x, b.z - STOP.z) < 22); if (!b) return; const c = CALLS[this.k++ % CALLS.length]; this.man.gesture?.('beckon'); this.man.say?.(`${b.ref}-я! ${c[0]}`, `Number ${b.ref}! ${c[1]}`, 4200); this.say = 13 + (this.k * 5) % 7;
  }
}
