# beach — sand, promenades, the Health Road, the cable car

Owner: seaside agent. Code `src/systems/beach` (order 142), landmarks `lanzheron`, `otrada`, `arcadia`. Data `public/data/beach`.

## Service `ctx.use<BeachApi>('beach')` (types in `src/systems/beach/api.ts`)
- `list` — every beach polygon `{ id, name, x, z, fame 0..1, area, box }`. Ids: `lanzheron`, `lanzheron-2`, `delfin`, `otrada`, `otrada-2`, `arcadia`, `chaika`, `chkalovskyi`, `kurortnyi`, `zolotyi-bereh`, `luzanivka`, `fontan-10` …, `chornomorka` …
- `nearest(x, z, max?)`, `spots(id)` → same JSON as `public/data/beach/spots/<id>.json`.

## Spots for people
World metres, no heights: put feet on `ctx.collision.groundAt` / `terrain.heightAt`. Yaw is three.js `rotation.y`, +Z forward.

| key | value |
|---|---|
| `loungers` | `[x,z,yaw,raised,back]` a bed; feet point along yaw; `back` = backrest angle in rad (0 or 0.58). Cushion about 0.36 m above the sand. See "Beds and people" |
| `solids` | `[x,z,yaw,w,d]` ground taken by beds, poles, huts, boats, café tables (m; d runs along yaw) |
| `towels` | `[x,z,yaw]` someone lies on the sand |
| `water` | `[x,z,yaw,distance from the waterline]` standing or bobbing |
| `stand` | `[x,z,yaw]` on the wet sand looking at the sea |
| `castles` | `[x,z]` children |
| `tables` | `[x,z,yaw]` plastic tables at the food shacks |
| `tower` | `[x,z,yaw]` lifeguard, deck 2.75 m up |
| `courts` | `[x,z,yaw]` net centre, court 8 × 16 m along yaw |
| `seats` | `[x,z,yaw]` plastic chairs at tables and café terraces, seat 0.455 m up |
| `parasols` | `[x,z,yaw]` the pole |
| `cabins` | `[x,z,yaw]` changing cabins |
| `kiosks` | `[x,z,yaw]` food shacks, counter on the +Z side, customers stand 2.6 m out |
| `vendor` | polylines `[x,z,x,z…]` along the water |

Order inside each array is random but stable: for fewer people take a prefix. The kit itself thins with `ctx.settings.density`.

### Beds and people (both sides follow this)
- `raised` 0: the mesh is flat over its whole 1.9 m. A person may lie on it, back or front, head at local -Z.
- `raised` 1: the backrest hinges at local z = -0.39 (0.36 m up) and rises `back` = 0.58 rad. Nobody lies flat on it: recline with the torso at that angle, or sit in front of the hinge (z > -0.39).
- The pipeline decides which beds are up; the numbers for the meshes are `BACK` in `props.ts`. Change them together with this section.
- Nobody stands or walks inside a `solids` box (keep 0.3 m). The pipeline already drops `stand` and `castles` spots that fall in one; places chosen at run time must test it themselves.

`spots/piers.json`: `{ piers: [{ id, name?, top, width, length, line, fishers, jump }] }` for every pier, traverse and breakwater the coast layer builds. `fishers` `[x,z,yaw]` = a stool with rods is already there, seat 0.42 m up, yaw to the water. `jump` `[x,z,yaw]` = edge of the head and its sides, yaw = direction of the jump. Heights: `top`.

`spots/trasa.json`: `length`, `joggers` and `cyclists` (two polylines each, one per direction), `gyms` `[x,z]`.

## Health Road
OSM ways 29180030 + 1089903311, 5.7 km. The surface belongs to `roads`; lamps, benches, 500 m posts, exercise stations, murals and rope swings are placed here.

## Cable car
`otrada` landmark. 65 cabins at 1.18 m/s, never stops. F on either platform boards the nearest cabin (`Mountable.kind = 'cablecar'`); leaving works only at a station.

## Building with the kit
- `Geo` (`geo.ts`) builds geometry without three.js; `Site` (`site.ts`) wraps it for landmarks authored in world coordinates. `s.world(fn)` = one-off geometry, `s.prop(name, ...)` and `s.palm(...)` = instances with levels of detail.
- `Crowd` (`batch.ts`): every prop of a set in one `BatchedMesh` plus one shadow-only mesh. Culling and level of detail are per instance; shadows come from simple stand-ins, near the camera only, never in the widest cascade. Levels are defined in `kit.ts` (hero up to 13 m, near, far, dot).
- Beach props are streamed: nothing further than 500 m from the camera is in the batch; collision only on the nearest ring (150 m).
- Vertex format is packed (`toGeometry` in `material.ts`): pattern, atlas slot, glow, gloss and flutter live in `uv`, tint in `color`. Use `kitMaterial` with it; another material will show wrong textures.
- No cats here: the animals system places them.
- Materials are shared: dispose geometry only.

## Data
`pnpm exec tsx tools/pipeline/beach/edits.ts` → `data/terrain-edits/beach.json`, then the terrain build, then `pnpm exec tsx tools/pipeline/beach/build.ts` (it reads ground cover and slope, so in that order).

### Building in slices
`Site.finish()` is async: `return await s.finish(update?)`. Inside `build()` call `await s.breathe()` between blocks; it gives the frame back once 4 ms of work have passed. The measured slices (ms) are in `object.userData.slices`.

### The strip at Lanzheron
Between the steps and the first beds (`STRIP`, `PATH`, `KEEP` in `src/landmarks/lanzheron/plan.ts`) the pipeline sets 40 small camps and a half-built castle. A camp whose owners are swimming has a towel mesh but no `towels` spot: leave it empty. `seats` there are folding chairs, `stand` are people drying off; the shapes are the usual ones.
