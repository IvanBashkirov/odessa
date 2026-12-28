// Catch a taxi: any car with the checkered lamp stops for a raised hand. The driver talks.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { InteractApi, Mountable, PlayerApi } from '@/systems/player/api';
import type { GazetteerApi } from '@/systems/gazetteer/api';
import { phrasesOf } from '@/systems/gazetteer/phrases';
import type { Tag, TrafficCore } from '../traffic/core';
import type { SimVeh } from '../traffic/sim';
const pos = new THREE.Vector3();
export class Taxi {
  private near: SimVeh | null = null; private car: SimVeh | null = null; private wait = 0; private riding = false; private t = 0; private talk = 0; private k = 0; private name = ''; private open = false; private off: (() => void)[] = []; warp = 1; private len = 1; private paid = -1;
  constructor(readonly ctx: GameContext, readonly it: InteractApi, readonly core: TrafficCore) {}
  private get P() { return this.ctx.player as PlayerApi; } private L(uk: string, ru: string, en: string) { const l = this.ctx.settings.lang; return l === 'uk' ? uk : l === 'ru' ? ru : en; }
  update(dt: number) {
    if (this.riding) return this.ride(dt); this.warp = 1; this.t -= dt; const P = this.P, foot = P.mode === 'foot' && !P.mounted;
    if (this.car) { const c = this.car, d = Math.hypot(c.x - P.position.x, c.z - P.position.z); this.wait -= dt; if (c.dead || this.wait < 0 || d > 70 || !foot) return this.release(); if (!c.stopNow) { const al = (P.position.x - c.x) * Math.sin(c.h) - (P.position.z - c.z) * Math.cos(c.h); if (d < 30 && al < (c.v * c.v) / 4.4 + 1.2) c.stopNow = true; /* pulls up beside you, not where it was when you raised your hand */ } if (c.v < 0.2 && c.stopNow && d < 8 && !this.open) { this.open = true; this.it.add({ id: 'taxi:in', position: () => pos.copy(P.position), radius: 2, priority: 5, label: this.L('Сісти в таксі', 'Сесть в такси', 'Get in the taxi'), onUse: () => void this.choose() }); } else if (d > 9 && this.open) { this.open = false; this.it.remove('taxi:in'); } return; }
    if (this.t > 0) return; this.t = 0.3; this.atRank(foot); let b: SimVeh | null = null, bd = 48; if (foot) for (const v of this.core.sim.veh) { const T = v.tag as Tag | null; if (!T?.taxi || T.keep || !T.veh) continue; const dx = P.position.x - v.x, dz = P.position.z - v.z, d = Math.hypot(dx, dz); if (d < bd && (v.v < 1 && d < 12 || dx * Math.sin(v.h) - dz * Math.cos(v.h) > 6 && Math.abs(dx * Math.cos(v.h) + dz * Math.sin(v.h)) < 9)) { bd = d; b = v; } }
    if (b === this.near) return; this.near = b; this.it.remove('taxi:hail'); if (b) this.it.add({ id: 'taxi:hail', position: () => pos.copy(P.position), radius: 2, priority: 2, label: this.L('Зупинити таксі', 'Поймать такси', 'Hail the taxi'), onUse: () => this.hail() });
  }
  /** a taxi that stands at a rank with its driver beside it: walk up and get in */
  private rank: any = null;
  private atRank(foot: boolean) {
    let r: any = null, bd = 3.6; const P = this.P; if (foot) for (const v of this.ctx.use<any>('vehicles')?.live ?? []) { if (!v.look?.taxi || v.mode !== 'parked') continue; const q = v.object.position, d = Math.max(0, Math.hypot(q.x - P.position.x, q.z - P.position.z) - 1.2); if (d < bd) { bd = d; r = v; } }
    if (r === this.rank) return; this.rank = r; this.it.remove('taxi:rank'); if (r) this.it.add({ id: 'taxi:rank', position: () => pos.copy(P.position), radius: 2, priority: 6, label: this.L('Сісти в таксі', 'Сесть в такси', 'Get in the taxi'), onUse: () => void this.choose(r) });
  }
  /** the standing car becomes one that drives (at the moment the camera cuts to the seat) */
  private leaveRank(r: any): SimVeh | null { const { x, z } = r.object.position, m = this.core.spawn(r.type, { x, z }, { taxi: true, seed: r.look.seed }); if (!m) return null; const v = m.sim, la = (x - v.x) * Math.cos(v.h) + (z - v.z) * Math.sin(v.h); v.lat = v.latR = Math.max(-3, Math.min(3, la)); this.core.sim.pose(v); r.place(x + 4000, z + 4000, 0, 0); r.object.visible = false; return v; }
  private hail() { const v = this.near; if (!v || v.dead) return; this.it.remove('taxi:hail'); this.near = null; this.car = v; (v.tag as Tag).keep = true; this.wait = 60; v.latT = 0.5; this.P.emote?.('wave'); const p = phrasesOf('taxi')[0]; if (p) this.ctx.ui.subtitle('Таксист', p.text, p.gloss); }
  private release() { const v = this.car; this.it.remove('taxi:in'); this.open = false; this.car = null; if (v && !v.dead) { v.stopNow = false; v.goal = null; v.latT = 0; (v.tag as Tag).keep = false; this.core.sim.replan(v); } }
  private async choose(rank?: any) {
    if (rank) { this.it.remove('taxi:rank'); this.rank = null; this.t = 3; } let v = this.car; if (!v && !rank) return; this.wait = 120; const gaz = this.ctx.use<GazetteerApi>('gazetteer'), wp = this.ctx.use<any>('map')?.waypoint as { x: number; z: number; name?: string } | null, p = this.P.position, l = this.ctx.settings.lang; const list: { x: number; z: number; uk: string; ru: string; en: string }[] = [];
    if (wp) list.push({ x: wp.x, z: wp.z, uk: wp.name ?? 'Мітка на карті', ru: wp.name ?? 'Метка на карте', en: wp.name ?? 'Map marker' }); for (const id of ['duke', 'pryvoz', 'arcadia_beach', 'lanzheron_arch', 'moldavanka_courtyards', 'dormition_monastery_16th_station', 'vokzal']) { const q = gaz?.places.find((o) => o.id === id); if (q && !q.gone && list.length < 7 && Math.hypot(q.x - p.x, q.z - p.z) > 700) list.push(q); } /* where people really go */ for (const q of (gaz?.places ?? []).filter((q) => q.rank === 1 && !q.gone && Math.hypot(q.x - p.x, q.z - p.z) > 700)) { if (list.length >= 7) break; if (list.every((o) => Math.hypot(o.x - q.x, o.z - q.z) > 500)) list.push(q); }
    const ui = this.ctx.ui as any; const i = ui.choices ? await ui.choices('Таксист', 'Садитесь, в ногах правды нет. Куда едем?', 'Sit down, there is no truth in standing. Where to?', [...list.map((q) => ({ text: l === 'en' ? q.en : l === 'ru' ? q.ru : q.uk, gloss: `${(Math.hypot(q.x - p.x, q.z - p.z) / 1000).toFixed(1)} km` })), { text: 'Никуда, просто хотел поговорить', gloss: 'Nowhere, just wanted a chat' }]) : 0;
    if (i < 0 || i >= list.length || (!this.car && !rank)) return this.release(); if (rank) { v = this.leaveRank(rank); /* waits for a gap in the traffic */
      if (!v) this.ctx.ui.subtitle('Таксист', 'Секундочку, выпустят — и поедем.', 'One moment, they’ll let me out and we’re off.'); for (let n = 0; !v && n < 100; n++) { await new Promise((r) => setTimeout(r, 250)); const q = rank.object.position; if (this.P.mode !== 'foot' || this.P.mounted || Math.hypot(q.x - this.P.position.x, q.z - this.P.position.z) > 9) return; v = this.leaveRank(rank); } this.car = v; } if (!v) return; const q = list[i]; if (!this.start(v, { x: q.x, z: q.z, name: l === 'en' ? q.en : l === 'ru' ? q.ru : q.uk })) { this.ctx.ui.subtitle('Таксист', 'Туда? Туда даже я не поеду.', 'There? Even I will not go there.'); this.release(); }
  }
  private start(v: SimVeh, to: { x: number; z: number; name: string }): boolean {
    const C = this.core; const veh = (v.tag as Tag).veh; if (!veh) return false; let from = v.seg; if (from.conn) from = from.to!; const D = C.reach(from, to.x, to.z), ed = D?.edges; if (!D || !ed) return false;
    v.goal = { edges: ed, i: v.seg.conn ? -1 : 0, s: D.s, done: false }; C.sim.replan(v); v.stopNow = false; v.latT = 0; this.it.remove('taxi:in'); this.open = false; this.car = v; this.name = to.name; this.len = ed.reduce((a, c) => a + C.R.graph.edge(Math.abs(c) - 1).length, 0);
    const seats = veh.info.seats; let si = seats.findIndex((s) => s.role === 'passenger' && s.x > 0.1 && s.z < (seats[0]?.z ?? 0) + 0.3); if (si < 0) si = Math.min(1, seats.length - 1); const base = (veh as any).passenger(si) as Mountable, m: Mountable = Object.create(base); Object.defineProperties(m, { label: { value: this.L('Таксі', 'Такси', 'Taxi') }, cannotExitText: { value: this.L('Шеф, зупини тут…', 'Шеф, тормозни здесь…', 'Pull over here, chief…') }, exitPoint: { value: () => { if (v.v > 1) { v.stopNow = true; return null; } return base.exitPoint(); } }, onExit: { value: () => this.end() } });
    if (!this.P.mount(m)) return false; this.riding = true; this.paid = -1; this.talk = 5; this.k = v.id % 7; try { this.P.setCameraMode('first'); this.P.setLook(veh.heading, -4); } catch { /* */ } this.off = [this.ctx.ui.hint('sprint', this.L('тримати: швидше', 'держать: быстрее', 'hold: faster')), this.ctx.ui.hint('interact', this.L('одразу на місце', 'сразу на место', 'skip to the end'))]; this.ctx.ui.toast(`${to.name} · ${(this.len / 1000).toFixed(1)} км`); return true;
  }
  /** service call: a taxi that is already here */
  call(to: { x: number; z: number; name: string }): boolean { const p = this.P.position, m = this.core.spawn('lanos', p, { taxi: true, seed: 77 + Math.round(p.x) }); if (!m) return false; if (this.start(m.sim, to)) return true; m.dispose(); this.car = null; return false; }
  private pay() {
    const n = Math.round((60 + (this.len / 1000) * 14) / 10) * 10, G = this.ctx.use<any>('gameplay'); const ok = !G?.pay || G.money < n ? !G?.pay : G.pay(n, this.L('за таксі', 'за такси', 'the taxi'));
    if (ok) this.ctx.ui.subtitle('Таксист', `С вас ${n}. За разговор денег не беру — это от души.`, `That's ${n}. The conversation is free, that was from the heart.`, 3600); else this.ctx.ui.subtitle('Таксист', `С вас ${n}… Нету? Ну идите уже, идите. Маме привет.`, `That's ${n}… Haven't got it? Go on, go. Regards to your mother.`, 3600);
  }
  private end() { this.riding = false; this.warp = 1; for (const f of this.off) f(); this.off = []; this.release(); }
  private ride(dt: number) {
    const v = this.car; if (!v || v.dead || !this.P.mounted) return this.end(); const i = this.ctx.input; this.warp = !i.captured && i.down('sprint') ? 6 : 1; const G = v.goal; if (G?.done) { // at the kerb: he says so, names the price, you pay, the door opens
      this.warp = 1; if (this.paid < 0) { this.paid = 0; const p = phrasesOf('taxi').find((q) => /^Приехали/.test(q.text)); this.ctx.ui.subtitle('Таксист', p?.text ?? 'Приехали.', p?.gloss ?? 'Here we are.', 2600); this.ctx.ui.banner(this.name); return; }
      const was = this.paid; this.paid += dt; if (was < 2.8 && this.paid >= 2.8) this.pay(); if (this.paid > 6) { this.P.unmount(); if (this.riding) this.end(); } return; }
    if (!i.captured && i.pressed('interact') && G) { const last = this.core.net.lane(Math.abs(G.edges[G.edges.length - 1]) - 1, G.edges[G.edges.length - 1] > 0 ? 1 : -1, 0); const a = last.pts, s = Math.min(last.len, G.s); let k = 0; while (k < last.cum.length - 2 && last.cum[k + 1] < s) k++; const x = a[k * 2], z = a[k * 2 + 1], tx = a[k * 2 + 2] - x, tz = a[k * 2 + 3] - z, l = Math.hypot(tx, tz) || 1, o = last.e.width / 2 - Math.abs(last.off) + 1.4; const h = (Math.atan2(tx, -tz) * 180) / Math.PI; v.v = 0; v.stopNow = true; this.P.unmount(); if (this.riding) this.end(); this.P.teleport(x - (tz / l) * o, z + (tx / l) * o, h); this.ctx.ui.banner(this.name); this.pay(); return; }
    this.talk -= dt; if (this.talk <= 0) { const P = phrasesOf('taxi').filter((q) => !/^Приехали|^Такси!/.test(q.text)); const q = P[this.k++ % P.length]; this.ctx.ui.subtitle('Таксист', q.text, q.gloss, 5200); this.talk = 26 + (this.k * 7) % 18; }
  }
}
