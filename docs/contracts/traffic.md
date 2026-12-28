# traffic + transit

Owner: traffic agent. `src/systems/traffic` (service `traffic`, types `api.ts`), `src/systems/transit` (service `transit`, types `api.ts`).
Both appear only after roads and vehicles are loaded: read with `ctx.use(...)` and tolerate `undefined`.

## For people crossing the road
```ts
const t = ctx.use<TrafficApi>('traffic');
t?.clearToCross(x, z, roadWidth / 1.3)   // no vehicle will be here within that many seconds
t?.claimCrossing(walkEdgeId)             // I am on, or stepping onto, this zebra: drivers yield for 1.2 s. Repeat (≈ 2 Hz) while on it
t?.zebraOpen(walkEdgeId)                 // zebras without lights: may somebody NEW step off now? only reads; true for an idle zebra
t?.near(x, z, 40, (v) => …)              // moving vehicles: x, z, heading, speed, length, width, kind (object reused)
t?.addObstacle(o)                        // a body on the carriageway (update o.x, o.z in place) → remove()
```
**One clock per zebra without lights, and it is this one: `zebraOpen`** (please keep no other). The first claim opens a pulse of 10 s; after that, or as soon as the zebra has emptied (3 s without a claim), it is the cars' turn: `zebraOpen` is false until 12 s after the last walker is off (45 s at the most). Both halves (two walk edges) of a zebra give the same answer.
- On the kerb: `if (t.zebraOpen(id)) { t.claimCrossing(id); if (t.clearToCross(x, z, need)) stepOff(); }`. While it is false, wait and do not claim. The old order, `claimCrossing` directly followed by `clearToCross` in the same frame, is also safe: the claim is taken back when the zebra is shut.
- On the zebra: go on claiming about twice a second until off it, open or shut. That is what makes drivers wait for whoever is still on it.
- Zebras with lights: ask `signals.walk`, not `zebraOpen`. Cars turning in on their own green look for people really on the crossing (`people.near`), claimed or not, at any distance.
- `zebraOf(walkEdge)`: the group both halves belong to.

Drivers obey the `signals` service. At a zebra without lights they stop for a claimed crossing if they still can (about 3 m/s²), so claim, check `clearToCross`, then walk.
The player on foot, the player's car and every live vehicle that is not ours are seen by drivers without any registration.

## For missions
`requestClear(x, z, r)` → release · `spawn(type, at, { to, taxi, onArrive })` → `MissionCar { vehicle, remaining, stop(), go(), dispose() }` · `density = 0…2`.

## transit
`arrivals(x, z, r)` → next trams / trolleybuses / marshrutkas at the stops there · `near(x, z, r)` units · `ride` what the player is on · `board(unitId)` · `lines` for the map · `taxi({ x, z, name })`.
Events: `transit:board`, `transit:stop` (each stop while the player rides), `transit:alight`.

## Data
`pnpm exec tsx tools/pipeline/traffic/build.ts` (0.5 s) → `public/data/traffic/transit.json`: closed tram circuits, bus lines as edge sequences, railway paths, zebras.
**Re-run after the roads graph is rebuilt.** If it is stale the browser re-derives it on the main thread (one long hitch at start, still correct).

**Debug helpers on `transit`:** `stats()` counts and ms · `jump(ref, s)` moves the nearest tram of a line to metre `s` and returns its id · `fast(on)` rides at 6× without a key held. `?traffictest=1&minutes=5` runs the soak in the page (`window.__soak`).

## Junctions, fallbacks and debugging (reservation rework)

- A car enters a crossing only when its whole way through, up to a lane it can stand on, is reserved (`SimVeh.res`); reservations free as its tail clears.
- `ctx.use('traffic').stats()` also reports the emergency measures: `removedStuck` (stuck cars taken away out of sight), `thinning` (seconds with fewer cars let in), `squeeze`, `hardStop`, `nudge`, `reverse`.
- `ctx.use('traffic').reach(lane, x, z)` → `{ s, edges } | null`: the nearest place to a point that a car can really drive to.
- `?traffictest=1&minutes=5` runs a soak in the page and leaves the result in `window.__soak`.
- Roads marked `restricted` (the port flyover among them) carry no simulated traffic.

