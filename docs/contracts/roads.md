# `roads` service — contract

Owner: roads agent. Types: `src/systems/roads/api.ts` (RoadsApi, RoadEdge, WalkEdge, TransitRoute…). Implementation of the
graph (pure TypeScript, no three.js, works in browser, worker and node): `src/systems/roads/graph.ts`.

```ts
import type { RoadsApi } from '@/systems/roads/api';
const roads = await ctx.when<RoadsApi>('roads');      // or ctx.use<RoadsApi>('roads') (undefined until the graph is loaded)
```
Node pipelines: `import { loadRoads } from '../roads/lib.ts'; const { graph, walk, tracks, routes, junctions } = loadRoads();`
(reads `public/data/roads/graph.json` + `graph.bin`; run `pnpm exec tsx tools/pipeline/roads/build.ts --graph` if missing).

Conventions: world metres, `+X` east, `+Z` south. Polylines are flat `[x,z,x,z,…]`. **Right-hand traffic.** "Left/right" of an
edge is as seen travelling a → b. Right-hand normal of tangent `(tx,tz)` is `(-tz, tx)`.

## Street graph — `roads.graph`

| call | returns |
|---|---|
| `graph.edgeCount`, `graph.nodeCount`, `graph.nodeX[n]`, `graph.nodeZ[n]` | arrays |
| `graph.edge(i)` | `RoadEdge` (cached object: class, names, width, lanesF/lanesB, speed, surface, flags, `pts`) |
| `graph.edgesAt(n)` | `Uint32Array` of edge ids touching node n |
| `graph.sample(i, s)` | `Sample {x,y,z,tx,tz}` at distance s from a. `y` is **NaN when on terrain** → use `roads.groundHeight(x,z)`; number on bridges/ramps |
| `graph.laneCount(i)` | lanesF + lanesB |
| `graph.laneDir(i, lane)` | `1` (a→b) or `-1` |
| `graph.laneAt(i, lane, s)` | `Sample` for a driver: `s` and tangent are **in the lane's own direction of travel** |
| `graph.sideAt(i, side, s, off)` | point `off` metres outside the kerb on side `'L'|'R'` (negative = in the carriageway) with tangent; `s` along a→b |
| `graph.openSpans(i, side)` | `[s0,s1,…]` stretches of kerb free of junctions, driveways, crossings and stops → trees, lamps, parked cars |
| `graph.trim(i, end)` | metres from node `'a'|'b'` to the stop line / kerb return |
| `graph.turns(i, dir)` | `Turn[]` legal continuations when leaving edge i travelling `dir` (one-ways and restrictions respected) |
| `graph.connector(i, laneI, j, laneJ)` | `Float32Array` smooth curve from the end of lane I to the start of lane J through the junction |
| `graph.signalAt(i, dir)` | `null` or `{ junction, phase: 0|1 }` for the light that controls the end of edge i travelling `dir` |
| `graph.edgesIn(x, z, r)` | edge ids within r metres |
| `graph.isDrivable(edge)` | not pedestrian / track-only / restricted |

Lane numbering: lanes `0 … lanesF-1` go a→b, lane 0 next to the **right kerb**; lanes `lanesF … lanesF+lanesB-1` go b→a, `lanesF`
being next to *their* right kerb. Parking lanes (`parkL/parkR`, 2.1 m) sit between lane 0 and the kerb and are already excluded.

```ts
const e = graph.edge(i);
const p = graph.laneAt(i, 0, 12);                      // 12 m into the right-most lane
car.position.set(p.x, isNaN(p.y) ? roads.groundHeight(p.x, p.z) : p.y, p.z);
const next = graph.turns(i, 1).filter(t => Math.abs(t.angle) < 30)[0];
```

**Signals.** `roads.junctions[]` are clusters of OSM traffic-signal nodes. Everyone uses the same clock so lamps, cars and pedestrians agree:
`graph.signalState(junctionId, phase, ctx.elapsed)` → `'green'|'yellow'|'red'` (pedestrians cross a road while its own phase is red).

## Walking network — `roads.walk`

