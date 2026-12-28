// Everything the player and the vehicles do, turned into sound. Event shapes: docs/contracts/{player,vehicles,ui}.md
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { EngineClass, OneShotParams } from './api';
import type { Ambience } from './ambience';
import { clamp } from './dsp/core';
import type { EmitterImpl, Emitters } from './emitters';
import type { Engine, Pos } from './engine';
import { soundName } from './recipes/index';
import type { Radio } from './radio';

const STEP: Record<string, string> = { asphalt: 'asphalt', concrete: 'asphalt', sett: 'sett', cobble: 'sett', slabs: 'stone', stone: 'stone', granite: 'stone', marble: 'tiles', tiles: 'tiles', sand: 'sand', dirt: 'dirt', soil: 'dirt', earth: 'dirt', yard: 'dirt', lawn_mown: 'grass', lawn: 'grass', yard_paved: 'asphalt', carpet: 'sand', sand_wet: 'sand', gravel: 'gravel', ballast: 'gravel', grass: 'grass', wood: 'wood', pier: 'wood', metal: 'metal', water: 'water', shallow: 'water' };
export const stepKind = (s?: string | null) => 'step_' + (STEP[s ?? ''] ?? 'asphalt');
/** vehicle type id / class → what it sounds like */
export function voiceOf(type: string, cls: string): { kind: 'engine' | 'tram' | 'trolley' | 'hooves' | null; cls?: EngineClass; horn: string; door: number } {
  if (cls === 'tram') return { kind: 'tram', horn: 'tram_bell', door: 1 }; if (cls === 'trolleybus') return { kind: 'trolley', horn: 'horn_modern', door: 1 }; if (cls === 'marshrutka') return { kind: 'engine', cls: 'marshrutka', horn: 'horn_marshrutka', door: 1 }; if (cls === 'bus') return { kind: 'engine', cls: 'bus', horn: 'horn_truck', door: 1 }; if (cls === 'truck' || cls === 'service') return { kind: 'engine', cls: 'truck', horn: 'horn_truck', door: 1 };
  if (cls === 'scooter') return { kind: 'engine', cls: 'scooter', horn: 'horn_moto', door: 1 }; if (cls === 'bicycle' || cls === 'kickscooter') return { kind: null, horn: 'bicycle_bell', door: 1 }; if (cls === 'carriage') return { kind: 'hooves', horn: 'bicycle_bell', door: 1 };
  if (/zhiguli|volga|zaporozhets|samara|loaf|moskvich|niva/.test(type)) return { kind: 'engine', cls: 'zhiguli', horn: 'horn_zhiguli', door: 0 }; if (/hybrid|electric/.test(type)) return { kind: 'engine', cls: 'electric', horn: 'horn_modern', door: 1 }; if (cls === 'van') return { kind: 'engine', cls: 'marshrutka', horn: 'horn_modern', door: 1 }; return { kind: 'engine', cls: 'modern', horn: 'horn_modern', door: 1 };
}
interface Ride { e: EmitterImpl | null; lastH: number; curve: number; seen: number; v: any; voice: ReturnType<typeof voiceOf>; stepAcc: number; bellT: number }

export class Gameplay {
  rides = new Map<any, Ride>(); private off: (() => void)[] = []; private t = 0; private stepped = -10; private walk = 0; private mine: any = null; private seen = 0; private lastHit = 0; under = false; indoors = 0; private mineSkid = 0; private lastMode = '';
  constructor(private E: Engine, private em: Emitters, private amb: Ambience, private radio: Radio, private ctx: GameContext, private music: (p: string) => void) {}

  one(k: string, at: Pos | null, o: OneShotParams = {}) { void this.E.shot(k, { at, bus: o.bus ?? 'sfx', gain: o.gain, rate: o.pitch, ref: o.ref, range: o.range, delay: o.delay, variant: o.variant, prio: o.bus === 'voice' ? 1 : !at || k.startsWith('step_') ? 2 : 1 }); }
  private feet(): Pos { const p = this.ctx.player.position; return { x: p.x, y: p.y + 0.1, z: p.z }; }
  private at(p: any): Pos | null { const q = p?.at ?? p?.position ?? p?.pos ?? (typeof p?.x === 'number' ? p : null) ?? p?.vehicle?.object?.position; return q && typeof q.x === 'number' ? { x: q.x, y: (q.y ?? 0) + 0.6, z: q.z } : null; }

