// transit — trams, trolleybuses, marshrutkas, taxis, trains; and riding them. Contract: docs/contracts/traffic.md
import type { GameContext, System } from '@/core/api';
import type { Names, RoadsApi } from '@/systems/roads/api';
import type { VehiclesApi } from '@/systems/vehicles/api';
import type { InteractApi } from '@/systems/player/api';
import type { TrafficCore } from '../traffic/core';
import type { Arrival, TransitApi, TransitUnit } from './api';
import { loadTransit } from './data';
import { Trams } from './trams';
import { Buses } from './buses';
import { Pax } from './pax';
import { Ride } from './ride';
import { Taxi } from './taxi';
import { Station } from './station';
import { Presence } from './presence';
import { Trains } from './trains';
import type { Unit } from './unit';

export default function create(): System {
  let trams: Trams | null = null, buses: Buses | null = null, pax: Pax | null = null, ride: Ride | null = null, taxi: Taxi | null = null, station: Station | null = null, presence: Presence | null = null, trains: Trains | null = null, core: TrafficCore | null = null, dead = false; let errs = 0; const all: Unit[] = [];
  const units = () => all; const safe = (n: string, f: () => void) => { try { f(); } catch (e) { if (errs++ < 8) console.error('[transit] ' + n, e); } };
  return {
    name: 'transit', order: 204,
    init(ctx: GameContext) {
      if (ctx.debug.params.get('notransit') === '1' || ctx.debug.params.get('vehdebug')) return;
      ctx.busy.track((async () => {
        const cap = <T>(q: Promise<T>, ms = 25000) => Promise.race([q, new Promise<null>((r) => setTimeout(() => r(null), ms))]); const R = await cap(ctx.when<RoadsApi>('roads')), V = R && (await cap(ctx.when<VehiclesApi>('vehicles'))); const D = R && (await loadTransit(ctx)); if (!R || !V || !D || dead) return; await cap(ctx.when('signals'), 6000);
        trams = new Trams(ctx, R, V, D.trams); all.push(...trams.list); core = (await cap(ctx.when<TrafficCore>('traffic'), 8000)) as TrafficCore | null; if (core) { trams.core = core; core.sim.hook.side = (g) => { try { return trams!.sideOf(g); } catch { return null; } }; core.sim.hook.onRails = (g) => trams!.acrossRails(g); core.sources.push((p) => trams!.obstacles(p)); core.others.push((f) => trams!.eachVehicle(f)); buses = new Buses(ctx, R, core, D.road); all.push(...buses.list); }
        pax = new Pax(ctx); trains = new Trains(ctx, R, D); void trains.load().catch((e) => console.warn('[transit] trains', e)); ctx.when<InteractApi>('interact').then((it) => { ride = new Ride(ctx, it, trams!, units, pax!); if (core) taxi = new Taxi(ctx, it, core); }).catch(() => {});
        const lines = [...D.trams.flatMap((t) => t.legs.map((g) => ({ mode: 'tram' as const, ref: t.ref, from: g.from, to: g.dest, pts: t.pts }))), ...D.road.map((r) => ({ mode: r.mode === 'trolleybus' ? ('trolleybus' as const) : ('marshrutka' as const), ref: r.ref, from: r.from, to: r.dest, get pts() { const o: number[] = []; for (const c of r.edges) { const p = R.graph.edge(Math.abs(c) - 1).pts; if (c > 0) o.push(...p); else for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); } return o; } }))];
        const api: TransitApi & Record<string, unknown> = {
          lines, near: (x, z, r) => all.filter((u) => Math.hypot(u.x - x, u.z - z) < r) as TransitUnit[],
          arrivals(x, z, r = 45, max = 6) {
            const o: Arrival[] = []; for (const L of trams!.lines) L.stops.forEach((s, i) => { if (Math.hypot(s.px - x, s.pz - z) > r) return; const at = s.s + 7, dest = L.leg(s.s + 30).dest as Names; let b: { dist: number; eta: number } | null = null; for (const t of trams!.list) { if (t.line !== L) continue; const d = L.norm(at - t.s); if (d > L.length - 30) { if (t.at && t.si === i) b = { dist: 0, eta: 0 }; continue; } let n = 0; for (const q of L.stops) if (L.norm(q.s - t.s) < d - 20) n++; const eta = d / 8 + n * 17; if (!b || eta < b.eta) b = { dist: d, eta }; } if (b) o.push({ mode: 'tram', ref: L.L.ref, dest, ...b }); });
            for (const b of buses?.list ?? []) for (const s of b.run.stops) { if (Math.hypot(s.px - x, s.pz - z) > r) continue; const d = b.run.cum[s.i] + s.s - b.s; if (d > 0) o.push({ mode: b.mode, ref: b.ref, dest: b.dest, dist: d, eta: d / 5.2 }); } o.sort((a, b) => a.eta - b.eta); const seen = new Set<string>(); return o.filter((a) => { const k = a.mode + a.ref + a.dest.uk; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, max);
          },
          get ride() { const u = ride?.unit; return u ? { unit: u as TransitUnit, stopsLeft: u.stopsLeft, next: u.next, metresToNext: u.toNext } : null; },
          board(id, o) { const u = all.find((q) => q.id === id); if (!u || !ride || !u.cars.length) return false; return o?.drive && u.mode === 'tram' ? ride.take(u as any) : ride.board(u); }, taxi: (to) => taxi?.call(to) ?? false,
          stats: () => ({ trams: trams!.list.length, tramsDrawn: trams!.list.filter((t) => t.cars.length).length, buses: buses?.list.length ?? 0, busesInTraffic: buses?.list.filter((b) => b.sim).length ?? 0, passengers: pax!.count(), trainCars: trains!.shown, msTrams: +trams!.ms.toFixed(2), msBuses: +(buses?.ms ?? 0).toFixed(2) }), soakStep: (dt: number) => trams!.soak(dt), soakReport: () => trams!.report(),
          fast(on: boolean) { if (ride) ride.fast = on; },
          /** debug / tests: jump a tram to a distance along its line */
          jump(ref: string, s: number) { const t = trams!.list.find((q) => q.ref === ref); if (!t) return null; for (const o of trams!.list) if (o !== t && !o.cars.length && Math.hypot(o.x - t.line.at(s, { x: 0, z: 0, tx: 0, tz: 0 }).x, o.z - t.line.at(s, { x: 0, z: 0, tx: 0, tz: 0 }).z) < 60) o.s = o.line.norm(o.s + 400), o.find(); t.s = t.line.norm(s); t.at = false; t.speed = 6; t.doorsOpen = false; t.dwell = 0; t.find(); const p = t.line.at(s, { x: 0, z: 0, tx: 0, tz: 0 }); t.x = p.x; t.z = p.z; return t.id; },
        }; ctx.provide('transit', api);
      })().catch((e) => console.error('[transit]', e)), 'transit');
    },
    update(dt, ctx) { if (!trams || dt <= 0 || errs > 60) return; const w = Math.max(ride?.warp ?? 1, taxi?.warp ?? 1); if (core) core.warp = w; safe('trams', () => trams!.update(dt, w)); safe('buses', () => buses?.update(dt, w)); if (core && buses) safe('station', () => (station ??= new Station(ctx, core!, buses!)).update(dt)); if (core && buses) safe('presence', () => (presence ??= new Presence(ctx, core!, trams!, buses!)).update(dt)); safe('trains', () => trains?.update(dt)); safe('ride', () => ride?.update(dt)); safe('taxi', () => taxi?.update(dt)); void ctx; },
    lateUpdate(dt) { if (pax) safe('pax', () => pax!.update(dt, all)); },
    dispose() { dead = true; trains?.dispose(); },
  };
}
