# `courtyards` service — contract

Owner: courtyards. Types: `src/systems/courtyards/api.ts`. Data: `public/data/courtyards` (about 7,600 yards).

```ts
import type { CourtyardsApi } from '@/systems/courtyards/api';
const cy = ctx.use<CourtyardsApi>('courtyards');   // provided at init; empty until tiles have loaded
cy.at(x, z);            // Yard | null: the yard this point is in
cy.near(x, z, r);       // Yard[], nearest first; yards are loaded to about 350 m from the focus
cy.version;             // changes when yards load or unload: rescan then
ctx.bus.on('courtyards:enter', ({ yard }) => …);   // and 'courtyards:leave'
```

## Yard
| field | meaning |
|---|---|
| `kind` | `moldavanka` deep, galleries · `well` small light-well of the centre · `old` other pre-war yard · `stalin` formal · `soviet` the strip in front of a slab's entrances |
| `ring`, `area`, `center`, `address` | outline [x,z,…], m², standing point, `{street, number}` or null |
| `mouths` | `x,z`, `out` (heading when walking out to the street), `width`, `kind: 'arch' \| 'gap'`, `tunnel` length |
| `galleries` | walkable centre line `a → b` at floor height, `depth`, `storey`, normal towards the yard, `own` |
| `stairs` | `top`, `foot`, `width` (one straight flight each) |
| `lines` | washing lines `a → b` |
| `spots(kind)` | `{x, y, z, heading}[]`; `y` is where feet, cushion or paws go, `heading` is the way the figure faces |

Spot kinds: `seat` (at the table) · `bench` · `window` (neighbour leaning out on a gallery) · `gossip` (standing group) · `cat` (sills, shed roofs, car bonnet, by the bowls) · `dog` (kennel) · `pigeon` (loft roof) · `play` (hopscotch, sandpit) · `squat` (in the arch, back to the wall) · `pump` · `bicycle` · `table` · `enter` (just inside the mouth).
Since 25 Dec: `hang` (at a washing line, on the ground or on a gallery) · `water` (in front of a flower bed) · `sweep` · `call` (at a gallery rail, facing the yard) · `ride` (centre of a free ring a child can cycle round, `radius` in m) · `radio` (the wireless on a kitchen sill).

### Who fills them
`src/systems/courtyards/life.ts` spawns up to 16 people (times `settings.density`) in the yards within 62 m that can be seen, nearest yard first, always the same people in the same yard: the table (10:30-23:00), one bench (8:30-22:00), `hang`, `call`, `water`, `sweep`, `ride`. They are `origin: 'api'` people of the `people` layer; a spot that is already `occupied` is left alone, so `people` may go on filling `bench`, `seat`, `window`, `gossip` and `play` as before. Debug: `window.__yardLife`.

## Collision
Within 45 m of the focus, group `courtyards:<yard id>`. Gallery floors and stairs are surface patches, for the galleries drawn by buildings as well. Railings are `fence`, benches `bench` with an exact `ref`, sheds `shed`.

## Pipeline
`pnpm exec tsx tools/pipeline/courtyards/build.ts` (one thread, about 40 s). It reads buildings (through that layer's own plan code), roads, vegetation, props, infra and parked cars, and treats what they placed as obstacles. Run it last. Posts and stairs of the houses' own galleries come from `galleryPosts` / `galleryStair` in `src/systems/buildings/plan.ts`. After either layer changes, `pnpm exec tsx tools/pipeline/courtyards/check.ts` counts published floors and stairs that do not match a drawn one (must be 0).

The service API and the spot kinds above are stable.

Row format: comments in `src/systems/courtyards/format.ts`. Item catalogue: `items.ts`, dependency-free.

Wall decay belongs to buildings (`skin.ts`). We add plaster patches only where `yardSkin` leaves bare limestone (`d` = 0), plus vines, gas pipes, risers and cables on any old wall. If `yardSkin` changes, re-run our pipeline.

## Occupied seats, ground, publishing

- Every spot has a live getter `occupied`: true while somebody of the `people` layer is within 0.5 m of it at the same height. Read it when you need it, not every frame. The player's «Присесть» (table and benches) only takes free places, and says so when there are none.
- Ground: `g.b` base layer, `g.p` worn ways, `g.d` wet spots, `g.k` cover mask of Soviet strips (`format.ts`). It is a transparent overlay on the terrain: it has no collision of its own.
- The ground must never get NaN vertex data: the bloom turns it into a white glare (this happened on 24 Dec between 21:53 and 21:56, new code reading tiles of the old format). Unknown layers now fall back to earth, builder and vertex shader replace non-finite values, and the albedo is capped at a luminance of 0.3.
- `build.ts` writes to `t.new` and swaps the folder in at the end, so a half-written build is never visible.
- Buildings hangs gas pipes, waste pipes, vines, dishes and coolers on yard walls of `historic` / `moldavanka` houses. We add no pipes there, and vines only on walls where its dice (`h(i, 92)`, `h(i, 97)`) say none.

## Items, lamps, moving parts (25 Dec)
- `items.ts` is **append only**: published tiles store positions in that list.
- Lamps `rec.l`, kind: 0 yard wall, 1 arch (`role: 'entrance'`), 2 at the foot of an outside stair, 3 post beside a table, 4 bulb over the table under the vine. All others `role: 'yard'`.
- The iron stringers under the houses' own stairs (`stringer`) are ours, placed from `galleryStair`.
- In the kit shader the `w` channel means light below 128 and sway from 128 up. Cut-out layers (leaves) never emit: their `w` blends from 0 to 128+ across a leaf, which used to make plants glow at night.
