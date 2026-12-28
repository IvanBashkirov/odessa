# vehicles — contract

Service name `vehicles`. Types: `src/systems/vehicles/api.ts` (read it — every field is commented).

```ts
import type { VehiclesApi } from '@/systems/vehicles/api';
const vs = await ctx.when<VehiclesApi>('vehicles');   // provided once the models are loaded, so spawn() draws immediately
```

| member | |
|---|---|
| `catalog[id]` | `VehicleTypeInfo`: size, wheelbase, seats, doors, speeds, weights by district kind |
| `pick(kind, rng, filter?)` | weighted type id for a district kind |
| `spawn(id, opts)` → `Vehicle` | `opts.mode`: `'physics'` (default) · `'kinematic'` (= `ai: true`) · `'parked'`. Unknown id throws |
| `despawn(v)` | same as `v.dispose()` |
| `live`, `nearest(x, z, r, filter?)` | live vehicles only |
| `parkedNear(x, z, r, visit)` | parked cars, `ParkedInfo` object is reused. `bonnet` / `roof`: `{ x, y, z, nx, ny, nz }` or null — a point where something can lie, in the world, with the normal of the tilted car (kerb and street slope included). Exact once the car has been drawn within 130 m of the camera |
| `takeParked(x, z, r)` | nearest parked car becomes a live `Vehicle` (or null). Disposed and put back when left > 260 m from the camera |
| `stats()` | counts, instances, triangles of the last frame; `shadowPasses`, `shadowTris` = shadow maps drawn and triangles in all of them |

## Conventions
- Vehicle space: origin on the ground at the centre of the footprint, **forward = −Z**, right = +X, metres. `heading` is compass degrees.
- `vehicle.object` is a bare transform node (in the scene). Drawing goes through one shared batch, so do not look for meshes under it; do attach passengers to it. `info.seats` gives hip points, `info.doors` boarding points.

## Traffic / transit (kinematic mode — cheap, use this for hundreds)
```ts
const type = vs.pick('historic_center', rng, t => t.traffic);
const car = vs.spawn(type, { x, z, heading, ai: true, seed: id });
car.setPath(lanePolyline, { speed: 11, onEnd: (v, over) => v.setPath(next, { s: over, speed: 9 }) });
car.setSpeed(0);              // stop at a light: brake lights, nose dip; setSpeed(11) to go on
car.lights.right = true;      // indicator (blinks by itself); head / tail switch on at night by themselves
car.pathS; car.pathLength;    // for car-following logic
car.dispose();
```
- Prefer `setPath`; or drive the pose yourself with `car.place(x, z, heading, speed)` each frame (wheels, steer and lean are derived).
- The follower aims both axles at the path, so long vehicles do not cut corners like a sliding brick. On the ground it follows `ctx.collision.groundAt`.
- Every live vehicle registers dynamic collision circles (tag `'vehicle'`, `ref` = Vehicle).
- Trams: `vs.spawn('tram_t3', {..., route: { number: '5', destination: 'Аркадія' } })`, `setPath(railPolyline)`; bogies follow the rail. `setDoors(1)` / `setDoors(0)` at stops; `horn()` rings the bell.

## Events on `ctx.bus`
`vehicle:engine {rpm, load, speed, gear, cls}` every frame for the player's vehicle · `vehicle:start/stop` · `vehicle:skid {amount, surface}` · `vehicle:horn {on}` · `vehicle:impact {x,y,z,force}` · `vehicle:door {open, kind}` · `vehicle:bump {force}` · `tram:bell`.

## Getting in
This system registers one `interact` entry (`vehicles:enter`, action `enterExit` = F) on the nearest parked car or standing live vehicle within 2.1 m of a front door. Abandoned and covered cars and the carriage are not offered. AI (`kinematic`) vehicles are not offered either.
- `v.mountable` — the driver's Mountable: `(ctx.player as PlayerApi).mount(v.mountable)`. Exit is refused above 3 m/s.
- `v.passenger(i)` — ride along on `info.seats[i]` (no controls; exit only below 1.2 m/s). Use it for trams, buses, marshrutkas, the carriage; register your own `interact` entry.
- `v.seat(i)` — Object3D on the cushion. A crowd-tier driver is put into every kinematic vehicle within ~42 m automatically.