Sidewalk centrelines on both sides of each street, joined round corners and by crossings, plus footways, park paths, steps, pedestrian streets.
`walk.edge(i)` → `WalkEdge {kind, width, pts, road, junction}`; `walk.edgesAt(n)`, `walk.sample(i, s)`, `walk.nearest(x, z, maxDist)`,
`walk.edgesIn(x, z, r)`. Random walkers: pick next edge at each node; `kind==='crossing'` with `junction>=0` → wait for the light.

## Service helpers

- `roads.nearest(x, z, 40, {named:true, noService:true})` → `{edge, s, dist, x, z, side}`
- `roads.streetName(x, z)` → `{uk:'вулиця Пушкінська', ru, en, old}` for the HUD
- `roads.route(from, to, 'car'|'foot')` → `{pts, length, edges}` (A*, car = travel time, honours one-ways)
- `roads.surfaceAt(x, z)` → `{kind:'asphalt'|'sett'|'slabs'|'tiles'|'concrete'|'dirt'|'gravel'|'ballast'|'grass'|null, zone, lift}`
  Lifts above the terrain: carriageway 0.05, sidewalk and plaza 0.19 (dropped kerbs climb 0.075 → 0.113 → 0.152 within 1.15 m of the road), path 0.065, tracks 0.1.
