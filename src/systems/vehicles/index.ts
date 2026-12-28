// vehicles — the fleet, how it drives, and the parked cars that line every street. Contract: docs/contracts/vehicles.md
import type { GameContext, System } from '@/core/api';
import { Fleet } from './fleet';
import { Parked } from './parked';
import { VehicleService } from './service';
import { buildStage } from './stage';

export default function create(): System {
  let fleet: Fleet, parked: Parked | null = null, svc: VehicleService | null = null;
  return {
    name: 'vehicles', order: 210,
    init(ctx: GameContext) {
      fleet = new Fleet(ctx);
      ctx.busy.track((async () => {
        if (!(await fleet.load())) return;
        const P = ctx.debug.params, dbg = P.get('vehdebug'); parked = new Parked(ctx, fleet); svc = new VehicleService(ctx, fleet, parked); ctx.provide('vehicles', svc);
        if (dbg) { buildStage(ctx, fleet, dbg); return; }
        if (P.get('vehtest')) { const { runTest } = await import('./selftest'); void runTest(ctx, svc).catch((e) => console.error('[vehtest]', e)); return; }
        if (P.get('noparked') !== '1') { await parked.load(); await new Promise<void>((ok) => { const t0 = performance.now(); const q = () => (parked!.idle || performance.now() - t0 > 6000 ? ok() : void setTimeout(q, 100)); q(); }); }
      })().catch((e) => console.error('[vehicles]', e)), 'vehicles');
    },
    update(dt, ctx) { if (!svc) return; svc.update(dt); if (!ctx.debug.params.get('vehdebug')) parked!.update(dt); },
  };
}
