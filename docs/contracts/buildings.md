# buildings

All ~62k OSM buildings. Pipeline `pnpm exec tsx tools/pipeline/buildings/build.ts` → `public/data/buildings/`. Runtime `src/systems/buildings` (order 120).

## What this layer draws
Every element of `data/raw/osm/buildings.json` (ways, relations, `building:part` volumes), **including** polygon garages, `building=roof`/`carport` canopies, polygon kiosks, transformer boxes, storage tanks and silos, and everything attached to a building: shop signs, house-number and street plates on walls, balconies, AC units, drainpipes, entrance canopies + the bench beside a Soviet entrance door, facade gas pipes.
Not drawn: `amenity=shelter` nodes, kiosk *nodes*, free-standing fences/walls (props).
Skips every id in `ctx.use('landmarks')?.suppressed` (`w123` / `r45`) and centroids inside `cleared('buildings', x, z)`.

## Data
`index.json` (`BuildingsIndex`: families, streets, tile lists) · `t/<tx>_<tz>.json` 512 m tiles (`TileFile`) · `far/<tx>_<tz>.bin` · `addresses.json`. Types and field meaning: `src/systems/buildings/format.ts` (import it from pipelines too).

`addresses.json`:
```json
{ "streets": ["вулиця Дерибасівська", …],
  "items": [[x, z, streetIndex, "12", "w123456"], …],
  "names": [[x, z, "Назва", "w123", "shop|school|…"], …] }
```
x, z are world metres (building centroid). `streetIndex` −1 = unknown. Streets missing in OSM are inferred from the nearest named street.

## Service `buildings` (type `BuildingsApi` in `src/systems/buildings/api.ts`)
```ts
const b = ctx.use<BuildingsApi>('buildings');
b?.at(x, z)      // BuildingInfo | null: id, family, levels, height, houseNumber, street, name, district, baseY, topY
b?.near(x, z, r) // BuildingInfo[] with centroid inside r
await b.addressIndex()   // parsed addresses.json
b?.sillsNear(x, z, r)      // { x, y, z, heading }[]: middle of the TOP of ground-floor window sills
b?.yardWallsNear(x, z, r)  // YardWall[]: exposed walls that do not face a street
b?.passagesNear(x, z, r)   // YardPassage[]: centre line, width, street|yard at each end
```
In the last three `y` is absolute and `heading` is the compass direction the wall looks. `YardWall`: `id` (OSM id), `wall` (ring*1000+edge), ends `a`/`b` on the ground (left to right seen from the yard), `storeys[]` floor heights, `eave`, `doors[]` (door / shop / garage), `arches[]`. Computed on demand, cached per building: about 10 ms for a first r = 60 call in the centre, 0.2 ms after. Call them when a cell spawns, not per frame.

All of these except `addressIndex` only see loaded data tiles (≈ 1 km around `ctx.focus`).

## Collision
Group `buildings:<cx>_<cz>` (128 m chunks), footprints as `poly` tagged `building`, `ref` = BuildingInfo. Buildings with a carriage arch register wall segments instead, so the passage is open for walking and driving (usually 3 m wide, narrower where the mapped wall is short; ≤3.6 m high).

Collision covers ≈420 m around `ctx.focus`, loaded from the data tiles independently of the meshes. `collisionReady(x, z)` says whether the walls around a point are in. Passages are open in every ring edge their mouth touches. Canopies (`roof`) have none.

## Arches and what hangs on walls
Nothing wall-mounted may stand in front of a passage mouth, up to 2.4 m out. Use from `plan.ts` (pure, also for pipelines): `clearX` (nearest solid x beside an arch), `overArch`, `foreignCuts` (parts of a wall in front of an arch of another wall or of a neighbour), `galleryPosts(P, p, x0?, x1?)` and `galleryStair(P, p, y)`: where the posts and the outside stair of a built gallery really are. Tile field `Q` lists the mouths of neighbours' passages near a building.

