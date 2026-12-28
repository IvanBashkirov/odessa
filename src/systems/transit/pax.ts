// People inside trams, trolleybuses and marshrutkas close to the camera.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { CharactersApi, CrowdHandle } from '@/systems/characters/api';
import type { Vehicle } from '@/systems/vehicles/api';
import { mulberry32 } from '@/shared/rng';
import type { Unit } from './unit';
const _v = new THREE.Vector3(), SIT = ['sit', 'sitPhone', 'sitTalk', 'sitElder', 'sitCrossed', 'sit', 'sitForward'], STAND = ['tramHold', 'tramPole', 'tramHold', 'idlePhone'];
const WIDE = /^(sundress|sundress_long|dress|skirt_long|wedding|robe|pareo|apron)$/;
interface Load { v: Vehicle; list: { h: CrowdHandle; seat: number; drop: number; z: number }[] }
export class Pax {
  private loads = new Map<Vehicle, Load>(); private t = 0; taken: { v: Vehicle; seat: number } | null = null;
  /** the player's own seat, and the places that would fill the view ahead and out of the window */
  private hidden(v: Vehicle, i: number) { const T = this.taken; if (T?.v !== v) return false; if (T.seat === i) return true; const a = v.info.seats[T.seat], b = v.info.seats[i]; if (!a || !b || b.role === 'driver') return false; const f = a.z - b.z, s = (b.x - a.x) * (a.x < 0 ? -1 : 1); return f > -0.35 && f < (b.role === 'standing' ? 2.6 : 2) && s > (b.role === 'standing' ? -0.9 : -0.55); }
  constructor(readonly ctx: GameContext) {}
  count() { let n = 0; for (const l of this.loads.values()) n += l.list.length; return n; }
  update(dt: number, units: Unit[]) {
    const ch = this.ctx.use<CharactersApi>('characters'); if (!ch?.crowd) return; const c = this.ctx.camera.position; this.t -= dt;
    if (this.t <= 0) { this.t = 0.4; const near: [number, Vehicle, Unit][] = []; for (const u of units) for (const v of u.cars) { const d = v.object.position.distanceTo(c); if (d < (this.loads.has(v) ? 85 : 70)) near.push([d, v, u]); } near.sort((a, b) => a[0] - b[0]); const keep = new Set(near.slice(0, 4).map((n) => n[1])); for (const [v, l] of this.loads) if (!keep.has(v)) { for (const p of l.list) p.h.remove(); this.loads.delete(v); } for (const [, v, u] of near.slice(0, 4)) if (!this.loads.has(v)) { this.fill(ch, v, u); break; } }
    for (const l of this.loads.values()) { l.v.object.updateWorldMatrix(true, false); const yaw0 = Math.PI - (l.v.heading * Math.PI) / 180; for (const p of l.list) { const o = l.v.seat(p.seat); o.updateWorldMatrix(true, false); o.localToWorld(_v.set(0, -p.drop, p.z)); p.h.setTransform(_v.x, _v.y, _v.z, yaw0 + o.rotation.y); p.h.setVisible(!this.hidden(l.v, p.seat)); } }
  }
  private fill(ch: CharactersApi, v: Vehicle, u: Unit) {
    const r = mulberry32(v.id * 7919 + u.id), h = this.ctx.time.hours, busy = h < 6 || h > 22 ? 0.22 : h > 7 && h < 10 || h > 16 && h < 20 ? 0.75 : 0.5; const l: Load = { v, list: [] }; const A = ch.archetypes.filter((a) => !/driver|police|vendor|captain|sailor|worker|musician|child|kid|bride|groom|beach|swim/i.test(a)); const L = A.length ? A : ch.archetypes;
    v.info.seats.forEach((s, i) => { if (s.role === 'driver' || l.list.length >= 20 || r() > (s.role === 'standing' ? busy * 0.6 : busy)) return; const st = s.role === 'standing'; const clip = (st ? STAND : SIT)[Math.floor(r() * (st ? STAND : SIT).length)]; const C = ch.clips[clip] ?? ch.clips.idle; if (!C) return; try { let spec = ch.randomSpec(L[Math.floor(r() * L.length)], r); /* by the wall a wide skirt would come out through the side */ for (let k = 0; k < 8 && Math.abs(s.x) > 0.6 && spec.wear.some((w) => WIDE.test(w.part)); k++) spec = ch.randomSpec(L[Math.floor(r() * L.length)], r); if (Math.abs(s.x) > 0.6) spec.wear = spec.wear.filter((w) => !/^veil$/.test(w.part)); spec.props = []; /* bags stand on the floor: in the hand they come through the side of a marshrutka */ l.list.push({ h: ch.crowd.add(spec, { x: v.object.position.x, y: v.object.position.y, z: v.object.position.z, yaw: 0 }, clip, r()), seat: i, drop: st ? 0 : C.seatHeight ?? 0.45, z: st ? 0 : -0.26 }); } catch { /* skip */ } }); this.loads.set(v, l);
  }
}
