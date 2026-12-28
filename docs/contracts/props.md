# props · walls, fences, gates, street furniture, stops, kiosks, playgrounds, yard life, monuments

Types: `src/systems/props/api.ts`. Service name: `props`. Data: `public/data/props/{index.json,t/<tx>_<tz>.json}` (format in `src/systems/props/format.ts`).

```ts
import type { PropsApi } from '@/systems/props/api';
ctx.when<PropsApi>('props').then((p) => {
  p.stops;                          // every tram/bus/trolleybus stop of the city (names in Ukrainian), always available once p.ready
  p.stopsNear(x, z, 300);           // { id, mode, name, x, z, heading (towards the road), shelter }
  p.playgroundsNear(x, z, 300);     // { id, x, z, r }
  p.sitsNear(x, z, 60);             // free seats: hips position (x, y, z) + heading the sitter looks at
  p.vendorsNear(x, z, 60);          // kiosks and summer trade: seller / customer standing points with headings
  p.find(x, z, 40, ['domino', 'swing']);   // any prop by type (names in catalog.ts)
});
ctx.bus.on('props:chunk', ({ cx, cz, loaded }) => {});   // 128 m chunk of near content came / went
```

- `sitsNear`, `vendorsNear`, `find` see only the loaded near ring (LOD 0, chunks within ≈ 130 m of the focus). `stops` and `playgrounds` are city-wide.
- Headings are compass degrees (clockwise from north, −Z).
- Seats: benches, shelter benches, domino and picnic tables (both sides) and café terraces (`cafe_set`, four chairs each facing the table); `sit.prop.type` tells which.
- `SitSpot.taken` belongs to consumers: set it while somebody sits, clear it afterwards.
- `VendorSpot.booth = true`: the seller is inside a closed booth, only head and shoulders are visible.

**Collision** (group `props:<cx>_<cz>`): `bench` (poly, `ref: { heading, seatY }` → the player's automatic sit action), `fence`-like barriers as thick `segment`s with real top height, `gate` (closed gates block; open leaves are thin segments and the gap is passable), `fountain`, other props as circles / polys with `ref: PropSpot`.

**Shadows**: only the close cascades (radius ≤ 95 m) and only chunks within 60 m of the focus.

**Lights**: kiosks, lit shelters etc. are registered with the `lights` service (`kind: 'shop'`).

**Suppression**: anything whose OSM id (`n123` / `w123`) is in `landmarks.suppressed`, or which stands in a `landmarks.cleared('props', x, z)` zone, is skipped at runtime, also single stretches of a wall.

## Pipeline

`NODE_OPTIONS=--max-old-space-size=9000 pnpm exec tsx tools/pipeline/props/build.ts` (about 65 s, most of it the geometry check). It reads the road masks and graph, building tiles, districts, infra poles and signs, and plants: **re-run it when any of those change** (nothing of ours then stands on a carriageway, in a house, a pole or a tree).

What is mapped and what is ours:

- From OSM: barriers, gates, benches, bins, dumpsters, stops, shelters, kiosks, playground and pitch outlines, fountains, memorials. Only the *kind* of a wall is inferred when the tags do not say it (land use, district).
- Procedural, deterministic: street fences and gates of private houses where OSM has none, front gardens, laundry, carpet racks, domino tables, tyre tubs, sheds, dovecotes, graves, summer trade by the stops, café terraces (cafés themselves are OSM), extra benches in parks and on pedestrian streets.

`public/data/props/keepout.json` = `[[x, z, r], …]` where nothing should be planted (kiosks, shelters, terraces, laundry); offered to the vegetation pipeline.

Arch mouths (3.6 m out), mapped doorways (1 m) and a 1.4 m strip along street fronts are kept free of procedural props.

Stop name plates hang on infra's road-sign poles where there is one within 11 m.

### Rules checked on every build

`tools/pipeline/props/check.ts [dir] [audit]` runs inside the build on the finished tiles (also usable alone). It builds the geometry of every chunk with the runtime's own code at LOD 0 and 1; any NaN / Infinity stops the build before anything is published. It also counts, and the build log prints:

- gates, booms and barriers on a public carriageway (`residential` and up, living and pedestrian streets; private roads, `service` and `track` do not count) or a tram track. Such gates are dropped, barriers are opened.
- barriers across an edge of the road or walk graph.
- anything solid in a building's yard arch, 2.4 m in front of both mouths included. Gates mapped in an arch are open wrought-iron pairs as wide as the arch.
- props inside a landmark's `clear.props` ring (`landmarks/zones.json`), with a suppressed OSM id, or on top of the furniture in `centre.json`, `privoz-stalls.json` and the beach spots.

Tiles are swapped one by one (write aside, rename), stale tiles removed after that; keep-out and index are renamed into place too.

### Stand-down inside courtyards

On when `public/data/courtyards/index.json` exists. Inside a yard's outline (`YardRec.p`, all five kinds) this layer then places none of its **generated** `laundry, carpet, domino, bench_soviet, tyre_tub, tyre_swan, shed, pigeonry, pump, crates, planter, pullup, bin_tip`, nor generated dump sites (`dumpster, dump_junk`). List: `YARD_LIFE` in `tools/pipeline/props/guard.ts`.

It keeps, also inside yards: everything with an OSM id (benches, playgrounds, bins, dumpsters, taps, monuments), mapped walls and gates, the low front-garden fences at the doors of Soviet blocks, plot fences, café terraces and park benches. Yard life outside the outlines is unchanged.

Order: props, then courtyards (it reads our tiles as obstacles). Delete nothing: with the courtyards index missing, a props build brings our yard life back.

## Debug

`?propsgallery=1` lays out every model near the camera (`propsgallery=kiosk,bench` filters by prefix; also `barrier`, `gate`, `fount`), `propsonly=1`, `propslod=N`, `propstats=1`.

## Round of 25 Dec (critic's tour)
- **Order:** roads → buildings → vegetation → infra → **props** → courtyards, vehicles, people. `PROPS_TILES=3_8,1_5` publishes only those 512 m tiles.
- **Barrier flag 8** = the run stops in the open and is closed by an end pier (the first bay always has its post).
- **New types** (appended; indices of the others unchanged): `a_board`, `doormat`, `cellar_hatch`, `flower_tub`, `door_chair` (has a seat), `notice_board`, `transformer`. The first five stand on the aprons (`public/data/buildings/a`), within the apron's depth, clear of doors, arches and the outer 0.75 m of a wall (downpipes).
- **Clearance:** no solid prop within 0.6 m of a pole in `infra/poles.bin` or of another prop; name plates (`stop_sign` variants 2, 3) hang on infra's poles on purpose. `check.ts … audit` reports `nearPole`, `twins`, `inCrown`.
- **Fountain water** is in the chunk's glass mesh, no extra draw. `fx` picks the kind (`material.ts`): 140 surface, 172 curtain, 204 jet (ribbon turned to the camera, normal = tangent), 242 splash. A barrier with the same OSM id as a fountain is not drawn and has no collision: the basin is that wall.