- `roads.groundHeight(x, z)` → terrain + kerb/road lift. Put feet, wheels, lamp bases on this. (Collision's `groundAt` already adds this lift.)

## Tracks and public transport

- `roads.tracks.edges[]` — every tram/rail way: `{kind, bed, pts, ys, electrified, service, layer}`. Tram gauge 1524, rail 1520.
- `roads.routes[]` — `{mode:'tram'|'trolleybus'|'bus', ref:'5', names, from, to, pts, length, stops:[{s, x, z, px, pz, names}]}`.
  One entry per direction. Trams: `pts` is the exact rail centreline, so `pointAlong(pts, s)` puts the bogie on the rails.
  Trolleybus/bus: `pts` is the street **centreline** in travel order; offset right by the lane.
- Rail lines are smoothed: extra points between the OSM nodes (nodes keep their place, at most about 0.9 m off the chord). Tiles, `tracks` and tram `routes` share them.
- Rail head above the terrain: 0.064 in a street, 0.34 on open ballast, 0.13 on a grass bed. Where a ballast track crosses a carriageway the rails sink to 0.064 over 5 m.
- `route.filledGaps` = number of holes in the OSM relation closed along the network; `route.stopsInferred` = the relation lists no stops, so mapped stops on the right-hand kerb were used.
- **Do not run vehicles on these relations** (short fragments or broken in OSM): bus 6 `7531068`, bus 168 `14959469`, bus 25 `16735975` (no stops), bus 81 `16735976` (one stop), bus 232а `18996197` (`continuous:false`). Filter with `r.continuous && r.stops.length > 1`.

## Files (public/data/roads)

| file | content |
|---|---|
| `graph.json` / `graph.bin` | everything above (zlib-deflated typed arrays; decode only through `graph.ts`) |
| `passages.json` | `{passages:[{osmId, cls, width, height, pts:[x,z,…]}]}` — carriage arches (`tunnel=building_passage`). The polyline runs through the building; cut `width × height` along it |
| `bridges.json` | `{bridges:[{osmId, name, layer, width, pts, ys, kind:'road'|'foot'|'rail'}]}` absolute deck heights |
| `mask/<cx>_<cz>.json` | CHUNK (256 m) tiles for pipelines: `{c:[poly…], s:[poly…], p:[poly…], r:[poly…]}` = carriageway, sidewalk, paths+plazas, track beds; `poly = [outerRing, hole…]`, rings `[x,z,…]` world metres |
| `tiles.json` | index of existing near and far tiles, so the runtime never asks for a missing one |
| `n/<cx>_<cz>.bin` | near render tile, 256 m (private format: quantised Uint16, delta coded, deflated) |
| `mp/<px>_<pz>.bin` | mid render tiles, packed per 1024 m (private) |
| `fp/<px>_<pz>.bin` | far ribbons, 2048 m tiles packed per 8192 m (private) |
| `decks.json` | bridge decks, ramps, piers and parapets (private) |

Paving rule: pedestrian streets are paved from facade to facade (or to a park edge, max 19 m from the centreline); in historic,
Moldavanka and Stalin-era districts sidewalks reach the building line. The masks include this. They also cover ground inside landmark
`clear.roads` rings, while the rendered tiles leave that ground out (baked in: re-run the build after changing a ring).

Decks: bridges, and ramps more than 2.2 m above ground, are slabs on piers with open air below; lower ramp feet and ways tagged
`embankment` are solid. Railway approaches are grassed earth banks. Road ramps never lift a railway at a level crossing.

Node helper for masks: `lib.ts` → `const M = new RoadMask(); M.at(x, z)` → `'c'|'s'|'p'|'r'|null`.

`railfix.json` — drawn-rail corrections `{fixes:[{id, o, m}]}` (way id, line in the graph, line as drawn). Near meshes only; `tracks.edges` is unchanged and can be up to 0.64 m beside the drawn rail at map splices (0.2 m where trams ride). Written by `tools/pipeline/roads/railfix.ts`; rerun after `build.ts` + traffic's `build.ts`.

### Tile arrival
`src/systems/roads/feed.ts`: finished tiles, decks and mid/far meshes go to the GPU hidden, nearest first, at most 3 meshes / 150k triangles / 2 MB / about 2.5 ms per frame (one item always passes), and appear when complete. Streamers load around the player's place moved 3 s ahead (90 m at most). At boot and after a jump the budget is much larger.

## Suppression

Landmarks: put `"w<osmId>"` in `suppressOsm` to remove a bridge, staircase or track; use `clear.roads` polygons to remove road surface
triangles in an area. Potemkin Stairs, funicular, Tyoshchyn and Stroganov bridges are separate objects keyed by OSM id.

## Paved gaps (`fill.json`)
`tools/pipeline/roads/fill.ts` → `public/data/roads/fill.json`, read only by this system. In the old centre and within 45 m of a marketplace, bare ground (cover earth, concrete, yard) narrower than 6 m with paving round at least three quarters of it is paved like its neighbour. Tiles, masks, `mp`, graph and decks do not change, so nothing downstream has to run again. `surfaceAt` / `groundHeight` / `collision.groundAt` include it (grass tufts of terrain and vegetation follow by themselves). Gaps that hold street furniture baked to bare ground stay at the path level (+0.065), the others lie level with the footway. A tree without a pit keeps a 1.2 m square of earth. Run after build.ts, buildings, vegetation and props; `--count` counts, `--after` counts what is left. Forecourts that landmarks lay themselves count as paving: Privoz's yard and the `apron()` rectangles copied into `COURTS` in `fill.ts`; if one of those moves, change it there and rerun `fill.ts` (about 4 min).

## Sea Terminal deck
Footways inside the deck outline have `ys = 8.0` in the walk graph (patched on load in `graph.ts`, browser and node alike). The street graph below stays on the quay.

## Walking-graph repairs (`walkfix.json`)
`tools/pipeline/roads/walkfix.ts` → `public/data/roads/walkfix.json` (`{ edges, points, spikes: [edge, vertex, x, z][], skip: edge[] }`), applied once in `decodeRoads` before anybody reads an edge; `loadRoads()` in node applies it too (`loadRoads(true)` = raw). A missing file, or one made for another graph (`edges` / `points` differ), is ignored. `spikes` puts sidewalk vertices back where they belong and shortens those edges; `skip` edges stay in the graph but `walk.route()` does not use them. Run it again after every graph rebuild.

**Proper fix, not done:** in `tools/pipeline/roads/graphout.ts`, `sub()` repeats a point when a cut falls on a centreline vertex, and `offsetPolyline()` then offsets it 1/0.45 times too far. Drop points closer than 1 cm in `sub()`. That rewrites `graph.bin/json` with other edge lengths. Rerun afterwards: `walkfix.ts` and the pedestrian slices (`tools/pipeline/people/build.ts`). Pipelines that read `loadRoads()` (traffic, props, infra, vegetation, courtyards, vehicles) should be checked for use of sidewalk edges before deciding to rerun them; tiles, masks, `mp`, decks and `fill.json` do not depend on it.
