// Roads: streets, sidewalks, paths, stairs, tracks, bridges, markings + the `roads` service (graph).
import type { GameContext, System } from '@/core/api';
import { loadService } from './service';
import { RoadLayer } from './layer';
import { Decks } from './decks';
import { fetchJson } from '@/core/net';
import type { Fill } from './mesh';

export default function create(): System {
  let layer: RoadLayer | null = null, decks: Decks | null = null;
  return {
    name: 'roads',
    order: 110,
    init(ctx: GameContext) {
      const graph = ctx.busy.track(loadService(ctx, (x, z) => layer?.raster(x, z) ?? -1).then((s) => { if (s) ctx.provide('roads', s); }).catch((e) => console.error('[roads] service', e)), 'roads graph');
      // Wait for the real ground, but do not hang forever when the terrain system is absent (isolated tests).
      const wait = ctx.has('terrain') ? Promise.resolve() : Promise.race([ctx.when('terrain').then(() => {}), new Promise<void>((r) => setTimeout(r, ctx.debug.params.get('sys')?.includes('terrain') === false ? 300 : 12000))]);
      ctx.busy.track(wait.then(async () => {
        const L = new RoadLayer(ctx), ix = await fetchJson<{ near: string[]; far: string[] }>('data/roads/tiles.json'); if (ix) L.setIndex(ix.near, ix.far);
        const fx = await fetchJson<{ fixes: { id: number; o: number[]; m: number[] }[] }>('data/roads/railfix.json').catch(() => null); if (fx) L.setFix(fx.fixes);
        const fl = await fetchJson<{ tiles: Record<string, Fill> }>('data/roads/fill.json').catch(() => null); if (fl) L.setFill(fl.tiles);
        layer = L; const D = new Decks(ctx, L); await graph; await D.load(); decks = D;
        ctx.bus.on('terrain:ready', () => { layer?.reset(); decks?.reset(); });
      }).catch((e) => console.error('[roads] layer', e)), 'roads layer');
    },
    update() { layer?.update(); decks?.update(); },
  };
}
