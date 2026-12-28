# sea + coast

Owner: `src/systems/sea`, `src/systems/coast`, `tools/pipeline/sea`, `public/data/sea`.

## Service `sea` (order 130)

`const sea = ctx.use<SeaApi>('sea')`, types in `@/systems/sea/api`.

- `levelAt(x, z): number | null` water surface height right now (sea waves, or the flat level of a liman/pond). `null` = no water here.
- `depthAt(x, z)` metres of water above the ground, 0 on land.
- `waveNormalAt(x, z, out?)` surface normal of the long waves.
- `coastDistance(x, z)` signed metres to the shoreline, + = water. Clamped (130 m near the city, 1500 m far out).
- `exposureAt(x, z)` 0 = sheltered port basin, 1 = open sea.
- `state` 0 = morning glass, about 0.35 = normal breeze, 1 = storm. It follows `sky.weather.wind` and the hour. `setState(v)` pins it, `setState(null)` releases it.
- `seen(x, z, r?)` false when the bare ground certainly hides whatever stands in the water there from the camera (buildings are ignored, so `true` is only a maybe). `sightVersion` changes when answers may have changed; `inView` = any sea in the picture. Cheap: use it to switch off boats and shore objects.
- `underwater` true while the camera is below the surface; event `sea:underwater` fires on change.

## Floating an object

```ts
const y = sea.levelAt(x, z) ?? 0; sea.waveNormalAt(x, z, n);
obj.position.set(x, y + draft, z);                       // draft: height of the model's waterline
obj.quaternion.setFromUnitVectors(UP, n).multiply(yaw);  // scale the tilt by about min(1, 5 / length) for long hulls
```

Beach surf (the breaking crests) is drawn by the shader only: `levelAt` does not include it, so expect up to a few decimetres of difference within 50 m of a beach.

## Coast (order 131)

Builds piers, traverses, breakwaters, moles, quay walls and rubble from `coast.json`. Walkable tops are collision surfaces (`pier`, `quay`); railings, bollards and
parapets are statics, all in groups `coast:s<cx>_<cz>` / `coast:q<cx>_<cz>` (1024 m sections). Drawing: one `BatchedMesh` per material (solid, wood, quays, detail, stones, fittings, boats), pieces culled per pass; quays never cast, railings and tyres only into c0, boats and stones into c0–c1, piers into c0–c2. On foot (< 40 m above ground) more than 400 m from the shore only the solid silhouette is drawn, without shadows.

- A structure disappears when its way is in `landmarks.suppressed`, or when its centre is in a clear zone of layer `coast` (or `*`).
- The built-in Vorontsov lighthouse is skipped when a landmark with id `lighthouse` exists. Swimming floats belong to the `beach` system.
- Port quays have their top at y = 2.2, with a paved strip up to 11.5 m wide behind the edge.

## Data (`pnpm exec tsx tools/pipeline/sea/build.ts`)

- `fields.json` + `near_sdf.bin`, `far_sdf.bin`: deflated, delta-coded Int16 signed coast distance on 4 m and 24 m grids. `*_aux.bin`: deflated planar Uint8 ×3 (sqrt of structure distance / 32, shelter, hard-shore mask).
- `coast.json`: `structures [{ id, cls, ring, axis?, w?, top, name? }]`, `runs [{ kind: 'beach'|'quay'|'rock'|'wild', p }]` (water on the right-hand normal `(-dz, dx)`), `rocks [[x, z]]`.
- `water.json`: inland bodies `{ id, kind, name?, area, ring, holes }`; levels come from `terrain.waterBodies`.
- `marks.json`: lights, buoys, anchor berths, berths, marinas, dolphins from OSM seamarks. Nine extra anchored ships, the channel buoys, ship routes and small craft are invented, in `src/systems/coast/afloat.ts`.
