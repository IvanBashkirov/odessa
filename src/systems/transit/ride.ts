// Getting on, sitting by the window on the side of the sea, hearing the stops, getting off. Also: driving a tram yourself.
import * as THREE from 'three';
import type { GameContext, InputApi } from '@/core/api';
import type { InteractApi, Mountable, PlayerApi } from '@/systems/player/api';
import type { Names } from '@/systems/roads/api';
import type { Vehicle } from '@/systems/vehicles/api';
import { phrasesOf } from '@/systems/gazetteer/phrases';
import type { Unit } from './unit';
import type { Tram, Trams } from './trams';
import type { Pax } from './pax';
import { toYou } from './address';

const D2R = Math.PI / 180, _v = new THREE.Vector3(), pos = new THREE.Vector3();
type L3 = 'uk' | 'ru' | 'en'; export const nm = (n: Names | null | undefined, l: L3 = 'uk') => (n ? n[l] ?? n.uk ?? n.ru ?? '' : '');
const MODE: Record<string, [string, string, string]> = { tram: ['трамвай', 'трамвай', 'tram'], trolleybus: ['тролейбус', 'троллейбус', 'trolleybus'], marshrutka: ['маршрутку', 'маршрутку', 'marshrutka'] }, MODEN: Record<string, string> = { tram: 'Трамвай', trolleybus: 'Тролейбус', marshrutka: 'Маршрутка' };
const say = (n: string) => n.replace(/^Вул\.\s*/i, 'вулиця ').replace(/^пр-т\s*/i, 'проспект ').replace('-а ст.', '-а станція').replace('-я ст.', '-я станція').replace('-а ст ', '-а станція ').replace('Фонтанської дороги', 'Фонтану');

