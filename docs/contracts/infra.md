# infra — lamps, poles, wires, signals, signs, boards

Pipeline `pnpm exec tsx tools/pipeline/infra/build.ts` (≈ 20–40 s, one thread) → `public/data/infra/`. Reads raw OSM, `public/data/roads/mask`, `districts.json`, `public/data/buildings/t` (true eaves heights, storeys, carriage arches) and `public/data/vegetation/n` (tree trunks).
**Re-run it after any of those change.** Poles never stand inside a landmark's `clear.infra` or `clear.props` ring (offline from `zones.json`, and again at run time), keep 1.15 m from trunks, stay off the carriageway and out of the 5 m in front of every carriage arch; wall hooks, lamps and cables sit on real footprints, at storey lines so they miss the windows, and never below 4.4 m over an arch. Runtime `src/systems/infra` (order 150). Types: `src/systems/infra/api.ts`.

## Service `signals` (SignalsApi)
An **approach** is one direction of travel into one signal: stop-line position, compass heading of travel, junction. Provided once `signals.json` has loaded, so use `ctx.when('signals')` or tolerate `undefined`.
```ts
const s = ctx.use<SignalsApi>('signals');
// vehicles and trams
s.approachNear(x, z, heading, r = 12)      // nearest stop line within r whose heading is within 45° → { id, junction, node, x, z, heading } | null
s.state(approachId, ahead = 0)             // aspect now, or `ahead` seconds from now
s.stateAt(osmNodeId, headingOfTravel)      // same by OSM signal node, heading within 50° → aspect | null (no light that way)
// pedestrians
s.crossingNear(x, z, r = 10)               // nearest approach whatever its heading: the traffic you would cross → approach | null
s.walk(approachId)                         // may I step off the kerb to cross the road this approach drives on?
s.walkLeft(approachId)                     // seconds until walk ends (0 = not on)
s.approaches                               // all 1038; cache the id per lane or crossing, the *Near calls are linear scans
```
| aspect | vehicles | `walk` |
|---|---|---|
| `green` | go | false |
| `greenflash` | last 3 s of green: go, do not start a slow turn | false |
| `yellow` | 3 s: stop if you can | false |
| `red` | stop | **true** |
| `redyellow` | last 1.6 s of red: stay stopped, get ready | false |

`walk` is therefore false from 1.6 s before traffic gets green until it is red again. Check `walkLeft(id) > roadWidth / 1.3` before starting.

**Timing.** Clock = `ctx.elapsed`. The plans are computed at load from `signals.json` (format unchanged; its `cycle` and `axis` are no longer used, `offset` is) and the roads graph, by `src/systems/infra/plan.ts`; the same on every load. They no longer follow `graph.signalState`.
- **One controller per crossing** (386 for 1038 approaches): approaches of one OSM junction, approaches whose paths cross within 32 m of both stop lines, and lights that follow each other with less than 22 m of lane between them share one plan.
- **Phases**: two (376 controllers) or three (10). Movements that cross never share a phase, nor does a tram that passes a light and then swings across another one. Cycle 60-106 s, every green spell at least 16 s (last 3 s flashing), amber 3 s, all-red 2 s. Compatible movements stay green through the change of phase. Stand-alone crossings, and crossings where every way leads past the same inner light, get a phase for people on foot; `walk` lasts at least 17 s.
- **Several lights in a row**: the first and the inner ones are open together for 17 s plus the driving time at 6 m/s. Exceptions, both ways that cross themselves: 224 > 223 > 222 (Fontan, 10 s without stopping) and 420 > 421 (Nesterenka, round the small triangle: 3 s, normally a stop at 421).
- 54 places where a tram crosses the path of a light with no light of its own within 60 m before it have no tram phase: the tram could not see it.
- `linkedCount` = approaches that belong to a way through several lights.
- An approach's `x,z` is the stop point. Where OSM has a zebra just ahead it lies 3.8 m before the crossing's centre line (256 approaches), so cars wait behind it.
- **Ask this service, not `graph.signalAt` / `signalState`**: that clock (52 s) is no longer what the lamps show.

