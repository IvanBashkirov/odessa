// People: the life of the streets. Contract: docs/contracts/people.md
import type { GameContext, System } from '@/core/api';
import type { CharactersApi } from '@/systems/characters/api';
import type { PeopleApi } from './api';
import { Market } from './market';
import { Scenes } from './scenes';
import { Places } from './places';
import { makeService } from './service';
import { Shore } from './shore';
import { HAND } from './sites';
import { Spots } from './spots';
import { Things } from './things';
import { Voice } from './voice';
import { World } from './world';

export default function create(): System {
  let step: ((dt: number) => void) | null = null;
  return {
    name: 'people', order: 230,
    init(ctx: GameContext) {
      ctx.when<CharactersApi>('characters').then((ch) => {
        const w = new World(ctx, ch), things = new Things(ctx), scenes = new Scenes(w, things), spots = new Spots(w, scenes), places = new Places(w, spots, scenes), market = new Market(w, things), more = [new Market(w, things, 'hist', 'market'), new Market(w, things, 'vokzal')], shore = new Shore(w, scenes), voice = new Voice(w, market), api = makeService(w, scenes, voice) as PeopleApi & { tick(): void };
        for (const s of HAND) scenes.site(s); w.onJump = () => { scenes.reset(); spots.reset(); market.reset(); more.forEach((m) => m.reset()); shore.reset(); };
        ctx.bus.on('time:set', () => { w.clear('ambient'); w.onJump?.(); }); ctx.bus.on('settings:changed', (e) => { if (e.key === 'density' || e.key === 'quality') { w.clear('ambient'); w.onJump?.(); } });
        const parts: [string, (dt: number) => void][] = [['world', (d) => w.update(d)], ['scenes', (d) => scenes.update(d)], ['places', (d) => places.update(d)], ['spots', (d) => spots.update(d)], ['market', (d) => market.update(d)], ['newMarket', (d) => more[0].update(d)], ['kiosks', (d) => more[1].update(d)], ['shore', (d) => shore.update(d)], ['voice', (d) => voice.update(d)], ['follow', () => api.tick()]], bad = new Map<string, number>(); let ms = 0;
        step = (dt) => { if (!ctx.terrain.ready || !ctx.has('collision')) return; const t0 = performance.now(); for (const [n, f] of parts) { if ((bad.get(n) ?? 0) > 20) continue; try { f(dt); } catch (e) { const k = (bad.get(n) ?? 0) + 1; bad.set(n, k); if (k < 3) console.error(`[people] ${n}`, e); } } ms = ms * 0.95 + (performance.now() - t0) * 0.05; w.stats.ms = ms; };
        ctx.provide<PeopleApi>('people', api); (window as unknown as { __people: unknown }).__people = { w, scenes, spots, places, market, shore, voice, things, more };
      }).catch((e) => console.error('[people]', e));
    },
    update(dt) { step?.(dt); },
  };
}
