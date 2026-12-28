# Architecture

## Shape of the project

```
src/core/        engine contracts + boot loop (coordinator-owned; read api.ts first)
src/shared/      coords, rng, heightfield, geom — used by browser AND node pipeline
src/systems/<name>/index.ts   one folder per system; auto-discovered; default export = System or () => System
src/landmarks/<id>/           hand-built hero places (see "Landmarks")
tools/pipeline/<name>/        offline data steps (TypeScript, run with `pnpm exec tsx tools/pipeline/<name>/build.ts`)
tools/lib/       osm.ts (raw data loader, polygons), terrain.ts (node heightfield)
tools/shot.ts    screenshot tool (`pnpm -s shot ...`)
data/raw/osm/    raw OpenStreetMap dumps (already downloaded — do not re-download)
data/work/<you>/ scratch
public/data/<name>/   pipeline outputs served to the browser (you choose your own tile format)
public/assets/        models (.glb), baked textures
assets-src/<name>/    Blender scripts and sources for assets
docs/contracts/  one markdown file per published API
shots/<you>/     screenshots
```

**Vertical slices.** Each world layer owns its *whole* path: its pipeline step reading `data/raw/osm`, its own tile files under `public/data/<layer>/`, and its runtime system. There is no shared tile schema to fight over. What is shared is small and fixed: coordinates, the heightfield, the service interfaces in `src/core/api.ts`, and the style guide.

## Coordinates (src/shared/coords.ts)

- World space is metres, Y up. **+X = east, +Z = south** (north is −Z). Sea level is `y = 0`.
- Origin = Duke de Richelieu monument (`46.488, 30.741`). `geoToWorld(lat, lon)`, `worldToGeo(x, z)`.
- Heading is compass degrees, clockwise from north.
- World box: lat 46.32…46.62, lon 30.60…30.84 (≈ 18.4 × 33.4 km): the whole city from Chornomorka to Kryzhanivka, the port, the limans' southern ends, the airport and the 7th-km market.
- `CHUNK = 256` m. Chunk `(cx, cz)` covers `x ∈ [cx·S, (cx+1)·S)`, same for z; file names use `<cx>_<cz>`. Layers may use 512 / 1024 / 2048 for coarser data.

## Raw data (data/raw/osm/*.json) — see tools/lib/osm.ts

Overpass JSON. Ways carry inline `geometry` (lat/lon) **and** `nodes` (ids — shared node ids are how you find intersections). Counts: 62.7k buildings (20k with `building:levels`, 20.8k with house numbers, 769 `building:part`), 29.8k highway ways (5.7k named; `name` is Ukrainian, `name:ru` on 4k, `old_name` on 1.2k), 418 tram ways + 1174 rail, 33 tram and 14 trolleybus route relations, 19.5k area features (landuse, natural, leisure, water, man_made piers/breakwaters, 3.2k walls, 2.4k fences), 34.6k tagged nodes (1.9k trees, 1.6k crossings, 588 traffic signals, 757 bus stops, 406 tram stops, 3.9k gates, 2.5k staircase entrances, thousands of named shops/cafés/pharmacies, 271 memorials, 152 artworks), coastline, district boundaries (Приморський, Київський, Хаджибейський, Пересипський) and ~120 suburb/neighbourhood place nodes.

Attribution "© OpenStreetMap contributors (ODbL)" must be visible in the game UI.

## Terrain (src/shared/heightfield.ts)

One global heightfield: `public/data/terrain/meta.json` + `height.bin` (+ `water.bin` mask). Browser: `ctx.terrain.heightAt(x, z)`, `waterAt`. Node: `loadTerrain()` from `tools/lib/terrain.ts`. Until the terrain system has loaded, `ctx.terrain` is a flat stub (`ready === false`) — place things with whatever it returns and **re-place on bus `'terrain:ready'`** (or simply wait: `await ctx.when('terrain')` before building chunks). Pipelines should not bake absolute heights unless they re-run cheaply; prefer sampling at runtime.