## Service `infra` (InfraApi)
`polesNear(x, z, r)` → `{x, z, y, type, lamp, heading}[]` (loaded tiles, ≈ 1.75 km around the focus); `stats`. `type` ids: `T` in `src/systems/infra/format.ts`.
Night light comes from the `lights` service, groups `infra:<cx>_<cz>` (512 m tiles) and `infra:air`. Collision: circles tagged `pole` in the same groups. Every lamp goes through `lights`.
Each lamp object handed to `lights.addGroup` also carries two extra fields (type `LampRole`, table `LAMP_ROLE` in `format.ts`), so it can be tuned by what it is:

| `role` | lantern | `kind` |
|---|---|---|
| `heritage` | cast-iron globes of the centre | bulb |
| `park` | park globe | bulb |
| `arterial` | tall steel mast, lamp on a tram or trolley pole | street |
| `street` | concrete post in ordinary streets and block driveways; `LAMP_ARM`, a lantern clamped to a trolley, tram or power pole | street |
| `lane` | lamp on a power pole, private sector and Moldavanka | street |
| `yard` | wall lamp in a courtyard | street |
| `entrance` | bulb over a staircase door | street |

`led: true` = cold LED, false = sodium or warm bulb. Colour, range and intensity are set in one line of `prepare()` in `index.ts`; the atmosphere owner may override them by `role`. Also: nothing here adds scene lights. Street plates **on walls** belong to the buildings layer; this layer draws only the posts at junctions.

**Where lanterns hang.** They are always below the leaves: where a crown (`crownBaseOf` of vegetation) covers the usual spot, the lantern is lowered to just under it (not below 4.9 m), and to 7.4 m at most on narrow streets of the centre and Moldavanka. A free-standing lamp then has `p` = lantern height; a lantern on a wire pole is its own `LAMP_ARM` instance with `y` = height. **Re-run the infra pipeline after vegetation changes.** Intensity grows with mounting height, so the pool on the road is equally bright under every mast. Any carriageway of the city proper farther than 21 m from a lamp gets one, on an existing pole if there is one.

**Floodlights.** `public/data/infra/floods.json` (`{id, p: [x, z, height, range, intensity][]}`) washes the facades of the philharmonic, cathedral, station, Vorontsov palace and city hall through `lights` group `infra:flood`. The Opera and the colonnade light themselves.

## Cost
Near model to 44 m, light model beyond. Only near models within 60 m cast shadows, and small parts never do. Wires are camera-facing strips: 12 segments to 70 m, 4 beyond, 1 when taut. `infra.stats` has live counts.

## Contact wires (for tram / trolleybus models)
Tram wire 5.65 m above ground directly over the track centreline; trolleybus pair 5.75 m, ±0.30 m about a line that runs ≈ 3.1 m inside the right-hand kerb; railway 6.1 m. Mid-span dip ≤ 0.16 m.

## Files
| file | content |
|---|---|
| `poles.bin` | Float32 `[x,z, x,z, …]` of everything that stands on the ground → keep trees, benches, parked cars ≥ 1 m away |
| `index.json`, `tiles/<cx>_<cz>.bin` | 512 m tiles: instances, wires, sign faces, plate texts. Use `decodeTile` from `src/systems/infra/format.ts` |
| `signals.json` | junctions and approaches |
| `hv.json` | pylons, spans, masts, chimneys, water towers |

## Bridges
Anything on a deck or ramp, and overhead wire passing under one, carries the absolute height of its surface: `Inst.b`, `Wire.ya/yb`, `Face.b` (undefined = seat it with `collision.groundAt`). The level follows the OSM way an element belongs to, so a line under a bridge stays under it. In the tile file this is an optional trailer after the text block; readers that stop earlier stay valid. Lamps and trolley poles on bridges stand on the footway or at the slab edge; no pole stands under a slab and no cable crosses one.

## Suppression
Runtime skips anything inside a landmark's `clear.infra` **or** `clear.props` polygon (poles, faces, and wires with an end inside; tram and trolleybus contact and span wires do pass through). No loose cable crosses a ring, the Opera view down Rishelievska, or a Deribasivska garland. Tall structures also honour `suppressOsm` (`n<id>` / `w<id>`). To clear only lamps and wires, use `clear.infra`.
