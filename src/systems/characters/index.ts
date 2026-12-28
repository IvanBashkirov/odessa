// The people of Odessa: bodies, clothes, movement. Placement and behaviour belong to others. Contract: docs/contracts/characters.md
import type { GameContext, System } from '@/core/api';
import type { CharactersApi, CharacterSpec, ClipName } from './api';
import { CLIP_INFO, rigStride } from './clips';
import { Crowd } from './crowd';
import { Hero, HeroBones } from './hero';
import { Looks, rigOf, scaleOf } from './looks';
import { makeMaterials, Palette } from './material';
import { ARCHETYPES, randomSpec } from './wardrobe';
import { PART_NAMES } from './partnames';
import { PLAYER_LOOKS } from './playerlooks';

export default function create(): System {
  let crowd: Crowd | null = null, bones: HeroBones | null = null, stage: { update(dt: number): void } | null = null;
  return {
    name: 'characters', order: 90,
    init(ctx: GameContext) {
      const looks = new Looks(), pal = new Palette(), hb = (bones = new HeroBones()); crowd = new Crowd(ctx, looks, pal);
      const mats = makeMaterials(ctx, pal, hb.uniform, crowd.bank.uniform, crowd.instU); crowd.init(mats);
      const strideOf = (s: CharacterSpec, c: ClipName) => (CLIP_INFO[c]?.stride ? rigStride(rigOf(s), c) * scaleOf(s) : 0);
      const api: CharactersApi = {
        create: (spec) => new Hero(spec, looks, hb, pal, mats, (p) => ctx.busy.track(p, 'character')),
        randomSpec, playerLooks: PLAYER_LOOKS, archetypes: ARCHETYPES, clips: CLIP_INFO, parts: PART_NAMES, strideOf,
        rateFor: (s, c, v) => { const st = strideOf(s, c); return st ? (v * CLIP_INFO[c].duration) / st : 1; }, crowd,
      };
      ctx.provide<CharactersApi>('characters', api);
      if (ctx.debug.params.has('chardebug')) ctx.busy.track(import('./stage').then((m) => { stage = m.makeStage(ctx, api); }), 'chardebug').catch((e) => console.error('[characters] stage', e));
    },
    update(dt) { stage?.update(dt); },
    lateUpdate(dt) { bones?.next1(); crowd?.update(dt); },
  };
}
