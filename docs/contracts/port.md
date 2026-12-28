# port — levels and hooks other layers can rely on

Owner: port landmark agent (`src/landmarks/port*`, `morvokzal`, `lighthouse`).

- **Quays / moles** are flat at **y = +2.2 m**.
- **Sea-terminal plaza (upper deck on the New Mole)** is at **y = +8.0 m**. The terrain under it stays at 2.2; the deck is a collision surface (tag `granite`), so use `collision.groundAt`.
  The viaduct from Prymorska and both ramps are drawn by `port_viaduct` (surfaces tagged `bridge`):
  13.3 m where the road ramps meet it, 8.0 m at the plaza, ramp feet at 7.07 m (NW) and 7.23 m (SE).
- **Lower level**: under the landward end of the deck (mole x -223…-118) is an open hall, floor 2.25 m, soffit 7.2 m, columns on a 9 x 8 m grid. Ways in: the arcade facing the railway, a gate each side (mole x -134.5), and two stairs from the plaza inside the glass stair pavilions. The deck is a slab 0.8 m thick (surfaces tagged `granite`), so ALWAYS pass `yRef` to `groundAt` here; without it you get the deck. A passage crosses the mole at x 12.6…18.8 (OSM w613530901). The rest under the deck is solid.
- Every edge of the deck has a balustrade (`EDGE` in `morvokzal/index.ts`), open only at the viaduct, the two ramps and the tip stairs.
- **People**: `port_lib/life.ts` spawns strollers, anglers, the pleasure-boat barker with his queue, and the yacht-club crowd; spots and hours are the `SPOTS` / `WALKS` tables there (mole frame).
- **Port gate** on Customs square: landmark `port_gate`.
- On the deck NE of the footway arc w163403918 the port landmark draws the paving, stairs and railings itself (`clear.roads`).
- Lighthouse: `ctx.use('landmarks').get('lighthouse')`. Bus event **`port:foghorn`** `{ x, y, z }` when the fog signal sounds
  (only when a `weather` service reports fog > 0.5); also sent as `audio:play { kind: 'foghorn', at }`.

## Boat
Interaction `port:kater` (enterExit) on the New Mole quay: a drivable катер, `Mountable` kind `boat`. It keeps to water deeper than 0.8 m but does not collide with moored boats or ships.

## Shared models
`src/landmarks/port_lib/ships.ts` is imported by `src/systems/coast/afloat.ts`; keep its exports stable.
Baking with `cast: false` means "far version": textured materials are folded into one painted mesh.