## LOD, shadows
By distance from the **camera**: full model to 11 m (parked) / 17 m (live) / 30 m (over 6.5 m long), medium to ~42 m, one-piece far model beyond (parked 300 m, live 460 m), all times `viewScale`. Shadows come from the one-piece far model (LOD2) within 60 m. The whole fleet is two colour draws plus one per shadow cascade.

## Type ids
`zhiguli zhiguli_estate zhiguli_lux volga zaporozhets moskvich slavuta samara lanos lanos_hatch saloon estate crossover suv citycar hybrid hybrid_police pickup covered van ambulance minibus loaf loaf_gas gazelle flatbed tipper garbage fire marshrutka citybus trolleybus tram_t3 tram_modern scooter bicycle kickscooter carriage` — taxis are ordinary types spawned with `{ taxi: true }`. Pantographs reach 5.62 m and trolley poles 5.70 m (infra's wires).

## Parked cars
Baked by `pnpm exec tsx tools/pipeline/vehicles/build.ts` (reads roads, buildings, infra poles, vegetation, props keepout and fences: re-run when any of those change) into `public/data/vehicles/parked/<cx>_<cz>.bin`; drawn by this system, collision tag `'parked-car'`. They respect `landmarks.cleared('vehicles', x, z)`.

## Debug
`?vehdebug=1` car show · `?vehdebug=<type>` turntable · `?vehtest=1` scripted driving test (result in `window.__vehtest`).

## Where cars do not park
`tools/pipeline/vehicles/build.ts` keeps cars out of: every landmark `clear` ring for `vehicles` or `*` (a landmark without a `vehicles` ring: its `props` and `roads` rings), pedestrian streets and squares, plazas and paths of the road mask, the station forecourt, 82 m around the Opera, the reach of every gate, arches, rails. Six taxis stand on the rank in `vokzal.json` (flags 1+2 together = taxi). Tiles are written to a temp file and renamed.

## Height of the wheels (`Vehicle`)
- `groundOffset` (metres, default 0): added to body, wheels and children. For rails: about 0.02 in a street, 0.085 on grass, 0.24 on ballast over what `groundAt` returns; ease it yourself.
- `ground: (x, z, y) => number | undefined` or null: your own surface under each wheel; undefined = ask the collision world.
- `place(x, z, heading, speed, y)`: when the ground found is more than 0.9 m from the `y` you pass (deck surface not loaded yet), `y` wins. No need to wrap `sync()` any more.

## Lights at night
Headlight beams and brake glow are decals on the road, one instanced draw for the street (`glow.ts`). Only the vehicle the player is in uses `lights.dynamic`. Vehicles cast no shadow beyond the second cascade.

## Interiors
Every enclosed model has a closed lining with reveals round the windows (`kit.lining`); there is no separate player version.

## The cab
One horse carriage waits at the kerb by the Opera (-14, 335), with a coachman when the camera is near.

## Parked cars on the ground
The body lies on the best plane through its four contact points; each wheel then takes its own height (`draw.susp`, −10…+12 cm). Contact height = highest `collision.groundAt` across the tyre tread. Cars within LOD0/1 are re-checked a few per frame, so roads, aprons and yards that load later are picked up. The pipeline keeps every tyre 17 cm clear of a kerb edge, keeps cars off `buildings/a` aprons, and lowers a model's weight as its share within ~60 m rises.

### Parked data notes (25 Dec)
- `parked/index.json` has `lifts: 1`: the low byte of each record's `seed` says what wheels 0-3 stand on, 2 bits each (0 unknown, 1 carriageway, 2 pavement, 3 bare ground). Seating uses it, because the 1 m surface raster is too coarse at a kerb.
- Flags bits 4-7 are a density rank: a car shows while `rank < settings.density * 16`. This follows `settings:changed` live on loaded tiles, collision included.
- Traffic does not see parked cars. The build therefore keeps them out of traffic lanes (at most 10 cm of overlap, 30 cm in marked parking rows, before the final slide off kerb edges).
