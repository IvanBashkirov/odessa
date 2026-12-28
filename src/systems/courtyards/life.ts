// The people a yard needs that nobody else brings: the domino company from late morning on, a woman at the line, one with a broom,
// one at the rail calling the children in, a child cycling round and round. The `people` layer fills benches, windows and gossip.
import type { GameContext } from '@/core/api';
import type { CharactersApi, CharacterSpec, CrowdHandle } from '@/systems/characters/api';
import type { PeopleApi, PersonHandle } from '@/systems/people/api';
import { pick, rngFor } from '@/shared/rng';
import type { YardSpot, YardSpotKind } from './api';
import type { YardRt } from './yard';

interface Role { yard: YardRt; kind: YardSpotKind; at: YardSpot; who: string; clips: string[]; hours: [number, number]; seat?: number; group: string | null; seed: number; h?: PersonHandle; ride?: Rider; calls?: boolean; cool: number }
interface Rider { h: CrowdHandle; k: number; bike: number; a: number; r: number; dir: number; v: number }
const NEAR = 62, FAR = 85, MAX = 16;
const CALLS: [string, string][] = [
  ['Сёма! Домой! Борщ стынет!', 'Syoma! Home! The borscht is getting cold!'],
  ['Жорик, слезь с сарая, я всё вижу!', 'Zhorik, get off that shed, I can see everything!'],
  ['Мужчины, вы хоть раз в жизни доиграете тихо?', 'Gentlemen, will you once in your lives finish a game quietly?'],
  ['Циля, у тебя есть полстакана сахара? Я отдам, не дрожи!', "Tsilya, have you got half a glass of sugar? I'll return it, don't tremble!"],
  ['Лёвочка, надень панамку, солнце же!', 'Lyovochka, put your sunhat on, it is blazing!'],
  ['Кто снял мою простыню? Я спрашиваю пока вежливо!', 'Who took down my sheet? I am still asking politely!'],
];
/** nobody stands where a flight of stairs begins: a yard's spot may lie at the foot of its neighbour's stair */
const onFoot = (near: [number, YardRt][], at: { x: number; y: number; z: number }) => near.some(([, y]) => y.stairs.some((t) => {
  const dx = t.top[0] - t.foot[0], dz = t.top[2] - t.foot[2], l = Math.hypot(dx, dz) || 1, u = ((at.x - t.foot[0]) * dx + (at.z - t.foot[2]) * dz) / l, v = ((at.x - t.foot[0]) * dz - (at.z - t.foot[2]) * dx) / l;
  return u > -1.1 && u < l && Math.abs(v) < 0.75 && Math.abs(at.y - t.foot[1]) < 1.2;
}));