  listen() {
    const bus = this.ctx.bus as any; const on = (k: string, f: (p: any) => void) => this.off.push(bus.on(k, f));
    const ui = (k: string, s: string) => on(k, () => this.one(s, null)); ui('ui:click', 'ui_click'); ui('ui:hover', 'ui_hover'); ui('ui:open', 'ui_open'); ui('ui:close', 'ui_close'); ui('ui:banner', 'ui_banner'); ui('photo:shutter', 'shutter');
    on('ui:discovery', () => this.music('discovery')); on('sea:underwater', (p) => { this.under = !!p?.under; });
    on('audio:play', (p) => { const k = p?.kind === 'duma_chime' ? null : p?.surface && p.kind === 'step' ? stepKind(p.surface) : p?.kind && soundName(p.kind); if (p?.kind === 'duma_chime') this.amb.duma(this.ctx.time.hours); if (k) void this.E.shot(k, { at: p.at ? { ...p.at } : null, gain: p.gain, rate: p.pitch, patient: true, bus: k === 'fog_horn' ? 'ambience' : 'sfx' }); });
    on('audio:play', (p) => { if (p?.kind === 'station_chime' && p.at) this.amb.fire('platform_call', { ...p.at }, { delay: 1.8 }); }); on('player:step', (p) => { this.stepped = this.ctx.elapsed; this.one(stepKind(p?.surface), this.at(p) ?? this.feet(), { gain: 0.55 + 0.6 * clamp(p?.volume ?? (p?.run ? 1 : 0.5), 0, 1.2), ref: 3 }); });
    on('player:jump', () => this.one('jump', this.feet())); on('player:land', (p) => { const s = clamp((p?.speed ?? 3) / 8, 0.25, 1.4); this.one('land', this.feet(), { gain: s }); this.one(stepKind(p?.surface), this.feet(), { gain: s }); });
    on('player:splash', (p) => this.one('splash', this.at(p) ?? this.feet(), { gain: clamp(0.35 + (p?.strength ?? 0.6), 0.2, 1.3) })); on('player:stroke', (p) => this.one('stroke', this.feet(), { gain: clamp(0.5 + 0.5 * (p?.strength ?? 0.6), 0.3, 1.2) }));
    on('player:mount', (p) => { if (['car', 'bike'].includes(p?.kind)) this.radio.onEnter(); }); on('player:mount', (p) => { if (p?.kind === 'funicular') this.hum(p.mountable?.object, () => Math.abs(p.mountable?.speed ?? 1)); }); on('player:unmount', () => { this.hum(null); this.radio.onExit(); this.setMine(null); });
    on('vehicle:engine', (p) => { this.seen = this.ctx.elapsed; if (p?.vehicle !== this.mine) this.setMine(p.vehicle); const r = this.rides.get(p.vehicle); if (r?.e && r.voice.kind === 'engine') r.e.set({ rpm: p.rpm > 1 ? p.rpm : undefined, throttle: p.load, speed: p.speed, running: true, surface: this.surf(p.vehicle.object.position) }); else r?.e?.set({ speed: p.speed, throttle: p.load }); });
    on('vehicle:start', (p) => { const v = voiceOf(p.vehicle.type, p.vehicle.info?.cls); if (v.kind === 'engine' && v.cls !== 'electric') this.one('starter', this.at(p)); }); on('vehicle:skid', (p) => { const r = this.rides.get(p.vehicle); if (p.vehicle === this.mine) this.mineSkid = p.amount; r?.e?.set({ skid: p.amount }); });
    on('vehicle:horn', (p) => { if (p?.on === false) return; const v = p?.vehicle ? voiceOf(p.vehicle.type, p.vehicle.info?.cls) : null; this.one(v?.horn ?? 'horn_' + (p?.cls ?? 'modern'), this.at(p)); });
    on('vehicle:impact', (p) => { const f = p?.force ?? p?.strength ?? 0.5, s = f > 3 ? clamp(f / 14, 0.1, 1.2) : clamp(f, 0.1, 1.2); if (this.E.now - this.lastHit < 0.12) return; this.lastHit = this.E.now; this.one(s < 0.25 ? 'bump' : 'impact', this.at(p), { gain: s < 0.25 ? 0.6 + s : s }); });
    on('vehicle:bump', (p) => this.one('bump', this.at(p), { gain: clamp((p?.force ?? 0.5) * (p?.force > 3 ? 0.08 : 0.8), 0.15, 1) }));
    on('vehicle:door', (p) => { const v = p?.vehicle ? voiceOf(p.vehicle.type, p.vehicle.info?.cls) : { door: 1, kind: 'engine' }; const k = p?.kind === 'folding' ? (v.kind === 'tram' ? 'tram_doors' : 'bus_doors') : p?.kind === 'sliding' ? 'door_marsh' : p?.open ? 'door_car_open' : 'door_car'; if (p?.kind === 'sliding' && p.open) return; this.one(k, this.at(p), k === 'door_car' ? { variant: v.door ? 1 + Math.floor(Math.random() * 2) : 0 } : {}); });
    for (const k of ['tram:bell', 'transit:bell']) on(k, (p) => { if (p?.kind === 'funicular') { if (this.ctx.player.mode !== 'transit') this.hum(new THREE.Vector3(p.x, p.y, p.z)); this.one('station_chime', this.at(p), { gain: 0.35 }); return; } this.one('tram_bell', this.at(p), { variant: Math.floor(Math.random() * 3) }); }); for (const k of ['tram:doors', 'transit:doors']) on(k, (p) => { if (p?.kind === 'funicular' && this.ctx.player.mode !== 'transit') this.hum(null); this.one(k[0] === 't' && p?.kind === 'bus' ? 'bus_doors' : 'tram_doors', this.at(p)); });
    on('gameplay:money', (p) => { if (p?.delta) this.one('coins', null, { gain: 0.8 }); });
    const who = (a = '', id = 0) => /child|kid|boy/.test(a) ? 'child' : /babushka|market_seller|fishmonger|matron/.test(a) ? 'tetya' : /dedushka|fisherman|chess|intellectual/.test(a) ? 'oldman' : /bride/.test(a) || (/student|teen|tourist|beachgoer/.test(a) && id % 2) ? 'girl' : /woman|mother|shopper/.test(a) || (/waiter|janitor|jogger|dogwalker|police|tram_driver/.test(a) && id % 2) ? 'woman' : 'man';
    /* sellers and touts call; everybody else mumbles. A crowd may speak at once, so one voice gesture per 0.3 s */
    let lastSay = 0; for (const k of ['people:say', 'people:talk']) on(k, (p) => { if (this.E.now - lastSay < 0.3) return; lastSay = this.E.now; const a: string = p?.archetype ?? '', at = p && typeof p.x === 'number' ? { x: p.x, y: (p.y ?? this.ctx.player.position.y) + 1.6, z: p.z } : null, far = at ? this.E.dist(at) : 0; const call = k === 'people:say' && far > 4 ? (/market_seller|fishmonger|butcher/.test(a) ? 'cry' : a === 'beach_vendor' ? 'beach_vendor' : /telnyashka|taxi_driver/.test(a) ? 'barker' : '') : ''; this.one(call || 'say_' + who(a, p?.id), at, { bus: 'voice' }); });
    on('weather:thunder', (p) => this.amb.thunder(p?.distance ?? 2500)); on('player:emote', (p) => { if (p?.name === 'whistle') this.one('tit', this.feet()); });
  }
  private cable: { e: EmitterImpl; v: () => number } | null = null;
  /** the funicular's winding motor, for as long as it moves */
  private hum(at: any, v: () => number = () => 1) { this.cable?.e.stop(0.6); this.cable = at ? { e: this.em.add('loop', at, { name: 'funicular_hum', gain: 0 }), v } : null; }
  private setMine(v: any) { const old = this.mine; if (old === v) return; this.mine = v; this.mineSkid = 0; for (const q of [old, v]) if (q) { const r = this.rides.get(q); if (r) { r.e?.stop(0.25); this.rides.delete(q); } } if (v) this.attach(v); }
  private surf(p: Pos): string { try { const c = this.ctx.use<any>('roads')?.surfaceAt?.(p.x, p.z)?.kind; if (c) return c; return (this.ctx.terrain as any).coverNameAt?.(p.x, p.z) ?? 'asphalt'; } catch { return 'asphalt'; } }
  private attach(v: any) {
    const voice = voiceOf(v.type, v.info?.cls), inside = v === this.mine; const e = voice.kind && voice.kind !== 'hooves' ? this.em.add(voice.kind, v.object, { cls: voice.cls, speed: 0, inside, gain: 1 }) : null;
    this.rides.set(v, { e, lastH: v.heading, curve: 0, seen: 0, v, voice, stepAcc: 0, bellT: 20 + Math.random() * 60 });
  }

