// traffic — cars on the real lanes, obeying the real lights. Contract: docs/contracts/traffic.md
import type { GameContext, System } from '@/core/api';
import type { RoadsApi } from '@/systems/roads/api';
import type { VehiclesApi } from '@/systems/vehicles/api';
import { loadTransit } from '../transit/data';
import { TrafficCore } from './core';

export default function create(): System {
  let core: TrafficCore | null = null, dead = false, errs = 0;
  return {
    name: 'traffic', order: 205,
    init(ctx: GameContext) {
      if (ctx.debug.params.get('notraffic') === '1' || ctx.debug.params.get('vehdebug')) return;
      ctx.busy.track((async () => {
        const cap = <T>(q: Promise<T>) => Promise.race([q, new Promise<null>((r) => setTimeout(() => r(null), 25000))]);
        const R = await cap(ctx.when<RoadsApi>('roads')), V = R && (await cap(ctx.when<VehiclesApi>('vehicles'))); if (!R || !V) return console.warn('[traffic] no roads / vehicles: no traffic');
        await Promise.race([ctx.when('signals'), new Promise((r) => setTimeout(r, 6000))]); const D = await loadTransit(ctx); if (dead) return;
        core = new TrafficCore(ctx, R, V, D?.cross ?? [], D?.trams ?? []); ctx.provide('traffic', core);
        if (ctx.debug.params.get('traffictest') === '1') { const { runSoak } = await import('./pagetest'); void runSoak(ctx, core).catch((e) => console.error('[traffictest]', e)); }
      })().catch((e) => console.error('[traffic]', e)), 'traffic');
    },
    update(dt) { if (!core || errs > 20) return; try { core.update(dt); } catch (e) { if (errs++ < 5) console.error('[traffic]', e); } },
    dispose() { dead = true; core = null; },
  };
}