export class Life {
  roles = new Map<YardRt, Role[]>(); live = 0; err = '';
  constructor(private readonly ctx: GameContext, /** the bicycle: a moving instance of the kit; id < 0 = make one, returns its id */ private readonly bike: (id: number, x: number, y: number, z: number, yaw: number, k: number) => number, private readonly unbike: (id: number) => void) { (globalThis as any).__yardLife = this; }
  private plan(y: YardRt): Role[] {
    const r = rngFor('yard-people', y.id), out: Role[] = [], add = (kind: YardSpotKind, i: number, who: string, clips: string[], hours: [number, number], o: Partial<Role> = {}) => { const at = y.spots(kind)[i]; if (at) out.push({ yard: y, kind, at, who, clips, hours, group: 'courtyard', seed: Math.floor(r() * 1e6), cool: 6 + r() * 25, ...o }); };
    const seats = y.spots('seat').length; if (seats && r() < 0.86) { const n = r() < 0.5 ? 4 : 3; for (let i = 0; i < Math.min(n, seats); i++) add('seat', i, pick(r, ['uncle', 'dedushka', 'telnyashka', 'dedushka', 'taxi_driver']), [['chess', 'chess'], ['sitForward', 'sitTalk'], ['sitForward', 'sitForward'], ['sitTalk', 'sitForward']][i % 4], [10.5, 23], { seat: 0.46, group: 'chess' }); } // one board to a table: the board is a prop of the clip
    // the parliament: two or three grandmothers to a bench (spots come in threes on the concrete benches, in twos on the wooden ones)
    const B = y.spots('bench'), used: number[] = []; for (let n = 0; n < (y.kind === 'soviet' || y.area > 1500 ? 2 : 1); n++) { if (!B.length || r() > 0.85) continue; const i = Math.floor(r() * (B.length - 1)), g = B.map((s, j) => j).filter((j) => Math.hypot(B[j].x - B[i].x, B[j].z - B[i].z) < 1.4 && !used.includes(j)).slice(0, r() < 0.5 ? 2 : 3); used.push(...g); g.forEach((j, m) => add('bench', j, m === 2 ? 'dedushka' : 'babushka', m % 2 ? ['sitTalk', 'sitElder'] : ['sitElder', 'sitTalk'], [8.5, 22], { seat: 0.46 })); }
    const hang = y.spots('hang'); if (hang.length && r() < 0.8) add('hang', Math.floor(r() * hang.length), pick(r, ['matron', 'matron', 'babushka']), ['tramHold', 'handOver', 'tramHold'], [8, 19]);
    if (r() < 0.75) add('call', 0, pick(r, ['matron', 'babushka', 'matron']), ['leanRail', 'beckon', 'leanRail'], [9, 22], { calls: true });
    if (r() < 0.45) add('water', 0, pick(r, ['babushka', 'dedushka', 'matron']), ['handOver', 'idleAkimbo'], [7, 21]);
    if (r() < 0.4) add('sweep', 0, pick(r, ['babushka', 'uncle']), ['sweep'], [7, 20]);
    if (r() < 0.7) add('ride', 0, r() < 0.5 ? 'child' : 'schoolchild', ['cycle'], [9.5, 21]);
    // no yard is left to one lonely figure
    if (out.length < 3) { if (seats && !out.some((e) => e.kind === 'seat')) for (let i = 0; i < Math.min(3, seats); i++) add('seat', i, pick(r, ['uncle', 'dedushka', 'telnyashka']), [['chess', 'chess'], ['sitForward', 'sitTalk'], ['sitForward', 'sitForward'], ['sitTalk', 'sitForward']][i % 4], [10.5, 23], { seat: 0.46, group: 'chess' }); if (!out.some((e) => e.kind === 'sweep')) add('sweep', 0, 'babushka', ['sweep'], [7, 20]); }
    return out;
  }
  /** a few times a second */
  update(yards: Iterable<YardRt>) {
    const { ctx } = this, P = ctx.use<PeopleApi>('people'), C = ctx.use<CharactersApi>('characters'), f = ctx.focus; if (!P || !C) return; const t = ctx.time.hours, dens = Math.max(0.35, Math.min(1, ctx.settings.density ?? 1)), cap = Math.round(MAX * dens);
    for (const y of [...this.roles.keys()]) if (y.distTo(f.x, f.z) > FAR) this.clear(y);
    const near: [number, YardRt][] = []; for (const y of yards) { const d = y.distTo(f.x, f.z); if (d < NEAR && (y.visible || this.roles.has(y))) near.push([d, y]); } near.sort((a, b) => a[0] - b[0]);
    // the yard one stands in comes first, and may push somebody out of a yard further off
    if (near.length > 1 && this.live >= cap && (this.roles.get(near[0][1]) ?? this.plan(near[0][1])).some((e) => !e.h && !e.ride && t >= e.hours[0] && t < e.hours[1] && !e.at.occupied)) for (let i = near.length - 1; i > 0 && this.live >= cap; i--) if (near[i][0] > 12) this.clear(near[i][1]);
    for (const [d0, y] of near) {
      if (d0 > 12 && this.live > cap * 0.6) break; let l = this.roles.get(y); if (!l) this.roles.set(y, (l = this.plan(y)));
      for (const e of l) {
        const open = t >= e.hours[0] && t < e.hours[1], on = e.h ? e.h.alive : !!e.ride;
        if (!open) { if (on && Math.hypot(e.at.x - f.x, e.at.z - f.z) > 9) this.drop(e); continue; } if (on || this.live >= cap) continue; if (e.h) { e.h = undefined; this.live--; continue; }
        try {
          if (e.kind === 'ride') { const s = C.randomSpec(e.who, rngFor('yard-rider', e.seed)), spec: CharacterSpec = { ...s, props: [] }, r = e.at.radius ?? 2; e.ride = { k: s.height / 1.78, bike: -1, h: C.crowd.add(spec, { x: e.at.x + r, y: e.at.y, z: e.at.z, yaw: 0 }, 'cycle'), a: (e.seed % 628) / 100, r, dir: e.seed % 2 ? 1 : -1, v: 1.1 + r * 0.25 }; this.live++; continue; }
          if (e.at.occupied || (!e.seat && onFoot(near, e.at))) continue; const clips = e.clips.filter((c) => c in C.clips); // at home nobody carries a shopping trolley: only what the clip itself needs
          const s = C.randomSpec(e.who, rngFor('yard-look', e.seed)), need = C.clips[clips[0] as keyof typeof C.clips]?.prop, spec: CharacterSpec = { ...s, props: need ? ([{ part: need }] as CharacterSpec['props']) : [] };
          e.h = P.spawn(spec, { x: e.at.x, z: e.at.z, y: e.at.y + 0.12, heading: e.at.heading, clips, seat: e.seat, group: e.group, seed: e.seed }); this.live++;
        } catch (err) { e.hours = [0, 0]; this.err = String(err); console.warn('[courtyards] life', e.kind, err); }
      }
    }
  }
  /** every frame: only what moves */
  tick(dt: number) {
    const f = this.ctx.focus; for (const l of this.roles.values()) for (const e of l) {
      if (e.ride) { const q = e.ride; q.a += (q.dir * q.v * dt) / q.r; const x = e.at.x + Math.cos(q.a) * q.r, z = e.at.z + Math.sin(q.a) * q.r; const y = this.ctx.terrain.heightAt(x, z) + 0.05, w = Math.atan2(-Math.sin(q.a) * q.dir, Math.cos(q.a) * q.dir); q.h.setTransform(x, y, z, w); q.bike = this.bike(q.bike, x, y, z, w - Math.PI / 2, q.k); }
      else if (e.calls && e.h?.alive && (e.cool -= dt) < 0) { e.cool = 38 + (e.seed % 23); if (Math.hypot(e.at.x - f.x, e.at.z - f.z) < 22) { const c = CALLS[(e.seed + Math.floor(this.ctx.time.hours * 7)) % CALLS.length]; e.h.say(c[0], c[1]); } }
    }
  }
  private drop(e: Role) { if (e.h) { try { e.h.remove(); } catch { /* people reloaded */ } e.h = undefined; this.live--; } if (e.ride) { e.ride.h.remove(); this.unbike(e.ride.bike); e.ride = undefined; this.live--; } }
  clear(y: YardRt) { for (const e of this.roles.get(y) ?? []) this.drop(e); this.roles.delete(y); }
  dispose() { for (const y of [...this.roles.keys()]) this.clear(y); }
}