Terrain edits: a landmark or layer that needs the ground reshaped (a stair ramp, a flattened square, a cutting, a quay) adds an entry to `data/terrain-edits/<name>.json` (format in `docs/contracts/terrain.md`) and the terrain pipeline applies it.

## Systems (src/core/api.ts, src/core/boot.ts)

```ts
export default function create(): System {
  return { name: 'roads', order: 110, init(ctx) { … }, update(dt, ctx) { … } };
}
```

- Auto-discovered from `src/systems/*/index.ts`. Folders starting with `_` are ignored (`_example` is a template).
- Order bands: 0–99 services · 100–199 static world · 200–299 living things · 300–399 gameplay/audio/HUD.
- Services: `ctx.provide('name', impl)`, `ctx.use('name')`, `await ctx.when('name')`. Core names with stubs: `terrain`, `time`, `gfx`, `collision`, `input`, `ui`, `player`. **Always read through `ctx` at call time** (stubs get replaced).
- Publishing a new service? Put its TypeScript interface in `src/systems/<you>/api.ts` and describe it in `docs/contracts/<you>.md`. Consumers import the *type* from your api.ts and get the instance with `ctx.use` / `ctx.when`.
- Events: `ctx.bus.on / emit`. Add event types by declaration merging on `Events` in `@/core/api`.
- Streaming: `ChunkStreamer` in `src/core/streamer.ts` (distance-sorted, LOD swap without popping, abort, busy tracking). Heavy mesh generation goes in workers (`src/core/workers.ts`).
- Fetching data: `fetchJson / fetchBin` from `src/core/net.ts` (missing file → `null`).
- `ctx.focus` is the point to stream around. `ctx.settings.viewScale` scales LOD distances, `ctx.settings.density` scales ambient counts.
- Debug URL params are listed at the top of `src/core/boot.ts`. `window.__odessa` is the context (with `.systems`, `.failed`, `.debugCam`).

### Camera & player

`ctx.player` (position, heading, mode, object, `teleport`). Whoever drives the camera calls `ctx.claimCamera('name')`; when `ctx.debug.freeCam` is true (screenshots) nobody but the debug camera may touch `ctx.camera`. Streaming and audio follow `ctx.focus`, which the player system must keep updated when it owns the camera.

### Collision is 2.5D (CollisionApi)

No triangle-mesh physics. The world is: terrain height + **surface patches** (bridge decks, stairs, piers, platforms — anything you can stand on that is not terrain) + **static shapes** (extruded polygons / circles / thick segments with a vertical span) + **dynamic circles** (vehicles, people). Every layer registers what it creates, grouped per chunk so it can be removed: `ctx.collision.addStatic('buildings:12_-4', shapes)`, `removeGroup(...)`. Buildings → footprint polys; trees/lamps/poles → circles; fences/walls → segments; parked cars → oriented polys.

## Rendering conventions

- three.js r188, `WebGLRenderer`, sRGB output. Units are metres. The atmosphere system owns tone mapping, sun/sky/fog, shadow cascades and post-processing.
- **Every material goes through `ctx.gfx.prepMaterial(m)`** once. Use the shared uniforms in `ctx.gfx.uniforms` (time, sun direction/colour, night factor, wind).
- Shadows: set `castShadow` / `receiveShadow` on near-LOD meshes only. Far LODs never cast.
- Night lights: there are far too many lamps for real lights. Register lamps with the `lights` service (published by atmosphere; see `docs/contracts/atmosphere.md`) which draws glow sprites + ground light pools and assigns a small pool of real lights to the nearest ones. Emissive materials should scale emission by `uNight`.
- World-space text (street plates, shop signs, house numbers, route cards) comes from the text atlas of the `textures` service — do not create a canvas texture per sign.
- Depth precision over 20+ km is tight. Anything coplanar with something else (road on terrain, markings on road, decals) must be offset in geometry (a few cm, growing with distance if needed) and/or use `polygonOffset`. Far LODs should bake overlays into one surface.