`galleryStair` also keeps clear of other walls and of every built gallery round the corner, its own house's and the neighbours' (tile field `J`: `ax, az, bx, bz, depth` in cm, depth 0 = bare wall). It tries both ends, then slides along the wall in 0.45 m steps, then gives up (`null`). `hasGallery(b, P, i)` / `P.gal[i]` is the gallery rule. Galleries that courtyards places itself are not known here.

## Duplicates and overlapping volumes
A volume that OSM maps twice (over 93 % covered, same height) is left out of the tiles; its shops and entrances go to the twin. Dropped: `w29243612` (= `r5764257`), `w160085520` (= `w434926216`), `w299804075` (= `w299804074`). Where overlapping volumes share a wall plane the lower one is stepped back 7 cm.

The pipeline replaces tile files one by one (rename, index last) and leaves unchanged files alone.

## Adding / improving a style family
See the header of `src/systems/buildings/families/types.ts`.

## Levels of detail
By distance to the chunk edge: full to 58 m, lite to 190 m (same facades, small ornament dropped), then mid (flat facades), then far tiles. Far tiles are cut into 512 m cells (one draw each) and their index leaves out chunks that are shown closer. The coarse horizon version starts at 1,400 m. `?bldfull=1` uses full detail to 190 m, for comparison.

## Wall skins (`src/systems/buildings/skin.ts`)
`decayOf` gives 0..1 of lost plaster per family; the shader draws the edge from noise and starts at the plinth, sills, cornices, pipes and corners. `yardSkin` makes yard-side walls of `historic` / `moldavanka` houses poorer (bare limestone, dirty whitewash, patched plaster, brick infill). In mid geometry the layer byte is `layer + 32 * decay level (0..7)`.

## Shadows and draw cost
Real geometry casts only in sun cascades of radius ≤ 80 m and only from chunks within 60 m of `ctx.focus`; every other caster is a per-chunk proxy (footprint prism + roof, positions only). `draws` gives calls / triangles per pass (`main`, `shadow18` …). `?bldshadow=full` restores full-geometry shadows for comparison.

## Walkways, bridges and footprints (`tools/pipeline/buildings/walkways.ts`)
Before anything else the pipeline opens footprints that a mapped walkway crosses: a `highway=pedestrian` way under a low commercial volume loses its full width (15 m; `w332934138` «Аркадія Сіті» is now two buildings, `w332934138` and `w332934138~2`, both with `o`/owner id `w332934138`), a passage ending inside a shop or car park is cut open, a footway across a house becomes a normal passage, one across a shed removes the shed. The same knife cuts the legs of the Teshchyn bridge out of two houses. A key with `~n` is the n-th piece of a footprint. Houses under a viaduct deck end 1.3 m below it.

## Aprons
`a/<tx>_<tz>.json` (`ApronFile`, tiles listed in `index.json` `aprons`): paving between the mapped footway and the wall where the gap is under 4 m in `historic_center` and `moldavanka`, under 6 m in front of shopfronts elsewhere. Material = that of the footway in front (`paving_tiles`, `lava_slabs`, `asphalt_patched`), read from the drawn road tiles, so rerun the pipeline after a roads rebuild. Drawn inside the near and mid chunk meshes; a collision surface at terrain + 0.178 m (group of the chunk). Strips inside a landmark's cleared `roads` zone are left out.

## Buildings that are not houses
`src/systems/buildings/mass.ts` holds the silhouettes (domes, bell towers, stadium bowl, stands, minaret, station gable) for every LOD and the shadow proxy; `families/civic.ts` the near facades. Families added at the end of `FAMILIES`: `stadium`, `grandstand`, `sports_hall`, `prayer_house`, `synagogue`, `mosque`, `train_station`. Tile field `g`: prayer_house 1 = steeple, 2 = no cross; church 3 = free-standing bell tower; grandstand = outer edge facing the pitch. A landmark that replaces one of them only needs its id in `suppressOsm`.

## Names
`shops[].name`, `name` and `names` in the index are what the sign says: chains and brands are replaced by a Ukrainian generic («Взуття», «Аптека»); local names are kept as in OSM. Rules: `tools/pipeline/buildings/brands.ts`.
