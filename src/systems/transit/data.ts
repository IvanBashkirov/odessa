// transit.json, loaded once for both systems. Stale data (the roads graph was rebuilt) is derived again from the live graph.
import type { GameContext } from '@/core/api';
import type { RoadsApi } from '@/systems/roads/api';
import { fetchJson } from '@/core/net';
import { signature, type TransitData } from './derive';

let once: Promise<TransitData | null> | null = null;
export function loadTransit(ctx: GameContext): Promise<TransitData | null> {
  return (once ??= (async () => {
    const [R, D] = await Promise.all([ctx.when<RoadsApi>('roads'), fetchJson<TransitData>('data/traffic/transit.json').catch(() => null)]);
    if (D && D.sig === signature(R)) return D;
    console.warn('[transit] transit.json is out of date: run tools/pipeline/traffic/build.ts'); await new Promise((r) => setTimeout(r, 50));
    try { const { deriveTransit } = await import('./derive'); return deriveTransit(R); } catch (e) { console.error('[transit]', e); return D ? { ...D, trams: [], road: [], cross: [] } : null; }
  })());
}