## Performance budget (target: 60 fps at 1440p on an Apple-silicon laptop, quality "high")

| | budget |
|---|---|
| Draw calls, whole frame | ≤ 1200 |
| Triangles, whole frame | ≤ 3.5 M |
| One layer's chunk, near LOD | ≤ 8 draw calls (merge by material), far LOD 1 |
| Main-thread work per frame per system | ≤ 1 ms average; chunk builds in workers; upload ≤ 1 chunk per frame |
| Instancing | mandatory for anything repeated: trees, lamps, benches, cars, people, windows-as-geometry |
| Memory | dispose geometries/textures on chunk unload; no leaks when crossing the city |

Print your numbers with `pnpm -s shot` and report them.

## Districts (public/data/districts.json) — published by the gazetteer

```json
{ "districts": [ { "id": "center", "kind": "historic_center", "name": "Центр", "nameRu": "Центр", "nameEn": "Historic Centre", "ring": [x0,z0,x1,z1,…] } ] }
```

`kind` ∈ `historic_center` (19th-c. grid inside Staroportofrankivska), `moldavanka` (1–2 storey courtyards), `old_suburb` (Slobodka, Peresyp, Blyzhni Melnytsi — mixed low historic/industrial), `stalinist` (1930–50s ensembles), `khrushchyovka` (Cheryomushki etc.), `panel` (Tairova, Kotovsky — 9/16-storey), `private` (single-family "частный сектор", dachas), `resort` (Arcadia, Fontan seaside, sanatoria), `port`, `industrial`, `modern` (new high-rise clusters), `park`, `village` (outside the city), `beach`. Helper `districtAt(x, z)` is published with it (`docs/contracts/gazetteer.md`). If the file is missing, fall back to tag-based heuristics.

`public/data/places.json` — gazetteer of named places (landmarks, squares, beaches, markets, stops) with world coordinates, names in uk/ru/en and OSM ids.

## Landmarks (src/landmarks/<id>/)

Hero places built by hand to match reality, replacing the generic procedural building.

```
src/landmarks/opera/manifest.json   { "id": "opera", "name": "Одеський театр опери та балету", "lat": 46.48545, "lon": 30.74125,
                                      "radius": 60, "suppressOsm": [ { "type": "way", "id": 123 }, … ], "loadDistance": 1500 }
src/landmarks/opera/index.ts        export default { build(ctx): Promise<LandmarkInstance> }
```

```ts
interface LandmarkInstance {
  object: THREE.Object3D;               // already positioned in WORLD space
  low?: THREE.Object3D;                 // optional cheap far version shown beyond ~400 m
  collision?: { statics?: StaticShape[]; surfaces?: SurfacePatch[] };
  update?(dt: number, ctx: GameContext): void;
  dispose(): void;
}
```

The `landmarks` system discovers manifests + modules with `import.meta.glob`, loads a landmark when `ctx.focus` is within `loadDistance`, registers its collision, and publishes the set of suppressed OSM ids (`ctx.use('landmarks').suppressed`, also written to `public/data/landmarks/suppress.json` for pipelines) so the buildings layer skips them. **Model to the real footprint**: read the building's ring (and any `building:part` volumes) from `data/raw/osm/buildings.json` and fit your geometry to it, so the landmark sits exactly where the map says. Geometry is procedural three.js or a Blender-scripted `.glb` in `public/assets/models/`.

## Who owns what