export class Ride {
  unit: Unit | null = null; seat = 0; car = 0; private cand: { u: Unit; v: Vehicle; car: number } | null = null; private cab: Tram | null = null; private wave: Unit | null = null; /** a marshrutka that has seen the raised hand and is on its way */ private coming: Unit | null = null; private comingT = 0; /** the one that stopped for you: walk up to it from the kerb */ private mine: Unit | null = null; private t = 0; private talk = 0; private said = ''; private wasOpen = true; private left = 0; private off: (() => void) | null = null; private order: number[] = []; stops = 0; private held = 0; warp = 1; /** tests: skip along without a key held */ fast = false;
  constructor(readonly ctx: GameContext, readonly it: InteractApi, readonly trams: Trams, readonly units: () => Unit[], readonly pax: Pax) {}
  private get P() { return this.ctx.player as PlayerApi; } private get lang(): L3 { return this.ctx.settings.lang; }
  private door(v: Vehicle, r: number) { const p = this.P.position; let b = r; for (const d of v.info.doors) { if (d.side !== 'R' || /^cab/.test(d.name)) continue; v.object.localToWorld(_v.set(d.x, 0, d.z)); b = Math.min(b, Math.hypot(_v.x - p.x, _v.z - p.z)); } return b; }
  update(dt: number) {
    if (this.unit) { this.coming = null; return this.riding(dt); } if (this.coming) { const u = this.coming, c = this.P.position; this.comingT -= dt; if (!u.cars.length || this.comingT < 0) this.coming = null; else { const h = u.cars[0].heading * D2R, al = (c.x - u.x) * Math.sin(h) - (c.z - u.z) * Math.cos(h); if (al < (u.speed * u.speed) / 4.4 + 3) { u.hail?.(); this.mine = u; this.coming = null; } } } this.warp = 1; this.t -= dt; if (this.t > 0) return; this.t = 0.15; const P = this.P, p = P.position; type C = { u: Unit; v: Vehicle; car: number }; const got: { best: C | null } = { best: null }; let d = 3.6, cab: Tram | null = null, wave: Unit | null = null, wd = 38;
    if (P.mode === 'foot' && !P.mounted) for (const u of this.units()) {
      if (!u.cars.length || Math.abs(u.x - p.x) > 60 || Math.abs(u.z - p.z) > 60) continue; if (u.doorsOpen) u.cars.forEach((v, i) => { const q = u === this.mine ? this.door(v, 9.5) / 3 : this.door(v, d); if (q < d && !(u === this.mine && q > 3.1)) { d = q; got.best = { u, v, car: i }; } }); if (u.doorsOpen && got.best?.u === u) this.courtesy(u, u === this.mine ? 3 : 5);
      if (u.mode === 'tram' && u.speed < 0.2) { const v = u.cars[0]; v.object.localToWorld(_v.set(0, 0, -v.info.length / 2)); if (Math.hypot(_v.x - p.x, _v.z - p.z) < 2.6) cab = u as Tram; }
      if (u.mode === 'marshrutka' && !u.doorsOpen && u.speed > 1) { const q = Math.hypot(u.x - p.x, u.z - p.z), h = u.cars[0].heading * D2R, al = (p.x - u.x) * Math.sin(h) - (p.z - u.z) * Math.cos(h); if (al > 9 && q < wd && u !== this.coming && Math.abs((p.x - u.x) * Math.cos(h) + (p.z - u.z) * Math.sin(h)) < 9) { wd = q; wave = u; } }
    }
    const best = got.best as C | null; const L = this.lang, k = L === 'uk' ? 0 : L === 'ru' ? 1 : 2; if (best?.u !== this.cand?.u || best?.car !== this.cand?.car) { this.cand = best; this.it.remove('transit:board'); if (best) { const u = best.u; this.it.add({ id: 'transit:board', position: () => pos.copy(P.position), radius: 2, priority: 6, label: `${['Сісти в', 'Сесть в', 'Board'][k]} ${MODE[u.mode][k]} № ${u.ref} → ${nm(u.dest, L)}`, onUse: () => { if (this.cand) this.board(this.cand.u, this.cand.car); } }); } }
    if (cab !== this.cab) { this.cab = cab; this.it.remove('transit:cab'); if (cab) this.it.add({ id: 'transit:cab', position: () => pos.copy(P.position), radius: 2, action: 'enterExit', priority: 7, label: ['Повести трамвай', 'Повести трамвай', 'Drive the tram'][k], onUse: () => { if (this.cab) this.take(this.cab); } }); }
    if (wave !== this.wave) { this.wave = wave; this.it.remove('transit:wave'); if (wave) this.it.add({ id: 'transit:wave', position: () => pos.copy(P.position), radius: 2, priority: 1, label: `${['Махнути маршрутці', 'Махнуть маршрутке', 'Wave down marshrutka'][k]} № ${(wave as Unit).ref} → ${nm((wave as Unit).dest, L)}`, onUse: () => { this.coming = this.wave; this.comingT = 25; this.P.emote?.('wave'); } }); }
  }
  /** The driver sees you in the mirror and waits, but the line behind him has a timetable: only while you are still moving towards the door (8 s after your last step), and never past 22 s of open doors. */
  private courtesy(u: Unit, least: number) {
    const now = this.ctx.elapsed, p = this.P.position, c = this.wait.get(u) ?? { from: now, seen: now, moved: now, x: p.x, z: p.z }; if (now - c.seen > 2) { c.from = now; c.moved = now; } c.seen = now; if (Math.hypot(p.x - c.x, p.z - c.z) > 0.4) { c.x = p.x; c.z = p.z; c.moved = now; } this.wait.set(u, c);
    if (u.dwell < least && !u.terminal && now - c.moved < 8 && now - c.from < 22) u.dwell = 5;
  }
  private wait = new WeakMap<Unit, { from: number; seen: number; moved: number; x: number; z: number }>();
  private clear() { for (const i of ['board', 'cab', 'wave']) this.it.remove('transit:' + i); this.cand = null; this.cab = null; this.wave = null; }
  board(u: Unit, car = 0): boolean {
    const v = u.cars[car]; if (!v) return false; const h = v.heading * D2R; void h; const eastRight = this.sea(u); const S = v.info.seats; let si = -1, bs = -1e9; S.forEach((s, i) => { if (s.role !== 'passenger' || Math.abs(s.yaw) > 60) return; const q = s.x * (eastRight ? 1 : -1) * 3 - Math.abs(s.z + v.info.length * 0.12) * 0.22; if (q > bs) { bs = q; si = i; } }); if (si < 0) si = Math.min(1, S.length - 1);
    const base = (v as any).passenger(si) as Mountable, self = this; const m: Mountable = Object.create(base); const L = this.lang;
    Object.defineProperties(m, { label: { value: `${MODEN[u.mode]} № ${u.ref}` }, cannotExitText: { value: u.mode === 'marshrutka' ? (L === 'en' ? 'You: At the stop!' : '«На остановке!»') : L === 'en' ? 'Doors open at the stop' : L === 'ru' ? 'Двери откроются на остановке' : 'Двері відчиняться на зупинці' }, exitPoint: { value: () => { if (u.doorsOpen || (u.speed < 0.3 && (u.mode === 'marshrutka' || this.held > 20))) return base.exitPoint(); if (u.mode === 'marshrutka') { (u as unknown as { hail?: () => void }).hail?.(); this.ctx.ui.subtitle(L === 'uk' ? 'Ви' : L === 'ru' ? 'Вы' : 'You', 'На остановке!', 'At the stop! (please stop)', 2600); } return null; } }, onExit: { value: () => self.leave() } });
    if (!this.P.mount(m)) return false; this.clear(); this.unit = u; u.pinned = false; this.seat = si; this.car = car; this.pax.taken = { v, seat: si }; this.talk = 7; this.said = ''; this.wasOpen = true; this.left = 0; this.stops = 0; this.order = [];
    try { this.P.setCameraMode('first'); this.P.setLook(v.heading + (eastRight ? 48 : -48), -3); } catch { /* player api */ }
    this.ctx.ui.toast(L === 'en' ? 'Fare 15 hryvnias. The conductor will come round.' : 'Проїзд 15 гривень. Кондуктор підійде.'); this.off = this.ctx.ui.hint('sprint', L === 'en' ? 'hold: skip to the next stop' : L === 'ru' ? 'держать: промотать до остановки' : 'тримати: промотати до зупинки'); this.ctx.bus.emit('transit:board', { mode: u.mode, ref: u.ref, dest: u.dest }); return true;
  }
  /** the sea lies east of the whole city: is it on the right of this run? */
  private sea(u: Unit) { if (u.mode === 'tram') { const t = u as Tram, g = t.line.leg(t.s + 40), a = t.line.at(g.s0, { x: 0, z: 0, tx: 0, tz: 0 }), z0 = a.z; return t.line.at(g.s1 - 1, { x: 0, z: 0, tx: 0, tz: 0 }).z < z0; } const h = (u.vehicle?.heading ?? 0) * D2R; return Math.cos(h) > 0; }
  /** the player takes the controller */
  take(t: Tram): boolean {
    const v = t.cars[0]; if (!v) return false; const base = v.mountable as Mountable; const m: Mountable = Object.create(base), self = this; const door = (o: boolean) => { t.doorsOpen = o; };
    Object.defineProperties(m, { label: { value: `Трамвай № ${t.ref}` }, drive: { value: (_: number, i: InputApi) => { t.drive = { throttle: i.moveY, brake: i.down('brake') ? 1 : 0 }; if (i.pressed('horn')) v.horn(true); if (i.pressed('interact') && t.speed < 0.3) door(!t.doorsOpen); } }, onExit: { value: () => { base.onExit?.(self.ctx); self.leave(); } } });
    if (!this.P.mount(m)) return false; this.clear(); if (t.at) { t.at = false; t.dwell = 0; t.stopped = 0; t.si = (t.si + 1) % t.line.stops.length; } t.doorsOpen = false; t.drive = { throttle: 0, brake: 0 }; this.unit = t; this.wasOpen = true; this.talk = 1e9; this.said = ''; this.stops = 0; this.order = []; const L = this.lang; this.off = this.ctx.ui.hint('interact', L === 'en' ? 'doors (at a stop)' : L === 'ru' ? 'двери (на остановке)' : 'двері (на зупинці)'); this.ctx.bus.emit('transit:board', { mode: 'tram', ref: t.ref, dest: t.dest }); return true;
  }
  private leave() { const u = this.unit; if (!u) return; this.unit = null; u.pinned = false; u.express = false; this.pax.taken = null; this.warp = 1; this.off?.(); this.off = null; if (u.drive !== undefined) { u.drive = null; if (u.mode === 'tram') { const t = u as Tram; t.doorsOpen = false; t.find(); } } this.ctx.bus.emit('transit:alight', { mode: u.mode, ref: u.ref, stop: u.atStop }); }
  private riding(dt: number) {
    const u = this.unit!, ui = this.ctx.ui; if (!this.P.mounted || !u.cars.length) return this.leave(); const inp = this.ctx.input; const ff = !u.drive && (this.fast || (!inp.captured && inp.down('sprint') && !u.doorsOpen)); this.warp = ff ? 6 : 1; u.express = ff; if (u.mode === 'tram') (u as Tram).far = false;
    this.held = u.speed < 0.2 ? this.held + dt : 0;
    if (u.mode === 'tram') this.trams.guard = u as Tram; if (!u.doorsOpen && this.wasOpen) { this.left = 0.0001; } this.wasOpen = u.doorsOpen;
    if (this.left > 0) { this.left += dt; if (this.left > 1.6 && u.next) { this.left = 0; const n = nm(u.next), e = nm(u.next, 'en'); ui.subtitle(`${MODEN[u.mode]} № ${u.ref}`, `Обережно, двері зачиняються. Наступна зупинка — ${say(n)}.`, `Mind the doors. Next stop: ${e}.`, 5200); } }
    const at = u.atStop ? nm(u.atStop) : ''; if (at && at !== this.said && u.doorsOpen) { this.said = at; this.stops++; ui.banner(at, u.terminal ? 'Кінцева · Terminus' : nm(u.atStop, 'en')); this.ctx.bus.emit('transit:stop', { mode: u.mode, ref: u.ref, stop: u.atStop!, next: u.next }); if (u.terminal && !u.drive) ui.subtitle(`${MODEN[u.mode]} № ${u.ref}`, 'Кінцева. Прохання звільнити вагон.', 'Terminus. Please leave the carriage.', 4500); } if (!at) this.said = this.said && u.toNext < 60 ? this.said : '';
    this.talk -= dt; if (this.talk <= 0 && !u.doorsOpen && this.left === 0) { const G = phrasesOf(u.mode === 'marshrutka' ? 'marshrutka' : 'tram'); if (!this.order.length) this.order = G.map((_, i) => (i * 7 + u.id) % G.length); const first = this.stops === 0; const q = G[this.order.shift()!]; if (q) ui.subtitle(u.mode === 'marshrutka' ? (q.tone === 'loud' || first ? 'Водитель' : 'Пассажир') : /плат|билет|проходим|осторожно|станция|пацаны|середина|на аркадию/i.test(q.text) ? 'Кондуктор' : 'Пассажир', ...toYou(q.text, q.gloss), 5200); this.talk = 55 + ((u.id * 13 + this.order.length * 17) % 50); }
  }
}
