# gazetteer — districts and named places

Owner: gazetteer agent. Order 15. Data: `public/data/districts.json`, `public/data/places.json`. Lore: `docs/ODESSA.md`.

## Pipelines (node)

```ts
import { districtAt } from '../gazetteer/lib.ts';      // from tools/pipeline/<you>/
const d = districtAt(x, z);                              // world metres → District | undefined (undefined only outside the world box)
d?.kind; d?.hints.buildings;                             // [['dokhodnyi', .52], …] → weighted(rng, …) from src/shared/rng.ts
```

## Browser

```ts
import type { GazetteerApi } from '@/systems/gazetteer/api';
const gaz = await ctx.when<GazetteerApi>('gazetteer');   // provided once both files are loaded (missing files → empty, never throws)
gaz.districtAt(x, z); gaz.district('pryvoz'); gaz.styleHints('pryvoz' /* or a kind */);
gaz.places; gaz.place('duke'); gaz.search('привоз');
gaz.nearestPlace(x, z, ['monument', 'sculpture'], 80); gaz.placesNear(x, z, 300);
```

Events: `'district:enter' { district, previous? }` (focus stayed 1.2 s in another district) and `'place:near' { place, distance }` (rank 1–3 places; each at most once per 5 min). Import `@/systems/gazetteer/api` for the typings.

## districts.json

`{ version, kinds: { <kind>: StyleHints }, districts: District[] }`. Polygons cover the whole world box without gaps or overlaps. `ring` = outer ring `[x0,z0,…]`, unclosed. `holes` = enclosed districts that have their own entry; the array is sorted **smallest first**, so "first ring that contains the point" is also correct if you ignore holes. A district in several pieces has ids `x`, `x~2`, `x~3` with the same name and hints; use `id.split('~')[0]` as the stable key.

`kind` ∈ historic_center · moldavanka · old_suburb · stalinist · khrushchyovka · panel · private · resort · port · industrial · modern · park · village · beach · **water** (sea, limans: added to the list in ARCHITECTURE.md).

`hints` (type `StyleHints` in `src/systems/gazetteer/index-lib.ts`):

| field | meaning |
|---|---|
| `buildings` | building-family mix; ids are specified in ODESSA.md §2 |
| `storeys` | typical range; use only where OSM has no `building:levels` |
| `facades`, `roofs` | sRGB hex with weights |
| `trees` | street-tree mix; ids in ODESSA.md §3 |
| `pavement` | lava · tile_fem · asphalt · dirt · cobble · granite · concrete |
| `cars` | soviet · old_foreign · modern · suv · premium · van · truck |
| `lamps` | historic_iron · wall_bracket · sodium_mast · led_mast · wood_pole · park_globe · floodlight · none |
| `people` | pedestrians per 100 m of street at 08:00, 14:00, 19:00, 23:00 (August; interpolate) |
| `sound` | ambient bed ids, strongest first |
| `fence` | gate_iron · low_metal · metal_sheet · stone_wall · concrete_panel · park_iron · null |
| `wear` | 0–1 ageing: peeling plaster, DIY glazing, patches |

The kind is a prior, not a verdict: OSM `building:levels` and the footprint win for a single building (a 12 × 60 m bar in a `private` district is an apartment block).

## places.json

`{ version, places: Place[] }`, type `Place` in `src/systems/gazetteer/api.ts`: names uk/ru/en/nick, `osm` key, `building` footprint key, `x,z`, `r`, `about`, `look` (modeller's note), `rank` 1–5, flags `gone`, `approx`, `auto` (text generated from tags).

## Also here

- `src/systems/gazetteer/phrases.ts` — phrase book: `PHRASES: { group, text, gloss, tone }[]`, `GROUPS`. For NPC barks and subtitles (`ctx.ui.subtitle(speaker, text, gloss)`).
- `src/systems/gazetteer/triggers.ts` — memory triggers: `TRIGGERS: { what, system[], where }[]`.

Rebuild: `pnpm exec tsx tools/pipeline/gazetteer/build.ts [districts|places|doc|all]` (≈ 10 s). Debug maps in `shots/gazetteer/`.
