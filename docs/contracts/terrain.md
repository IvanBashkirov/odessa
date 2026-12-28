# Terrain contract

Owner: terrain. Pipeline `tools/pipeline/terrain`, data `public/data/terrain`, runtime `src/systems/terrain`, edits `data/terrain-edits`.

```
pnpm exec tsx tools/pipeline/terrain/build.ts           # re-run any time (safe in parallel: atomic writes)
pnpm exec tsx tools/pipeline/terrain/build.ts --fresh   # also redo the cached DEM clean-up stage
```
`--no-cover` skips the slow ground-cover stage: enough while you iterate on heights. `--cover-only` rewrites only the ground cover for the published heights (`height.bin`, `water.bin`, `meta.json` stay byte-identical).

Re-run it after you add or change a file in `data/terrain-edits/`. The slow DEM stage is cached in `data/work/terrain`.

## Reading heights
- Browser: `await ctx.when('terrain')`, then `ctx.terrain.heightAt(x,z)`, `normalAt`, `waterAt` (0 land, 1 sea, 2 inland water).
  Extras: `import type { TerrainService } from '@/systems/terrain/api'` → `coverAt(x,z): number`, `waterBodies`, `waterLevelAt(x,z)` (NaN on land), `coverNameAt`, `field` (the raw Heightfield).
- Node: `loadTerrain()` from `tools/lib/terrain.ts`.

## Terrain edits — `data/terrain-edits/<your-name>.json`
One file per owner. Files are applied in alphabetical order; inside a file in array order (or by optional `"order"` number across all files, default 0, ascending).
Points are `[lat, lon]`; put `"space": "world"` on an edit to give `[x, z]` metres instead. Heights are metres above sea level.

```json
{ "edits": [
  { "id": "duke-square", "op": "flatten", "ring": [[46.4885,30.7408],[46.4886,30.7416],[46.4880,30.7418],[46.4879,30.7409]],
    "height": 40.5, "feather": 8 },

  { "id": "stairs-bed", "op": "ramp", "ring": [[…],[…],[…],[…]],
    "from": { "at": [46.4886,30.7413], "height": 40.2 }, "to": { "at": [46.4897,30.7431], "height": 11.5 }, "feather": 6 },

  { "id": "dip", "op": "raise", "ring": [[…]], "delta": -1.5, "feather": 12 },

  { "id": "descent", "op": "cut", "line": [[46.4861,30.7467],[46.4871,30.7481]], "heights": [36, 14],
    "width": 12, "feather": 10, "mode": "both" },

  { "id": "plaza-ground", "op": "cover", "ring": [[…]], "cover": "concrete" }
] }
```

| op | meaning |
|---|---|
| `flatten` | inside `ring` → `height` (number, or `"auto"` = median of the ground inside) |
| | a `flatten` that would lower the ground by more than 25 m on average is skipped with a warning |
| `ramp` | inside `ring` → linear from `from.height` to `to.height` along the from→to axis (clamped at the ends) |
| `raise` | adds `delta` (negative lowers) |
| `cut` | road bed along `line`, full `width`; `heights` one per point (omit = smoothed existing ground). |
| `cover` | sets the ground-cover class (name from the table below); no height change |

Common fields: `feather` (m, default 8) = distance OUTSIDE the ring/bed over which it blends back to natural ground (0 = hard edge; the grid is 8 m, so anything steeper than one cell must be your own geometry). `mode`: `"set"`/`"both"` (default), `"min"` (only lowers), `"max"` (only raises). `"land": true` forces the ring to be land in the water mask (made-ground, wide moles); `"land": false` + `raise`/`flatten` below 0 makes it sea.

## Files in public/data/terrain
| file | content |
|---|---|
| `meta.json` + `height.bin` | `HeightfieldMeta` + Uint16 LE grid, 8 m, see `src/shared/heightfield.ts` |
| `water.bin` | Uint8, same grid: 0 land, 1 sea, 2 inland water |
| `waterbodies.json` | `{ bodies: [{ id:"w123"\|"r45", name, kind, level, area, outer:[x,z…], holes:[[x,z…]…] }] }`; `level` = surface height (m). `height.bin` holds the bed below it. Kuyalnik liman is genuinely BELOW sea level — do not draw the y=0 sea plane over cells whose `waterAt` ≠ 1 |
| `cover.json`, `cover8.bin`, `cover/<cx>_<cz>.bin` | ground-cover classes, see below |
| `far.bin` | coarse surroundings used beyond the grid |

## Shore
Sea is where `waterAt === 1`; y = 0 crosses at the OSM coastline. Beaches slope up from there, sea floor −0.4 m near shore → about −12 m at 1.5 km.
Port quays: land is +2.2 m, floor drops to about −6 m in the next grid cell. Because the grid is 8 m the ground slopes inside that one cell; the coast layer covers it with its quay slab/wall along the coastline.

## Ground cover (`coverAt`)
0 seabed · 1 sand · 2 sand_wet · 3 clay_cliff · 4 steppe · 5 lawn · 6 forest · 7 earth (default city ground) · 8 garden (private yards) · 9 concrete (industrial/port) · 10 ballast (railway) · 11 cemetery · 12 farmland · 13 salt_mud · 14 construction · 15 meadow · 16 rock · 17 lawn_mown (level mapped lawns in the historic centre; an edit may still say `lawn`) · 18 yard (open ground between apartment blocks: worn grass with trodden paths, mixed in the shader) · 19 yard_paved (port yards: patched asphalt)

`cover.json` + `cover/<tx>_<tz>.bin`: 1024 m tiles, 512×512 cells of 2 m, row-major from the north-west, run-length encoded as `[class u8][run length LEB128]`; cell (0,0) is centred on the tile's corner. `cover8.bin` is the same on the 8 m height grid.
Classes 1, 5, 6, 15 etc. are only the GROUND colour: grass tufts, trees and paving come from their own layers. Class list and colours: `src/systems/terrain/classes.ts`.

### Which surface is underfoot
`roads.surfaceAt(x, z)` answers first: its `kind` is a paving name, or **null** where there is no road, path or plaza. It knows nothing of cover classes. When it is null, use `terrain.coverAt` / `coverNameAt`. Classes 17–19 sound like: 17 `lawn_mown` → grass, 18 `yard` → dirt, 19 `yard_paved` → asphalt.

## Rendering notes for other layers
- The ground mesh follows `heightAt` within 1–2 cm to ~200 m. Beyond 160 m it is drawn progressively lower (0.5 mm per metre, max 1.6 m, never below +0.3 m) so draped roads stay on top.
- The ground is one group `terrain` of three instanced meshes (128 m patches of 8 m cells, doubling with distance from 500 m and morphing, no cracks; twisted 64 m blocks use 4 m or 2 m cells). Patches are frustum-culled on the CPU before drawing. polygonOffset is 0.
- Only 64 m blocks with a slope above 0.28 and more than 4 m of relief cast shadows; flat ground only receives. Casters are sunk 8 cm (near cascades) or 40 cm (widest).
- `terrain-grass`: blades within 24 m by cover class, no shadows cast, no depth written, renderOrder 40 (so the ambient occlusion pass does not blacken them). Density follows `settings.density` live; rough grass thins with slope and near bare ground. They skip `roads.surfaceAt` surfaces, paved courtyard strips and, except on lawns, landmark `vegetation` clear zones. Paving laid less than ~5 cm above a lawn needs one of those.