| Owner (agent) | Paths |
|---|---|
| coordinator | `src/core/**`, `src/shared/**`, `tools/lib/**`, `tools/shot.ts`, root config, `docs/ARCHITECTURE.md`, `docs/STYLE.md` |
| atmosphere | `src/systems/atmosphere`, `src/systems/post`, `src/core/renderer-config.ts`, `docs/contracts/atmosphere.md` |
| textures | `src/systems/textures`, `docs/contracts/textures.md` |
| terrain | `tools/pipeline/terrain`, `public/data/terrain`, `src/systems/terrain`, `data/terrain-edits/` (format owner), `docs/contracts/terrain.md` |
| sea | `tools/pipeline/sea`, `public/data/sea`, `src/systems/sea`, `src/systems/coast` |
| roads | `tools/pipeline/roads`, `public/data/roads`, `src/systems/roads`, `docs/contracts/roads.md` |
| buildings | `tools/pipeline/buildings`, `public/data/buildings`, `src/systems/buildings`, `docs/contracts/buildings.md` |
| vegetation | `tools/pipeline/vegetation`, `public/data/vegetation`, `src/systems/vegetation` |
| props | `tools/pipeline/props`, `public/data/props`, `src/systems/props` |
| infra | `tools/pipeline/infra`, `public/data/infra`, `src/systems/infra` |
| characters | `src/systems/characters`, `docs/contracts/characters.md` |
| player | `src/systems/player`, `src/systems/collision`, `src/systems/input`, `docs/contracts/player.md` |
| vehicles | `src/systems/vehicles`, `tools/pipeline/vehicles`, `public/data/vehicles`, `assets-src/vehicles`, `docs/contracts/vehicles.md` |
| ui | `src/systems/ui`, `src/systems/map`, `tools/pipeline/search`, `public/data/search` |
| audio | `src/systems/audio` |
| gazetteer | `tools/pipeline/gazetteer`, `public/data/districts.json`, `public/data/places.json`, `src/systems/gazetteer`, `docs/ODESSA.md`, `docs/contracts/gazetteer.md` |
| landmark agents | `src/systems/landmarks` (first landmark agent), `src/landmarks/<their ids>/`, `assets-src/<their ids>/`, `public/assets/models/<their ids>*` |

Later waves (traffic, transit, people, animals, gameplay, more landmarks, courtyards) get their own folders when they start.

## Landmark clear zones and suppression (all layers must respect)

A landmark manifest may also carry clear zones so generic content does not poke through hand-built places:

```json
"clear": { "buildings": [ [[lat,lon],[lat,lon],…] ], "vegetation": [ … ], "props": [ … ], "roads": [ … ], "vehicles": [ … ] }
```

The `landmarks` service exposes `suppressed: Set<string>` (keys like `"w123"`, `"r45"`, `"n67"` for OSM way / relation / node ids) and `cleared(layer: string, x: number, z: number): boolean`. Every world layer checks both on the main thread when it builds a chunk (`ctx.use('landmarks')` may be undefined — then nothing is suppressed). The same data is mirrored to `public/data/landmarks/zones.json` for pipelines.

## Cross-layer courtesy

- **Stand-in data is fine, floating is not.** Sample ground height at runtime (`ctx.collision.groundAt` / `ctx.terrain.heightAt`) rather than baking it, and rebuild on `'terrain:ready'`.
- **Interactables.** Anything the player can use registers with the `interact` service (published by the player system, `docs/contracts/player.md`).
- **Who draws what** — to avoid two layers drawing the same thing:
  - ground surface under everything, beaches' sand, lawns as ground colour → terrain
  - carriageways, sidewalks, kerbs, footpaths, steps, squares/pedestrian areas, rails & track bed, bridges, road markings, manholes → roads
  - sea, limans, ponds, piers, breakwaters, quays, ships at anchor → sea / coast
  - trees, shrubs, hedges (barrier=hedge), flowerbeds, grass tufts, vines → vegetation
  - street lamps, all overhead wires and their poles, traffic lights, road signs, billboards, street-name plates on poles → infra
  - benches, bins, shelters, kiosks, walls/fences/gates, playgrounds, pitches' equipment, dumpsters, generic monuments, yard clutter → props
  - everything attached to a building (signs, house-number plates, balconies, AC units, drainpipes, entrance canopies, gas pipes on facades) → buildings
  - parked and moving vehicles → vehicles (and later traffic / transit)
