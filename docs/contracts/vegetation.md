# `vegetation` service — contract

Owner: vegetation. Types: `src/systems/vegetation/api.ts`. Species list: `src/systems/vegetation/species.ts` (dependency-free, usable in node).

```ts
import type { VegetationApi } from '@/systems/vegetation/api';
const veg = ctx.use<VegetationApi>('vegetation');   // provided at init; empty until its tiles have loaded
```

| call | use |
|---|---|
| `treesNear(x, z, r, visit)` | loaded trees within r metres: `{x,y,z,species,height,crownRadius,trunkRadius,crownBase}` (`crownBase` = height of the lowest leaves above ground). The object is reused, so copy what you keep |
| `nearestTree(x, z, maxDist = 60)` | copy of the nearest tree, or `null`. For perching birds, cicadas, somebody leaning on a trunk |
| `canopyAt(x, z)` | 0 open sky … 1 under dense crowns. People look for shade with this; rain can be thinned with it |
| `greeneryAt(x, z)` | 0…1 within 60 m. Volume of cicadas / sparrows |
| `addPlanting(group, plants)` / `removePlanting(group)` | your own plants, see below |

Trees are known up to about 1.7 km from the focus (times `viewScale`). Trunks are collision circles tagged `'tree'`, hedges are segments tagged `'hedge'`, both registered within 160 m of the focus.

## Adding planting (landmarks, squares, props)

```ts
veg.addPlanting('landmark:opera', [
  { x, z, species: 'plane', scale: 1.1, pit: true },
  { x, z, species: 'thuja', scale: 0.7 },
  { x, z, species: 'hedge', rot },           // 1.5 m module, length along local +x; place every 1.38 m
  { x, z, species: 'ivy', rot },             // hangs on a wall; rot = Math.atan2(nx, nz) of the outward wall normal
  { x, z, species: 'petunia', y: 41.2 },     // `y` overrides the terrain height (planters, terraces)
]);
```
Calling it again with the same group replaces it. It is safe before loading has finished (it is queued). Planting ignores clear zones, so a landmark can clear an area and plant it itself.
Species: plane acacia chestnut linden sophora maple poplar silverPoplar willow birch pine umbrellaPine thuja spruce apricot cherry walnut mulberry oak oleaster yardAcacia yardMulberry yardWalnut yardApricot · tamarisk lilac privet hedge scrub undergrowth reed ivy pergola · rose canna petunia marigold salvia.
The last five are drawn only within about 70 m.

## Keeping an area free
Put a ring in your landmark manifest under `clear.vegetation`. It is honoured at run time and, after a rebuild, in the pipeline.

## Crowns, sight lines, clearance
`CROWN_BASE` in `species.ts` is the lowest leaf at scale 1 (plane 5.3, acacia 4.7, chestnut 4.6, linden, sophora 4.5, maple 4.4, oak 4.0, walnut 3.4, mulberry 3.2 m); the generator keeps every leaf above it, and `treesNear().crownBase` is that times the scale. `tools/pipeline/vegetation/clear.ts` runs after a spot is accepted, so positions never move:
- `VIEWS`: approach point → landmark front. Trees in the middle of a view are left out, those on its edge get the slim crown (`row: true` = slim a street row but do not empty it). Add a line there to open a new view.
- Bridge decks (`roads/bridges.json`, `roads/decks.json`, Teshchyn bridge): slim, shorten or drop.
- Lamp heads, signals, billboards (`infra/tiles`): lift, slim, shorten; a tree in front of a billboard goes. Plane avenues (`vault`) give way only to heads within 3.2 m of the stem.
- Mapped rows lose one tree in five, generated street rows one in ten (not the plane avenues); no generated tree within 8 m of a mapped one.

## Pipeline
`pnpm exec tsx tools/pipeline/vegetation/build.ts` (about 30 s, one thread) reads OSM, `public/data/roads/graph.*` and `mask/`, `districts.json`, `public/data/courtyards/t/*`, terrain and landmark zones. Re-run it when any of those change.

## Files (public/data/vegetation)
| file | content |
|---|---|
| `index.json` | `{ near: ["cx_cz"…], far: […], counts }` |
| `n/<cx>_<cz>.bin` | 512 m tiles, everything |
| `f/<cx>_<cz>.bin` | 2048 m tiles, a thinned subset of trees for the distance |

Little endian. Header `u32 count, u32 countWithoutSmallPlants`, then 10 bytes per plant:
`u16 x, u16 z` (tile-local, tile size / 65536) · `u8 species` · `u8 variant (bits 0–1) | flags << 2` (1 whitewashed, 2 pit, 4 iron grate, 8 slim crown ×0.68) · `u8 scale` (0.35…1.65) · `u8 rotation` (0…2π) · `u8 tint` · `u8` reserved. Heights are sampled at run time.

## Debugging
`?vegdebug=1` shows every species and variant on a deck at y = 500 with 1.8 m red posts: `--camw 45,502,40,0,8 --query vegdebug=1 --sys atmosphere,post,vegetation`. `window.__veglineup` gives the x of each species.
`ctx.systems.vegetation.stats` gives live counts; `drawTris/draws` and `shadowTrisPeak/shadowDrawsPeak` are what vegetation submits per frame.

## Enclosed yards
Inside a courtyards ring that is not Soviet, ordinary trees become yard trees: pruned high (lowest leaves above about 3.25 m) and at most 2.8 m in radius. The clearance to the ring, less 1.35 m where there are galleries, decides between a full crown, a slim one (`slim: true`) and no tree. This applies to the pipeline and to any `addPlanting` group named `courtyards:<cx>_<cz>`; other groups are planted as given. Keep yard tree scale at 1 or more. `STORY` in `species.ts` lists authored spots kept free (opening platform, grandma's yard and the way in from its arch).

## Grass tufts
Terrain draws the short blades (`terrain-grass`). Vegetation adds sparse taller tufts within 32 m (`grass.ts`; density 0.1 on lawn, about 0.25 on steppe, meadow and cemetery, thinner on slopes, none on classes 17–19), coloured from the ground palette. None grow on road or pedestrian paving, landmark `clear.vegetation` rings, or courtyards paving and trodden strips, except rare small weeds in the outermost half metre of asphalt, concrete and yard paving. Earth yards are bare except along the walls. They are drawn last and do not write depth, so ambient occlusion ignores them.

## Cost and shadows
Mesh to 31 m, light mesh to 105 m, 2-triangle cards to 1.7 km, thinned cards beyond. All mid cards are one draw, all far cards another (`cards.ts`: cells in view are copied into one buffer when the camera turns about 3° or moves 10 m). Meshes cast no shadow; one card mesh casts for every cascade, one draw each. Sun flecks are one gap pattern across the sun, shared by all crowns (`vegGap` in `materials.ts`).

Quality `low`: the same card mesh casts into its single cascade (one draw).

## Levels of detail
Mesh levels change card by card: every leaf card shrinks or grows around its own centre (`aC` attribute, card corner offsets), so there is no dither pattern. The same term shrinks cards about to touch the camera, within about 2.8 × the card's half diagonal. Cards at a distance dissolve with a leaf-sized noise.

## Night
The post pass recovers albedo from the scene colour and multiplies lamp light into it, so `nk` in `materials.ts` lifts and warms the outer leaves as `uNight` rises and holds back the inside of the crown.