## Round three (December)

- **Presence** (`src/systems/transit/presence.ts`): on any street with tram track within 220 m of the focus, a tram that nobody sees is moved to its next turn just beyond view on the approach, per direction; the same for trolleybuses and marshrutkas on lines within 130 m. Real lines and liveries, unseen placement only (`TrafficCore.seen`), 05:12-23:36. `station.ts` does the marshrutka and its barker at the station.
- **Lanes with oncoming trams** are closed to cars: `LaneNet.laneCount` does not count a lane in which the track of oncoming trams lies, nor lanes to the left of it.
- **Zebras with an endless stream of people** let them over in pulses: see `zebraOpen` above.
- **Fewer cars where the street does not discharge**: inflow follows the measured mean speed (`stats().thinning`).
- `reach(lane, x, z)` floods the lane graph once (about 35 ms): call it once per trip, not per frame.
- Taxis standing on a rank can be used; fare 60 + 14 per km through `gameplay.pay` on arrival.
- Heights come from `Vehicle.groundOffset`; `v.speed` is true speed, so brake lights and indicators follow it.
- `?traffictest=1&minutes=5&live=1` watches the real game at 1× (people walk, so it is stricter than the fast run). The result has `causes` (what every car stopped > 40 s waited for, by place), `gone`, `nose`, `other`.

## Round four (December)

- **Parked cars** (`src/systems/traffic/parked.ts`): tiles are read once; where a parked body reaches into a lane the drive line shifts sideways (rate-limited), a car that cannot clear waits, nobody spawns or changes lanes beside one.
- **Bridges**: `sim.overhead(a, b)`; cars and trams on a deck more than 3.5 m above the others do not see those below.
- **Side clearance**: a car does not steer to within 0.4 m of a neighbour, nor pass one in the next lane with less than 0.35 m.
- **Trams without a light of their own**: at `Line.free` places (rails behind somebody else's light, no tram light within 62 m before) cars let the tram by, whatever their light says.
- **Zebras** just beyond a junction are known to turning cars, who wait at their own line (`zebra ahead`). Both halves of a zebra share one clock.
- **Squares of short links**: no laps; nobody enters while somebody inside is stuck.
- **Termini**: with the player within about 240 m one tram stands at the end of the line, up to 150 s or until another queues behind.
- **Doors**: the driver waits for you while you still move (8 s after your last step), never past about 27 s in all. The conductor's address comes from `transit/address.ts`.
- **Soak** reports `parkedHits`, `tight` (under 25 cm side by side) and `budget` (share of free speed lost, by cause).


## Final round (nobody stands for good in sight)

- **Squeeze** (`TrafficSim.free / past / holder`): a vehicle standing > 120 s with no red light, claimed zebra, stop or tram ahead to blame goes through at up to 1.4 m/s, in sight too. Of a pair or ring that holds each other the highest id goes and the lower ones stand; inside a crossing it continues until it is out. Only bodies of that knot stop counting for it (`thru`, `thruT`), so bodies may overlap for those seconds. `log.squeeze` counts it.
- **Oncoming tram and car waiting for each other** on a short link: after 9 s the car backs out; after 60 s without room behind, it passes the side of the tram. Known gap: a car on the connector at (13, 2088) stood 190 s in the last live soak.
- **Squares of short links** (`Complex`): one square = one count, the ring is closed, `cap` = centre-line length / 7 m - 1. Arms take turns, one car each (`turn`).
- **`hook.ease(edge, dir)`** (0..1): share of the usual drivers that spawn on or choose a link; table `TrafficCore.EASE`, by place. One entry: Panteleimonivska towards the station, 0.15.