  update(dt: number) {
    const ctx = this.ctx, L = this.E.L; this.t -= dt;
    if (this.mine && ctx.elapsed - this.seen > 1) this.setMine(null);
    const live: Iterable<any> | undefined = ctx.use<any>('vehicles')?.live;
    if (this.t <= 0 && live) { this.t = 0.4; const now = new Set<any>(); let near = 0; for (const v of live) { const p = v.object.position, d = Math.hypot(p.x - L.x, p.z - L.z), lim = v.info?.rail ? 310 : 160; if (d < 70 && Math.abs(v.speed) > 2) near++; if (d < lim && v.mode !== 'parked') { now.add(v); if (!this.rides.has(v)) this.attach(v); } } this.amb.liveCars = near; for (const [v, r] of this.rides) if (!now.has(v) && v !== this.mine) { r.e?.stop(0.5); this.rides.delete(v); } }
    for (const r of this.rides.values()) {
      const v = r.v, sp = Math.abs(v.speed || 0); let dh = v.heading - r.lastH; r.lastH = v.heading; if (dh > 180) dh -= 360; if (dh < -180) dh += 360; if (sp > 0.6 && dt > 0) r.curve += (Math.min(0.1, Math.abs((dh * Math.PI) / 180 / (sp * dt))) - r.curve) * Math.min(1, dt * 3); else r.curve *= 0.95;
      if (v !== this.mine && r.e) { if (r.e.live && r.voice.kind === 'engine' && ctx.frame % 15 === 0) r.e.p.surface = this.surf(v.object.position); r.e.p.speed = sp; r.e.p.running = v.mode !== 'parked'; } if (r.e && r.voice.kind === 'tram') { r.e.p.curve = r.curve; if (sp > 3 && (r.bellT -= dt) < 0) { r.bellT = 25 + Math.random() * 70; this.one('tram_bell', this.at(v.object), { variant: Math.random() < 0.6 ? 3 : 0, gain: 0.8 }); } }
      if (r.voice.kind === 'hooves') { r.stepAcc += sp * dt; if (r.stepAcc > 0.62) { r.stepAcc -= 0.62; this.one('hoof', this.at(v.object)); } }
    }
    if (this.cable) this.cable.e.p.gain = clamp(this.cable.v() / 1.5, 0, 1);
    // feet, if nobody announces them
    const pl = ctx.player; if (pl.mode === 'foot' && ctx.elapsed - this.stepped > 2.5 && !ctx.debug.freeCam) { const s = Math.hypot(pl.velocity.x, pl.velocity.z); if (s > 0.4 && s < 12) { this.walk += s * dt; const stride = s > 3.2 ? 1.25 : 0.72; if (this.walk > stride) { this.walk = 0; const pos = this.feet(); this.one(stepKind(this.surf(pos)), pos, { gain: s > 3.2 ? 1.1 : 0.75, ref: 3 }); } } else this.walk = 0.5; }
    // the filter between you and the world
    const inCar = !!this.mine && this.rides.get(this.mine)?.voice.kind === 'engine' && !['scooter', 'moto'].includes(this.rides.get(this.mine)?.voice.cls ?? ''); const inTram = pl.mode === 'transit';
    const mode = this.under ? 'w' : inCar ? 'c' : inTram ? 't' : this.indoors > 0.02 ? 'i' + this.indoors.toFixed(1) : 'o'; if (mode !== this.lastMode) { this.lastMode = mode; if (mode === 'w') this.E.setWorld(420, 0.7); else if (mode === 'c') this.E.setWorld(5200, 0.72); else if (mode === 't') this.E.setWorld(6500, 0.85); else this.E.setWorld(19000 * Math.pow(0.035, this.indoors), 1 - 0.45 * this.indoors); }
  }
  dispose() { this.off.forEach((f) => f()); }
}
